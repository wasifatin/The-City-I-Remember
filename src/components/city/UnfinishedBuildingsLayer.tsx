import { usePerformanceProfile } from '@/lib/performanceProfile';
import React from 'react';
import { CityHtml as Html } from '@/components/city/CityHtml';
import type { ThreeEvent } from '@react-three/fiber';
import { DISTRICT_BY_ID } from '@/config/cityDistricts';
import { resolveSceneItemTransform, type SceneItemTransform } from '@/config/worldElementsRegistry';
import type { CityBuilding, CityLandmark } from '@/lib/api/types';

interface UnfinishedProps {
  themeMode?: 'dark' | 'light';
  building: CityBuilding;
  isSelected: boolean;
  isHovered: boolean;
  dimmed: boolean;
  onSelect: (memoryId: string) => void;
  onHover: (buildingId: string | null) => void;
}

/**
 * Modular 6-stage Unfinished Building (Stage 0 = foundation -> Stage 5 = completed sanctuary).
 */
const ModularUnfinishedBuilding: React.FC<UnfinishedProps> = ({
  themeMode = 'dark',
  building,
  isSelected,
  isHovered,
  dimmed,
  onSelect,
  onHover,
}) => {
  const isLight = themeMode === 'light';
  const stage = Math.max(0, Math.min(5, building.constructionStage ?? 0));
  const opacity = dimmed ? 0.25 : 1;
  const lampIntensity = isLight ? (stage === 5 ? 0.55 : 0.32) : stage === 5 ? 2.1 : 1.35;

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 6) return;
    onSelect(building.memoryId);
  };

  return (
    <group
      position={[building.posX, 0.25, building.posZ]}
      rotation={[0, building.rotationY, 0]}
      scale={building.scale}
      onClick={handleClick}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
        onHover(building.id);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'auto';
        onHover(null);
      }}
    >
      {/* Stage 0: Carved stone foundation & construction lamp */}
      <mesh position={[0, 0.12, 0]} receiveShadow>
        <boxGeometry args={[1.85, 0.22, 1.65]} />
        <meshStandardMaterial color="#2D3D4A" transparent={opacity < 1} opacity={opacity} />
      </mesh>
      <mesh position={[0.78, 0.34, 0.68]}>
        <sphereGeometry args={[0.1, 8, 8]} />
        <meshStandardMaterial color="#F7D88A" emissive="#D6B574" emissiveIntensity={lampIntensity} />
      </mesh>

      {/* Stage 1: Timber/steel corner beams begin to rise */}
      {stage >= 1 && (
        <group>
          {[
            [-0.78, -0.66],
            [0.78, -0.66],
            [-0.78, 0.66],
            [0.78, 0.66],
          ].map(([x, z], i) => (
            <mesh key={i} position={[x, 0.65, z]}>
              <boxGeometry args={[0.12, 0.9, 0.12]} />
              <meshStandardMaterial color="#7C5E44" transparent={opacity < 1} opacity={opacity} />
            </mesh>
          ))}
        </group>
      )}

      {/* Stage 2: Lower stone walls complete */}
      {stage >= 2 && (
        <mesh position={[0, 0.62, 0]} castShadow>
          <boxGeometry args={[1.56, 0.85, 1.32]} />
          <meshStandardMaterial color="#3A4B58" transparent={opacity < 1} opacity={opacity} />
        </mesh>
      )}

      {/* Stage 3: Second story framing & warm lit windows appear */}
      {stage >= 3 && (
        <group>
          <mesh position={[0, 1.32, 0]} castShadow>
            <boxGeometry args={[1.44, 0.64, 1.2]} />
            <meshStandardMaterial color="#31414D" transparent={opacity < 1} opacity={opacity} />
          </mesh>
          <mesh position={[-0.34, 0.66, 0.67]}>
            <boxGeometry args={[0.28, 0.34, 0.04]} />
            <meshStandardMaterial color="#F7D88A" emissive="#D6B574" emissiveIntensity={lampIntensity} />
          </mesh>
          <mesh position={[0.34, 0.66, 0.67]}>
            <boxGeometry args={[0.28, 0.34, 0.04]} />
            <meshStandardMaterial color="#F7D88A" emissive="#D6B574" emissiveIntensity={lampIntensity} />
          </mesh>
        </group>
      )}

      {/* Stage 4: Upper pitched roof framing & high beacon */}
      {stage >= 4 && (
        <mesh position={[0, 1.98, 0]} rotation={[0, Math.PI / 4, 0]}>
          <coneGeometry args={[1.18, 0.78, 4]} />
          <meshStandardMaterial
            color={stage === 5 ? '#C29B59' : '#23323D'}
            wireframe={stage < 5}
            transparent={opacity < 1}
            opacity={opacity}
          />
        </mesh>
      )}

      {/* Stage 5: Completed golden finial & celebration light */}
      {stage === 5 && (
        <mesh position={[0, 2.48, 0]}>
          <sphereGeometry args={[0.16, 10, 10]} />
          <meshStandardMaterial color="#FFF2CE" emissive="#F4C86A" emissiveIntensity={2.2} />
        </mesh>
      )}

      {(isHovered || isSelected) && (
        <Html position={[0, 2.75, 0]} center style={{ pointerEvents: 'none' }}>
          <div className="diary-panel rounded-lg px-3.5 py-2 whitespace-nowrap">
            <p className="font-ui-label text-[10px] tracking-[0.14em] uppercase text-lavender">
              {stage === 5 ? 'Completed promise' : `Still becoming · Stage ${stage}/5`}
            </p>
            <p className="font-serif-editorial text-base text-cream">{building.title}</p>
          </div>
        </Html>
      )}
    </group>
  );
};

