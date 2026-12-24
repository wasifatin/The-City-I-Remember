import { usePerformanceProfile } from '@/lib/performanceProfile';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { CityHtml as Html } from '@/components/city/CityHtml';
import * as THREE from 'three';
import { DISTRICT_FOOTPRINTS } from '@/config/cityDistricts';
import { acquireSharedCityTextureSet } from '@/components/city/cityTextures';
import { usePbrMaterial } from '@/components/city/pbrMaterials';
import { TexturedPlotIslandMesh } from '@/components/city/TexturedPlotAndBridge';
import { resolveSceneItemTransform, type SceneItemTransform } from '@/config/worldElementsRegistry';
import { hashString, createSeededRng } from '@/lib/cityLayout';
import type { CityBuilding } from '@/lib/api/types';

interface MemoryTreeGroveProps {
  themeMode?: 'dark' | 'light';
  buildings: CityBuilding[];
  userId: string | null;
  treeIsPublic: boolean;
  walkingTree: boolean;
  reducedMotion: boolean;
  sceneTransforms?: Record<string, SceneItemTransform>;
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
  sceneTransforms,
  onStopWalk,
  onSelectMemory,
}) => {
  const decorativeLights = usePerformanceProfile().spec.maxPointLights > 3;
  const isLight = themeMode === 'light';
  const groveFp = DISTRICT_FOOTPRINTS.grove;
  const texLease = useMemo(() => acquireSharedCityTextureSet(), []);
  const textures = texLease.textures;
  useEffect(() => () => texLease.release(), [texLease]);

  const pbrMasonryMat = usePbrMaterial('tex-brick', {
    color: isLight ? '#8E9CA8' : '#657380',
    roughness: 0.88,
    repeat: [6, 1],
    macroNoise: true,
    macroStrength: 0.08,
  });
  const pbrCobbleMat = usePbrMaterial('tex-cobblestone', {
    color: isLight ? '#C8D1D9' : '#95A4B2',
    roughness: 0.84,
    metalness: 0.04,
    worldSpaceUv: true,
    worldUvScale: 0.34,
    macroNoise: true,
    macroStrength: 0.09,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const pbrGrassMat = usePbrMaterial('tex-grass', {
    color: isLight ? '#C9DFBE' : '#8BA886',
    roughness: 0.96,
    skipRoughnessMap: true,
    normalScale: 0.28,
    envMapIntensity: 0.22,
    worldSpaceUv: true,
    worldUvScale: 0.42,
    macroNoise: true,
    macroStrength: 0.08,
  });
  const pbrBarkMat = usePbrMaterial('tex-wood', {
    color: '#6D4E3B',
    roughness: 0.9,
    repeat: [2, 2],
  });

  const leavesRef = useRef<THREE.InstancedMesh>(null);
  const foliageRefs = useRef<Array<THREE.Mesh | null>>([]);
  const branchCrownRefs = useRef<Array<THREE.Mesh | null>>([]);
  const fruitRef = useRef<THREE.Group>(null);
  const treeGroupRef = useRef<THREE.Group>(null);
  const [hoveredLeafIdx, setHoveredLeafIdx] = useState<number | null>(null);
  const growProgressRef = useRef(reducedMotion ? 1 : 0.25);
  const leafDummy = useMemo(() => new THREE.Object3D(), []);
  const leafColorScratch = useMemo(() => new THREE.Color(), []);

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
    growProgressRef.current = reducedMotion ? 1 : 0.25;
  }, [treeMemories.length, reducedMotion]);

  const applyLeafTransforms = (progress: number) => {
    foliageRefs.current.forEach((m) => m?.scale.setScalar(progress));
    branchCrownRefs.current.forEach((m) => m?.scale.setScalar(progress));
    const mesh = leavesRef.current;
    if (!mesh) return;
    treeLayout.leaves.forEach((leaf, idx) => {
      const s = leaf.scale * progress;
      leafDummy.position.set(leaf.pos[0], leaf.pos[1], leaf.pos[2]);
      leafDummy.scale.set(s, s * 1.25, s);
      leafDummy.updateMatrix();
      mesh.setMatrixAt(idx, leafDummy.matrix);

      leafColorScratch.set(hoveredLeafIdx === idx ? '#FFF2CE' : leaf.color);
      mesh.setColorAt(idx, leafColorScratch);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  };

  // Apply instanced matrices & leaf colors cleanly without React state churn
  useEffect(() => {
    applyLeafTransforms(growProgressRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [treeLayout.leaves, hoveredLeafIdx]);

  useFrame((state, delta) => {
    if (growProgressRef.current < 1) {
      growProgressRef.current = reducedMotion ? 1 : Math.min(1, growProgressRef.current + delta * 0.7);
      applyLeafTransforms(growProgressRef.current);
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

  const grovePlot = useMemo(
    () => ({
      id: 'grove',
      name: 'The Grove',
      centerX: groveFp.centerX,
      centerZ: groveFp.centerZ,
      radius: groveFp.radius,
      accentColor: '#9BBAA8',
      lightColor: '#D6B574',
      subtitle: 'Sanctuary grove of living memory trees',
      createdAt: '2026-01-01T00:00:00.000Z',
    }),
    [groveFp.centerX, groveFp.centerZ, groveFp.radius]
  );

  const groveMaterials = useMemo(
    () => ({
      masonryMat: pbrMasonryMat,
      cobbleMat: pbrCobbleMat,
      grassMat: pbrGrassMat,
      masonryFallbackMap: textures?.masonryMap ?? null,
      cobbleFallbackMap: textures?.cobbleMap ?? null,
    }),
    [pbrMasonryMat, pbrCobbleMat, pbrGrassMat, textures]
  );

  const treeTf = resolveSceneItemTransform(
    sceneTransforms,
    'grove-tree',
    groveFp.centerX,
    groveFp.centerZ,
    0,
    1
  );

  return (
    <TexturedPlotIslandMesh
      plot={grovePlot}
      isLight={isLight}
      showDefaultGreenery
      greeneryDensity="grove"
      materials={groveMaterials}
    >
      {/* Stone-rimmed Tranquil Koi Reflection Pond */}
      <group position={[-2.2, 0.305, -2.1]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
          <circleGeometry args={[1.08, 32]} />
          <meshStandardMaterial
            color="#368FA9"
            emissive="#195F78"
            emissiveIntensity={isLight ? 0.22 : 0.78}
            roughness={0.18}
            polygonOffset
            polygonOffsetFactor={-2}
            polygonOffsetUnits={-2}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} material={pbrMasonryMat ?? undefined}>
          <torusGeometry args={[1.08, 0.08, 8, 32]} />
          {!pbrMasonryMat && <meshStandardMaterial color="#8795A2" roughness={0.85} />}
        </mesh>
      </group>

      <group
        ref={treeGroupRef}
        position={[treeTf.x - groveFp.centerX, 0.295, treeTf.z - groveFp.centerZ]}
        rotation={[0, treeTf.rotation, 0]}
        scale={treeTf.scale}
      >
        {/* Sculpted textured gnarled trunk & forked main boughs */}
        <mesh position={[0, 0.62, 0]} castShadow material={pbrBarkMat ?? undefined}>
          <cylinderGeometry args={[0.19, 0.44, 1.32, 16]} />
          {!pbrBarkMat && <meshStandardMaterial color="#594031" roughness={0.9} />}
        </mesh>
        <mesh position={[-0.32, 1.4, 0.2]} rotation={[0.25, 0, 0.42]} castShadow material={pbrBarkMat ?? undefined}>
          <cylinderGeometry args={[0.085, 0.15, 0.88, 12]} />
          {!pbrBarkMat && <meshStandardMaterial color="#594031" roughness={0.9} />}
        </mesh>
        <mesh position={[0.34, 1.4, -0.16]} rotation={[-0.22, 0, -0.42]} castShadow material={pbrBarkMat ?? undefined}>
          <cylinderGeometry args={[0.085, 0.15, 0.88, 12]} />
          {!pbrBarkMat && <meshStandardMaterial color="#594031" roughness={0.9} />}
        </mesh>
        <mesh position={[0.04, 1.46, 0.06]} rotation={[0.14, 0, -0.1]} castShadow material={pbrBarkMat ?? undefined}>
          <cylinderGeometry args={[0.1, 0.17, 0.96, 12]} />
          {!pbrBarkMat && <meshStandardMaterial color="#594031" roughness={0.9} />}
        </mesh>

        {/* Botanical faceted foliage clusters blending naturally with Grove oak & autumn trees */}
        {[
          [0, 2.38, 0, 0.78, '#6B9962', '#324E2E', 0.16],
          [-0.68, 2.08, 0.36, 0.58, '#81AB6D', '#3D5C36', 0.14],
          [0.68, 2.06, -0.3, 0.56, '#D48A5A', '#733D22', 0.16],
          [0.32, 2.24, 0.54, 0.52, '#78A367', '#395532', 0.14],
          [-0.38, 2.22, -0.48, 0.5, '#C97B4F', '#6B361D', 0.14],
          [0.06, 2.78, -0.08, 0.54, '#88B472', '#42643A', 0.16],
        ].map(([cx, cy, cz, r, col, em, ei], idx) => (
          <mesh
            key={idx}
            ref={(el) => {
              foliageRefs.current[idx] = el;
            }}
            position={[Number(cx), Number(cy), Number(cz)]}
            rotation={[idx * 0.4, idx * 0.7, idx * 0.2]}
            scale={reducedMotion ? 1 : 0.25}
            castShadow
          >
            <dodecahedronGeometry args={[Number(r), 1]} />
            <meshStandardMaterial
              color={String(col)}
              emissive={String(em)}
              emissiveIntensity={Number(ei)}
              roughness={0.86}
            />
          </mesh>
        ))}

        {/* Procedural Chapter Branches */}
        {treeLayout.branches.map((br, idx) => (
          <group key={br.label}>
            <mesh
              position={[br.endX * 0.45, br.height - 0.1, br.endZ * 0.45]}
              rotation={[br.endZ * 0.38, 0, -br.endX * 0.38]}
            >
              <cylinderGeometry args={[0.06, 0.11, br.reach * 0.95, 10]} />
              <meshStandardMaterial color="#584334" />
            </mesh>
            <mesh
              ref={(el) => {
                branchCrownRefs.current[idx] = el;
              }}
              position={[br.endX, br.endY, br.endZ]}
              scale={reducedMotion ? 1 : 0.25}
            >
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

        <pointLight visible={decorativeLights}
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
    </TexturedPlotIslandMesh>
  );
};
