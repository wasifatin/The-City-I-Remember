import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import {
  computeBridgeDeckY,
  type CustomPlot,
  type PlacedWorldElement,
  type PlotBridgeSpec,
} from '@/config/expansionPlots';
import { createCityTextureSet } from '@/components/city/cityTextures';
import { usePbrMaterial } from '@/components/city/pbrMaterials';
import { createVariantBuildingBlueprints } from '@/components/city/buildingBlueprints';
import { LivingWaterfallFountain } from '@/components/city/LivingWorldProps';
import { playAnimalSound } from '@/lib/animalSounds';
import type { CityBuilding } from '@/lib/api/types';

interface PersonalWorldLayerProps {
  themeMode: 'dark' | 'light';
  reducedMotion: boolean;
  starterPlot: CustomPlot;
  customPlots: CustomPlot[];
  customBridges: PlotBridgeSpec[];
  worldElements: PlacedWorldElement[];
  buildings: CityBuilding[];
  elementLights: Record<string, boolean>;
  lightSwitchMode: boolean;
  customizeMode: boolean;
  selectedWorldItem: { kind: 'element' | 'plot' | 'building'; id: string } | null;
  onSelectWorldItem: (item: { kind: 'element' | 'plot' | 'building'; id: string } | null) => void;
  onDraggingChange: (dragging: boolean) => void;
  onMoveItem: (kind: 'element' | 'plot' | 'building', id: string, x: number, z: number) => void;
  onToggleLight: (elementId: string) => void;
  onFlyToPlot: (plotId: string) => void;
}

