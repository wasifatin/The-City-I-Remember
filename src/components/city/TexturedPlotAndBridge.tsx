import { usePerformanceProfile } from '@/lib/performanceProfile';
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { CityHtml as Html } from '@/components/city/CityHtml';
import { computeBridgeDeckY, type CustomPlot, type PlotBridgeSpec } from '@/config/expansionPlots';
import {
  UploadedGardenChairTableBatch,
  UploadedMoscowLampsBatch,
  UploadedTreesBatch,
  UploadedWoodenBridgeModel,
  type UploadedTreePlacement,
} from '@/components/city/UploadedCityAssets';

export interface SharedPlotMaterials {
  masonryMat?: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial | null;
  cobbleMat?: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial | null;
  avenueMat?: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial | null;
  grassMat?: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial | null;
  woodBridgeMat?: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial | null;
  masonryFallbackMap?: THREE.Texture | null;
  cobbleFallbackMap?: THREE.Texture | null;
}

/**
 * Unified island plot renderer with stepped PBR brick/masonry seawall, cobblestone plaza deck,
 * textured crossroads, four lush grass lawn pads, real trees, Moscow street lamps, and garden table.
 * Shared across Showcase custom plots, Personal City plots, and The Grove.
 */
export const TexturedPlotIslandMesh: React.FC<{
  plot: CustomPlot;
  isLight: boolean;
  isStarter?: boolean;
  isSelected?: boolean;
  customizeMode?: boolean;
  showDefaultGreenery?: boolean;
  /** Offset factor (0..1) for corner greenery / lamps relative to plot.radius */
  greeneryDensity?: 'full' | 'grove' | 'minimal';
  elementLights?: Record<string, boolean>;
  materials: SharedPlotMaterials;
  onPointerDownPlot?: (e: { stopPropagation: () => void }) => void;
  onClickPlot?: () => void;
  children?: React.ReactNode;
}> = ({
  plot,
  isLight,
  isStarter = false,
  isSelected = false,
  customizeMode = false,
  showDefaultGreenery = true,
  greeneryDensity = 'full',
  elementLights,
  materials,
  onPointerDownPlot,
  onClickPlot,
  children,
}) => {
  const roadHalf = Math.max(0.8, Math.min(1.42, plot.radius * 0.135));
  const roadSpan = plot.radius * 1.68;
  const lawnOffset = plot.radius * 0.44;
  const lawnSize = Math.max(1.4, plot.radius * 0.34);

  const cornerTrees = useMemo<UploadedTreePlacement[]>(() => {
    if (!showDefaultGreenery) return [];
    const r = plot.radius;
    const d = r * 0.54;
    if (greeneryDensity === 'grove') {
      return [
        { x: -d, y: 0.285, z: -d * 0.86, species: 2, scale: 0.86, phase: 0.4 },
        { x: d, y: 0.285, z: -d * 0.86, species: 1, scale: 0.9, phase: 1.5 },
        { x: -d * 0.86, y: 0.285, z: d, species: 0, scale: 0.92, phase: 2.6 },
        { x: d * 0.86, y: 0.285, z: d, species: 2, scale: 0.82, phase: 3.7 },
      ];
    }
    return [
      { x: -d, y: 0.285, z: -d * 0.92, species: 2, scale: 0.92, phase: 0.2 },
      { x: d, y: 0.285, z: -d * 0.92, species: 1, scale: 0.94, phase: 1.1 },
      { x: -d * 0.92, y: 0.285, z: d, species: 0, scale: 0.96, phase: 2.0 },
      { x: d * 0.92, y: 0.285, z: d, species: 1, scale: 0.9, phase: 2.9 },
    ];
  }, [showDefaultGreenery, greeneryDensity, plot.radius]);

  const cornerLamps = useMemo(() => {
    if (!showDefaultGreenery) return [];
    const lo = Math.max(1.15, roadHalf + 0.55);
    const pts: Array<[number, number, number]> = [
      [-lo, -lo, 0.3],
      [lo, -lo, -0.3],
      [-lo, lo, 0.3],
      [lo, lo, -0.3],
    ];
    return pts.map(([lx, lz, ry], i) => {
      const id = `plot-lamp-${plot.id}-${i}`;
      return {
        id,
        x: lx,
        y: 0.285,
        z: lz,
        rotationY: ry,
        lit: elementLights?.[id] ?? !isLight,
      };
    });
  }, [showDefaultGreenery, roadHalf, plot.id, elementLights, isLight]);

  const furniture = useMemo(() => {
    if (!showDefaultGreenery || greeneryDensity === 'minimal') return [];
    const f = plot.radius * 0.35;
    return [
      { x: -f, y: 0.285, z: f * 0.48, yaw: 0.4, scale: 1 },
      { x: f, y: 0.285, z: -f * 0.48, yaw: -2.7, scale: 1 },
    ];
  }, [showDefaultGreenery, greeneryDensity, plot.radius]);

  const decorativeLights = usePerformanceProfile().spec.maxPointLights > 3;
  return (
    <group
      position={[plot.centerX, 0, plot.centerZ]}
      onPointerOver={(e) => {
        if (!onPointerDownPlot && !onClickPlot) return;
        e.stopPropagation();
        document.body.style.cursor = customizeMode ? 'grab' : 'pointer';
      }}
      onPointerOut={(e) => {
        if (!onPointerDownPlot && !onClickPlot) return;
        e.stopPropagation();
        document.body.style.cursor = 'auto';
      }}
      onPointerDown={(e) => {
        onPointerDownPlot?.(e);
      }}
      onClick={(e) => {
        if (!onClickPlot) return;
        e.stopPropagation();
        if (e.delta > 6) return;
        onClickPlot();
      }}
    >
      {/* Stepped Terraced Harbor Seawall Base Cliff */}
      <mesh position={[0, -0.06, 0]} receiveShadow material={materials.masonryMat ?? undefined}>
        <cylinderGeometry args={[plot.radius + 0.6, plot.radius + 1.08, 0.34, 32]} />
        {!materials.masonryMat && (
          <meshStandardMaterial
            map={materials.masonryFallbackMap ?? null}
            color={isLight ? '#7E8D9B' : '#5B6975'}
            roughness={0.88}
          />
        )}
      </mesh>

      {/* Mid Retaining Quay Rim */}
      <mesh position={[0, 0.12, 0]} receiveShadow material={materials.masonryMat ?? undefined}>
        <cylinderGeometry args={[plot.radius + 0.22, plot.radius + 0.48, 0.18, 32]} />
        {!materials.masonryMat && (
          <meshStandardMaterial
            map={materials.masonryFallbackMap ?? null}
            color={isLight ? '#A6B4C0' : '#84929E'}
            roughness={0.84}
          />
        )}
      </mesh>

      {/* Full Textured Cobblestone Street Plaza Deck */}
      <mesh position={[0, 0.21, 0]} receiveShadow material={materials.cobbleMat ?? undefined}>
        <cylinderGeometry args={[plot.radius, plot.radius + 0.16, 0.14, 32]} />
        {!materials.cobbleMat && (
          <meshStandardMaterial
            map={materials.cobbleFallbackMap ?? null}
            color={isLight ? '#C9D2DA' : '#8796A4'}
            roughness={0.84}
            metalness={0.04}
          />
        )}
      </mesh>

      {/* Perimeter Accent Ring */}
      <mesh position={[0, 0.312, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <ringGeometry args={[plot.radius - 0.17, plot.radius - 0.02, 56]} />
        <meshBasicMaterial
          color={isSelected ? '#FFFFFF' : plot.accentColor}
          transparent
          opacity={isSelected ? 0.92 : customizeMode ? 0.8 : 0.62}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>

      {isSelected && (
        <mesh position={[0, 0.318, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
          <ringGeometry args={[plot.radius + 0.15, plot.radius + 0.34, 56]} />
          <meshBasicMaterial color="#F4C86A" transparent opacity={0.78} depthWrite={false} />
        </mesh>
      )}

      {/* Textured Cross Promenade Avenues — distinct stone-paver walkway tone matching edited district avenues */}
      <mesh
        position={[0, 0.288, 0]}
        receiveShadow
        material={materials.avenueMat ?? undefined}
      >
        <boxGeometry args={[roadSpan, 0.02, roadHalf * 2]} />
        {!materials.avenueMat && (
          <meshStandardMaterial
            map={materials.cobbleFallbackMap ?? null}
            color={isLight ? '#DAE3EB' : '#9EB0BE'}
            roughness={0.86}
            metalness={0.04}
          />
        )}
      </mesh>
      <mesh
        position={[0, 0.294, 0]}
        receiveShadow
        material={materials.avenueMat ?? undefined}
      >
        <boxGeometry args={[roadHalf * 2, 0.02, roadSpan]} />
        {!materials.avenueMat && (
          <meshStandardMaterial
            map={materials.cobbleFallbackMap ?? null}
            color={isLight ? '#DFE7EE' : '#A4B5C3'}
            roughness={0.86}
            metalness={0.04}
          />
        )}
      </mesh>

      {/* Four Textured Green Lawn Quadrants sitting well above cobble polygonOffset (-1) */}
      {[
        [-lawnOffset, -lawnOffset],
        [lawnOffset, -lawnOffset],
        [-lawnOffset, lawnOffset],
        [lawnOffset, lawnOffset],
      ].map(([lx, lz], idx) => (
        <mesh
          key={`plot-lawn-${plot.id}-${idx}`}
          position={[lx, 0.314, lz]}
          renderOrder={1}
          receiveShadow
          material={materials.grassMat ?? undefined}
        >
          <boxGeometry args={[lawnSize, 0.024, lawnSize]} />
          {!materials.grassMat && (
            <meshStandardMaterial color={isLight ? '#5E8A67' : '#4D6E56'} roughness={0.92} />
          )}
        </mesh>
      ))}

      {/* Corner Real 3D Trees, Moscow Lamps & Garden Chair/Table Sets */}
      {cornerTrees.length > 0 && (
        <UploadedTreesBatch trees={cornerTrees} reducedMotion={false} calmMode={false} fallback={null} />
      )}
      {cornerLamps.length > 0 && (
        <UploadedMoscowLampsBatch
          lamps={cornerLamps}
          isLight={isLight}
          lightSwitchMode={false}
          onToggleLight={() => {}}
          fallback={null}
        />
      )}
      {furniture.length > 0 && <UploadedGardenChairTableBatch items={furniture} fallback={null} />}

      <pointLight visible={decorativeLights}
        position={[0, 3.4, 0]}
        color={plot.lightColor}
        intensity={isLight ? 1.15 : isStarter ? 2.5 : 2.3}
        distance={plot.radius * 2.2}
        decay={2}
      />

      {children}

      {(isSelected || customizeMode) && (
        <Html position={[0, 1.05, 0]} center style={{ pointerEvents: 'none' }}>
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

/**
 * Shared arched cobblestone & timber bridge renderer using PBR brick parapets,
 * PBR cobblestone deck, uploaded carved wooden bridges, and warm bridgehead lamps.
 */
export const TexturedBridgeMesh: React.FC<{
  bridge: PlotBridgeSpec;
  isLight: boolean;
  materials: SharedPlotMaterials;
  includeLamps?: boolean;
}> = ({ bridge: b, isLight, materials, includeLamps = true }) => {
  const dx = b.to[0] - b.from[0];
  const dz = b.to[1] - b.from[1];
  const len = Math.max(0.5, Math.hypot(dx, dz));
  const angle = Math.atan2(dx, dz);
  const mx = (b.from[0] + b.to[0]) / 2;
  const mz = (b.from[1] + b.to[1]) / 2;
  const perf = usePerformanceProfile();
  const compact = perf.activeProfile === 'fallback' && perf.currentDpr < 0.6;
  const segCount = compact ? 3 : Math.max(7, Math.min(14, Math.round(len * 1.4)));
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
      ? '#BCC7D1'
      : '#8593A0';

  const bridgeheadLamps = useMemo(() => {
    if (!includeLamps) return [];
    const nx = dz / len;
    const nz = -dx / len;
    const off = isWood ? 1.15 : 0.92;
    return [b.from, b.to].flatMap(([px, pz], endIdx) => [
      {
        id: `br-lamp-${b.id}-${endIdx}-l`,
        x: px + nx * off,
        y: 0.285,
        z: pz + nz * off,
        rotationY: angle,
        lit: !isLight,
      },
      {
        id: `br-lamp-${b.id}-${endIdx}-r`,
        x: px - nx * off,
        y: 0.285,
        z: pz - nz * off,
        rotationY: angle + Math.PI,
        lit: !isLight,
      },
    ]);
  }, [includeLamps, b.id, b.from, b.to, dx, dz, len, angle, isWood, isLight]);

  if (isWood) {
    return (
      <group
        position={[0, 0, 0]}
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        <group position={[mx, 0.22, mz]} rotation={[0, angle, 0]}>
          <UploadedWoodenBridgeModel
            length={len + 0.35}
            width={1.92}
            fallback={
              <mesh position={[0, 0.08, 0]} receiveShadow castShadow material={materials.woodBridgeMat ?? undefined}>
                <boxGeometry args={[1.65, 0.14, len]} />
                {!materials.woodBridgeMat && <meshStandardMaterial color={deckColor} roughness={0.86} />}
              </mesh>
            }
          />
        </group>
        {[b.from, b.to].map(([px, pz], idx) => (
          <mesh
            key={`wood-pier-${idx}`}
            position={[px, 0.15, pz]}
            rotation={[0, angle, 0]}
            receiveShadow
            material={materials.masonryMat ?? undefined}
          >
            <boxGeometry args={[2.1, 0.28, 0.45]} />
            {!materials.masonryMat && (
              <meshStandardMaterial
                map={materials.masonryFallbackMap ?? null}
                color={isLight ? '#8E9CA8' : '#5F6D79'}
                roughness={0.86}
              />
            )}
          </mesh>
        ))}
        {bridgeheadLamps.length > 0 && (
          <UploadedMoscowLampsBatch
            lamps={bridgeheadLamps}
            isLight={isLight}
            lightSwitchMode={false}
            onToggleLight={() => {}}
            fallback={null}
          />
        )}
      </group>
    );
  }

  return (
    <group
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
              material={materials.cobbleMat ?? undefined}
            >
              <boxGeometry args={[1.65, 0.13, segLen]} />
              {!materials.cobbleMat && (
                <meshStandardMaterial
                  map={materials.cobbleFallbackMap ?? null}
                  color={deckColor}
                  roughness={0.78}
                />
              )}
            </mesh>
            <mesh
              position={[-0.76, 0.14, 0]}
              rotation={[-pitch, 0, 0]}
              material={materials.masonryMat ?? undefined}
            >
              <boxGeometry args={[0.14, 0.17, segLen]} />
              {!materials.masonryMat && (
                <meshStandardMaterial
                  map={materials.masonryFallbackMap ?? null}
                  color={railColor}
                  roughness={0.82}
                />
              )}
            </mesh>
            <mesh
              position={[0.76, 0.14, 0]}
              rotation={[-pitch, 0, 0]}
              material={materials.masonryMat ?? undefined}
            >
              <boxGeometry args={[0.14, 0.17, segLen]} />
              {!materials.masonryMat && (
                <meshStandardMaterial
                  map={materials.masonryFallbackMap ?? null}
                  color={railColor}
                  roughness={0.82}
                />
              )}
            </mesh>
          </group>
        );
      })}

      {/* Textured Masonry bridgehead piers */}
      {[b.from, b.to].map(([px, pz], endIdx) => (
        <group key={endIdx} position={[px, 0.25, pz]} rotation={[0, angle, 0]}>
          <mesh position={[-0.78, 0.14, 0]} material={materials.masonryMat ?? undefined}>
            <cylinderGeometry args={[0.09, 0.11, 0.3, 10]} />
            {!materials.masonryMat && (
              <meshStandardMaterial
                map={materials.masonryFallbackMap ?? null}
                color={railColor}
                roughness={0.78}
              />
            )}
          </mesh>
          <mesh position={[0.78, 0.14, 0]} material={materials.masonryMat ?? undefined}>
            <cylinderGeometry args={[0.09, 0.11, 0.3, 10]} />
            {!materials.masonryMat && (
              <meshStandardMaterial
                map={materials.masonryFallbackMap ?? null}
                color={railColor}
                roughness={0.78}
              />
            )}
          </mesh>
        </group>
      ))}

      {/* Central keystone masonry collar */}
      <mesh
        position={[mx, computeBridgeDeckY(b.from, b.to, 0.5) - 0.16, mz]}
        material={materials.masonryMat ?? undefined}
      >
        <boxGeometry args={[1.45, 0.1, 0.35]} />
        {!materials.masonryMat && (
          <meshStandardMaterial
            map={materials.masonryFallbackMap ?? null}
            color={isLight ? '#8A98A5' : '#4E5B68'}
            roughness={0.85}
          />
        )}
      </mesh>

      {bridgeheadLamps.length > 0 && (
        <UploadedMoscowLampsBatch
          lamps={bridgeheadLamps}
          isLight={isLight}
          lightSwitchMode={false}
          onToggleLight={() => {}}
          fallback={null}
        />
      )}
    </group>
  );
};
