import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { DISTRICT_FOOTPRINTS } from '@/config/cityDistricts';
import {
  BASE_CITY_BRIDGES,
  type CustomPlot,
  type PlotBridgeSpec,
} from '@/config/expansionPlots';
import {
  computeShowcaseTreesAndLanterns,
  SHOWCASE_BOATS,
  SHOWCASE_DOCKS,
} from '@/config/draggableSceneCatalog';
import { resolveSceneItemTransform, type SceneItemTransform } from '@/config/worldElementsRegistry';
import {
  TexturedBridgeMesh,
  TexturedPlotIslandMesh,
} from '@/components/city/TexturedPlotAndBridge';
import { acquireSharedCityTextureSet } from '@/components/city/cityTextures';
import { usePbrMaterial } from '@/components/city/pbrMaterials';
import { acquireSharedVariantBuildingBlueprints } from '@/components/city/buildingBlueprints';
import { usePerformanceProfile } from '@/lib/performanceProfile';
import {
  BicycleRiders,
  BuildingDoorPortals,
  InteractivePlazaStores,
  InteractiveStreetLanterns,
  LivingStationsAndTrains,
  LivingTreesAndWind,
  LivingWaterfallFountain,
  WalkingCitizens,
} from '@/components/city/LivingWorldProps';
import { CULTURAL_SHOWCASE_SLOTS } from '@/components/city/worldColliders';
import {
  UploadedChildModel,
  UploadedPalmTreeModel,
  UploadedPlaysetModel,
  UploadedShaheedMinarModel,
  UploadedStatueModel,
  UploadedWoodenBoatModel,
} from '@/components/city/UploadedCityAssets';
import type { CityBuilding, District, DistrictId } from '@/lib/api/types';

interface DistrictIslandsProps {
  themeMode?: 'dark' | 'light';
  isRainy?: boolean;
  ambientStage?: number;
  districts: District[];
  buildings?: CityBuilding[];
  customPlots?: CustomPlot[];
  customBridges?: PlotBridgeSpec[];
  activeDistrictId: DistrictId | null;
  reducedMotion: boolean;
  calmMode?: boolean;
  elementLights: Record<string, boolean>;
  lightSwitchMode?: boolean;
  customizeMode?: boolean;
  sceneTransforms?: Record<string, SceneItemTransform>;
  selectedPlotId?: string | null;
  onSelectDistrict: (id: DistrictId) => void;
  onSelectCustomPlot?: (plotId: string) => void;
  onStartDragPlot?: (plotId: string, plotName: string) => void;
  onSelectMemory?: (memoryId: string) => void;
  onToggleLight: (elementId: string) => void;
}