const PlotIslandMesh: React.FC<{
  plot: CustomPlot;
  isLight: boolean;
  isStarter?: boolean;
  isSelected: boolean;
  customizeMode: boolean;
  cobbleMap: THREE.Texture | null;
  masonryMap: THREE.Texture | null;
  pbrCobbleMat?: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial | null;
  pbrMasonryMat?: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial | null;
  onPointerDownPlot: (e: { stopPropagation: () => void }) => void;
  onClickPlot: () => void;
}> = ({
  plot,
  isLight,
  isStarter,
  isSelected,
  customizeMode,
  cobbleMap,
  masonryMap,
  pbrCobbleMat,
  pbrMasonryMat,
  onPointerDownPlot,
  onClickPlot,
}) => {
  return (
    <group
      position={[plot.centerX, 0, plot.centerZ]}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = customizeMode ? 'grab' : 'pointer';
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'auto';
      }}
      onPointerDown={(e) => {
        onPointerDownPlot(e);
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta > 6) return;
        onClickPlot();
      }}
    >
      <mesh position={[0, -0.06, 0]} receiveShadow material={pbrMasonryMat ?? undefined}>
        <cylinderGeometry args={[plot.radius + 0.55, plot.radius + 0.98, 0.34, 32]} />
        {!pbrMasonryMat && (
          <meshStandardMaterial
            map={masonryMap}
            color={isLight ? '#7E8D9B' : '#5B6975'}
            roughness={0.88}
          />
        )}
      </mesh>
      <mesh position={[0, 0.14, 0]} receiveShadow material={pbrCobbleMat ?? undefined}>
        <cylinderGeometry args={[plot.radius, plot.radius + 0.25, 0.22, 32]} />
        {!pbrCobbleMat && (
          <meshStandardMaterial
            map={cobbleMap}
            color={isLight ? '#CED7DF' : '#8A99A6'}
            roughness={0.84}
            metalness={0.04}
          />
        )}
      </mesh>
      <mesh position={[0, 0.295, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <ringGeometry args={[plot.radius - 0.18, plot.radius - 0.02, 56]} />
        <meshBasicMaterial
          color={isSelected ? '#FFFFFF' : plot.accentColor}
          transparent
          opacity={isSelected ? 0.9 : customizeMode ? 0.8 : 0.62}
          depthWrite={false}
        />
      </mesh>
      {isSelected && (
        <mesh position={[0, 0.305, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
          <ringGeometry args={[plot.radius + 0.15, plot.radius + 0.34, 56]} />
          <meshBasicMaterial color="#F4C86A" transparent opacity={0.75} depthWrite={false} />
        </mesh>
      )}
      <pointLight
        position={[0, 3.4, 0]}
        color={plot.lightColor}
        intensity={isLight ? 1.15 : isStarter ? 2.6 : 2.3}
        distance={plot.radius * 2.2}
        decay={2}
      />
      {(isSelected || customizeMode) && (
        <Html position={[0, 0.9, 0]} center style={{ pointerEvents: 'none' }}>
          <div className="diary-card rounded-full px-3 py-0.5 whitespace-nowrap">
            <span className="font-ui-label text-[10px] tracking-wider uppercase text-gold">
              {plot.name}
            </span>
          </div>
        </Html>
      )}
    </group>
  );
};

const WorldElementMesh: React.FC<{
  el: PlacedWorldElement;
  isLight: boolean;
  reducedMotion: boolean;
  isLit: boolean;
  isSelected: boolean;
  customizeMode: boolean;
  culturalBlueprints: ReturnType<typeof createVariantBuildingBlueprints>;
  onSelectOrToggle: () => void;
  onPointerDownItem: (e: { stopPropagation: () => void }) => void;
}> = ({
  el,
  isLight,
  reducedMotion,
  isLit,
  isSelected,
  customizeMode,
  culturalBlueprints,
  onSelectOrToggle,
  onPointerDownItem,
}) => {
  const renderVisual = () => {
    switch (el.kind) {
      case 'tree-spruce':
        return (
          <group>
            <mesh position={[0, 0.32, 0]} castShadow>
              <cylinderGeometry args={[0.09, 0.13, 0.64, 10]} />
              <meshStandardMaterial color="#6A4A35" roughness={0.9} />
            </mesh>
            {[0.65, 1.05, 1.42].map((y, idx) => (
              <mesh key={idx} position={[0, y, 0]} castShadow>
                <coneGeometry args={[0.62 - idx * 0.15, 0.72 - idx * 0.1, 10]} />
                <meshStandardMaterial color={idx % 2 === 0 ? '#3E6E52' : '#4C7E60'} roughness={0.85} />
              </mesh>
            ))}
          </group>
        );
      case 'tree-oak':
      case 'tree-maple':
      case 'tree-blossom': {
        const crown =
          el.kind === 'tree-oak'
            ? '#D99D44'
            : el.kind === 'tree-maple'
              ? '#C95D42'
              : '#F4A6BE';
        const subCrown =
          el.kind === 'tree-oak'
            ? '#E8B862'
            : el.kind === 'tree-maple'
              ? '#E07754'
              : '#FAD0DF';
        return (
          <group>
            <mesh position={[0, 0.42, 0]} castShadow>
              <cylinderGeometry args={[0.1, 0.15, 0.84, 10]} />
              <meshStandardMaterial color="#6A4D38" roughness={0.9} />
            </mesh>
            <mesh position={[0, 1.08, 0]} castShadow>
              <dodecahedronGeometry args={[0.56, 1]} />
              <meshStandardMaterial color={crown} roughness={0.82} />
            </mesh>
            <mesh position={[0.25, 1.24, 0.18]} castShadow>
              <dodecahedronGeometry args={[0.36, 1]} />
              <meshStandardMaterial color={subCrown} roughness={0.82} />
            </mesh>
          </group>
        );
      }
      case 'palm':
        return (
          <group>
            <mesh position={[0, 0.48, 0]} rotation={[0.08, 0, -0.14]} castShadow>
              <cylinderGeometry args={[0.075, 0.12, 0.96, 10]} />
              <meshStandardMaterial color="#755840" roughness={0.9} />
            </mesh>
            <mesh position={[0.08, 1.12, -0.05]} rotation={[0.12, 0, -0.18]} castShadow>
              <cylinderGeometry args={[0.05, 0.075, 0.56, 10]} />
              <meshStandardMaterial color="#7E6146" roughness={0.9} />
            </mesh>
            {[0, 1, 2, 3, 4, 5].map((fi) => (
              <group key={fi} position={[0.14, 1.38, -0.08]} rotation={[0, (fi / 6) * Math.PI * 2, 0]}>
                <mesh position={[0.36, 0.02, 0]} rotation={[0, 0, -0.3]} castShadow>
                  <capsuleGeometry args={[0.08, 0.54, 4, 8]} />
                  <meshStandardMaterial color="#44825A" roughness={0.82} />
                </mesh>
              </group>
            ))}
          </group>
        );
      case 'lantern':
        return (
          <group>
            <mesh position={[0, 0.62, 0]} castShadow>
              <cylinderGeometry args={[0.045, 0.075, 1.24, 10]} />
              <meshStandardMaterial color="#2C353D" metalness={0.5} roughness={0.4} />
            </mesh>
            <mesh position={[0, 1.3, 0]}>
              <sphereGeometry args={[0.16, 12, 12]} />
              <meshStandardMaterial
                color={isLit ? '#FFF0C2' : '#53606B'}
                emissive={isLit ? '#F4C86A' : '#000000'}
                emissiveIntensity={isLit ? 2.2 : 0}
              />
            </mesh>
          </group>
        );
      case 'fountain':
        return (
          <LivingWaterfallFountain
            position={[0, 0, 0]}
            scale={0.95}
            reducedMotion={reducedMotion}
            isLight={isLight}
            memoryId={el.id}
            onSelectMemory={() => onSelectOrToggle()}
          />
        );
      case 'boat':
        return (
          <group position={[0, -0.15, 0]}>
            <mesh scale={[0.56, 0.36, 1.42]} castShadow>
              <sphereGeometry args={[0.56, 14, 10]} />
              <meshStandardMaterial color="#694B35" roughness={0.8} />
            </mesh>
            <mesh position={[0, 0.22, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.25, 0.25, 0.56, 12, 1, false, -Math.PI * 0.42, Math.PI * 0.84]} />
              <meshStandardMaterial color="#B89B74" roughness={0.86} />
            </mesh>
            <mesh position={[0, 0.26, -0.58]}>
              <sphereGeometry args={[0.085, 10, 10]} />
              <meshStandardMaterial color="#FFF0C8" emissive="#F2B863" emissiveIntensity={1.9} />
            </mesh>
          </group>
        );
      case 'mosque':
      case 'shaheed_monument':
      case 'bazaar':
      case 'college': {
        const bp = culturalBlueprints[el.kind];
        return (
          <group scale={0.78}>
            <mesh geometry={bp.walls} castShadow receiveShadow>
              <meshStandardMaterial color={bp.wallColor} roughness={0.78} />
            </mesh>
            <mesh geometry={bp.roof} castShadow>
              <meshStandardMaterial color={bp.roofColor} roughness={0.62} />
            </mesh>
            {bp.accent && (
              <mesh geometry={bp.accent} castShadow>
                <meshStandardMaterial color={bp.accentColor ?? '#4E7D54'} roughness={0.82} />
              </mesh>
            )}
            <mesh geometry={bp.windows}>
              <meshStandardMaterial
                color="#FFE7A6"
                emissive="#D6B574"
                emissiveIntensity={isLit ? 1.5 : 0.2}
              />
            </mesh>
          </group>
        );
      }
      case 'plaza-store': {
        const bp = culturalBlueprints.cafe;
        return (
          <group scale={0.8}>
            <mesh geometry={bp.walls} castShadow receiveShadow>
              <meshStandardMaterial color="#D9C5A8" roughness={0.78} />
            </mesh>
            <mesh geometry={bp.roof} castShadow>
              <meshStandardMaterial color="#B65B4A" roughness={0.62} />
            </mesh>
            <mesh geometry={bp.windows}>
              <meshStandardMaterial
                color="#FFE7A6"
                emissive="#F4C86A"
                emissiveIntensity={isLit ? 1.7 : 0.2}
              />
            </mesh>
          </group>
        );
      }
      case 'torii':
        return (
          <group>
            <mesh position={[-0.7, 0.68, 0]} castShadow>
              <cylinderGeometry args={[0.075, 0.09, 1.36, 10]} />
              <meshStandardMaterial color="#A83C34" roughness={0.6} />
            </mesh>
            <mesh position={[0.7, 0.68, 0]} castShadow>
              <cylinderGeometry args={[0.075, 0.09, 1.36, 10]} />
              <meshStandardMaterial color="#A83C34" roughness={0.6} />
            </mesh>
            <mesh position={[0, 1.34, 0]} castShadow>
              <boxGeometry args={[1.95, 0.14, 0.22]} />
              <meshStandardMaterial color="#B8443A" roughness={0.55} />
            </mesh>
            <mesh position={[0, 1.08, 0]}>
              <boxGeometry args={[1.55, 0.08, 0.16]} />
              <meshStandardMaterial color="#252D35" />
            </mesh>
          </group>
        );
      case 'playground':
        return (
          <group>
            <mesh position={[-0.52, 0.55, 0]} castShadow>
              <cylinderGeometry args={[0.04, 0.05, 1.1, 10]} />
              <meshStandardMaterial color="#7E5447" />
            </mesh>
            <mesh position={[0.52, 0.55, 0]} castShadow>
              <cylinderGeometry args={[0.04, 0.05, 1.1, 10]} />
              <meshStandardMaterial color="#7E5447" />
            </mesh>
            <mesh position={[0, 1.08, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.04, 0.04, 1.16, 10]} />
              <meshStandardMaterial color="#F4C86A" />
            </mesh>
            <mesh position={[-0.2, 0.42, 0]}>
              <boxGeometry args={[0.24, 0.04, 0.16]} />
              <meshStandardMaterial color="#D97252" />
            </mesh>
            <mesh position={[0.22, 0.46, 0]}>
              <boxGeometry args={[0.24, 0.04, 0.16]} />
              <meshStandardMaterial color="#5889B8" />
            </mesh>
          </group>
        );
      case 'clock-tower':
        return (
          <group>
            <mesh position={[0, 0.85, 0]} castShadow>
              <cylinderGeometry args={[0.24, 0.42, 1.7, 6]} />
              <meshStandardMaterial color="#B9B0A0" />
            </mesh>
            <mesh position={[0, 1.82, 0]}>
              <sphereGeometry args={[0.19, 12, 12]} />
              <meshStandardMaterial color="#D6B574" emissive="#D6B574" emissiveIntensity={1.6} />
            </mesh>
          </group>
        );
      case 'observatory-spire':
        return (
          <group>
            <mesh position={[0, 0.35, 0]} castShadow>
              <cylinderGeometry args={[0.65, 0.8, 0.7, 8]} />
              <meshStandardMaterial color="#7E8D9B" roughness={0.85} />
            </mesh>
            <mesh position={[0, 0.92, 0]}>
              <cylinderGeometry args={[0.24, 0.34, 0.55, 8]} />
              <meshStandardMaterial color="#DCD4C6" />
            </mesh>
            <mesh position={[0, 1.38, 0]}>
              <octahedronGeometry args={[0.24, 0]} />
              <meshStandardMaterial color="#C8BBE4" emissive="#A99CC7" emissiveIntensity={1.7} />
            </mesh>
          </group>
        );
      case 'cat':
      case 'dog':
      case 'pigeon':
      case 'cow':
      case 'goat': {
        const coat =
          el.kind === 'cat'
            ? '#D28A49'
            : el.kind === 'dog'
              ? '#B58A55'
              : el.kind === 'pigeon'
                ? '#9AA0A8'
                : el.kind === 'cow'
                  ? '#ECE8DD'
                  : '#D5C8AC';
        const isBird = el.kind === 'pigeon';
        const sizeScale = el.kind === 'cow' ? 1.25 : el.kind === 'pigeon' ? 0.65 : 0.92;
        return (
          <group scale={sizeScale}>
            <mesh position={[0, isBird ? 0.2 : 0.26, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <capsuleGeometry args={[isBird ? 0.11 : 0.14, isBird ? 0.14 : 0.24, 6, 10]} />
              <meshStandardMaterial color={coat} roughness={0.8} />
            </mesh>
            <mesh position={[0, isBird ? 0.3 : 0.42, 0.19]} castShadow>
              <sphereGeometry args={[isBird ? 0.08 : 0.11, 10, 10]} />
              <meshStandardMaterial color={coat} roughness={0.78} />
            </mesh>
            {el.kind === 'cow' && (
              <mesh position={[0.04, 0.28, -0.02]}>
                <sphereGeometry args={[0.1, 8, 8]} />
                <meshStandardMaterial color="#3A281D" />
              </mesh>
            )}
          </group>
        );
      }
      default:
        return null;
    }
  };

  return (
    <group
      position={[el.x, 0.29, el.z]}
      rotation={[0, el.rotation, 0]}
      scale={el.scale}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = customizeMode ? 'grab' : 'pointer';
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'auto';
      }}
      onPointerDown={(e) => {
        onPointerDownItem(e);
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta > 6) return;
        onSelectOrToggle();
      }}
    >
      {renderVisual()}
      {isSelected && (
        <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={8}>
          <ringGeometry args={[0.72, 0.92, 28]} />
          <meshBasicMaterial color="#F4C86A" transparent opacity={0.9} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};

export const PersonalWorldLayer: React.FC<PersonalWorldLayerProps> = ({
  themeMode,
  reducedMotion,
  starterPlot,
  customPlots,
  customBridges,
  worldElements,
  buildings,
  elementLights,
  lightSwitchMode,
  customizeMode,
  selectedWorldItem,
  onSelectWorldItem,
  onDraggingChange,
  onMoveItem,
  onToggleLight,
  onFlyToPlot,
}) => {
  const textures = useMemo(() => createCityTextureSet(), []);
  const culturalBlueprints = useMemo(() => createVariantBuildingBlueprints(), []);
  const isLight = themeMode === 'light';
  const pbrMasonryMat = usePbrMaterial('tex-brick', {
    color: isLight ? '#7E8D9B' : '#5B6975',
    roughness: 0.88,
    repeat: [6, 1],
    macroNoise: true,
    macroStrength: 0.08,
  });
  const pbrCobbleMat = usePbrMaterial('tex-cobblestone', {
    color: isLight ? '#CED7DF' : '#8A99A6',
    roughness: 0.84,
    metalness: 0.04,
    worldSpaceUv: true,
    worldUvScale: 0.34,
    macroNoise: true,
    macroStrength: 0.09,
  });
  const pbrWoodBridgeMat = usePbrMaterial('tex-wood', {
    color: isLight ? '#9E7554' : '#6F523C',
    roughness: 0.84,
    repeat: [2, 2],
  });

  const [dragging, setDragging] = useState<{
    kind: 'element' | 'plot' | 'building';
    id: string;
  } | null>(null);
  const draggingRef = useRef(dragging);
  draggingRef.current = dragging;

  useEffect(() => {
    return () => {
      textures?.dispose();
    };
  }, [textures]);

  useEffect(() => {
    return () => {
      Object.values(culturalBlueprints).forEach((bp) => {
        bp.walls.dispose();
        bp.roof.dispose();
        bp.windows.dispose();
        bp.accent?.dispose();
      });
    };
  }, [culturalBlueprints]);

  useEffect(() => {
    const endDrag = () => {
      if (draggingRef.current) {
        setDragging(null);
        onDraggingChange(false);
        document.body.style.cursor = 'auto';
      }
    };
    window.addEventListener('pointerup', endDrag);
    return () => window.removeEventListener('pointerup', endDrag);
  }, [onDraggingChange]);

  const startDrag = (kind: 'element' | 'plot' | 'building', id: string) => {
    setDragging({ kind, id });
    onSelectWorldItem({ kind, id });
    onDraggingChange(true);
    document.body.style.cursor = 'grabbing';
  };

  const isBlankStarterOnly =
    customPlots.length === 0 &&
    customBridges.length === 0 &&
    worldElements.length === 0 &&
    buildings.length === 0;

  return (
    <group>
      {/* Pure blank starting single plot */}
      <PlotIslandMesh
        plot={starterPlot}
        isLight={isLight}
        isStarter
        isSelected={selectedWorldItem?.kind === 'plot' && selectedWorldItem.id === starterPlot.id}
        customizeMode={customizeMode}
        cobbleMap={textures?.cobbleMap ?? null}
        masonryMap={textures?.masonryMap ?? null}
        pbrCobbleMat={pbrCobbleMat}
        pbrMasonryMat={pbrMasonryMat}
        onPointerDownPlot={(e) => {
          if (!customizeMode) return;
          e.stopPropagation();
          startDrag('plot', starterPlot.id);
        }}
        onClickPlot={() => {
          if (customizeMode) {
            onSelectWorldItem({ kind: 'plot', id: starterPlot.id });
          } else {
            onFlyToPlot(starterPlot.id);
          }
        }}
      />

      {isBlankStarterOnly && !customizeMode && (
        <Html position={[starterPlot.centerX, 1.15, starterPlot.centerZ]} center style={{ pointerEvents: 'none' }}>
          <div className="diary-card rounded-full px-3.5 py-1 whitespace-nowrap">
            <span className="font-serif-editorial text-xs italic text-cream/85">
              Empty plot — add memories, elements, or new mindmap plots
            </span>
          </div>
        </Html>
      )}

      {/* User-Created Mindmap Plots */}
      {customPlots.map((cp) => (
        <PlotIslandMesh
          key={cp.id}
          plot={cp}
          isLight={isLight}
          isSelected={selectedWorldItem?.kind === 'plot' && selectedWorldItem.id === cp.id}
          customizeMode={customizeMode}
          cobbleMap={textures?.cobbleMap ?? null}
          masonryMap={textures?.masonryMap ?? null}
          pbrCobbleMat={pbrCobbleMat}
          pbrMasonryMat={pbrMasonryMat}
          onPointerDownPlot={(e) => {
            if (!customizeMode) return;
            e.stopPropagation();
            startDrag('plot', cp.id);
          }}
          onClickPlot={() => {
            if (customizeMode) {
              onSelectWorldItem({ kind: 'plot', id: cp.id });
            } else {
              onFlyToPlot(cp.id);
            }
          }}
        />
      ))}

      {/* User-Connected Bridges between Plots */}
      {customBridges.map((b) => {
        const dx = b.to[0] - b.from[0];
        const dz = b.to[1] - b.from[1];
        const len = Math.max(0.5, Math.hypot(dx, dz));
        const angle = Math.atan2(dx, dz);
        const mx = (b.from[0] + b.to[0]) / 2;
        const mz = (b.from[1] + b.to[1]) / 2;
        const segCount = Math.max(7, Math.min(14, Math.round(len * 1.4)));
        const isWood = b.style === 'lantern-wood';
        const deckColor = isWood
          ? isLight
            ? '#9E7554'
            : '#6F523C'
          : isLight
            ? '#CAD3DC'
            : '#98A6B4';
        const railColor = isWood
          ? isLight
            ? '#7B573D'
            : '#553B29'
          : isLight
            ? '#DCE3EA'
            : '#B2BCC6';

        return (
          <group
            key={b.id}
            onClick={(e) => {
              e.stopPropagation();
            }}
          >
            {Array.from({ length: segCount }).map((_, si) => {
              const f0 = si / segCount;
              const f1 = (si + 1) / segCount;
              const fMid = (f0 + f1) / 2;
              const px = b.from[0] + dx * fMid;
              const pz = b.from[1] + dz * fMid;
              const py = computeBridgeDeckY(b.from, b.to, fMid) - 0.06;
              const y0 = computeBridgeDeckY(b.from, b.to, f0);
              const y1 = computeBridgeDeckY(b.from, b.to, f1);
              const segLen = len / segCount + 0.14;
              const pitch = Math.atan2(y1 - y0, len / segCount);

              return (
                <group key={si} position={[px, py, pz]} rotation={[0, angle, 0]}>
                  <mesh
                    rotation={[-pitch, 0, 0]}
                    receiveShadow
                    castShadow
                    material={(isWood ? pbrWoodBridgeMat : pbrCobbleMat) ?? undefined}
                  >
                    <boxGeometry args={[1.65, 0.13, segLen]} />
                    {!(isWood ? pbrWoodBridgeMat : pbrCobbleMat) && (
                      <meshStandardMaterial
                        map={isWood ? null : textures?.cobbleMap ?? null}
                        color={deckColor}
                        roughness={isWood ? 0.86 : 0.78}
                      />
                    )}
                  </mesh>
                  <mesh position={[-0.76, 0.14, 0]} rotation={[-pitch, 0, 0]}>
                    <boxGeometry args={[0.13, 0.16, segLen]} />
                    <meshStandardMaterial color={railColor} roughness={0.8} />
                  </mesh>
                  <mesh position={[0.76, 0.14, 0]} rotation={[-pitch, 0, 0]}>
                    <boxGeometry args={[0.13, 0.16, segLen]} />
                    <meshStandardMaterial color={railColor} roughness={0.8} />
                  </mesh>
                </group>
              );
            })}

            {[b.from, b.to].map(([px, pz], endIdx) => (
              <group key={endIdx} position={[px, 0.25, pz]} rotation={[0, angle, 0]}>
                <mesh position={[-0.76, 0.16, 0]}>
                  <cylinderGeometry args={[0.075, 0.095, 0.34, 10]} />
                  <meshStandardMaterial color={railColor} roughness={0.75} />
                </mesh>
                <mesh position={[0.76, 0.16, 0]}>
                  <cylinderGeometry args={[0.075, 0.095, 0.34, 10]} />
                  <meshStandardMaterial color={railColor} roughness={0.75} />
                </mesh>
                <mesh position={[-0.76, 0.38, 0]}>
                  <sphereGeometry args={[0.095, 10, 10]} />
                  <meshStandardMaterial
                    color="#FFE6A8"
                    emissive="#D6B574"
                    emissiveIntensity={isLight ? 0.45 : 1.75}
                  />
                </mesh>
                <mesh position={[0.76, 0.38, 0]}>
                  <sphereGeometry args={[0.095, 10, 10]} />
                  <meshStandardMaterial
                    color="#FFE6A8"
                    emissive="#D6B574"
                    emissiveIntensity={isLight ? 0.45 : 1.75}
                  />
                </mesh>
              </group>
            ))}

            <mesh position={[mx, computeBridgeDeckY(b.from, b.to, 0.5) - 0.16, mz]}>
              <boxGeometry args={[1.45, 0.1, 0.35]} />
              <meshStandardMaterial color={isLight ? '#8A98A5' : '#4E5B68'} roughness={0.85} />
            </mesh>
          </group>
        );
      })}

      {/* User-Placed Customizable & Draggable World Elements */}
      {worldElements.map((el) => {
        const stored = elementLights[el.id];
        const isLit = stored !== undefined ? stored : !isLight;
        const isSelected =
          selectedWorldItem?.kind === 'element' && selectedWorldItem.id === el.id;

        return (
          <WorldElementMesh
            key={el.id}
            el={el}
            isLight={isLight}
            reducedMotion={reducedMotion}
            isLit={isLit}
            isSelected={isSelected}
            customizeMode={customizeMode}
            culturalBlueprints={culturalBlueprints}
            onPointerDownItem={(e) => {
              if (!customizeMode) return;
              e.stopPropagation();
              startDrag('element', el.id);
            }}
            onSelectOrToggle={() => {
              if (lightSwitchMode && !customizeMode) {
                onToggleLight(el.id);
                return;
              }
              if (
                el.kind === 'cat' ||
                el.kind === 'dog' ||
                el.kind === 'pigeon' ||
                el.kind === 'cow' ||
                el.kind === 'goat'
              ) {
                playAnimalSound(el.kind);
              } else if (el.kind === 'lantern' && !customizeMode) {
                onToggleLight(el.id);
              }
              onSelectWorldItem({ kind: 'element', id: el.id });
            }}
          />
        );
      })}

      {/* Draggable Handles for Memory Buildings when Customize / Drag mode is active */}
      {customizeMode &&
        buildings.map((b) => {
          const isSelected =
            selectedWorldItem?.kind === 'building' && selectedWorldItem.id === b.memoryId;
          return (
            <group key={`drag-bld-${b.id}`} position={[b.posX, 0.34, b.posZ]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={9}>
                <ringGeometry args={[1.05, 1.25, 24]} />
                <meshBasicMaterial
                  color={isSelected ? '#FFFFFF' : '#5ED6E8'}
                  transparent
                  opacity={isSelected ? 0.9 : 0.55}
                  depthWrite={false}
                />
              </mesh>
              <mesh
                position={[0, 0.65, 0]}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  document.body.style.cursor = 'grab';
                }}
                onPointerOut={(e) => {
                  e.stopPropagation();
                  document.body.style.cursor = 'auto';
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  startDrag('building', b.memoryId);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectWorldItem({ kind: 'building', id: b.memoryId });
                }}
              >
                <cylinderGeometry args={[1.1, 1.1, 1.6, 12]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>
            </group>
          );
        })}

      {/* Full-plane pointer capture overlay active only while actively dragging an item */}
      {dragging && (
        <mesh
          position={[0, 0.3, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          onPointerMove={(e) => {
            e.stopPropagation();
            onMoveItem(dragging.kind, dragging.id, e.point.x, e.point.z);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            setDragging(null);
            onDraggingChange(false);
            document.body.style.cursor = 'auto';
          }}
        >
          <planeGeometry args={[280, 280]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
