import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { DISTRICT_FOOTPRINTS } from '@/config/cityDistricts';
import {
  BASE_CITY_BRIDGES,
  computeBridgeDeckY,
  type CustomPlot,
  type PlotBridgeSpec,
} from '@/config/expansionPlots';
import { createCityTextureSet } from '@/components/city/cityTextures';
import { usePbrMaterial } from '@/components/city/pbrMaterials';
import { createVariantBuildingBlueprints } from '@/components/city/buildingBlueprints';
import {
  BicycleRiders,
  InteractivePlazaStores,
  InteractiveStreetLanterns,
  LivingStationsAndTrains,
  LivingTreesAndWind,
  LivingWaterfallFountain,
  WalkingCitizens,
  type StreetLanternSpec,
  type TreeSpec,
} from '@/components/city/LivingWorldProps';
import type { CityBuilding, District, DistrictId } from '@/lib/api/types';

interface DistrictIslandsProps {
  themeMode?: 'dark' | 'light';
  isRainy?: boolean;
  districts: District[];
  buildings?: CityBuilding[];
  customPlots?: CustomPlot[];
  customBridges?: PlotBridgeSpec[];
  activeDistrictId: DistrictId | null;
  reducedMotion: boolean;
  calmMode?: boolean;
  elementLights: Record<string, boolean>;
  lightSwitchMode?: boolean;
  onSelectDistrict: (id: DistrictId) => void;
  onSelectCustomPlot?: (plotId: string) => void;
  onSelectMemory?: (memoryId: string) => void;
  onToggleLight: (elementId: string) => void;
}

const TREE_OFFSETS: [number, number][] = [
  [-7.2, -6.2],
  [7.2, -5.8],
  [-7.4, 5.8],
  [6.6, 6.8],
  [-4.2, -8.8],
  [4.5, 8.6],
  [-9.2, 0.8],
  [8.8, -1.2],
  [-6.2, -1.8],
  [5.8, 1.8],
];

const LAMP_OFFSETS: [number, number][] = [
  [-1.9, -1.9],
  [1.9, 1.9],
  [-5.4, 1.1],
  [5.4, -1.1],
  [1.1, -5.6],
  [-1.1, 5.6],
  [-8.6, 1.2],
  [8.6, -1.2],
];

const MOORED_BOATS: { pos: [number, number]; rot: number; driftAmp: number; phase: number }[] = [
  { pos: [-5.6, 4.8], rot: 0.4, driftAmp: 0.35, phase: 0 },
  { pos: [4.8, 6.2], rot: -0.6, driftAmp: 0.28, phase: 1.4 },
  { pos: [-11.8, 22.8], rot: 0.85, driftAmp: 0.45, phase: 2.2 },
  { pos: [11.5, 22.4], rot: -0.45, driftAmp: 0.4, phase: 3.1 },
  { pos: [-29.0, 2.5], rot: 1.2, driftAmp: 0.35, phase: 4.3 },
];