export const DistrictIslands: React.FC<DistrictIslandsProps> = ({
  themeMode = 'dark',
  isRainy = false,
  ambientStage = 2,
  districts,
  buildings = [],
  customPlots = [],
  customBridges = [],
  activeDistrictId,
  reducedMotion,
  calmMode = false,
  elementLights,
  lightSwitchMode = false,
  customizeMode = false,
  sceneTransforms,
  selectedPlotId = null,
  onSelectDistrict,
  onSelectCustomPlot,
  onStartDragPlot,
  onSelectMemory,
  onToggleLight,
}) => {
  const perf = usePerformanceProfile();
  const maxPointLights = perf.spec.maxPointLights;
  const texLease = useMemo(() => acquireSharedCityTextureSet(), []);
  const bpLease = useMemo(() => acquireSharedVariantBuildingBlueprints(), []);
  const textures = texLease.textures;
  const culturalBlueprints = bpLease.blueprints;
  const isLight = themeMode === 'light';

  const boatsGroupRef = useRef<THREE.Group>(null);
  const stationRainRef = useRef<THREE.Points>(null);
  const swingLeftRef = useRef<THREE.Group>(null);
  const swingRightRef = useRef<THREE.Group>(null);
  const swingLeftAngleRef = useRef(0);
  const swingRightAngleRef = useRef(0);
  const slideChildRef = useRef<THREE.Group>(null);
  const chasingChild1Ref = useRef<THREE.Group>(null);
  const chasingChild2Ref = useRef<THREE.Group>(null);

  useEffect(() => {
    return () => {
      bpLease.release();
      texLease.release();
    };
  }, [bpLease, texLease]);

  const mainDistricts = useMemo(
    () => districts.filter((d) => d.id !== 'grove'),
    [districts]
  );

  const allBridges = useMemo(
    () => [...BASE_CITY_BRIDGES, ...customBridges],
    [customBridges]
  );

  const { trees, lanterns } = useMemo(
    () =>
      computeShowcaseTreesAndLanterns(
        districts,
        customPlots,
        customBridges,
        buildings,
        sceneTransforms
      ),
    [districts, customPlots, customBridges, buildings, sceneTransforms]
  );

  const stationRainPositions = useMemo(() => {
    const fp = DISTRICT_FOOTPRINTS['forgotten-station'];
    const count = 170;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      arr[i * 3] = fp.centerX + (Math.random() - 0.5) * 18;
      arr[i * 3 + 1] = Math.random() * 8;
      arr[i * 3 + 2] = fp.centerZ + (Math.random() - 0.5) * 18;
    }
    return arr;
  }, []);

  useFrame((state, delta) => {
    if (reducedMotion) return;
    const t = state.clock.elapsedTime;
    if (boatsGroupRef.current) {
      boatsGroupRef.current.children.forEach((boat, idx) => {
        const spec = SHOWCASE_BOATS[idx];
        if (!spec) return;
        const btf = resolveSceneItemTransform(sceneTransforms, spec.id, spec.pos[0], spec.pos[1], spec.rot, 1);
        boat.position.y = 0.04 + Math.sin(t * 1.4 + spec.phase) * 0.035;
        boat.rotation.z = Math.sin(t * 1.1 + spec.phase) * 0.04;
        boat.position.x = btf.x + Math.sin(t * 0.35 + spec.phase) * spec.driftAmp;
      });
    }
    if (stationRainRef.current) {
      const posAttr = stationRainRef.current.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i += 1) {
        let y = posAttr.getY(i) - delta * 6.5;
        if (y < 0.2) y = 8;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    }
    // Childhood Lane animated playground swings, sliding child (gravity accel), and tag-chasing children
    if (swingLeftRef.current) {
      const aL = Math.sin(t * 2.5) * 0.48;
      swingLeftAngleRef.current = aL;
      swingLeftRef.current.rotation.x = aL;
    }
    if (swingRightRef.current) {
      const aR = Math.sin(t * 2.5 + Math.PI * 0.85) * 0.44;
      swingRightAngleRef.current = aR;
      swingRightRef.current.rotation.x = aR;
    }
    if (slideChildRef.current) {
      // Exact climb -> platform walk -> curved metal chute descent on playset-structure.glb (x=-0.855)
      const cyc = (t * 0.3) % 1;
      if (cyc < 0.28) {
        const f = cyc / 0.28;
        slideChildRef.current.position.set(-0.855, 0.14 + f * 1.18, -1.92 + f * 0.06);
        slideChildRef.current.rotation.set(0, 0, 0);
      } else if (cyc < 0.42) {
        const f = (cyc - 0.28) / 0.14;
        slideChildRef.current.position.set(-0.855, 1.32, -1.86 + f * 1.42);
        slideChildRef.current.rotation.set(0, 0, 0);
      } else if (cyc < 0.72) {
        // Curved chute profile: (-0.45,1.25) -> (0.28,1.02) -> (0.65,0.40) -> (1.05,0.22) -> (1.62,0.14)
        const f = (cyc - 0.42) / 0.3;
        const gFrac = f * f * (1.28 - 0.28 * f);
        const zPos = -0.44 + gFrac * 2.06;
        const yPos =
          gFrac < 0.35
            ? 1.24 - (gFrac / 0.35) * 0.24
            : gFrac < 0.62
              ? 1.0 - ((gFrac - 0.35) / 0.27) * 0.62
              : 0.38 - ((gFrac - 0.62) / 0.38) * 0.24;
        slideChildRef.current.position.set(-0.855, yPos, zPos);
        slideChildRef.current.rotation.set(gFrac < 0.35 ? -0.25 : gFrac < 0.65 ? -0.55 : -0.15, 0, 0);
      } else {
        const f = (cyc - 0.72) / 0.28;
        slideChildRef.current.position.set(-0.855 - Math.sin(f * Math.PI) * 0.72, 0.14, 1.62 - f * 3.54);
        slideChildRef.current.rotation.set(0, Math.PI, 0);
      }
    }
    if (chasingChild1Ref.current && chasingChild2Ref.current) {
      const a1 = t * 1.25;
      const a2 = a1 - 0.85;
      const r = 1.95;
      chasingChild1Ref.current.position.set(
        Math.cos(a1) * r,
        0.04 + Math.abs(Math.sin(t * 9)) * 0.04,
        Math.sin(a1) * r
      );
      chasingChild1Ref.current.rotation.y = -a1;
      chasingChild2Ref.current.position.set(
        Math.cos(a2) * r,
        0.04 + Math.abs(Math.cos(t * 9)) * 0.04,
        Math.sin(a2) * r
      );
      chasingChild2Ref.current.rotation.y = -a2;
    }
  });

  const childhoodFp = DISTRICT_FOOTPRINTS['childhood-lane'];
  const bondsFp = DISTRICT_FOOTPRINTS['garden-of-bonds'];
  const learningFp = DISTRICT_FOOTPRINTS['learning-quarter'];
  const stationFp = DISTRICT_FOOTPRINTS['forgotten-station'];
  const dreamFp = DISTRICT_FOOTPRINTS['dream-district'];
  const quietFp = DISTRICT_FOOTPRINTS['quiet-gardens'];

  // Optional real PBR surface sets (null unless files exist in public/assets/textures/ under realistic tier)
  const pbrMasonryMat = usePbrMaterial('tex-brick', {
    color: isLight ? '#8E9CA8' : '#657380',
    roughness: 0.88,
    repeat: [6, 1],
    macroNoise: true,
    macroStrength: 0.08,
  });
  const pbrCobbleMat = usePbrMaterial('tex-cobblestone', {
    physical: isRainy,
    clearcoat: isRainy ? 0.72 : 0,
    clearcoatRoughness: isRainy ? 0.14 : 0.4,
    color: isLight ? '#C8D1D9' : '#95A4B2',
    roughness: isRainy ? 0.38 : 0.84,
    metalness: isRainy ? 0.08 : 0.04,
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
  const pbrSandMat = usePbrMaterial('tex-sand', {
    color: isLight ? '#D4BF99' : '#BFA882',
    roughness: 0.92,
    worldSpaceUv: true,
    worldUvScale: 0.55,
    macroNoise: true,
    macroStrength: 0.09,
  });
  const pbrWoodBridgeMat = usePbrMaterial('tex-wood', {
    color: isLight ? '#9E7554' : '#6F523C',
    roughness: 0.84,
    repeat: [2, 2],
  });

  return (
    <group>
      {/* Terraced Stepped Masonry District Islands */}
      {mainDistricts.map((district, distIdx) => {
        const fp = DISTRICT_FOOTPRINTS[district.id];
        if (!fp) return null;
        const isActive = activeDistrictId === district.id;
        const districtLightBudget = Math.max(0, maxPointLights - 2);
        const showDistrictLight =
          (isActive && maxPointLights > 2) || distIdx < districtLightBudget;

        return (
          <group key={district.id} position={[fp.centerX, 0, fp.centerZ]}>
            {/* Smooth Terraced Harbor Seawall Base Cliff */}
            <mesh position={[0, -0.06, 0]} receiveShadow material={pbrMasonryMat ?? undefined}>
              <cylinderGeometry args={[fp.radius + 0.65, fp.radius + 1.15, 0.34, 24]} />
              {!pbrMasonryMat && (
                <meshStandardMaterial
                  map={textures?.masonryMap ?? null}
                  color={isLight ? '#7E8D9B' : '#5B6975'}
                  roughness={0.88}
                />
              )}
            </mesh>
            {/* Mid Retaining Quay Rim */}
            <mesh position={[0, 0.12, 0]} receiveShadow material={pbrMasonryMat ?? undefined}>
              <cylinderGeometry args={[fp.radius + 0.25, fp.radius + 0.52, 0.18, 24]} />
              {!pbrMasonryMat && (
                <meshStandardMaterial
                  map={textures?.masonryMap ?? null}
                  color={isLight ? '#A6B4C0' : '#84929E'}
                  roughness={0.84}
                />
              )}
            </mesh>
            {/* Smooth Cobblestone Street Deck (Top at y=0.28) */}
            <mesh
              position={[0, 0.21, 0]}
              receiveShadow
              material={pbrCobbleMat ?? undefined}
              onClick={(e) => {
                e.stopPropagation();
                if (e.delta > 6) return;
                onSelectDistrict(district.id);
              }}
            >
              <cylinderGeometry args={[fp.radius, fp.radius + 0.16, 0.14, 24]} />
              {maxPointLights <= 3 ? <meshLambertMaterial color={isLight ? '#c4cdd5' : '#8594a2'} map={textures?.cobbleMap ?? null} /> : !pbrCobbleMat && (
                <meshStandardMaterial
                  map={textures?.cobbleMap ?? null}
                  color={
                    isLight
                      ? isActive
                        ? '#DCE2E7'
                        : '#C4CDD5'
                      : isActive
                        ? '#A6B5C2'
                        : '#8594A2'
                  }
                  roughness={0.82}
                  metalness={0.04}
                />
              )}
            </mesh>

            {/* District Perimeter Gold/Stone Accent Curb */}
            <mesh position={[0, 0.312, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
              <ringGeometry args={[fp.radius - 0.16, fp.radius - 0.02, 48]} />
              <meshBasicMaterial
                color={isLight && isActive ? '#8C5E12' : district.visualTheme.accentColor}
                transparent
                opacity={isActive ? 0.72 : isLight ? 0.38 : 0.32}
                depthWrite={false}
                polygonOffset
                polygonOffsetFactor={-2}
                polygonOffsetUnits={-2}
              />
            </mesh>

            {/* Cobblestone Avenues (Staggered Y so crossroads never Z-fight) */}
            <mesh
              position={[0, 0.286, 0]}
              receiveShadow
              material={pbrCobbleMat ?? undefined}
              onClick={(e) => {
                e.stopPropagation();
                if (e.delta > 6) return;
                onSelectDistrict(district.id);
              }}
            >
              <boxGeometry args={[fp.radius * 1.72, 0.024, fp.roadHalfWidth * 2]} />
              {!pbrCobbleMat && (
                <meshStandardMaterial
                  map={textures?.cobbleMap ?? null}
                  color={isLight ? '#CDD5DC' : '#A6B3BE'}
                  roughness={0.85}
                  polygonOffset
                  polygonOffsetFactor={-1}
                  polygonOffsetUnits={-1}
                />
              )}
            </mesh>
            <mesh
              position={[0, 0.292, 0]}
              receiveShadow
              material={pbrCobbleMat ?? undefined}
              onClick={(e) => {
                e.stopPropagation();
                if (e.delta > 6) return;
                onSelectDistrict(district.id);
              }}
            >
              <boxGeometry args={[fp.roadHalfWidth * 2, 0.024, fp.radius * 1.72]} />
              {!pbrCobbleMat && (
                <meshStandardMaterial
                  map={textures?.cobbleMap ?? null}
                  color={isLight ? '#D2DAE1' : '#AAB7C2'}
                  roughness={0.85}
                  polygonOffset
                  polygonOffsetFactor={-2}
                  polygonOffsetUnits={-2}
                />
              )}
            </mesh>

            {showDistrictLight && (
              <pointLight
                position={[0, 3.6, 0]}
                color={district.visualTheme.lightColor}
                intensity={isLight ? (isActive ? 1.45 : 0.7) : isActive ? 3.2 : 1.9}
                distance={18}
                decay={2}
              />
            )}
          </group>
        );
      })}

      {/* Central Memory Plaza ([0, 0, -1]) — Town Square, Fountain, Market Stalls & Waterfront Torii */}
      <group
        position={[0, 0, -1]}
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        <mesh position={[0, -0.06, 0]} receiveShadow material={pbrMasonryMat ?? undefined}>
          <boxGeometry args={[10.8, 0.34, 9.6]} />
          {!pbrMasonryMat && (
            <meshStandardMaterial
              map={textures?.masonryMap ?? null}
              color={isLight ? '#8E9CA8' : '#657380'}
              roughness={0.88}
            />
          )}
        </mesh>
        <mesh position={[0, 0.21, 0]} receiveShadow material={pbrCobbleMat ?? undefined}>
          <boxGeometry args={[10.2, 0.14, 9.0]} />
          {!pbrCobbleMat && (
            <meshStandardMaterial
              map={textures?.cobbleMap ?? null}
              color={isLight ? '#C9D2DA' : '#9EAAB5'}
              roughness={0.84}
            />
          )}
        </mesh>

        {/* Central Memory Plaza Hero 3-Tier Classical Waterfall Fountain (Picture #5) */}
        {(() => {
          const ftf = resolveSceneItemTransform(sceneTransforms, 'plaza-fountain', 0, -1.4, 0, 1.15);
          return (
            <group rotation={[0, ftf.rotation, 0]}>
              <LivingWaterfallFountain
                position={[ftf.x, 0.285, ftf.z + 1]}
                scale={ftf.scale}
                reducedMotion={reducedMotion}
                isLight={isLight}
                memoryId="elem-fountain-plaza"
                onSelectMemory={onSelectMemory}
              />
            </group>
          );
        })()}

        {/* Interactive Central Plaza Corner Stores (Picture #3, click for memory or switch lights) */}
        <InteractivePlazaStores
          elementLights={elementLights}
          isLight={isLight}
          lightSwitchMode={lightSwitchMode}
          sceneTransforms={sceneTransforms}
          onToggleLight={onToggleLight}
          onSelectMemory={onSelectMemory}
        />

        {/* Waterfront Stepped Stone Staircase & Twin Crimson Torii Gate */}
        <mesh position={[0, 0.14, 4.9]}>
          <boxGeometry args={[3.2, 0.2, 1.4]} />
          <meshStandardMaterial color="#44525E" />
        </mesh>
        {(() => {
          const ttf = resolveSceneItemTransform(sceneTransforms, 'plaza-torii', 0, 2.8, 0, 1);
          return (
        <group position={[ttf.x, 0.32, ttf.z + 1]} rotation={[0, ttf.rotation, 0]} scale={ttf.scale}>
          <mesh position={[-1.05, 0.78, 0]}>
            <cylinderGeometry args={[0.09, 0.11, 1.55, 8]} />
            <meshStandardMaterial color="#A83C34" roughness={0.6} />
          </mesh>
          <mesh position={[1.05, 0.78, 0]}>
            <cylinderGeometry args={[0.09, 0.11, 1.55, 8]} />
            <meshStandardMaterial color="#A83C34" roughness={0.6} />
          </mesh>
          <mesh position={[0, 1.52, 0]}>
            <boxGeometry args={[2.75, 0.16, 0.26]} />
            <meshStandardMaterial color="#B8443A" roughness={0.55} />
          </mesh>
          <mesh position={[0, 1.24, 0]}>
            <boxGeometry args={[2.25, 0.1, 0.18]} />
            <meshStandardMaterial color="#252D35" />
          </mesh>
        </group>
        );
      })()}
      </group>

      {/* Harbor Sandbar Islet with Realistic Palm Tree & Warm Lantern */}
      {(() => {
        const stf = resolveSceneItemTransform(sceneTransforms, 'sandbar-palm', -0.5, 6.2, 0, 1);
        return (
      <group position={[stf.x, 0.08, stf.z]} rotation={[0, stf.rotation, 0]} scale={stf.scale}>
        <mesh receiveShadow material={pbrSandMat ?? undefined}>
          <cylinderGeometry args={[1.65, 2.08, 0.22, 24]} />
          {!pbrSandMat && <meshStandardMaterial color="#C8B18B" roughness={0.92} />}
        </mesh>
        <group position={[-0.36, 0.1, -0.24]}>
          <UploadedPalmTreeModel
            scale={0.95}
            phase={0.8}
            reducedMotion={reducedMotion}
            calmMode={calmMode}
            fallback={
              <>
                <mesh position={[0, 0.26, 0]} rotation={[0.08, 0, -0.14]} castShadow>
                  <cylinderGeometry args={[0.065, 0.11, 0.72, 12]} />
                  <meshStandardMaterial color="#71563E" roughness={0.9} />
                </mesh>
                <mesh position={[0.1, 0.78, 0.04]} rotation={[0.12, 0, -0.2]} castShadow>
                  <cylinderGeometry args={[0.048, 0.065, 0.45, 12]} />
                  <meshStandardMaterial color="#7C5E44" roughness={0.9} />
                </mesh>
              </>
            }
          />
        </group>
        <mesh position={[0.3, 0.2, 0.25]}>
          <sphereGeometry args={[0.13, 12, 12]} />
          <meshStandardMaterial color="#FFD898" emissive="#EA9E4A" emissiveIntensity={2.0} />
        </mesh>
      </group>
        );
      })()}

      {/* Moored Wooden Docks along Harbor Bay */}
      {SHOWCASE_DOCKS.map((d) => {
        const dtf = resolveSceneItemTransform(sceneTransforms, d.id, d.x, d.z, d.rot, 1);
        return (
        <group key={d.id} position={[dtf.x, 0.18, dtf.z]} rotation={[0, dtf.rotation, 0]} scale={dtf.scale}>
          <mesh receiveShadow>
            <boxGeometry args={[1.6, 0.12, 3.2]} />
            <meshStandardMaterial color="#6E523B" roughness={0.88} />
          </mesh>
          <mesh position={[0.55, 0.24, 1.1]}>
            <boxGeometry args={[0.4, 0.35, 0.4]} />
            <meshStandardMaterial color="#9E734F" />
          </mesh>
          <mesh position={[-0.55, 0.45, 1.35]}>
            <sphereGeometry args={[0.09, 8, 8]} />
            <meshStandardMaterial color="#FFF0C6" emissive="#D6B574" emissiveIntensity={1.8} />
          </mesh>
        </group>
        );
      })}

      {/* Gentle Floating Wooden Rowboats with Oars & Stepped River Ghat */}
      <group ref={boatsGroupRef}>
        {SHOWCASE_BOATS.map((b, idx) => {
          const btf = resolveSceneItemTransform(sceneTransforms, b.id, b.pos[0], b.pos[1], b.rot, 1);
          return (
          <group
            key={b.id || idx}
            position={[btf.x, 0.04, btf.z]}
            rotation={[0, btf.rotation, 0]}
            scale={btf.scale}
            onPointerOver={(e) => {
              e.stopPropagation();
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={(e) => {
              e.stopPropagation();
              document.body.style.cursor = 'auto';
            }}
            onClick={(e) => {
              e.stopPropagation();
              onSelectMemory?.('elem-boat-harbor');
            }}
          >
            <UploadedWoodenBoatModel
              fallback={
                <>
                  <mesh scale={[0.52, 0.36, 1.38]} castShadow>
                    <sphereGeometry args={[0.56, 14, 10]} />
                    <meshStandardMaterial color="#694B35" roughness={0.8} />
                  </mesh>
                  <mesh position={[0, 0.22, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                    <cylinderGeometry args={[0.25, 0.25, 0.56, 12, 1, false, -Math.PI * 0.42, Math.PI * 0.84]} />
                    <meshStandardMaterial color="#B89B74" roughness={0.86} />
                  </mesh>
                </>
              }
            />
            <mesh position={[0, 0.28, -0.78]}>
              <sphereGeometry args={[0.068, 10, 10]} />
              <meshStandardMaterial color="#FFF0C8" emissive="#F2B863" emissiveIntensity={1.9} />
            </mesh>
            <mesh position={[0, 0.16, 0]}>
              <boxGeometry args={[1.35, 0.42, 1.85]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          </group>
          );
        })}
      </group>

      {/* Stepped Brick Riverside Ghat descending softly to bay */}
      {(() => {
        const gtf = resolveSceneItemTransform(sceneTransforms, 'ghat-harbor', -1.0, 2.8, 0, 1);
        return (
      <group
        position={[gtf.x, 0.04, gtf.z]}
        rotation={[0, gtf.rotation, 0]}
        scale={gtf.scale}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'auto';
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelectMemory?.('elem-ghat-harbor');
        }}
      >
        {[0, 1, 2, 3].map((stepIdx) => (
          <mesh
            key={`ghat-${stepIdx}`}
            position={[0, 0.22 - stepIdx * 0.055, stepIdx * 0.28]}
            receiveShadow
          >
            <boxGeometry args={[2.6, 0.07, 0.32]} />
            <meshStandardMaterial color={isLight ? '#AE7F67' : '#7C5A4C'} roughness={0.86} />
          </mesh>
        ))}
      </group>
        );
      })()}

      {/* Bangladeshi Cultural Showcase Landmarks (real Central Shaheed Minar model + Mosque + College) */}
      {CULTURAL_SHOWCASE_SLOTS.map((item) => {
        const bp = culturalBlueprints[item.key];
        const tf = resolveSceneItemTransform(
          sceneTransforms,
          `culture-${item.key}`,
          item.pos[0],
          item.pos[2],
          item.rotY,
          item.scale
        );
        const isShaheed = item.key === 'shaheed_monument';
        return (
          <group
            key={`culture-${item.key}`}
            position={[tf.x, item.pos[1], tf.z]}
            rotation={[0, tf.rotation, 0]}
            scale={isShaheed ? tf.scale * 0.92 : tf.scale}
            onPointerOver={(e) => {
              e.stopPropagation();
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={(e) => {
              e.stopPropagation();
              document.body.style.cursor = 'auto';
            }}
            onClick={(e) => {
              e.stopPropagation();
              onSelectMemory?.(item.memoryId);
            }}
          >
            {isShaheed ? (
              <>
                <UploadedShaheedMinarModel
                  isLight={isLight}
                  fallback={
                    <>
                      <mesh geometry={bp.walls} castShadow receiveShadow>
                        <meshStandardMaterial color={bp.wallColor} roughness={0.78} />
                      </mesh>
                      <mesh geometry={bp.roof} castShadow>
                        <meshStandardMaterial color={bp.roofColor} roughness={0.62} />
                      </mesh>
                    </>
                  }
                />
                {!isLight && maxPointLights >= 2 && (
                  <pointLight position={[0, 1.8, 1.2]} color="#FF8E6B" intensity={1.3} distance={6.5} decay={2} />
                )}
                <mesh position={[0, 0.9, 0]}>
                  <cylinderGeometry args={[1.55, 1.55, 1.9, 10]} />
                  <meshBasicMaterial transparent opacity={0} depthWrite={false} />
                </mesh>
              </>
            ) : (
              <>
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
                    emissiveIntensity={isLight ? 0.25 : 1.5}
                  />
                </mesh>
              </>
            )}
          </group>
        );
      })}

      {/* Childhood Lane: Uploaded Wooden Playset Park with Animated Swinging, Climbing/Sliding & Chasing Children */}
      {(() => {
        const ptf = resolveSceneItemTransform(
          sceneTransforms,
          'childhood-playset',
          childhoodFp.centerX,
          childhoodFp.centerZ,
          0,
          1
        );
        return (
          <group position={[childhoodFp.centerX, 0.3, childhoodFp.centerZ]}>
            <group
              position={[ptf.x - childhoodFp.centerX, 0, ptf.z - childhoodFp.centerZ]}
              rotation={[0, ptf.rotation, 0]}
              scale={ptf.scale}
              onPointerOver={(e) => {
                e.stopPropagation();
                document.body.style.cursor = 'pointer';
              }}
              onPointerOut={(e) => {
                e.stopPropagation();
                document.body.style.cursor = 'auto';
              }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectMemory?.('elem-playground-childhood');
              }}
            >
        <group scale={0.78}>
          <UploadedPlaysetModel
            fallback={
              <mesh position={[0, 0.65, 0]} castShadow>
                <boxGeometry args={[2.2, 1.3, 2.2]} />
                <meshStandardMaterial color="#8B6342" roughness={0.8} />
              </mesh>
            }
          />

          {/* Left Pivoted Swing hanging from real SwingBeam collar (x=-0.014, y=1.93, z=-0.535) */}
          <group ref={swingLeftRef} position={[-0.014, 1.93, -0.535]}>
            <mesh position={[-0.2, -0.695, 0]}>
              <cylinderGeometry args={[0.013, 0.013, 1.39, 6]} />
              <meshStandardMaterial color="#9E8968" roughness={0.9} />
            </mesh>
            <mesh position={[0.2, -0.695, 0]}>
              <cylinderGeometry args={[0.013, 0.013, 1.39, 6]} />
              <meshStandardMaterial color="#9E8968" roughness={0.9} />
            </mesh>
            <mesh position={[0, -1.39, 0]} castShadow>
              <boxGeometry args={[0.44, 0.055, 0.25]} />
              <meshStandardMaterial color="#B57E48" roughness={0.78} />
            </mesh>
            <group position={[0, -1.55, -0.01]} scale={1.18}>
              <UploadedChildModel
                variant="boy-hoodie"
                mode="swing"
                swingAngleRef={swingLeftAngleRef}
                seed={0.1}
                reducedMotion={reducedMotion}
                fallback={null}
              />
            </group>
          </group>

          {/* Right Pivoted Swing hanging from real SwingBeam collar (x=0.794, y=1.93, z=-0.535) */}
          <group ref={swingRightRef} position={[0.794, 1.93, -0.535]}>
            <mesh position={[-0.2, -0.695, 0]}>
              <cylinderGeometry args={[0.013, 0.013, 1.39, 6]} />
              <meshStandardMaterial color="#9E8968" roughness={0.9} />
            </mesh>
            <mesh position={[0.2, -0.695, 0]}>
              <cylinderGeometry args={[0.013, 0.013, 1.39, 6]} />
              <meshStandardMaterial color="#9E8968" roughness={0.9} />
            </mesh>
            <mesh position={[0, -1.39, 0]} castShadow>
              <boxGeometry args={[0.44, 0.055, 0.25]} />
              <meshStandardMaterial color="#B57E48" roughness={0.78} />
            </mesh>
            <group position={[0, -1.55, -0.01]} scale={1.18}>
              <UploadedChildModel
                variant="girl-jeans"
                mode="swing"
                swingAngleRef={swingRightAngleRef}
                seed={1.3}
                reducedMotion={reducedMotion}
                fallback={null}
              />
            </group>
          </group>

          {/* Climbing rope ladder -> platform -> curved metal chute slide child */}
          <group ref={slideChildRef} position={[-0.855, 0.65, 0.45]}>
            <group scale={1.15}>
              <UploadedChildModel
                variant="girl-jeans"
                mode="slide"
                seed={2.1}
                reducedMotion={reducedMotion}
                fallback={null}
              />
            </group>
          </group>

          {/* Two Children Chasing around the Wooden Playset */}
          <group ref={chasingChild1Ref} position={[1.95, 0.04, 0]}>
            <group scale={1.15}>
              <UploadedChildModel
                variant="boy-tshirt"
                mode="run"
                runSpeed={1.75}
                seed={0.4}
                reducedMotion={reducedMotion}
                fallback={null}
              />
            </group>
          </group>
          <group ref={chasingChild2Ref} position={[0, 0.04, 1.95]}>
            <group scale={1.15}>
              <UploadedChildModel
                variant="girl-dress"
                mode="run"
                runSpeed={1.65}
                seed={0.9}
                reducedMotion={reducedMotion}
                fallback={null}
              />
            </group>
          </group>
        </group>

        {/* Soft flat sand base apron beneath the wooden playset */}
        <mesh position={[0, 0.018, 0]} receiveShadow>
          <cylinderGeometry args={[1.95, 2.05, 0.036, 32]} />
          <meshStandardMaterial color="#C8B189" roughness={0.92} />
        </mesh>
        </group>
        {/* Neighborhood Lawn Quadrants */}
        {[
          [-5.6, -5.6],
          [5.6, 5.6],
        ].map(([gx, gz], idx) => (
          <mesh
            key={`lawn-c-${idx}`}
            position={[gx, 0.024, gz]}
            receiveShadow
            material={pbrGrassMat ?? undefined}
            onClick={(e) => {
              e.stopPropagation();
              if (e.delta > 6) return;
              onSelectDistrict('childhood-lane');
            }}
          >
            <boxGeometry args={[4.4, 0.024, 4.4]} />
            {!pbrGrassMat && <meshStandardMaterial color={isLight ? '#5C8565' : '#4B6A53'} roughness={0.92} />}
          </mesh>
        ))}
      </group>
        );
      })()}

      {/* Garden of Bonds: central blossom arbor & warm garden quadrants */}
      <group position={[bondsFp.centerX, 0.285, bondsFp.centerZ]}>
        {[
          [-5.4, -5.4],
          [5.4, -5.4],
          [-5.4, 5.4],
          [5.4, 5.4],
        ].map(([gx, gz], idx) => (
          <mesh
            key={`lawn-b-${idx}`}
            position={[gx, 0.028, gz]}
            receiveShadow
            material={pbrGrassMat ?? undefined}
            onClick={(e) => {
              e.stopPropagation();
              if (e.delta > 6) return;
              onSelectDistrict('garden-of-bonds');
            }}
          >
            <boxGeometry args={[4.6, 0.024, 4.6]} />
            {!pbrGrassMat && (
              <meshStandardMaterial
                color={
                  isLight
                    ? idx % 2 === 0
                      ? '#628F6B'
                      : '#578260'
                    : idx % 2 === 0
                      ? '#53745B'
                      : '#4A6852'
                }
                roughness={0.92}
              />
            )}
          </mesh>
        ))}
        {(() => {
          const atf = resolveSceneItemTransform(sceneTransforms, 'bonds-arbor', bondsFp.centerX, bondsFp.centerZ, 0, 1);
          return (
            <group
              position={[atf.x - bondsFp.centerX, 0, atf.z - bondsFp.centerZ]}
              rotation={[0, atf.rotation, 0]}
              scale={atf.scale}
            >
              <mesh position={[0, 0.12, 0]}>
                <cylinderGeometry args={[1.35, 1.45, 0.18, 10]} />
                <meshStandardMaterial color="#4D5B66" />
              </mesh>
              <mesh position={[0, 0.95, 0]} rotation={[0, Math.PI / 4, 0]}>
                <torusGeometry args={[0.92, 0.09, 8, 20, Math.PI]} />
                <meshStandardMaterial color="#E89D8B" emissive="#E89D8B" emissiveIntensity={0.45} />
              </mesh>
            </group>
          );
        })()}
      </group>

      {/* Learning Quarter: heritage stone clock obelisk */}
      {(() => {
        const otf = resolveSceneItemTransform(
          sceneTransforms,
          'learning-obelisk',
          learningFp.centerX,
          learningFp.centerZ,
          0,
          1
        );
        return (
          <group position={[otf.x, 0.3, otf.z]} rotation={[0, otf.rotation, 0]} scale={otf.scale}>
            <mesh position={[0, 0.95, 0]}>
              <cylinderGeometry args={[0.28, 0.48, 1.85, 6]} />
              <meshStandardMaterial color="#B9B0A0" />
            </mesh>
            <mesh position={[0, 1.98, 0]}>
              <sphereGeometry args={[0.2, 10, 10]} />
              <meshStandardMaterial color="#D6B574" emissive="#D6B574" emissiveIntensity={1.6} />
            </mesh>
          </group>
        );
      })()}

      {/* Forgotten Station: gentle rain & mist sheet alongside live running trains */}
      <group position={[stationFp.centerX, 0.3, stationFp.centerZ]}>
        <mesh position={[0, 0.42, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4}>
          <circleGeometry args={[9.2, 24]} />
          <meshBasicMaterial
            color={isLight ? '#C6D4DD' : '#6D8494'}
            transparent
            opacity={isLight ? 0.08 : 0.14}
            depthWrite={false}
          />
        </mesh>
      </group>
      {ambientStage >= 1 && (
        <LivingStationsAndTrains
          reducedMotion={reducedMotion}
          isLight={isLight}
          sceneTransforms={sceneTransforms}
          onSelectMemory={onSelectMemory}
        />
      )}
      <points ref={stationRainRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[stationRainPositions, 3]} />
        </bufferGeometry>
        <pointsMaterial color="#9BB4C4" size={0.11} transparent opacity={0.45} />
      </points>

      {/* Dream District: elevated limestone plinth crowned with classical stone urn sculpture */}
      {(() => {
        const dtf = resolveSceneItemTransform(sceneTransforms, 'dream-statue', dreamFp.centerX, dreamFp.centerZ, 0, 1);
        return (
      <group position={[dtf.x, 0.3, dtf.z]} rotation={[0, dtf.rotation, 0]} scale={dtf.scale}>
        <mesh position={[0, 0.38, 0]} receiveShadow>
          <cylinderGeometry args={[2.1, 2.5, 0.76, 8]} />
          <meshStandardMaterial
            map={textures?.masonryMap ?? null}
            color="#80909E"
            roughness={0.85}
          />
        </mesh>
        <group position={[0, 0.76, 0]} scale={0.94}>
          <UploadedStatueModel
            fallback={
              <>
                <mesh position={[0, 0.29, 0]}>
                  <cylinderGeometry args={[0.35, 0.48, 0.65, 8]} />
                  <meshStandardMaterial color="#DCD4C6" />
                </mesh>
                <mesh position={[0, 0.8, 0]}>
                  <octahedronGeometry args={[0.28, 0]} />
                  <meshStandardMaterial color="#C8BBE4" emissive="#A99CC7" emissiveIntensity={1.7} />
                </mesh>
              </>
            }
          />
        </group>
        {!isLight && maxPointLights > 2 && (
          <pointLight position={[0, 2.35, 1.4]} color="#FFE5B8" intensity={1.8} distance={7} decay={2} />
        )}
      </group>
        );
      })()}

      {/* Quiet Gardens: terraced serene pool, mossy lawns & tiered harbor waterfall cascading to bay */}
      <group position={[quietFp.centerX, 0.285, quietFp.centerZ]}>
        {[
          [-5.4, -5.4],
          [5.4, -5.4],
          [-5.4, 5.4],
          [5.4, 5.4],
        ].map(([gx, gz], idx) => (
          <mesh
            key={`lawn-q-${idx}`}
            position={[gx, 0.028, gz]}
            receiveShadow
            material={pbrGrassMat ?? undefined}
            onClick={(e) => {
              e.stopPropagation();
              if (e.delta > 6) return;
              onSelectDistrict('quiet-gardens');
            }}
          >
            <boxGeometry args={[4.6, 0.024, 4.6]} />
            {!pbrGrassMat && <meshStandardMaterial color={isLight ? '#5C8A68' : '#4D6E56'} roughness={0.92} />}
          </mesh>
        ))}
        {(() => {
          const qtf = resolveSceneItemTransform(
            sceneTransforms,
            'quiet-fountain',
            quietFp.centerX,
            quietFp.centerZ,
            0,
            1.32
          );
          return (
            <group rotation={[0, qtf.rotation, 0]}>
              <LivingWaterfallFountain
                position={[qtf.x - quietFp.centerX, 0.01, qtf.z - quietFp.centerZ]}
                scale={qtf.scale}
                reducedMotion={reducedMotion}
                isLight={isLight}
                memoryId="elem-fountain-quiet"
                onSelectMemory={onSelectMemory}
              />
            </group>
          );
        })()}
      </group>

      {/* User-Created Waterfront Expansion Plots using exact edited plot textures, lawns, trees & lamps */}
      {customPlots.map((cp) => (
        <TexturedPlotIslandMesh
          key={cp.id}
          plot={cp}
          isLight={isLight}
          isSelected={selectedPlotId === cp.id}
          customizeMode={customizeMode}
          showDefaultGreenery
          greeneryDensity="full"
          elementLights={elementLights}
          materials={{
            masonryMat: pbrMasonryMat,
            cobbleMat: pbrCobbleMat,
            grassMat: pbrGrassMat,
            woodBridgeMat: pbrWoodBridgeMat,
            masonryFallbackMap: textures?.masonryMap ?? null,
            cobbleFallbackMap: textures?.cobbleMap ?? null,
          }}
          onPointerDownPlot={(e) => {
            if (!customizeMode || !onStartDragPlot) return;
            e.stopPropagation();
            onStartDragPlot(cp.id, cp.name);
          }}
          onClickPlot={() => {
            if (customizeMode && onStartDragPlot) {
              onStartDragPlot(cp.id, cp.name);
            } else {
              onSelectCustomPlot?.(cp.id);
            }
          }}
        />
      ))}

      {/* Connected Arched Stone & Lantern-Timber Bridges using edited PBR masonry & cobble textures */}
      {allBridges.map((b) => (
        <TexturedBridgeMesh
          key={b.id}
          bridge={b}
          isLight={isLight}
          includeLamps={false}
          materials={{
            masonryMat: pbrMasonryMat,
            cobbleMat: pbrCobbleMat,
            grassMat: pbrGrassMat,
            woodBridgeMat: pbrWoodBridgeMat,
            masonryFallbackMap: textures?.masonryMap ?? null,
            cobbleFallbackMap: textures?.cobbleMap ?? null,
          }}
        />
      ))}

      {/* Pictures #8, #9, #10 Wind-swaying Trees & Blowing Leaves */}
      {ambientStage >= 1 && (
        <>
          <LivingTreesAndWind
            trees={trees}
            reducedMotion={reducedMotion}
            calmMode={calmMode}
            onSelectMemory={onSelectMemory}
          />

          {/* Picture #4 Clickable Victorian Street Lanterns (click for memory or toggle ON/OFF) */}
          <InteractiveStreetLanterns
            lanterns={lanterns}
            elementLights={elementLights}
            themeMode={themeMode}
            lightSwitchMode={lightSwitchMode}
            onToggleLight={onToggleLight}
            onSelectMemory={onSelectMemory}
          />
        </>
      )}

      {/* Staggered living actors & animated building doorway portals */}
      {ambientStage >= 2 && (
        <>
          <BuildingDoorPortals
            buildings={buildings}
            customBridges={customBridges}
            reducedMotion={reducedMotion}
          />

          <WalkingCitizens
            buildings={buildings}
            customBridges={customBridges}
            reducedMotion={reducedMotion}
            onSelectMemory={onSelectMemory}
          />

          {perf.spec.assetDetailLevel === 'full' && <BicycleRiders
            buildings={buildings}
            customBridges={customBridges}
            reducedMotion={reducedMotion}
            onSelectMemory={onSelectMemory}
          />}
        </>
      )}
    </group>
  );
};