interface LayerProps {
  themeMode?: 'dark' | 'light';
  showLabels?: boolean;
  buildings: CityBuilding[];
  landmarks: CityLandmark[];
  selectedMemoryId: string | null;
  hoveredBuildingId: string | null;
  matchedMemoryIds: Set<string> | null;
  sceneTransforms?: Record<string, SceneItemTransform>;
  onSelect: (memoryId: string) => void;
  onHover: (buildingId: string | null) => void;
}

export const UnfinishedAndLandmarksLayer: React.FC<LayerProps> = ({
  themeMode = 'dark',
  showLabels = true,
  buildings,
  landmarks,
  selectedMemoryId,
  hoveredBuildingId,
  matchedMemoryIds,
  sceneTransforms,
  onSelect,
  onHover,
}) => {
  const isLight = themeMode === 'light';
  const decorativeLights = usePerformanceProfile().spec.maxPointLights > 3;
  const unfinished = buildings.filter((b) => b.kind === 'unfinished');

  return (
    <group>
      {unfinished.map((b) => (
        <ModularUnfinishedBuilding
          themeMode={themeMode}
          key={b.id}
          building={b}
          isSelected={selectedMemoryId === b.memoryId}
          isHovered={hoveredBuildingId === b.id}
          dimmed={Boolean(matchedMemoryIds && !matchedMemoryIds.has(b.memoryId))}
          onSelect={onSelect}
          onHover={onHover}
        />
      ))}

      {/* Admin Annual City Landmarks */}
      {landmarks.map((lm) => {
        const tf = resolveSceneItemTransform(sceneTransforms, `landmark-${lm.id}`, lm.posX, lm.posZ);
        return (
        <group
          key={lm.id}
          position={[tf.x, 0.28, tf.z]}
          rotation={[0, tf.rotation, 0]}
          scale={tf.scale}
        >
          <mesh position={[0, 0.2, 0]} receiveShadow>
            <cylinderGeometry args={[1.15, 1.35, 0.4, 8]} />
            <meshStandardMaterial color={isLight ? '#7B8A96' : '#253440'} />
          </mesh>
          <mesh position={[0, 1.45, 0]} castShadow>
            <cylinderGeometry args={[0.32, 0.52, 2.2, 8]} />
            <meshStandardMaterial color={isLight ? '#A3B0BC' : '#384A57'} />
          </mesh>
          <mesh position={[0, 2.72, 0]}>
            <octahedronGeometry args={[0.28, 0]} />
            <meshStandardMaterial
              color="#FFF2CE"
              emissive="#D6B574"
              emissiveIntensity={isLight ? 0.65 : 2.1}
            />
          </mesh>
          <pointLight visible={decorativeLights}
            position={[0, 2.9, 0]}
            color="#F7D88A"
            intensity={isLight ? 0.65 : 2.2}
            distance={9}
          />
          {showLabels && (
            <Html position={[0, 3.4, 0]} center style={{ pointerEvents: 'none' }}>
              <div className="diary-card rounded-full px-3 py-1 whitespace-nowrap">
                <span className="font-serif-editorial text-xs text-gold">
                  {lm.title} ({DISTRICT_BY_ID[lm.districtId]?.name})
                </span>
              </div>
            </Html>
          )}
        </group>
        );
      })}
    </group>
  );
};