export const DistrictIslands: React.FC<DistrictIslandsProps> = ({
  themeMode = 'dark',
  isRainy = false,
  districts,
  buildings = [],
  customPlots = [],
  customBridges = [],
  activeDistrictId,
  reducedMotion,
  calmMode = false,
  elementLights,
  lightSwitchMode = false,
  onSelectDistrict,
  onSelectCustomPlot,
  onSelectMemory,
  onToggleLight,
}) => {
  const textures = useMemo(() => createCityTextureSet(), []);
  const culturalBlueprints = useMemo(() => createVariantBuildingBlueprints(), []);
  const isLight = themeMode === 'light';

  const boatsGroupRef = useRef<THREE.Group>(null);
  const stationRainRef = useRef<THREE.Points>(null);
  const swingLeftRef = useRef<THREE.Group>(null);
  const swingRightRef = useRef<THREE.Group>(null);
  const slideChildRef = useRef<THREE.Group>(null);
  const chasingChild1Ref = useRef<THREE.Group>(null);
  const chasingChild2Ref = useRef<THREE.Group>(null);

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
    return () => {
      textures?.dispose();
    };
  }, [textures]);

  const mainDistricts = useMemo(
    () => districts.filter((d) => d.id !== 'grove'),
    [districts]
  );

  // Build authentic Pictures #8, #9, #10 trees & Picture #4 interactive lanterns across all islands + Memory Plaza
  const { trees, lanterns } = useMemo(() => {
    const treeList: TreeSpec[] = [];
    const lanternList: StreetLanternSpec[] = [];
    let lIdx = 0;

    mainDistricts.forEach((d, dIndex) => {
      const fp = DISTRICT_FOOTPRINTS[d.id];
      if (!fp) return;

      TREE_OFFSETS.forEach(([ox, oz], i) => {
        // Assign Picture #8 Emerald Spruce (0), #9 Golden Oak (1), #10 Scarlet Maple (2)
        let species: 0 | 1 | 2 = ((dIndex + i) % 3) as 0 | 1 | 2;
        if (d.id === 'quiet-gardens' || d.id === 'childhood-lane') {
          species = i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : 2;
        } else if (d.id === 'learning-quarter') {
          species = i % 2 === 0 ? 1 : 2;
        }
        treeList.push({
          x: fp.centerX + ox,
          z: fp.centerZ + oz,
          species,
          scale: 0.88 + ((dIndex + i) % 3) * 0.16,
          phase: (dIndex * 1.3 + i * 0.85) % (Math.PI * 2),
        });
      });

      LAMP_OFFSETS.forEach(([lx, lz], i) => {
        lanternList.push({
          id: `lantern-${lIdx}`,
          x: fp.centerX + lx,
          z: fp.centerZ + lz,
          variant: ((dIndex + i) % 3) as 0 | 1 | 2,
        });
        lIdx += 1;
      });
    });

    // Central Memory Plaza perimeter ornate lanterns (#4 picture styles)
    const plazaLanternCoords: [number, number, 0 | 1 | 2][] = [
      [-4.2, -4.6, 1],
      [4.2, -4.6, 1],
      [-4.4, 2.5, 0],
      [4.4, 2.5, 0],
      [-2.1, 2.7, 2],
      [2.1, 2.7, 2],
    ];
    plazaLanternCoords.forEach(([lx, lz, v]) => {
      lanternList.push({
        id: `lantern-${lIdx}`,
        x: lx,
        z: lz,
        variant: v,
      });
      lIdx += 1;
    });

    // Trees & ornamental lamps on user-created waterfront plots
    customPlots.forEach((cp, cpIdx) => {
      [
        [-cp.radius * 0.52, -cp.radius * 0.52],
        [cp.radius * 0.52, cp.radius * 0.52],
        [-cp.radius * 0.52, cp.radius * 0.52],
      ].forEach(([ox, oz], i) => {
        treeList.push({
          x: cp.centerX + ox,
          z: cp.centerZ + oz,
          species: ((cpIdx + i) % 3) as 0 | 1 | 2,
          scale: 0.92,
          phase: (cpIdx + i * 0.9) % (Math.PI * 2),
        });
      });
      [
        [-1.35, -1.35],
        [1.35, 1.35],
      ].forEach(([lx, lz], i) => {
        lanternList.push({
          id: `lantern-${lIdx}`,
          x: cp.centerX + lx,
          z: cp.centerZ + lz,
          variant: ((cpIdx + i) % 3) as 0 | 1 | 2,
        });
        lIdx += 1;
      });
    });

    return { trees: treeList, lanterns: lanternList };
  }, [mainDistricts, customPlots]);

  const allBridges = useMemo(
    () => [...BASE_CITY_BRIDGES, ...customBridges],
    [customBridges]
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
        const spec = MOORED_BOATS[idx];
        if (!spec) return;
        boat.position.y = 0.04 + Math.sin(t * 1.4 + spec.phase) * 0.035;
        boat.rotation.z = Math.sin(t * 1.1 + spec.phase) * 0.04;
        boat.position.x = spec.pos[0] + Math.sin(t * 0.35 + spec.phase) * spec.driftAmp;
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
    // Childhood Lane animated playground swings, sliding child, and tag-chasing children
    if (swingLeftRef.current) {
      swingLeftRef.current.rotation.x = Math.sin(t * 2.5) * 0.48;
    }
    if (swingRightRef.current) {
      swingRightRef.current.rotation.x = Math.sin(t * 2.5 + Math.PI * 0.85) * 0.44;
    }
    if (slideChildRef.current) {
      const cyc = (t * 0.34) % 1;
      if (cyc < 0.28) {
        // Climbing back behind slide ladder
        const f = cyc / 0.28;
        slideChildRef.current.position.set(0.92, 0.22 + f * 0.54, -0.25 + f * 0.15);
        slideChildRef.current.rotation.set(0, 0, 0);
      } else if (cyc < 0.68) {
        // Sliding smoothly down chute
        const f = (cyc - 0.28) / 0.4;
        slideChildRef.current.position.set(0.92, 0.76 - f * 0.52, -0.05 + f * 0.78);
        slideChildRef.current.rotation.set(-0.35, 0, 0);
      } else {
        // Running smoothly back around to climb again
        const f = (cyc - 0.68) / 0.32;
        slideChildRef.current.position.set(0.92 + Math.sin(f * Math.PI) * 0.28, 0.22, 0.73 - f * 0.98);
        slideChildRef.current.rotation.set(0, Math.PI, 0);
      }
    }
    if (chasingChild1Ref.current && chasingChild2Ref.current) {
      const a1 = t * 1.45;
      const a2 = a1 - 0.85;
      const r = 1.05;
      chasingChild1Ref.current.position.set(
        Math.cos(a1) * r,
        0.18 + Math.abs(Math.sin(t * 9)) * 0.04,
        Math.sin(a1) * r
      );
      chasingChild1Ref.current.rotation.y = -a1;
      chasingChild2Ref.current.position.set(
        Math.cos(a2) * r,
        0.18 + Math.abs(Math.cos(t * 9)) * 0.04,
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
    color: isLight ? '#6F9976' : '#55785D',
    roughness: 0.94,
    worldSpaceUv: true,
    worldUvScale: 0.42,
    macroNoise: true,
    macroStrength: 0.11,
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
      {mainDistricts.map((district) => {
        const fp = DISTRICT_FOOTPRINTS[district.id];
        if (!fp) return null;
        const isActive = activeDistrictId === district.id;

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
              {!pbrCobbleMat && (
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

            <pointLight
              position={[0, 3.6, 0]}
              color={district.visualTheme.lightColor}
              intensity={isLight ? (isActive ? 1.45 : 0.7) : isActive ? 3.2 : 1.9}
              distance={18}
              decay={2}
            />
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
        <LivingWaterfallFountain
          position={[0, 0.285, -0.4]}
          scale={1.15}
          reducedMotion={reducedMotion}
          isLight={isLight}
          memoryId="elem-fountain-plaza"
          onSelectMemory={onSelectMemory}
        />

        {/* Interactive Central Plaza Corner Stores (Picture #3, click for memory or switch lights) */}
        <InteractivePlazaStores
          elementLights={elementLights}
          isLight={isLight}
          lightSwitchMode={lightSwitchMode}
          onToggleLight={onToggleLight}
          onSelectMemory={onSelectMemory}
        />

        {/* Waterfront Stepped Stone Staircase & Twin Crimson Torii Gate */}
        <mesh position={[0, 0.14, 4.9]}>
          <boxGeometry args={[3.2, 0.2, 1.4]} />
          <meshStandardMaterial color="#44525E" />
        </mesh>
        <group position={[0, 0.32, 3.8]}>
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
      </group>

      {/* Harbor Sandbar Islet with Realistic Palm Tree & Warm Lantern */}
      <group position={[-0.5, 0.08, 6.2]}>
        <mesh receiveShadow material={pbrSandMat ?? undefined}>
          <cylinderGeometry args={[1.65, 2.08, 0.22, 24]} />
          {!pbrSandMat && <meshStandardMaterial color="#C8B18B" roughness={0.92} />}
        </mesh>
        {/* Slightly curved leaning palm trunk */}
        <mesh position={[-0.42, 0.36, -0.28]} rotation={[0.08, 0, -0.14]} castShadow>
          <cylinderGeometry args={[0.065, 0.11, 0.72, 12]} />
          <meshStandardMaterial color="#71563E" roughness={0.9} />
        </mesh>
        <mesh position={[-0.32, 0.88, -0.24]} rotation={[0.12, 0, -0.2]} castShadow>
          <cylinderGeometry args={[0.048, 0.065, 0.45, 12]} />
          <meshStandardMaterial color="#7C5E44" roughness={0.9} />
        </mesh>
        {/* Arching radiating palm fronds */}
        {[0, 1, 2, 3, 4, 5].map((fi) => {
          const ang = (fi / 6) * Math.PI * 2 + 0.3;
          return (
            <group key={fi} position={[-0.28, 1.08, -0.2]} rotation={[0, ang, 0]}>
              <mesh position={[0.32, 0.02, 0]} rotation={[0, 0, -0.28]} castShadow>
                <capsuleGeometry args={[0.075, 0.48, 5, 8]} />
                <meshStandardMaterial color="#3F7854" roughness={0.82} />
              </mesh>
            </group>
          );
        })}
        <mesh position={[0.3, 0.2, 0.25]}>
          <sphereGeometry args={[0.13, 12, 12]} />
          <meshStandardMaterial color="#FFD898" emissive="#EA9E4A" emissiveIntensity={2.0} />
        </mesh>
      </group>

      {/* Moored Wooden Docks along Harbor Bay */}
      {[
        [-11.2, 4.5, 0.15],
        [-7.6, 17.5, -0.2],
        [9.8, 17.8, 0.3],
      ].map(([x, z, rot], i) => (
        <group key={`dock-${i}`} position={[x, 0.18, z]} rotation={[0, rot, 0]}>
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
      ))}

      {/* Gentle Floating Wooden Bengali Sampan Boats & Stepped River Ghat */}
      <group ref={boatsGroupRef}>
        {MOORED_BOATS.map((b, idx) => (
          <group
            key={idx}
            position={[b.pos[0], 0.06, b.pos[1]]}
            rotation={[0, b.rot, 0]}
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
            {/* Curved wooden boat hull */}
            <mesh scale={[0.52, 0.36, 1.38]} castShadow>
              <sphereGeometry args={[0.56, 14, 10]} />
              <meshStandardMaterial color="#694B35" roughness={0.8} />
            </mesh>
            {/* Bamboo arched sail hood (chhai canopy) */}
            <mesh position={[0, 0.22, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.25, 0.25, 0.56, 12, 1, false, -Math.PI * 0.42, Math.PI * 0.84]} />
              <meshStandardMaterial color="#B89B74" roughness={0.86} />
            </mesh>
            <mesh position={[0, 0.26, -0.58]}>
              <sphereGeometry args={[0.085, 10, 10]} />
              <meshStandardMaterial color="#FFF0C8" emissive="#F2B863" emissiveIntensity={1.9} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Stepped Brick Riverside Ghat descending softly to bay */}
      <group
        position={[-1.0, 0.04, 2.8]}
        rotation={[0, 0, 0]}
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

      {/* Bangladeshi Cultural Showcase Landmarks cleanly situated in scenic district garden corners */}
      {[
        { key: 'mosque' as const, memoryId: 'elem-mosque-quiet', pos: [4.7, 0.29, 8.7] as [number, number, number], rotY: -0.65, scale: 0.78 },
        { key: 'shaheed_monument' as const, memoryId: 'elem-shaheed-learning', pos: [15.4, 0.29, -14.4] as [number, number, number], rotY: -0.55, scale: 0.78 },
        { key: 'bazaar' as const, memoryId: 'elem-bazaar-bonds', pos: [-4.6, 0.29, -22.2] as [number, number, number], rotY: 0.5, scale: 0.8 },
        { key: 'college' as const, memoryId: 'elem-college-learning', pos: [26.2, 0.29, -3.5] as [number, number, number], rotY: -0.95, scale: 0.75 },
      ].map((item) => {
        const bp = culturalBlueprints[item.key];
        return (
          <group
            key={`culture-${item.key}`}
            position={item.pos}
            rotation={[0, item.rotY, 0]}
            scale={item.scale}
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
          </group>
        );
      })}

      {/* Childhood Lane: Smooth Playground Park with Swinging Children, Slide & Chasing Kids */}
      <group
        position={[childhoodFp.centerX, 0.3, childhoodFp.centerZ]}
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
        {/* Turned A-frame swing gantry */}
        <mesh position={[-0.6, 0.65, 0]} castShadow>
          <cylinderGeometry args={[0.04, 0.05, 1.3, 12]} />
          <meshStandardMaterial color="#7E5447" roughness={0.65} />
        </mesh>
        <mesh position={[0.6, 0.65, 0]} castShadow>
          <cylinderGeometry args={[0.04, 0.05, 1.3, 12]} />
          <meshStandardMaterial color="#7E5447" roughness={0.65} />
        </mesh>
        <mesh position={[0, 1.28, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.042, 0.042, 1.3, 12]} />
          <meshStandardMaterial color="#F4C86A" roughness={0.45} />
        </mesh>

        {/* Left Pivoted Swing + Swinging Child */}
        <group ref={swingLeftRef} position={[-0.25, 1.26, 0]}>
          <mesh position={[-0.08, -0.42, 0]}>
            <cylinderGeometry args={[0.01, 0.01, 0.84, 6]} />
            <meshStandardMaterial color="#C8CED6" metalness={0.7} />
          </mesh>
          <mesh position={[0.08, -0.42, 0]}>
            <cylinderGeometry args={[0.01, 0.01, 0.84, 6]} />
            <meshStandardMaterial color="#C8CED6" metalness={0.7} />
          </mesh>
          <mesh position={[0, -0.84, 0]}>
            <boxGeometry args={[0.22, 0.035, 0.14]} />
            <meshStandardMaterial color="#D97252" />
          </mesh>
          {/* Seated child figure */}
          <mesh position={[0, -0.71, -0.01]} castShadow>
            <capsuleGeometry args={[0.052, 0.1, 4, 8]} />
            <meshStandardMaterial color="#E69D6C" />
          </mesh>
          <mesh position={[0, -0.57, 0]} castShadow>
            <sphereGeometry args={[0.052, 10, 10]} />
            <meshStandardMaterial color="#F0CCB0" />
          </mesh>
        </group>

        {/* Right Pivoted Swing + Swinging Child */}
        <group ref={swingRightRef} position={[0.25, 1.26, 0]}>
          <mesh position={[-0.08, -0.42, 0]}>
            <cylinderGeometry args={[0.01, 0.01, 0.84, 6]} />
            <meshStandardMaterial color="#C8CED6" metalness={0.7} />
          </mesh>
          <mesh position={[0.08, -0.42, 0]}>
            <cylinderGeometry args={[0.01, 0.01, 0.84, 6]} />
            <meshStandardMaterial color="#C8CED6" metalness={0.7} />
          </mesh>
          <mesh position={[0, -0.84, 0]}>
            <boxGeometry args={[0.22, 0.035, 0.14]} />
            <meshStandardMaterial color="#D97252" />
          </mesh>
          {/* Seated child figure */}
          <mesh position={[0, -0.71, -0.01]} castShadow>
            <capsuleGeometry args={[0.052, 0.1, 4, 8]} />
            <meshStandardMaterial color="#5889B8" />
          </mesh>
          <mesh position={[0, -0.57, 0]} castShadow>
            <sphereGeometry args={[0.052, 10, 10]} />
            <meshStandardMaterial color="#E2B390" />
          </mesh>
        </group>

        {/* Smooth Park Slide + Ladder & Animated Sliding Child */}
        <mesh position={[0.92, 0.42, -0.18]} castShadow>
          <cylinderGeometry args={[0.03, 0.035, 0.72, 8]} />
          <meshStandardMaterial color="#7E5447" />
        </mesh>
        <mesh position={[0.92, 0.46, 0.28]} rotation={[0.64, 0, 0]} castShadow>
          <boxGeometry args={[0.24, 0.04, 0.92]} />
          <meshStandardMaterial color="#679EC4" roughness={0.28} metalness={0.42} />
        </mesh>
        <group ref={slideChildRef} position={[0.92, 0.3, 0.4]}>
          <mesh position={[0, 0.14, 0]} castShadow>
            <capsuleGeometry args={[0.048, 0.09, 4, 8]} />
            <meshStandardMaterial color="#D66B7A" />
          </mesh>
          <mesh position={[0, 0.27, 0]} castShadow>
            <sphereGeometry args={[0.048, 10, 10]} />
            <meshStandardMaterial color="#EAC09F" />
          </mesh>
        </group>

        {/* Two Children Chasing around Sandlot Border */}
        <group ref={chasingChild1Ref} position={[1.05, 0.18, 0]}>
          <mesh position={[0, 0.14, 0]} castShadow>
            <capsuleGeometry args={[0.046, 0.09, 4, 8]} />
            <meshStandardMaterial color="#69A86D" />
          </mesh>
          <mesh position={[0, 0.26, 0]} castShadow>
            <sphereGeometry args={[0.048, 10, 10]} />
            <meshStandardMaterial color="#F0CCB0" />
          </mesh>
        </group>
        <group ref={chasingChild2Ref} position={[0.7, 0.18, -0.8]}>
          <mesh position={[0, 0.14, 0]} castShadow>
            <capsuleGeometry args={[0.046, 0.09, 4, 8]} />
            <meshStandardMaterial color="#E6B84C" />
          </mesh>
          <mesh position={[0, 0.26, 0]} castShadow>
            <sphereGeometry args={[0.048, 10, 10]} />
            <meshStandardMaterial color="#DFAC88" />
          </mesh>
        </group>

        <mesh position={[0, 0.09, 0]} receiveShadow>
          <cylinderGeometry args={[1.3, 1.42, 0.16, 32]} />
          <meshStandardMaterial color="#C8B189" roughness={0.9} />
        </mesh>
        {/* Neighborhood Lawn Quadrants */}
        {[
          [-5.6, -5.6],
          [5.6, 5.6],
        ].map(([gx, gz], idx) => (
          <mesh
            key={`lawn-c-${idx}`}
            position={[gx, 0.015, gz]}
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
            position={[gx, 0.015, gz]}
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
        <mesh position={[0, 0.12, 0]}>
          <cylinderGeometry args={[1.35, 1.45, 0.18, 10]} />
          <meshStandardMaterial color="#4D5B66" />
        </mesh>
        <mesh position={[0, 0.95, 0]} rotation={[0, Math.PI / 4, 0]}>
          <torusGeometry args={[0.92, 0.09, 8, 20, Math.PI]} />
          <meshStandardMaterial color="#E89D8B" emissive="#E89D8B" emissiveIntensity={0.45} />
        </mesh>
      </group>

      {/* Learning Quarter: heritage stone clock obelisk */}
      <group position={[learningFp.centerX, 0.3, learningFp.centerZ]}>
        <mesh position={[0, 0.95, 0]}>
          <cylinderGeometry args={[0.28, 0.48, 1.85, 6]} />
          <meshStandardMaterial color="#B9B0A0" />
        </mesh>
        <mesh position={[0, 1.98, 0]}>
          <sphereGeometry args={[0.2, 10, 10]} />
          <meshStandardMaterial color="#D6B574" emissive="#D6B574" emissiveIntensity={1.6} />
        </mesh>
      </group>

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
      <LivingStationsAndTrains
        reducedMotion={reducedMotion}
        isLight={isLight}
        onSelectMemory={onSelectMemory}
      />
      <points ref={stationRainRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[stationRainPositions, 3]} />
        </bufferGeometry>
        <pointsMaterial color="#9BB4C4" size={0.11} transparent opacity={0.45} />
      </points>

      {/* Dream District: elevated limestone ridge & observatory beacon arches (no floating blocks) */}
      <group position={[dreamFp.centerX, 0.3, dreamFp.centerZ]}>
        <mesh position={[0, 0.38, 0]} receiveShadow>
          <cylinderGeometry args={[2.1, 2.5, 0.76, 8]} />
          <meshStandardMaterial
            map={textures?.masonryMap ?? null}
            color="#80909E"
            roughness={0.85}
          />
        </mesh>
        <mesh position={[0, 1.05, 0]}>
          <cylinderGeometry args={[0.35, 0.48, 0.65, 8]} />
          <meshStandardMaterial color="#DCD4C6" />
        </mesh>
        <mesh position={[0, 1.56, 0]}>
          <octahedronGeometry args={[0.28, 0]} />
          <meshStandardMaterial color="#C8BBE4" emissive="#A99CC7" emissiveIntensity={1.7} />
        </mesh>
      </group>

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
            position={[gx, 0.015, gz]}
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
        <LivingWaterfallFountain
          position={[0, 0.01, 0]}
          scale={1.32}
          reducedMotion={reducedMotion}
          isLight={isLight}
          memoryId="elem-fountain-quiet"
          onSelectMemory={onSelectMemory}
        />
      </group>

      {/* User-Created Waterfront Expansion Plots */}
      {customPlots.map((cp) => (
        <group
          key={cp.id}
          position={[cp.centerX, 0, cp.centerZ]}
          onClick={(e) => {
            e.stopPropagation();
            if (e.delta > 6) return;
            onSelectCustomPlot?.(cp.id);
          }}
        >
          <mesh position={[0, -0.06, 0]} receiveShadow>
            <cylinderGeometry args={[cp.radius + 0.55, cp.radius + 0.95, 0.34, 24]} />
            <meshStandardMaterial
              map={textures?.masonryMap ?? null}
              color={isLight ? '#7E8D9B' : '#5B6975'}
              roughness={0.88}
            />
          </mesh>
          <mesh position={[0, 0.14, 0]} receiveShadow>
            <cylinderGeometry args={[cp.radius, cp.radius + 0.25, 0.22, 24]} />
            <meshStandardMaterial
              map={textures?.cobbleMap ?? null}
              color={isLight ? '#CBD4DC' : '#8594A2'}
              roughness={0.84}
            />
          </mesh>
          <mesh position={[0, 0.29, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
            <ringGeometry args={[cp.radius - 0.16, cp.radius - 0.02, 48]} />
            <meshBasicMaterial color={cp.accentColor} transparent opacity={0.68} depthWrite={false} />
          </mesh>
          <mesh position={[0, 0.27, 0]} receiveShadow>
            <boxGeometry args={[cp.radius * 1.65, 0.02, 1.9]} />
            <meshStandardMaterial map={textures?.cobbleMap ?? null} color={isLight ? '#D4DCE3' : '#A4B2BE'} />
          </mesh>
          <mesh position={[0, 0.275, 0]} receiveShadow>
            <boxGeometry args={[1.9, 0.02, cp.radius * 1.65]} />
            <meshStandardMaterial map={textures?.cobbleMap ?? null} color={isLight ? '#D4DCE3' : '#A4B2BE'} />
          </mesh>
          {[
            [-2.4, -2.4],
            [2.4, -2.4],
            [-2.4, 2.4],
            [2.4, 2.4],
          ].map(([lx, lz], idx) => (
            <mesh key={idx} position={[lx, 0.275, lz]} receiveShadow>
              <boxGeometry args={[2.1, 0.02, 2.1]} />
              <meshStandardMaterial color={isLight ? '#5E8A67' : '#4D6D55'} roughness={0.92} />
            </mesh>
          ))}
          <pointLight
            position={[0, 2.8, 0]}
            color={cp.lightColor}
            intensity={isLight ? 1.1 : 2.5}
            distance={14}
            decay={2}
          />
        </group>
      ))}

      {/* Connected Arched Stone & Lantern-Timber Bridges Linking All Plots */}
      {allBridges.map((b) => {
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

            {/* Arched masonry support piers at both bridgeheads & golden lantern globes */}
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

            {/* Central keystone crest glow */}
            <mesh position={[mx, computeBridgeDeckY(b.from, b.to, 0.5) - 0.16, mz]}>
              <boxGeometry args={[1.45, 0.1, 0.35]} />
              <meshStandardMaterial color={isLight ? '#8A98A5' : '#4E5B68'} roughness={0.85} />
            </mesh>
          </group>
        );
      })}

      {/* Pictures #8, #9, #10 Wind-swaying Trees & Blowing Leaves */}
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

      {/* Living Walking Citizens strolling avenues, visiting houses, meeting & talking */}
      <WalkingCitizens
        buildings={buildings}
        customBridges={customBridges}
        reducedMotion={reducedMotion}
        onSelectMemory={onSelectMemory}
      />

      {/* Animated Bicycle Riders Pedaling Across Bridges & Avenues */}
      <BicycleRiders
        customBridges={customBridges}
        reducedMotion={reducedMotion}
        onSelectMemory={onSelectMemory}
      />
    </group>
  );
};
