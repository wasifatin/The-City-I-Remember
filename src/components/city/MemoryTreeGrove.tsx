import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { DISTRICT_FOOTPRINTS } from '@/config/cityDistricts';
import { hashString, createSeededRng } from '@/lib/cityLayout';
import type { CityBuilding } from '@/lib/api/types';

interface MemoryTreeGroveProps {
  themeMode?: 'dark' | 'light';
  buildings: CityBuilding[];
  userId: string | null;
  treeIsPublic: boolean;
  walkingTree: boolean;
  reducedMotion: boolean;
  onStopWalk: () => void;
  onSelectMemory: (memoryId: string) => void;
}

const MAX_LEAVES = 600;

function categoryLeafColor(category: string | undefined, ageYears: number): string {
  // Older memories shift warmly toward gold; newer memories stay fresh sage/amber
  if (ageYears >= 15) return '#D6B574';
  switch (category) {
    case 'childhood':
      return '#F4C86A';
    case 'love':
    case 'friendship':
      return '#E89D8B';
    case 'loss':
      return '#849BAA';
    case 'achievement':
      return '#BEB3DB';
    default:
      return '#6D9B89';
  }
}

export const MemoryTreeGrove: React.FC<MemoryTreeGroveProps> = ({
  themeMode = 'dark',
  buildings,
  userId,
  treeIsPublic,
  walkingTree,
  reducedMotion,
  onStopWalk,
  onSelectMemory,
}) => {
  const groveFp = DISTRICT_FOOTPRINTS.grove;
  const leavesRef = useRef<THREE.InstancedMesh>(null);
  const fruitRef = useRef<THREE.Group>(null);
  const treeGroupRef = useRef<THREE.Group>(null);
  const [hoveredLeafIdx, setHoveredLeafIdx] = useState<number | null>(null);
  const [growProgress, setGrowProgress] = useState(() => (reducedMotion ? 1 : 0.2));

  // Filter tree memories respecting strict privacy & anonymity rules:
  // - If owner: show owner's own memories (or demo showcase from featured if user has none yet)
  // - If visitor viewing opted-in public tree: NEVER show private or anonymous memories
  const treeMemories = useMemo(() => {
    const owned = userId ? buildings.filter((b) => b.isOwner) : [];
    if (owned.length > 0) {
      return owned.slice(0, MAX_LEAVES);
    }
    if (treeIsPublic) {
      return buildings
        .filter((b) => b.privacy === 'public' && b.status === 'approved')
        .slice(0, 12);
    }
    // Gentle tranquil grove sapling with zero personal exposure when not signed in
    return [];
  }, [buildings, userId, treeIsPublic]);

  // Deterministic procedural branch + leaf transforms from userId seed
  const treeLayout = useMemo(() => {
    const seed = hashString(`grove-tree:${userId ?? 'sapling'}`);
    const rng = createSeededRng(seed);
    const currentYear = new Date().getFullYear();

    // Group into decade branches
    const chapterMap = new Map<string, CityBuilding[]>();
    for (const m of treeMemories) {
      const decade = `${Math.floor(m.eventYear / 10) * 10}s`;
      const list = chapterMap.get(decade) ?? [];
      list.push(m);
      chapterMap.set(decade, list);
    }

    const branches = Array.from(chapterMap.entries()).map(([label, items], idx, arr) => {
      const angle = (idx / Math.max(1, arr.length)) * Math.PI * 2 + rng() * 0.4;
      const height = 1.65 + (idx % 3) * 0.42;
      const reach = 1.15 + Math.min(0.85, items.length * 0.14);
      return {
        label,
        angle,
        height,
        reach,
        endX: Math.cos(angle) * reach,
        endY: height + 0.45,
        endZ: Math.sin(angle) * reach,
        items,
      };
    });

    const leaves: {
      memory: CityBuilding;
      pos: [number, number, number];
      color: string;
      scale: number;
    }[] = [];

    branches.forEach((br) => {
      br.items.forEach((mem, idx) => {
        const subAngle = br.angle + (idx - br.items.length / 2) * 0.45;
        const spread = 0.45 + (idx % 3) * 0.22;
        const lx = br.endX + Math.cos(subAngle) * spread;
        const ly = br.endY + (rng() - 0.3) * 0.55;
        const lz = br.endZ + Math.sin(subAngle) * spread;
        leaves.push({
          memory: mem,
          pos: [lx, ly, lz],
          color: categoryLeafColor(mem.category, currentYear - mem.eventYear),
          scale: 0.22 + (idx % 2) * 0.05,
        });
      });
    });

    const milestones = treeMemories.filter(
      (m) => m.isMilestone || (m.kind === 'unfinished' && m.constructionStage === 5)
    );

    return { branches, leaves, milestones };
  }, [treeMemories, userId]);

  useEffect(() => {
    setGrowProgress(reducedMotion ? 1 : 0.25);
  }, [treeMemories.length, reducedMotion]);

  // Apply instanced matrices & leaf colors
  useEffect(() => {
    if (!leavesRef.current) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    treeLayout.leaves.forEach((leaf, idx) => {
      const s = leaf.scale * growProgress;
      dummy.position.set(leaf.pos[0], leaf.pos[1], leaf.pos[2]);
      dummy.scale.set(s, s * 1.25, s);
      dummy.updateMatrix();
      leavesRef.current?.setMatrixAt(idx, dummy.matrix);

      color.set(hoveredLeafIdx === idx ? '#FFF2CE' : leaf.color);
      leavesRef.current?.setColorAt(idx, color);
    });

    leavesRef.current.instanceMatrix.needsUpdate = true;
    if (leavesRef.current.instanceColor) leavesRef.current.instanceColor.needsUpdate = true;
    leavesRef.current.computeBoundingSphere();
  }, [treeLayout.leaves, growProgress, hoveredLeafIdx]);

  useFrame((state, delta) => {
    if (growProgress < 1) {
      setGrowProgress((p) => (reducedMotion ? 1 : Math.min(1, p + delta * 0.7)));
    }
    if (walkingTree && treeGroupRef.current && !reducedMotion) {
      treeGroupRef.current.rotation.y += delta * 0.28;
    }
    if (fruitRef.current && !reducedMotion) {
      fruitRef.current.children.forEach((c, idx) => {
        c.scale.setScalar(1 + Math.sin(state.clock.elapsedTime * 1.8 + idx) * 0.12);
      });
    }
  });

  const hoveredLeaf = hoveredLeafIdx !== null ? treeLayout.leaves[hoveredLeafIdx] : null;

  return (
    <group position={[groveFp.centerX, 0, groveFp.centerZ]}>
      {/* Grove Shoreline Sanctuary Island — Smooth Terraced Masonry & Sakura Koi Pond */}
      <mesh position={[0, -0.06, 0]} receiveShadow>
        <cylinderGeometry args={[groveFp.radius + 0.55, groveFp.radius + 1.0, 0.34, 24]} />
        <meshStandardMaterial color={themeMode === 'light' ? '#798996' : '#455461'} roughness={0.88} />
      </mesh>
      <mesh position={[0, 0.16, 0]} receiveShadow>
        <cylinderGeometry args={[groveFp.radius, groveFp.radius + 0.25, 0.24, 24]} />
        <meshStandardMaterial color={themeMode === 'light' ? '#A6B5C1' : '#677785'} roughness={0.84} />
      </mesh>
      <mesh position={[0, 0.285, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <ringGeometry args={[groveFp.radius - 0.16, groveFp.radius - 0.03, 48]} />
        <meshBasicMaterial color="#9BBAA8" transparent opacity={0.45} depthWrite={false} />
      </mesh>
      {/* Glowing Turquoise Sanctuary Pond beside the Hero Tree */}
      <mesh position={[-2.1, 0.292, -1.2]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
        <circleGeometry args={[1.45, 32]} />
        <meshStandardMaterial
          color="#3A9BB8"
          emissive="#1C6D88"
          emissiveIntensity={themeMode === 'light' ? 0.25 : 0.85}
          roughness={0.18}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>

      <group ref={treeGroupRef} position={[0, 0.28, 0]}>
        {/* Sculpted flared banyan / cherry trunk & forked main boughs */}
        <mesh position={[0, 0.65, 0]} castShadow>
          <cylinderGeometry args={[0.22, 0.52, 1.38, 22]} />
          <meshStandardMaterial color="#594031" roughness={0.9} />
        </mesh>
        <mesh position={[-0.36, 1.48, 0.22]} rotation={[0.25, 0, 0.42]} castShadow>
          <cylinderGeometry args={[0.1, 0.17, 0.95, 16]} />
          <meshStandardMaterial color="#594031" roughness={0.9} />
        </mesh>
        <mesh position={[0.38, 1.48, -0.18]} rotation={[-0.22, 0, -0.42]} castShadow>
          <cylinderGeometry args={[0.1, 0.17, 0.95, 16]} />
          <meshStandardMaterial color="#594031" roughness={0.9} />
        </mesh>
        <mesh position={[0.04, 1.54, 0.08]} rotation={[0.14, 0, -0.1]} castShadow>
          <cylinderGeometry args={[0.12, 0.19, 1.02, 16]} />
          <meshStandardMaterial color="#594031" roughness={0.9} />
        </mesh>

        {/* Lush multi-cluster organic Cherry-Blossom Canopy */}
        {[
          [0, 2.52, 0, 0.98, '#EA9CB6', '#A85272', 0.26],
          [-0.82, 2.2, 0.44, 0.72, '#F2ADC4', '#A85272', 0.22],
          [0.82, 2.18, -0.34, 0.7, '#DF89A6', '#9C4B68', 0.2],
          [0.36, 2.38, 0.64, 0.64, '#EEA2BC', '#A85272', 0.22],
          [-0.44, 2.36, -0.58, 0.62, '#E591AE', '#9C4B68', 0.2],
          [0.08, 2.98, -0.12, 0.68, '#F6B8CD', '#A85272', 0.25],
          [-0.58, 2.74, 0.14, 0.56, '#F4B0C6', '#A85272', 0.22],
          [0.62, 2.68, 0.22, 0.54, '#E897B2', '#9C4B68', 0.22],
        ].map(([cx, cy, cz, r, col, em, ei], idx) => (
          <mesh
            key={idx}
            position={[Number(cx), Number(cy), Number(cz)]}
            scale={[growProgress, growProgress, growProgress]}
          >
            <sphereGeometry args={[Number(r), 22, 16]} />
            <meshStandardMaterial
              color={String(col)}
              emissive={String(em)}
              emissiveIntensity={Number(ei)}
              roughness={0.8}
            />
          </mesh>
        ))}

        {/* Procedural Chapter Branches */}
        {treeLayout.branches.map((br) => (
          <group key={br.label}>
            <mesh
              position={[br.endX * 0.45, br.height - 0.1, br.endZ * 0.45]}
              rotation={[br.endZ * 0.38, 0, -br.endX * 0.38]}
            >
              <cylinderGeometry args={[0.06, 0.11, br.reach * 0.95, 10]} />
              <meshStandardMaterial color="#584334" />
            </mesh>
            <mesh position={[br.endX, br.endY, br.endZ]} scale={growProgress}>
              <sphereGeometry args={[0.58, 14, 10]} />
              <meshStandardMaterial color="#E69AB3" emissive="#8B455F" emissiveIntensity={0.18} roughness={0.85} />
            </mesh>
          </group>
        ))}

        {/* Instanced Memory Leaves (<= 600) */}
        {treeLayout.leaves.length > 0 && (
          <instancedMesh
            ref={leavesRef}
            args={[undefined, undefined, treeLayout.leaves.length]}
            onPointerMove={(e: ThreeEvent<PointerEvent>) => {
              e.stopPropagation();
              if (e.instanceId === undefined) return;
              document.body.style.cursor = 'pointer';
              setHoveredLeafIdx(e.instanceId);
            }}
            onPointerOut={(e) => {
              e.stopPropagation();
              document.body.style.cursor = 'auto';
              setHoveredLeafIdx(null);
            }}
            onClick={(e: ThreeEvent<MouseEvent>) => {
              e.stopPropagation();
              if (e.delta > 6 || e.instanceId === undefined) return;
              const target = treeLayout.leaves[e.instanceId];
              if (target) onSelectMemory(target.memory.memoryId);
            }}
          >
            <dodecahedronGeometry args={[1, 0]} />
            <meshStandardMaterial roughness={0.78} />
          </instancedMesh>
        )}

        {/* Glowing Fruit for Milestones & Completed Unfinished Buildings */}
        <group ref={fruitRef}>
          {treeLayout.milestones.map((m, idx) => {
            const angle = (idx / Math.max(1, treeLayout.milestones.length)) * Math.PI * 2 + 0.5;
            return (
              <mesh
                key={m.id}
                position={[Math.cos(angle) * 1.15, 2.35 + (idx % 2) * 0.35, Math.sin(angle) * 1.15]}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectMemory(m.memoryId);
                }}
              >
                <sphereGeometry args={[0.16, 10, 10]} />
                <meshStandardMaterial
                  color="#FFF2CE"
                  emissive="#F4C86A"
                  emissiveIntensity={themeMode === 'light' ? 0.6 : 2.0}
                />
              </mesh>
            );
          })}
        </group>

        <pointLight
          position={[0, 2.8, 0]}
          color="#D6B574"
          intensity={themeMode === 'light' ? 0.7 : 2.1}
          distance={9}
        />

        {hoveredLeaf && (
          <Html
            position={[hoveredLeaf.pos[0], hoveredLeaf.pos[1] + 0.65, hoveredLeaf.pos[2]]}
            center
            style={{ pointerEvents: 'none' }}
          >
            <div className="diary-panel rounded-lg px-3 py-1.5 whitespace-nowrap">
              <p className="font-ui-label text-[10px] text-gold">
                {hoveredLeaf.memory.eventYear}
              </p>
              <p className="font-serif-editorial text-sm text-cream">
                {hoveredLeaf.memory.title}
              </p>
            </div>
          </Html>
        )}

        {walkingTree && (
          <Html position={[0, 4.1, 0]} center style={{ pointerEvents: 'auto' }}>
            <button
              type="button"
              onClick={onStopWalk}
              className="diary-panel rounded-full px-4 py-1.5 font-ui-label text-xs text-gold hover:bg-gold/15"
            >
              Pause walk through my tree
            </button>
          </Html>
        )}
      </group>
    </group>
  );
};
