import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { DISTRICT_FOOTPRINTS } from '@/config/cityDistricts';
import { computeBridgeDeckY, type PlotBridgeSpec } from '@/config/expansionPlots';
import { RealModel, type RealModelInstance } from '@/components/city/RealModel';
import {
  UploadedBoyCyclistModel,
  UploadedCitizenModel,
  UploadedFountainModel,
  UploadedMoscowLampsBatch,
  UploadedRailTrackBatch,
  UploadedShopModel,
  UploadedStationModel,
  UploadedTrainCarModel,
  UploadedTreesBatch,
  type CitizenAnimState,
  type CyclistPhysicsState,
  type RailTrackSegmentPlacement,
  type ShopVariant,
  type TrainCarVariant,
} from '@/components/city/UploadedCityAssets';
import { BIKE_METRICS } from '@/components/city/rigCyclistBoy';
import { generateStreetProps } from '@/components/city/streetProps';
import {
  PLAZA_STORE_SLOTS,
  buildWorldColliders,
  doorwayRegistry,
  liveActorRegistry,
  resolvePointAgainstWorld,
  routeSegmentAroundWorld,
  type WorldColliders,
} from '@/components/city/worldColliders';
import { resolveSceneItemTransform, type SceneItemTransform } from '@/config/worldElementsRegistry';
import { usePerformanceProfile } from '@/lib/performanceProfile';
import type { CityBuilding, DistrictId } from '@/lib/api/types';

const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {};

// ============================================================================
// 1. SCULPTED 3D WATERFALL FOUNTAIN (Smooth Lathe profile + cascading water)
// ============================================================================
interface Droplet {
  angle: number;
  speed: number;
  progress: number;
  tier: 0 | 1 | 2;
}

function createFountainBasinGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(1.42, 0.0),
    new THREE.Vector2(1.48, 0.08),
    new THREE.Vector2(1.52, 0.24),
    new THREE.Vector2(1.68, 0.36),
    new THREE.Vector2(1.74, 0.44),
    new THREE.Vector2(1.66, 0.5),
    new THREE.Vector2(1.52, 0.48),
    new THREE.Vector2(1.46, 0.32),
    new THREE.Vector2(0.02, 0.28),
  ];
  const g = new THREE.LatheGeometry(pts, 56);
  g.computeVertexNormals();
  return g;
}

function createFountainColumnGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.46, 0.28),
    new THREE.Vector2(0.42, 0.42),
    new THREE.Vector2(0.28, 0.56),
    new THREE.Vector2(0.32, 0.72),
    new THREE.Vector2(0.22, 0.92),
    new THREE.Vector2(0.42, 1.04),
    // Lower curved collector bowl
    new THREE.Vector2(0.92, 1.12),
    new THREE.Vector2(1.04, 1.22),
    new THREE.Vector2(0.98, 1.28),
    new THREE.Vector2(0.84, 1.25),
    new THREE.Vector2(0.26, 1.16),
    // Upper pedestal urn
    new THREE.Vector2(0.24, 1.38),
    new THREE.Vector2(0.18, 1.58),
    new THREE.Vector2(0.26, 1.72),
    // Upper flared collector bowl
    new THREE.Vector2(0.56, 1.82),
    new THREE.Vector2(0.62, 1.9),
    new THREE.Vector2(0.54, 1.94),
    new THREE.Vector2(0.18, 1.86),
    // Top amphora neck & pinecone finial
    new THREE.Vector2(0.12, 2.08),
    new THREE.Vector2(0.16, 2.24),
    new THREE.Vector2(0.08, 2.38),
    new THREE.Vector2(0.14, 2.46),
    new THREE.Vector2(0.01, 2.58),
  ];
  const g = new THREE.LatheGeometry(pts, 56);
  g.computeVertexNormals();
  return g;
}

export const LivingWaterfallFountain: React.FC<{
  position: [number, number, number];
  scale?: number;
  reducedMotion: boolean;
  isLight: boolean;
  memoryId?: string;
  onSelectMemory?: (memoryId: string) => void;
}> = ({
  position,
  scale = 1,
  reducedMotion,
  isLight,
  memoryId = 'elem-fountain-plaza',
  onSelectMemory,
}) => {
  const dropletsRef = useRef<THREE.InstancedMesh>(null);
  const ripple1Ref = useRef<THREE.Mesh>(null);
  const ripple2Ref = useRef<THREE.Mesh>(null);
  const plumeRef = useRef<THREE.Mesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const perf = usePerformanceProfile();
  const count = 180;
  const activeDropletCount = Math.max(24, Math.round(count * perf.spec.particleDensityScale));
  const dropletTickRef = useRef(0);
  const dropletAccumRef = useRef(0);

  const basinGeom = useMemo(() => createFountainBasinGeometry(), []);
  const columnGeom = useMemo(() => createFountainColumnGeometry(), []);

  const droplets = useMemo<Droplet[]>(() => {
    const arr: Droplet[] = [];
    for (let i = 0; i < count; i += 1) {
      const tier: 0 | 1 | 2 = i < 52 ? 0 : i < 120 ? 1 : 2;
      arr.push({
        angle: ((i * 2.39996) % (Math.PI * 2)) + ((i % 5) - 2) * 0.035,
        speed: 0.78 + (i % 7) * 0.075,
        progress: (i * 0.137) % 1,
        tier,
      });
    }
    return arr;
  }, []);

  useEffect(() => {
    return () => {
      basinGeom.dispose();
      columnGeom.dispose();
      dropletsRef.current?.geometry.dispose();
    };
  }, [basinGeom, columnGeom]);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    dropletAccumRef.current += Math.min(delta, 0.05);
    dropletTickRef.current = (dropletTickRef.current + 1) % perf.spec.animationTickDivisor;
    const shouldStepDroplets = dropletTickRef.current === 0 || clock.elapsedTime < 0.1;

    const mesh = dropletsRef.current;
    if (mesh && shouldStepDroplets) {
      const dt = Math.min(dropletAccumRef.current, 0.12);
      dropletAccumRef.current = 0;
      mesh.count = activeDropletCount;
      for (let i = 0; i < activeDropletCount; i += 1) {
        const d = droplets[i];
        if (!reducedMotion) {
          d.progress = (d.progress + dt * d.speed) % 1;
        }
        const p = d.progress;
        let x = 0;
        let y = 0;
        let z = 0;
        if (d.tier === 0) {
          // Fine mist crest arcing inside the sculpted top jets
          const rad = 0.04 + p * 0.42;
          x = Math.cos(d.angle) * rad;
          z = Math.sin(d.angle) * rad;
          y = 1.85 + Math.sin(p * Math.PI) * 0.24 - p * 0.56;
        } else if (d.tier === 1) {
          // Delicate splash droplets cascading to the mid bowl
          const rad = 0.42 + p * 0.34;
          x = Math.cos(d.angle) * rad;
          z = Math.sin(d.angle) * rad;
          y = 1.32 - p * p * 0.4;
        } else {
          // Subtle spray droplets landing inside the lower pool rim
          const rad = 0.72 + p * 0.42;
          x = Math.cos(d.angle) * rad;
          z = Math.sin(d.angle) * rad;
          y = 0.94 - p * p * 0.72;
        }
        dummy.position.set(x, y, z);
        const s = d.tier === 0 ? 0.013 : 0.011;
        dummy.scale.set(s, s * 1.9, s);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }

    if (!reducedMotion && ripple1Ref.current && ripple2Ref.current) {
      const r1 = (t * 0.58) % 1;
      const r2 = (t * 0.58 + 0.5) % 1;
      ripple1Ref.current.scale.setScalar(0.46 + r1 * 0.84);
      (ripple1Ref.current.material as THREE.MeshBasicMaterial).opacity = (1 - r1) * 0.42;
      ripple2Ref.current.scale.setScalar(0.46 + r2 * 0.84);
      (ripple2Ref.current.material as THREE.MeshBasicMaterial).opacity = (1 - r2) * 0.42;
    }
    if (!reducedMotion && plumeRef.current) {
      plumeRef.current.scale.y = 0.92 + Math.sin(t * 6.5) * 0.08;
    }
  });

  const travertineColor = isLight ? '#B69A7E' : '#8A6F56';
  if (perf.activeProfile === 'fallback' && perf.currentDpr < 0.6) {
    return (
      <group position={position} scale={scale} onClick={event => {
        event.stopPropagation();
        onSelectMemory?.(memoryId);
      }}>
        <mesh position={[0, 0.14, 0]}>
          <cylinderGeometry args={[1.25, 1.32, 0.28, 14]} />
          <meshLambertMaterial color={travertineColor} />
        </mesh>
        <mesh position={[0, 0.29, 0]}>
          <cylinderGeometry args={[1.1, 1.1, 0.04, 14]} />
          <meshBasicMaterial color="#5499b0" />
        </mesh>
        <mesh position={[0, 0.81, 0]}>
          <cylinderGeometry args={[0.3, 0.14, 1.02, 10]} />
          <meshLambertMaterial color={travertineColor} />
        </mesh>
      </group>
    );
  }

  return (
    <group position={position} scale={scale}>
      {/* Animated Water Simulation Fountain (UV-scrolled jets & reflective pools + subtle micro-mist) */}
      <UploadedFountainModel
        fallback={
          <>
            <mesh geometry={basinGeom} castShadow receiveShadow raycast={NOOP_RAYCAST}>
              <meshStandardMaterial color={travertineColor} roughness={0.62} metalness={0.06} />
            </mesh>
            <mesh geometry={columnGeom} castShadow receiveShadow raycast={NOOP_RAYCAST}>
              <meshStandardMaterial color={travertineColor} roughness={0.46} metalness={0.08} />
            </mesh>
            <mesh position={[0, 0.36, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NOOP_RAYCAST}>
              <circleGeometry args={[1.48, 40]} />
              <meshStandardMaterial
                color={isLight ? '#7AD0E3' : '#2C6A85'}
                emissive={isLight ? '#489AB0' : '#184A60'}
                emissiveIntensity={isLight ? 0.2 : 0.42}
                roughness={0.08}
                metalness={0.45}
              />
            </mesh>
          </>
        }
      />

      {/* Expanding water splash ripples aligned cleanly to the lower pool */}
      <mesh ref={ripple1Ref} position={[0, 0.23, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NOOP_RAYCAST}>
        <ringGeometry args={[0.88, 0.94, 36]} />
        <meshBasicMaterial color="#E6F8FF" transparent opacity={0.36} depthWrite={false} />
      </mesh>
      <mesh ref={ripple2Ref} position={[0, 0.23, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NOOP_RAYCAST}>
        <ringGeometry args={[0.88, 0.94, 36]} />
        <meshBasicMaterial color="#E6F8FF" transparent opacity={0.36} depthWrite={false} />
      </mesh>

      {/* Delicate top mist plume tucked inside the sculpted fountain crest */}
      <mesh ref={plumeRef} position={[0, 1.98, 0]} raycast={NOOP_RAYCAST}>
        <coneGeometry args={[0.1, 0.24, 14, 1, true]} />
        <meshBasicMaterial color="#EFFBFF" transparent opacity={0.32} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>

      {/* Fine translucent shimmering mist droplets (replaces oversized blobs) */}
      <instancedMesh ref={dropletsRef} args={[undefined, undefined, count]} raycast={NOOP_RAYCAST}>
        <sphereGeometry args={[1, 6, 6]} />
        <meshBasicMaterial color="#EFFBFF" transparent opacity={0.56} depthWrite={false} />
      </instancedMesh>

      {onSelectMemory && (
        <mesh
          position={[0, 1.3, 0]}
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
            onSelectMemory(memoryId);
          }}
        >
          <cylinderGeometry args={[1.65, 1.75, 2.6, 12]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};

// ============================================================================
// 2. INTERACTIVE 3D VICTORIAN STREET LANTERNS (Turned Lathe + Scrollwork)
// ============================================================================
export interface StreetLanternSpec {
  id: string;
  x: number;
  y?: number;
  z: number;
  rotationY?: number;
  variant: 0 | 1 | 2;
}

function createTurnedLampPostGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.22, 0.0),
    new THREE.Vector2(0.21, 0.06),
    new THREE.Vector2(0.16, 0.14),
    new THREE.Vector2(0.12, 0.28),
    new THREE.Vector2(0.14, 0.36),
    new THREE.Vector2(0.065, 0.44),
    new THREE.Vector2(0.045, 1.45),
    new THREE.Vector2(0.08, 1.52),
    new THREE.Vector2(0.035, 1.58),
  ];
  const g = new THREE.LatheGeometry(pts, 18);
  g.computeVertexNormals();
  return g;
}

const SingleLantern3D: React.FC<{
  lantern: StreetLanternSpec;
  lit: boolean;
  isLight: boolean;
  lightSwitchMode: boolean;
  postGeom: THREE.LatheGeometry;
  onToggleLight: (id: string) => void;
  onSelectMemory?: (memoryId: string) => void;
}> = ({ lantern, lit, isLight, lightSwitchMode, postGeom, onToggleLight, onSelectMemory }) => {
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  const ironColor = hovered ? '#5C6672' : '#2C323B';
  const glassColor = lit ? '#FFF2C6' : isLight ? '#8A96A3' : '#3C4756';
  const glassEmissive = lit ? '#FFCA68' : '#000000';
  const emissiveIntensity = lit ? (isLight ? 0.95 : 2.65) : 0;

  return (
    <group position={[lantern.x, 0.29, lantern.z]}>
      {lantern.variant === 0 && (
        <>
          {/* Variant 0: Turned bronze pedestal + twin curved scroll arms */}
          <mesh geometry={postGeom} castShadow raycast={NOOP_RAYCAST}>
            <meshStandardMaterial color={ironColor} roughness={0.42} metalness={0.62} />
          </mesh>
          <mesh position={[-0.14, 1.32, 0]} rotation={[0, 0, 0]} raycast={NOOP_RAYCAST}>
            <torusGeometry args={[0.14, 0.02, 8, 16, Math.PI]} />
            <meshStandardMaterial color={ironColor} roughness={0.42} metalness={0.62} />
          </mesh>
          <mesh position={[0.14, 1.32, 0]} rotation={[0, 0, 0]} raycast={NOOP_RAYCAST}>
            <torusGeometry args={[0.14, 0.02, 8, 16, Math.PI]} />
            <meshStandardMaterial color={ironColor} roughness={0.42} metalness={0.62} />
          </mesh>
          {[-0.27, 0.27].map((ox, i) => (
            <group key={i} position={[ox, 1.56, 0]}>
              <mesh raycast={NOOP_RAYCAST}>
                <cylinderGeometry args={[0.115, 0.08, 0.24, 8]} />
                <meshStandardMaterial
                  color={glassColor}
                  emissive={glassEmissive}
                  emissiveIntensity={emissiveIntensity}
                  roughness={0.18}
                />
              </mesh>
              <mesh position={[0, 0.17, 0]} raycast={NOOP_RAYCAST}>
                <coneGeometry args={[0.145, 0.14, 8]} />
                <meshStandardMaterial color={ironColor} roughness={0.44} metalness={0.6} />
              </mesh>
              <mesh position={[0, 0.26, 0]} raycast={NOOP_RAYCAST}>
                <sphereGeometry args={[0.032, 8, 8]} />
                <meshStandardMaterial color={ironColor} roughness={0.4} metalness={0.65} />
              </mesh>
            </group>
          ))}
        </>
      )}

      {lantern.variant === 1 && (
        <>
          {/* Variant 1: Tall octagonal Victorian streetlamp */}
          <mesh geometry={postGeom} scale={[1, 1.24, 1]} castShadow raycast={NOOP_RAYCAST}>
            <meshStandardMaterial color={ironColor} roughness={0.42} metalness={0.62} />
          </mesh>
          <mesh position={[0, 2.08, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.16, 0.1, 0.3, 8]} />
            <meshStandardMaterial
              color={glassColor}
              emissive={glassEmissive}
              emissiveIntensity={emissiveIntensity}
              roughness={0.18}
            />
          </mesh>
          <mesh position={[0, 2.28, 0]} raycast={NOOP_RAYCAST}>
            <coneGeometry args={[0.21, 0.16, 8]} />
            <meshStandardMaterial color={ironColor} roughness={0.45} metalness={0.6} />
          </mesh>
          <mesh position={[0, 2.38, 0]} raycast={NOOP_RAYCAST}>
            <sphereGeometry args={[0.038, 10, 10]} />
            <meshStandardMaterial color={ironColor} roughness={0.4} metalness={0.65} />
          </mesh>
        </>
      )}

      {lantern.variant === 2 && (
        <>
          {/* Variant 2: Molded bronze filigree pillar garden lantern */}
          <mesh position={[0, 0.08, 0]} castShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.34, 0.16, 0.34]} />
            <meshStandardMaterial color={ironColor} roughness={0.44} metalness={0.58} />
          </mesh>
          <mesh position={[0, 0.56, 0]} castShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.24, 0.84, 0.24]} />
            <meshStandardMaterial color={ironColor} roughness={0.44} metalness={0.58} />
          </mesh>
          <mesh position={[0, 0.58, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.125, 0.125, 0.62, 12]} />
            <meshStandardMaterial
              color={glassColor}
              emissive={glassEmissive}
              emissiveIntensity={emissiveIntensity}
              roughness={0.2}
            />
          </mesh>
          <mesh position={[0, 1.08, 0]} rotation={[0, Math.PI / 4, 0]} raycast={NOOP_RAYCAST}>
            <coneGeometry args={[0.25, 0.22, 4]} />
            <meshStandardMaterial color={ironColor} roughness={0.44} metalness={0.58} />
          </mesh>
          <mesh position={[0, 1.22, 0]} raycast={NOOP_RAYCAST}>
            <sphereGeometry args={[0.042, 10, 10]} />
            <meshStandardMaterial color={ironColor} roughness={0.4} metalness={0.65} />
          </mesh>
        </>
      )}

      {lit && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} raycast={NOOP_RAYCAST}>
          <circleGeometry args={[isLight ? 0.98 : 1.82, 24]} />
          <meshBasicMaterial
            color="#FFD578"
            transparent
            opacity={isLight ? 0.14 : 0.35}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {hovered && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} raycast={NOOP_RAYCAST}>
          <ringGeometry args={[0.28, 0.36, 20]} />
          <meshBasicMaterial color={lit ? '#FFD984' : '#9FB8D4'} transparent opacity={0.9} />
        </mesh>
      )}

      <mesh
        position={[0, 1.15, 0]}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setHovered(false);
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (lightSwitchMode || !onSelectMemory) {
            onToggleLight(lantern.id);
            return;
          }
          onSelectMemory(`elem-${lantern.id}`);
        }}
      >
        <cylinderGeometry args={[0.38, 0.38, 2.3, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
};

// Share geometry and materials across the whole waterfront on limited GPUs.
function SceneryBatch({ items, shape, onPick }: {
  items: { x: number; y: number; z: number; scale: number; color: string }[];
  shape: 'pole' | 'lamp' | 'trunk' | 'crown';
  onPick: (index: number) => void;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  React.useLayoutEffect(() => {
    const batch = mesh.current;
    if (!batch) return;
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    items.forEach(({ x, y, z, scale, color: tint }, index) => {
      batch.setMatrixAt(index, matrix.makeScale(scale, scale, scale).setPosition(x, y, z));
      batch.setColorAt(index, color.set(tint));
    });
    batch.instanceMatrix.needsUpdate = true;
    if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
    batch.computeBoundingSphere();
  }, [items]);
  if (!items.length) return null;
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, items.length]}
      onClick={event => {
        if (event.instanceId === undefined || event.delta > 6) return;
        event.stopPropagation();
        onPick(event.instanceId);
      }}>
      {shape === 'pole' && <cylinderGeometry args={[0.045, 0.085, 1.8, 5]} />}
      {shape === 'lamp' && <octahedronGeometry args={[0.27]} />}
      {shape === 'trunk' && <cylinderGeometry args={[0.09, 0.15, 1.1, 5]} />}
      {shape === 'crown' && <dodecahedronGeometry args={[0.74]} />}
      {shape === 'lamp' ? <meshBasicMaterial /> : <meshLambertMaterial flatShading />}
    </instancedMesh>
  );
}

export const InteractiveStreetLanterns: React.FC<{
  lanterns: StreetLanternSpec[];
  elementLights: Record<string, boolean>;
  themeMode: 'dark' | 'light';
  lightSwitchMode?: boolean;
  onToggleLight: (id: string) => void;
  onSelectMemory?: (memoryId: string) => void;
}> = ({
  lanterns,
  elementLights,
  themeMode,
  lightSwitchMode = false,
  onToggleLight,
  onSelectMemory,
}) => {
  const isLight = themeMode === 'light';
  const postGeom = useMemo(() => createTurnedLampPostGeometry(), []);
  const moscowLamps = useMemo(
    () =>
      lanterns.map((l) => ({
        id: l.id,
        x: l.x,
        y: l.y ?? 0.285,
        z: l.z,
        rotationY: l.rotationY ?? 0,
        lit: elementLights[l.id] ?? true,
      })),
    [lanterns, elementLights]
  );

  useEffect(() => {
    return () => {
      postGeom.dispose();
    };
  }, [postGeom]);

  const { spec } = usePerformanceProfile();
  if (spec.assetDetailLevel !== 'full') {
    const pick = (i: number) => {
      const id = lanterns[i].id;
      if (lightSwitchMode || !onSelectMemory) onToggleLight(id);
      else onSelectMemory('elem-' + id);
    };
    return <>
      <SceneryBatch shape="pole" onPick={pick} items={moscowLamps.map(l => ({
        ...l, y: l.y + 0.9, scale: 1, color: '#485160',
      }))} />
      <SceneryBatch shape="lamp" onPick={pick} items={moscowLamps.map(l => ({
        ...l, y: l.y + 1.87, scale: 1, color: l.lit ? '#ffdc89' : '#485160',
      }))} />
    </>;
  }

  return (
    <group>
      <UploadedMoscowLampsBatch
        lamps={moscowLamps}
        isLight={isLight}
        lightSwitchMode={lightSwitchMode}
        onToggleLight={onToggleLight}
        onSelectMemory={onSelectMemory}
        fallback={
          <>
            {lanterns.map((lantern) => (
              <SingleLantern3D
                key={lantern.id}
                lantern={lantern}
                lit={elementLights[lantern.id] ?? true}
                isLight={isLight}
                lightSwitchMode={lightSwitchMode}
                postGeom={postGeom}
                onToggleLight={onToggleLight}
                onSelectMemory={onSelectMemory}
              />
            ))}
          </>
        }
      />
    </group>
  );
};

// ============================================================================
// 3. LIVING SMOOTH 3D TREES & WIND-BLOWN LEAVES
// ============================================================================
export interface TreeSpec {
  x: number;
  z: number;
  species: 0 | 1 | 2;
  scale: number;
  phase: number;
}

function createOrganicTrunkGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.32, 0.0),
    new THREE.Vector2(0.24, 0.08),
    new THREE.Vector2(0.16, 0.22),
    new THREE.Vector2(0.13, 0.44),
    new THREE.Vector2(0.108, 0.72),
    new THREE.Vector2(0.082, 0.98),
    new THREE.Vector2(0.045, 1.22),
  ];
  const g = new THREE.LatheGeometry(pts, 20);
  g.computeVertexNormals();
  return g;
}

const SingleWindTree3D: React.FC<{
  tree: TreeSpec;
  trunkGeom: THREE.LatheGeometry;
  reducedMotion: boolean;
  calmMode: boolean;
  onSelectMemory?: (memoryId: string) => void;
}> = ({ tree, trunkGeom, reducedMotion, calmMode, onSelectMemory }) => {
  const crownRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    const grp = crownRef.current;
    if (!grp) return;
    if (!reducedMotion && !calmMode) {
      const t = clock.getElapsedTime();
      grp.rotation.z =
        Math.sin(t * 1.15 + tree.phase + tree.x * 0.14) * 0.04 +
        Math.cos(t * 2.1 + tree.phase) * 0.014;
      grp.rotation.x = Math.cos(t * 0.9 + tree.phase) * 0.018;
    } else {
      grp.rotation.z = 0;
      grp.rotation.x = 0;
    }
  });

  const branchColor = tree.species === 1 ? '#57463B' : tree.species === 2 ? '#5E4234' : '#654531';

  return (
    <group position={[tree.x, 0.29, tree.z]} scale={tree.scale}>
      <mesh position={[0, 0.02, 0]} receiveShadow raycast={NOOP_RAYCAST}>
        <cylinderGeometry args={[0.42, 0.54, 0.045, 16]} />
        <meshStandardMaterial color="#3E5E36" roughness={0.95} />
      </mesh>
      <mesh geometry={trunkGeom} castShadow receiveShadow raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color={branchColor} roughness={0.92} />
      </mesh>

      <group ref={crownRef} position={[0, 0.78, 0]}>
        {tree.species === 0 && (
          <>
            {[
              [0, 0.28, 0.84, 0.76, '#3D7E41'],
              [0, 0.68, 0.72, 0.74, '#448B47'],
              [0, 1.08, 0.6, 0.7, '#4C984E'],
              [0, 1.44, 0.46, 0.64, '#55A456'],
              [0, 1.76, 0.3, 0.56, '#5FB25E'],
            ].map(([bx, by, rad, h, col], i) => (
              <mesh key={i} position={[Number(bx), Number(by), 0]} castShadow raycast={NOOP_RAYCAST}>
                <coneGeometry args={[Number(rad), Number(h), 24]} />
                <meshStandardMaterial color={String(col)} roughness={0.84} />
              </mesh>
            ))}
            <mesh position={[0.42, 0.32, 0.24]} castShadow raycast={NOOP_RAYCAST}>
              <sphereGeometry args={[0.3, 18, 14]} />
              <meshStandardMaterial color="#428546" roughness={0.85} />
            </mesh>
            <mesh position={[-0.38, 0.36, -0.22]} castShadow raycast={NOOP_RAYCAST}>
              <sphereGeometry args={[0.28, 18, 14]} />
              <meshStandardMaterial color="#3B7A3E" roughness={0.85} />
            </mesh>
            <mesh position={[0.1, 0.78, -0.34]} castShadow raycast={NOOP_RAYCAST}>
              <sphereGeometry args={[0.26, 16, 12]} />
              <meshStandardMaterial color="#47904A" roughness={0.85} />
            </mesh>
          </>
        )}

        {tree.species === 1 && (
          <>
            <mesh position={[-0.22, 0.24, 0.1]} rotation={[0.2, 0, 0.58]} raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.04, 0.068, 0.58, 12]} />
              <meshStandardMaterial color={branchColor} roughness={0.9} />
            </mesh>
            <mesh position={[0.24, 0.26, -0.08]} rotation={[-0.18, 0, -0.54]} raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.04, 0.068, 0.58, 12]} />
              <meshStandardMaterial color={branchColor} roughness={0.9} />
            </mesh>
            <mesh position={[0.06, 0.28, 0.22]} rotation={[0.5, 0, 0.12]} raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.032, 0.055, 0.48, 10]} />
              <meshStandardMaterial color={branchColor} roughness={0.9} />
            </mesh>
            {[
              [0, 0.64, 0, 0.56, '#C59027'],
              [0.44, 0.52, 0.22, 0.44, '#D39E2F'],
              [-0.44, 0.52, -0.18, 0.44, '#BA8321'],
              [0.2, 0.48, -0.38, 0.42, '#BF8A24'],
              [-0.22, 0.5, 0.38, 0.42, '#CE9A2D'],
              [0.06, 0.98, 0.04, 0.46, '#DCA838'],
              [-0.26, 0.86, -0.16, 0.36, '#CFA031'],
              [0.3, 0.84, 0.14, 0.36, '#D6A334'],
              [0.0, 0.72, 0.42, 0.32, '#DFAC3E'],
            ].map(([fx, fy, fz, fr, fcol], i) => (
              <mesh
                key={i}
                position={[Number(fx), Number(fy), Number(fz)]}
                castShadow
                raycast={NOOP_RAYCAST}
              >
                <sphereGeometry args={[Number(fr), 18, 14]} />
                <meshStandardMaterial color={String(fcol)} roughness={0.85} />
              </mesh>
            ))}
          </>
        )}

        {tree.species === 2 && (
          <>
            <mesh position={[-0.2, 0.28, -0.1]} rotation={[-0.2, 0, 0.52]} raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.032, 0.058, 0.58, 12]} />
              <meshStandardMaterial color={branchColor} roughness={0.9} />
            </mesh>
            <mesh position={[0.22, 0.3, 0.12]} rotation={[0.22, 0, -0.5]} raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.032, 0.058, 0.58, 12]} />
              <meshStandardMaterial color={branchColor} roughness={0.9} />
            </mesh>
            <mesh position={[-0.08, 0.28, 0.22]} rotation={[0.48, 0, -0.12]} raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.028, 0.048, 0.48, 10]} />
              <meshStandardMaterial color={branchColor} roughness={0.9} />
            </mesh>
            {[
              [0, 0.68, 0, 0.52, '#D85334'],
              [-0.42, 0.54, 0.24, 0.4, '#E4683D'],
              [0.42, 0.56, -0.22, 0.4, '#C8472C'],
              [-0.18, 0.58, -0.34, 0.38, '#DF5C38'],
              [0.24, 0.54, 0.32, 0.38, '#E87043'],
              [0, 1.02, 0.06, 0.42, '#EE7948'],
              [-0.24, 0.88, 0.1, 0.34, '#E2623B'],
              [0.26, 0.86, -0.12, 0.32, '#E66D40'],
            ].map(([fx, fy, fz, fr, fcol], i) => (
              <mesh
                key={i}
                position={[Number(fx), Number(fy), Number(fz)]}
                castShadow
                raycast={NOOP_RAYCAST}
              >
                <sphereGeometry args={[Number(fr), 18, 14]} />
                <meshStandardMaterial color={String(fcol)} roughness={0.83} />
              </mesh>
            ))}
          </>
        )}
      </group>
      {onSelectMemory && (
        <mesh
          position={[0, 1.25, 0]}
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
            const key =
              tree.species === 1
                ? 'elem-tree-oak'
                : tree.species === 2
                  ? 'elem-tree-maple'
                  : 'elem-tree-pine';
            onSelectMemory(key);
          }}
        >
          <cylinderGeometry args={[0.72, 0.56, 2.3, 8]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};

interface WindLeafParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  phase: number;
  color: THREE.Color;
}

export const LivingTreesAndWind: React.FC<{
  trees: TreeSpec[];
  reducedMotion: boolean;
  calmMode: boolean;
  onSelectMemory?: (memoryId: string) => void;
}> = ({ trees, reducedMotion, calmMode, onSelectMemory }) => {
  const perf = usePerformanceProfile();
  const baseLeafCount = calmMode ? 55 : 180;
  const leafCount = Math.max(12, Math.round(baseLeafCount * perf.spec.particleDensityScale));
  const leafMeshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const trunkGeom = useMemo(() => createOrganicTrunkGeometry(), []);
  const leafTickRef = useRef(0);
  const leafAccumRef = useRef(0);

  useEffect(() => {
    const mesh = leafMeshRef.current;
    return () => {
      trunkGeom.dispose();
      mesh?.geometry.dispose();
    };
  }, [trunkGeom]);

  const leaves = useMemo<WindLeafParticle[]>(() => {
    const palette = ['#64C45C', '#E6B83E', '#EA6134', '#F29A42', '#7FD476'];
    const arr: WindLeafParticle[] = [];
    for (let i = 0; i < 180; i += 1) {
      const anchor = trees.length > 0 ? trees[i % trees.length] : { x: 0, z: 0 };
      arr.push({
        x: anchor.x + ((i * 19) % 14) - 7,
        y: 0.7 + (i % 9) * 0.42,
        z: anchor.z + ((i * 29) % 14) - 7,
        vx: 0.75 + (i % 5) * 0.22,
        vy: -0.24 - (i % 4) * 0.06,
        vz: 0.35 + ((i % 3) - 1) * 0.18,
        phase: i * 0.73,
        color: new THREE.Color(palette[i % palette.length]),
      });
    }
    return arr;
  }, [trees]);

  useEffect(() => {
    const mesh = leafMeshRef.current;
    if (!mesh) return;
    mesh.count = leafCount;
    for (let i = 0; i < leafCount; i += 1) {
      mesh.setColorAt(i, leaves[i].color);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [leafCount, leaves]);

  useFrame(({ clock }, delta) => {
    const mesh = leafMeshRef.current;
    if (!mesh) return;
    leafAccumRef.current += Math.min(delta, 0.05);
    leafTickRef.current = (leafTickRef.current + 1) % perf.spec.animationTickDivisor;
    if (leafTickRef.current !== 0 && clock.elapsedTime > 0.1) return;

    const dt = Math.min(leafAccumRef.current, 0.12);
    leafAccumRef.current = 0;
    const t = clock.getElapsedTime();

    for (let i = 0; i < leafCount; i += 1) {
      const lf = leaves[i];
      if (!reducedMotion) {
        lf.x += lf.vx * dt;
        lf.z += lf.vz * dt + Math.sin(t * 1.4 + lf.phase) * 0.25 * dt;
        lf.y += lf.vy * dt;
        if (lf.y < 0.32 || lf.x > 64 || lf.z > 58) {
          const anchor = trees.length > 0 ? trees[i % trees.length] : { x: 0, z: 0 };
          lf.x = anchor.x - 1.5 + ((i * 7) % 3);
          lf.z = anchor.z - 1.5 + ((i * 11) % 3);
          lf.y = 3.2 + (i % 4) * 0.45;
        }
      }
      dummy.position.set(lf.x, lf.y, lf.z);
      dummy.rotation.set(t * 1.8 + lf.phase, t * 2.4 + lf.phase, Math.sin(t + lf.phase));
      dummy.scale.set(0.11, 0.028, 0.07);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  const vegDensity = perf.spec.propDensityScale;
  const maxVeg = <T,>(arr: T[]): T[] => {
    if (vegDensity >= 0.99) return arr;
    const step = Math.max(1, Math.round(1 / Math.max(0.25, vegDensity)));
    return arr.filter((_, idx) => idx % step === 0);
  };
  const { bushes, flowers, rocks } = useMemo(() => generateStreetProps(), []);
  const vegetation = useMemo(
    () => ({
      bushes: maxVeg(bushes).map<RealModelInstance>((v) => ({
        position: [v.x, 0.29, v.z],
        rotation: [0, v.yaw, 0],
        scale: v.scale ?? 1,
      })),
      flowers: maxVeg(flowers).map<RealModelInstance>((v) => ({
        position: [v.x, 0.29, v.z],
        rotation: [0, v.yaw, 0],
        scale: v.scale ?? 1,
      })),
      rocks: maxVeg(rocks).map<RealModelInstance>((v) => ({
        position: [v.x, 0.29, v.z],
        rotation: [0, v.yaw, 0],
        scale: v.scale ?? 1,
      })),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bushes, flowers, rocks, vegDensity]
  );

  if (perf.spec.assetDetailLevel !== 'full') {
    const pick = (i: number) => onSelectMemory?.(['elem-tree-pine', 'elem-tree-oak', 'elem-tree-maple'][trees[i].species]);
    return <>
      <SceneryBatch shape="trunk" onPick={pick} items={trees.map(t => ({
        ...t, y: 0.29 + t.scale * 0.55, color: '#81583f',
      }))} />
      <SceneryBatch shape="crown" onPick={pick} items={trees.map(t => ({
        ...t, y: 0.29 + t.scale * 1.38, color: ['#347765', '#739752', '#c27a53'][t.species],
      }))} />
    </>;
  }

  const proceduralTreesFallback = (
    <>
      {trees
        .filter((tree) => tree.species === 0)
        .map((tree, idx) => (
          <SingleWindTree3D
            key={`pine-${idx}`}
            tree={tree}
            trunkGeom={trunkGeom}
            reducedMotion={reducedMotion}
            calmMode={calmMode}
            onSelectMemory={onSelectMemory}
          />
        ))}
      {trees
        .filter((tree) => tree.species !== 0)
        .map((tree, idx) => (
          <SingleWindTree3D
            key={`oak-${idx}`}
            tree={tree}
            trunkGeom={trunkGeom}
            reducedMotion={reducedMotion}
            calmMode={calmMode}
            onSelectMemory={onSelectMemory}
          />
        ))}
    </>
  );

  return (
    <group>
      {/* Uploaded realistic low-poly & big old tree models across all districts (both tiers!) */}
      <UploadedTreesBatch
        trees={trees}
        reducedMotion={reducedMotion}
        calmMode={calmMode}
        onSelectMemory={onSelectMemory}
        fallback={proceduralTreesFallback}
      />

      {/* Optional instanced bushes, flowers, and rocks (render when GLBs exist in realistic tier) */}
      <RealModel
        id="bush"
        instances={vegetation.bushes}
        windSway
        reducedMotion={reducedMotion || calmMode}
        fallback={null}
      />
      <RealModel
        id="flowers"
        instances={vegetation.flowers}
        windSway
        reducedMotion={reducedMotion || calmMode}
        castShadow={false}
        fallback={null}
      />
      <RealModel id="rock" instances={vegetation.rocks} fallback={null} />

      <instancedMesh
        ref={leafMeshRef}
        args={[undefined, undefined, 180]}
        raycast={NOOP_RAYCAST}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.65} />
      </instancedMesh>
    </group>
  );
};

// ============================================================================
// 4. SEPARATE INTER-STATION HARBOR RAILWAY CORRIDOR & TWO-WAY ARTICULATED TRAINS
// ============================================================================
interface StationStopSpec {
  id: string;
  memoryId: string;
  label: string;
  pos: [number, number];
  rotY: number;
  curveU: number;
  pierFrom: [number, number];
  pierTo: [number, number];
}

export const RAIL_CONTROL_POINTS: THREE.Vector3[] = [
  new THREE.Vector3(-35.2, 0.4, 12.2), // West Terminal (Forgotten Harbor)
  new THREE.Vector3(-35.4, 0.4, -1.5),
  new THREE.Vector3(-35.0, 0.4, -15.5),
  new THREE.Vector3(-30.5, 0.4, -28.0),
  new THREE.Vector3(-18.0, 0.4, -31.8),
  new THREE.Vector3(1.0, 0.4, -32.4), // North Terminal (Childhood & Bonds)
  new THREE.Vector3(14.8, 0.4, -30.5),
  new THREE.Vector3(27.5, 0.4, -23.5),
  new THREE.Vector3(35.6, 0.4, -14.5),
  new THREE.Vector3(36.0, 0.4, -9.0), // East Terminal (Learning Quarter)
  new THREE.Vector3(35.8, 0.4, 3.5),
  new THREE.Vector3(34.4, 0.4, 15.0), // South-East Terminal (Dream Harbor)
];

export const HARBOR_STATIONS: StationStopSpec[] = [
  {
    id: 'west',
    memoryId: 'elem-station-west',
    label: 'Forgotten Harbor West Terminal',
    pos: [-35.2, 12.2],
    rotY: Math.PI / 2,
    curveU: 0.02,
    pierFrom: [-33.6, 12.0],
    pierTo: [-29.0, 12.0],
  },
  {
    id: 'north',
    memoryId: 'elem-station-north',
    label: 'Bonds & Childhood North Terminal',
    pos: [1.0, -32.4],
    rotY: 0,
    curveU: 0.43,
    pierFrom: [1.0, -30.9],
    pierTo: [1.0, -26.4],
  },
  {
    id: 'east',
    memoryId: 'elem-station-east',
    label: 'Learning Quarter East Terminal',
    pos: [36.0, -9.0],
    rotY: -Math.PI / 2,
    curveU: 0.77,
    pierFrom: [34.4, -9.0],
    pierTo: [29.8, -9.0],
  },
  {
    id: 'south-east',
    memoryId: 'elem-station-east',
    label: 'Dream Harbor Observatory Terminal',
    pos: [34.4, 15.0],
    rotY: -Math.PI / 2,
    curveU: 0.97,
    pierFrom: [32.9, 15.0],
    pierTo: [28.8, 15.0],
  },
];

function smoothStep(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

/**
 * Computes two-way shuttle progress `u` (0.02 .. 0.97) with realistic station stops & dwell.
 * Outbound: Station 1 -> Station 2 -> Station 3 -> Station 4.
 * Inbound: Station 4 -> Station 3 -> Station 2 -> Station 1 (never teleporting).
 */
export function sampleStationShuttle(
  elapsed: number,
  cycleSeconds: number,
  phaseOffset: number
): { u: number; forward: boolean; dockedAtStop: number | null } {
  const cyc = ((elapsed / cycleSeconds + phaseOffset) % 1 + 1) % 1;
  const half = cyc < 0.5 ? cyc * 2 : (1 - cyc) * 2; // 0 -> 1 outbound, 1 -> 0 inbound
  const forward = cyc < 0.5;

  // Piecewise itinerary with station dwells:
  // Stop1 [0.00..0.06]=0.02 -> Leg1 [0.06..0.34] -> Stop2 [0.34..0.41]=0.43
  // -> Leg2 [0.41..0.68] -> Stop3 [0.68..0.75]=0.77 -> Leg3 [0.75..0.94] -> Stop4 [0.94..1.00]=0.97
  if (half < 0.06) return { u: 0.02, forward, dockedAtStop: 0 };
  if (half < 0.34) return { u: 0.02 + smoothStep((half - 0.06) / 0.28) * 0.41, forward, dockedAtStop: null };
  if (half < 0.41) return { u: 0.43, forward, dockedAtStop: 1 };
  if (half < 0.68) return { u: 0.43 + smoothStep((half - 0.41) / 0.27) * 0.34, forward, dockedAtStop: null };
  if (half < 0.75) return { u: 0.77, forward, dockedAtStop: 2 };
  if (half < 0.94) return { u: 0.77 + smoothStep((half - 0.75) / 0.19) * 0.2, forward, dockedAtStop: null };
  return { u: 0.97, forward, dockedAtStop: 3 };
}

function sampleOffsetRailPoint(
  curve: THREE.CatmullRomCurve3,
  u: number,
  lateralOffset: number
): { pos: THREE.Vector3; tangent: THREE.Vector3 } {
  const safeU = Math.max(0.001, Math.min(0.999, u));
  const pt = curve.getPointAt(safeU);
  const tan = curve.getTangentAt(safeU).normalize();
  const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
  return {
    pos: pt.addScaledVector(right, lateralOffset),
    tangent: tan,
  };
}

const EXPRESS_VARIANTS: readonly TrainCarVariant[] = ['steam-loco', 'heritage-wagon', 'heritage-wagon'];
const COMMUTER_VARIANTS: readonly TrainCarVariant[] = ['pack-loco', 'pack-wagon-1', 'pack-wagon-2'];

export const LivingStationsAndTrains: React.FC<{
  reducedMotion: boolean;
  isLight: boolean;
  sceneTransforms?: Record<string, SceneItemTransform>;
  onSelectMemory?: (memoryId: string) => void;
}> = ({ reducedMotion, isLight, sceneTransforms, onSelectMemory }) => {
  const expressCarRefs = useRef<Array<THREE.Group | null>>([]);
  const commuterCarRefs = useRef<Array<THREE.Group | null>>([]);
  const signalRefs = useRef<Array<THREE.Mesh | null>>([]);
  const piersMeshRef = useRef<THREE.InstancedMesh>(null);

  const railCurve = useMemo(() => new THREE.CatmullRomCurve3(RAIL_CONTROL_POINTS, false, 'catmullrom', 0.45), []);
  const trackHalfSep = 0.56;

  // Precompute continuous non-overlapping viaduct ribbon, water piers & modular rail track placements
  const { viaductGeometry, pierSamples, railSegments, railLength } = useMemo(() => {
    const ribbonSteps = 160;
    const halfWidth = 1.18;
    const deckTopY = 0.41;
    const deckBotY = 0.27;
    const pierCount = 32;
    const length = railCurve.getLength();

    // Build ONE continuous closed viaduct ribbon geometry (zero overlapping deck faces / zero Z-fighting)
    const positions: number[] = [];
    const normals: number[] = [];
    const indices: number[] = [];
    const addQuad = (
      a: THREE.Vector3,
      b: THREE.Vector3,
      c: THREE.Vector3,
      d: THREE.Vector3,
      n: THREE.Vector3
    ) => {
      const base = positions.length / 3;
      for (const p of [a, b, c, d]) {
        positions.push(p.x, p.y, p.z);
        normals.push(n.x, n.y, n.z);
      }
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };

    const rings: Array<{ lTop: THREE.Vector3; rTop: THREE.Vector3; lBot: THREE.Vector3; rBot: THREE.Vector3; right: THREE.Vector3 }> = [];
    for (let i = 0; i <= ribbonSteps; i += 1) {
      const u = i / ribbonSteps;
      const pt = railCurve.getPointAt(u);
      const tan = railCurve.getTangentAt(u).normalize();
      const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      rings.push({
        lTop: new THREE.Vector3(pt.x - right.x * halfWidth, deckTopY, pt.z - right.z * halfWidth),
        rTop: new THREE.Vector3(pt.x + right.x * halfWidth, deckTopY, pt.z + right.z * halfWidth),
        lBot: new THREE.Vector3(pt.x - right.x * halfWidth, deckBotY, pt.z - right.z * halfWidth),
        rBot: new THREE.Vector3(pt.x + right.x * halfWidth, deckBotY, pt.z + right.z * halfWidth),
        right,
      });
    }
    const up = new THREE.Vector3(0, 1, 0);
    const down = new THREE.Vector3(0, -1, 0);
    for (let i = 0; i < ribbonSteps; i += 1) {
      const a = rings[i];
      const b = rings[i + 1];
      addQuad(a.lTop, a.rTop, b.rTop, b.lTop, up);
      addQuad(a.rBot, a.lBot, b.lBot, b.rBot, down);
      addQuad(a.lBot, a.lTop, b.lTop, b.lBot, a.right.clone().negate());
      addQuad(a.rTop, a.rBot, b.rBot, b.rTop, a.right);
    }
    const deckGeo = new THREE.BufferGeometry();
    deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    deckGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    deckGeo.setIndex(indices);
    deckGeo.computeBoundingSphere();

    const piers: Array<{ x: number; z: number }> = [];
    for (let i = 0; i < pierCount; i += 1) {
      const u = i / (pierCount - 1);
      const pt = railCurve.getPointAt(u);
      piers.push({ x: pt.x, z: pt.z });
    }

    // Tile modular 1.60m rail-track-segment GLB every ~1.52m along both parallel tracks (slight overlap prevents curve seams)
    const segCount = Math.max(2, Math.ceil(length / 1.52));
    const segments: RailTrackSegmentPlacement[] = [];
    for (const lateral of [-trackHalfSep, trackHalfSep]) {
      for (let i = 0; i < segCount; i += 1) {
        const u = i / (segCount - 1);
        const s = sampleOffsetRailPoint(railCurve, u, lateral);
        segments.push({
          x: s.pos.x,
          y: 0.412,
          z: s.pos.z,
          yaw: Math.atan2(s.tangent.x, s.tangent.z),
        });
      }
    }

    return { viaductGeometry: deckGeo, pierSamples: piers, railSegments: segments, railLength: length };
  }, [railCurve]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    if (piersMeshRef.current) {
      pierSamples.forEach((p, i) => {
        dummy.position.set(p.x, 0.05, p.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.32, 0.62, 0.32);
        dummy.updateMatrix();
        piersMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      piersMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [pierSamples]);

  useEffect(() => {
    return () => {
      viaductGeometry.dispose();
    };
  }, [viaductGeometry]);

  const placeArticulatedTrain = (
    refs: Array<THREE.Group | null>,
    centerU: number,
    forward: boolean,
    trackLateral: number,
    leadGapMeters: number,
    tailGapMeters: number
  ) => {
    const leadU = leadGapMeters / railLength;
    const tailU = tailGapMeters / railLength;
    // Clamp center so the outer cars never bunch up at track endpoints (u=0 or u=1)
    const minMargin = Math.max(leadU, tailU) + 0.004;
    const safeCenterU = Math.max(minMargin, Math.min(1 - minMargin, centerU));
    // Order cars along direction of travel: index 0 = leading locomotive, 1 = middle wagon, 2 = trailing wagon
    const offsets = forward ? [leadU, 0, -tailU] : [-leadU, 0, tailU];
    refs.forEach((carGroup, idx) => {
      if (!carGroup) return;
      const sample = sampleOffsetRailPoint(railCurve, safeCenterU + offsets[idx], trackLateral);
      // Rail head top = 0.412 + 0.077 = 0.489 -> seat wheels solidly at 0.486
      carGroup.position.set(sample.pos.x, 0.486, sample.pos.z);
      const dirSign = forward ? 1 : -1;
      const yaw = Math.atan2(sample.tangent.x * dirSign, sample.tangent.z * dirSign);
      carGroup.rotation.set(0, yaw, 0);
    });
  };

  useFrame(({ clock }) => {
    const t = reducedMotion ? 19 : clock.getElapsedTime();
    const s1 = sampleStationShuttle(t, 44, 0.0);
    const s2 = sampleStationShuttle(t, 44, 0.5); // Opposite schedule passing smoothly on Track B!

    // Track A: steam-loco (len 2.65) + 2x heritage-wagon (len 2.24)
    placeArticulatedTrain(expressCarRefs.current, s1.u, s1.forward, -trackHalfSep, 2.60, 2.40);
    // Track B: pack-loco (len 1.61) + tanker wagon (len 1.74) + boxcar wagon (len 1.54)
    placeArticulatedTrain(commuterCarRefs.current, s2.u, s2.forward, trackHalfSep, 1.82, 1.78);

    signalRefs.current.forEach((sig, i) => {
      if (!sig) return;
      const docked = s1.dockedAtStop === i || s2.dockedAtStop === i;
      const approaching =
        Math.abs(s1.u - HARBOR_STATIONS[i].curveU) < 0.08 ||
        Math.abs(s2.u - HARBOR_STATIONS[i].curveU) < 0.08;
      (sig.material as THREE.MeshStandardMaterial).emissive.set(
        docked ? '#5AE27C' : approaching ? '#FFAA44' : '#7CA6D8'
      );
    });
  });

  const railTrackFallback = useMemo(() => (
    <group>
      {[-trackHalfSep - 0.24, -trackHalfSep + 0.24, trackHalfSep - 0.24, trackHalfSep + 0.24].map((lat) => (
        <mesh key={`rfall-${lat}`} position={[0, 0.45, 0]} visible={false} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.05, 0.05, 0.05]} />
          <meshStandardMaterial color="#B5C4D4" />
        </mesh>
      ))}
    </group>
  ), [trackHalfSep]);

  return (
    <group>
      {/* Elevated Harbor Stone Viaduct Continuous Ribbon Deck & Water Piers (zero Z-fighting) */}
      <mesh geometry={viaductGeometry} castShadow receiveShadow raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color={isLight ? '#8F969E' : '#3B4450'} roughness={0.86} />
      </mesh>
      <instancedMesh ref={piersMeshRef} args={[undefined, undefined, pierSamples.length]} castShadow raycast={NOOP_RAYCAST}>
        <cylinderGeometry args={[1, 1.35, 1, 10]} />
        <meshStandardMaterial color={isLight ? '#788490' : '#4E5B68'} roughness={0.9} />
      </instancedMesh>

      {/* Dual Curved Parallel Modular Rail Tracks (Track A & Track B) */}
      <UploadedRailTrackBatch segments={railSegments} fallback={railTrackFallback} />

      {/* Four Dedicated Heritage Harbor Stations + Pedestrian Footbridges Linking to District Avenues */}
      {HARBOR_STATIONS.map((st, idx) => {
        const mx = (st.pierFrom[0] + st.pierTo[0]) / 2;
        const mz = (st.pierFrom[1] + st.pierTo[1]) / 2;
        const dx = st.pierTo[0] - st.pierFrom[0];
        const dz = st.pierTo[1] - st.pierFrom[1];
        const len = Math.hypot(dx, dz);
        const angle = Math.atan2(dx, dz);

        return (
          <group key={st.id}>
            {/* Stone & Timber Passenger Footbridge linking Station to District Edge */}
            <group position={[mx, 0.25, mz]} rotation={[0, angle, 0]}>
              <mesh receiveShadow raycast={NOOP_RAYCAST}>
                <boxGeometry args={[1.45, 0.14, len + 0.4]} />
                <meshStandardMaterial color={isLight ? '#C9D2DA' : '#8594A2'} roughness={0.84} />
              </mesh>
              <mesh position={[-0.65, 0.16, 0]} raycast={NOOP_RAYCAST}>
                <boxGeometry args={[0.1, 0.14, len + 0.3]} />
                <meshStandardMaterial color="#B5BDC6" roughness={0.8} />
              </mesh>
              <mesh position={[0.65, 0.16, 0]} raycast={NOOP_RAYCAST}>
                <boxGeometry args={[0.1, 0.14, len + 0.3]} />
                <meshStandardMaterial color="#B5BDC6" roughness={0.8} />
              </mesh>
            </group>

            {/* Sholashahar Rail Station (Chittagong) Terminal aligned alongside live harbor viaduct */}
            {(() => {
              const tf = resolveSceneItemTransform(
                sceneTransforms,
                `station-${st.id}`,
                st.pos[0],
                st.pos[1],
                st.rotY,
                1
              );
              return (
            <group
              position={[tf.x, 0.32, tf.z]}
              rotation={[0, tf.rotation, 0]}
              scale={tf.scale}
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
                onSelectMemory?.(st.memoryId);
              }}
            >
              <group position={[0, -0.02, 0.25]}>
                <UploadedStationModel
                  isLight={isLight}
                  fallback={
                    <>
                      <mesh position={[0, 0.08, -1.8]} receiveShadow>
                        <boxGeometry args={[4.5, 0.28, 1.85]} />
                        <meshStandardMaterial color={isLight ? '#D4CBC0' : '#485564'} roughness={0.85} />
                      </mesh>
                      <mesh position={[0, 1.24, -1.8]} rotation={[0, 0, Math.PI / 2]} scale={[0.45, 1, 1.04]} castShadow>
                        <cylinderGeometry args={[1.05, 1.05, 4.7, 24, 1, false, -Math.PI / 2, Math.PI]} />
                        <meshStandardMaterial color="#BA654C" roughness={0.54} />
                      </mesh>
                    </>
                  }
                />
              </group>
              {/* Animated railway signal light at platform approach */}
              <mesh position={[3.9, 0.95, -1.25]}>
                <cylinderGeometry args={[0.04, 0.05, 1.5, 8]} />
                <meshStandardMaterial color="#27303A" />
              </mesh>
              <mesh
                ref={(el) => {
                  signalRefs.current[idx] = el;
                }}
                position={[3.9, 1.74, -1.25]}
              >
                <sphereGeometry args={[0.12, 10, 10]} />
                <meshStandardMaterial color="#5AE27C" emissive="#5AE27C" emissiveIntensity={2.0} />
              </mesh>
              {/* Generous click hitbox covering station building and platform */}
              <mesh position={[0, 0.85, -2.0]}>
                <boxGeometry args={[9.2, 1.7, 3.0]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>
            </group>
              );
            })()}
          </group>
        );
      })}

      {/* Train 1: Steam Valley Railroad Express (Steam Loco + 2 Heritage Wagons on Track A) */}
      <group>
        {EXPRESS_VARIANTS.map((variant, carIdx) => {
          const isEnd = carIdx !== 1;
          const noseSign = carIdx === 0 ? 1 : -1;
          const boxFallback = (
            <>
              <mesh position={[0, 0.24, 0]} castShadow raycast={NOOP_RAYCAST}>
                <boxGeometry args={[0.68, 0.4, 2.25]} />
                <meshStandardMaterial color="#EFF4F9" roughness={0.32} metalness={0.08} />
              </mesh>
              <mesh position={[0, 0.14, 0]} raycast={NOOP_RAYCAST}>
                <boxGeometry args={[0.7, 0.17, 2.27]} />
                <meshStandardMaterial color="#1F63B6" roughness={0.32} />
              </mesh>
              {isEnd && (
                <mesh position={[0, 0.22, noseSign * 1.4]} raycast={NOOP_RAYCAST}>
                  <sphereGeometry args={[0.08, 8, 8]} />
                  <meshBasicMaterial color="#FFF6D4" />
                </mesh>
              )}
            </>
          );
          return (
            <group
              key={`express-car-${carIdx}`}
              ref={(el) => {
                expressCarRefs.current[carIdx] = el;
              }}
            >
              <UploadedTrainCarModel variant={variant} isLight={isLight} fallback={boxFallback} />
              {onSelectMemory && (
                <mesh
                  position={[0, 0.32, 0]}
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
                    onSelectMemory('elem-train-express');
                  }}
                >
                  <boxGeometry args={[0.85, 0.78, carIdx === 0 ? 2.75 : 2.35]} />
                  <meshBasicMaterial transparent opacity={0} depthWrite={false} />
                </mesh>
              )}
            </group>
          );
        })}
      </group>

      {/* Train 2: Industrial Steam Commuter (Low-Poly Pack Loco + Tanker + Boxcar on Track B) */}
      <group>
        {COMMUTER_VARIANTS.map((variant, carIdx) => {
          const isEnd = carIdx !== 1;
          const noseSign = carIdx === 0 ? 1 : -1;
          const boxFallback = (
            <>
              <mesh position={[0, 0.23, 0]} castShadow raycast={NOOP_RAYCAST}>
                <boxGeometry args={[0.66, 0.39, 1.65]} />
                <meshStandardMaterial color="#EEE5D8" roughness={0.38} />
              </mesh>
              <mesh position={[0, 0.13, 0]} raycast={NOOP_RAYCAST}>
                <boxGeometry args={[0.68, 0.16, 1.67]} />
                <meshStandardMaterial color="#C94142" roughness={0.36} />
              </mesh>
              {isEnd && (
                <mesh position={[0, 0.21, noseSign * 1.0]} raycast={NOOP_RAYCAST}>
                  <sphereGeometry args={[0.08, 8, 8]} />
                  <meshBasicMaterial color="#FFF3CF" />
                </mesh>
              )}
            </>
          );
          return (
            <group
              key={`commuter-car-${carIdx}`}
              ref={(el) => {
                commuterCarRefs.current[carIdx] = el;
              }}
            >
              <UploadedTrainCarModel variant={variant} isLight={isLight} fallback={boxFallback} />
              {onSelectMemory && (
                <mesh
                  position={[0, 0.32, 0]}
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
                    onSelectMemory('elem-train-commuter');
                  }}
                >
                  <boxGeometry args={[0.85, 0.78, 1.85]} />
                  <meshBasicMaterial transparent opacity={0} depthWrite={false} />
                </mesh>
              )}
            </group>
          );
        })}
      </group>
    </group>
  );
};

// ============================================================================
// 4b. ARCHITECTURAL HINGED DOOR PORTALS (Swing open smoothly when entered)
// ============================================================================
export const BuildingDoorPortals: React.FC<{
  buildings?: CityBuilding[];
  customBridges?: PlotBridgeSpec[];
  reducedMotion: boolean;
}> = ({ buildings = [], customBridges = [], reducedMotion }) => {
  const world = useMemo(
    () => buildWorldColliders({ buildings, customBridges, includeDoorways: true }),
    [buildings, customBridges]
  );
  const hingeRefs = useRef<Array<THREE.Group | null>>([]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const now = clock.elapsedTime;
    const damp = Math.min(1, dt * 9.5);
    world.doorways.forEach((dw, idx) => {
      const hinge = hingeRefs.current[idx];
      if (!hinge) return;
      const st = doorwayRegistry.getState(dw.colliderId);
      const wantAngle = !reducedMotion && now < st.openUntil ? Math.PI * 0.56 : 0;
      st.angle += (wantAngle - st.angle) * damp;
      // Rotate negative Y around left jamb hinge so leaf swings outward along +Z
      hinge.rotation.y = -st.angle;
    });
  });

  return (
    <group>
      {world.doorways.map((dw, idx) => {
        const leafW = dw.halfWidth * 1.84;
        const frameW = leafW + 0.08;
        const doorH = dw.height;
        const frameColor =
          dw.kind === 'mosque' ? '#DDD4C3' : dw.kind === 'campus' ? '#4B3224' : '#3E281B';
        const leafColor =
          dw.kind === 'mosque' ? '#C79B5B' : dw.kind === 'store' ? '#58786C' : '#73482C';

        return (
          <group key={dw.id} position={[dw.x, 0.29, dw.z]} rotation={[0, dw.yaw, 0]}>
            {/* Raised stone threshold sill */}
            <mesh position={[0, 0.014, 0.11]} receiveShadow raycast={NOOP_RAYCAST}>
              <boxGeometry args={[frameW + 0.08, 0.028, 0.22]} />
              <meshStandardMaterial color="#C8BEB2" roughness={0.86} />
            </mesh>

            {/* Dark interior vestibule backdrop + subtle warm transom glow */}
            <mesh position={[0, doorH * 0.5, 0.022]} raycast={NOOP_RAYCAST}>
              <planeGeometry args={[leafW, doorH]} />
              <meshBasicMaterial color="#0D1117" />
            </mesh>
            <mesh position={[0, doorH - 0.07, 0.028]} raycast={NOOP_RAYCAST}>
              <planeGeometry args={[leafW * 0.78, 0.09]} />
              <meshStandardMaterial
                color="#FFE6AE"
                emissive="#FFB957"
                emissiveIntensity={0.68}
                roughness={0.4}
              />
            </mesh>

            {/* Left & Right jambs + top lintel proudly framing the doorway */}
            <mesh position={[-frameW * 0.5, doorH * 0.5 + 0.02, 0.048]} raycast={NOOP_RAYCAST}>
              <boxGeometry args={[0.046, doorH + 0.04, 0.095]} />
              <meshStandardMaterial color={frameColor} roughness={0.78} />
            </mesh>
            <mesh position={[frameW * 0.5, doorH * 0.5 + 0.02, 0.048]} raycast={NOOP_RAYCAST}>
              <boxGeometry args={[0.046, doorH + 0.04, 0.095]} />
              <meshStandardMaterial color={frameColor} roughness={0.78} />
            </mesh>
            <mesh position={[0, doorH + 0.042, 0.052]} raycast={NOOP_RAYCAST}>
              <boxGeometry args={[frameW + 0.07, 0.056, 0.11]} />
              <meshStandardMaterial color={frameColor} roughness={0.76} />
            </mesh>

            {/* Hinged wooden door leaf with recessed panel and brass knob */}
            <group
              ref={(el) => {
                hingeRefs.current[idx] = el;
              }}
              position={[-leafW * 0.5, 0.026, 0.056]}
            >
              <mesh position={[leafW * 0.5, (doorH - 0.02) * 0.5, 0]} raycast={NOOP_RAYCAST}>
                <boxGeometry args={[leafW, doorH - 0.02, 0.028]} />
                <meshStandardMaterial color={leafColor} roughness={0.66} />
              </mesh>
              <mesh position={[leafW * 0.5, (doorH - 0.02) * 0.56, 0.015]} raycast={NOOP_RAYCAST}>
                <boxGeometry args={[leafW * 0.66, (doorH - 0.02) * 0.54, 0.008]} />
                <meshStandardMaterial color={frameColor} roughness={0.74} />
              </mesh>
              <mesh position={[leafW * 0.84, doorH * 0.45, 0.024]} raycast={NOOP_RAYCAST}>
                <sphereGeometry args={[0.018, 8, 6]} />
                <meshStandardMaterial color="#D8B24C" metalness={0.72} roughness={0.28} />
              </mesh>
            </group>
          </group>
        );
      })}
    </group>
  );
};

// ============================================================================
// 5. ROAD-FOLLOWING ARTICULATED CITIZENS (Strolling, House Entry, Meeting & Talking)
// ============================================================================
type CitizenSegment = {
  from: [number, number];
  to: [number, number];
  duration: number;
  mode: 'walk' | 'pause' | 'talk' | 'open_door' | 'enter_door' | 'inside' | 'open_door_out' | 'exit_door';
  lookAt?: [number, number];
  isBridge?: boolean;
  doorColliderId?: string;
};

interface CitizenActorSpec {
  id: string;
  shirtColor: string;
  pantsColor: string;
  skinColor: string;
  hairColor: string;
  style: 'coat' | 'panjabi' | 'saree';
  accessory: 'none' | 'satchel' | 'umbrella';
  phaseOffset: number;
  doorTargetId?: string;
  segments: CitizenSegment[];
}

function makeDoorVisitSegments(
  porchPt: [number, number],
  insidePt: [number, number],
  doorColliderId: string,
  exitLookAt: [number, number],
  insideSeconds = 2.8
): CitizenSegment[] {
  return [
    { from: porchPt, to: porchPt, duration: 0.48, mode: 'open_door', lookAt: insidePt, doorColliderId },
    { from: porchPt, to: insidePt, duration: 1.0, mode: 'enter_door', lookAt: insidePt, doorColliderId },
    { from: insidePt, to: insidePt, duration: insideSeconds, mode: 'inside', lookAt: insidePt, doorColliderId },
    { from: insidePt, to: insidePt, duration: 0.45, mode: 'open_door_out', lookAt: exitLookAt, doorColliderId },
    { from: insidePt, to: porchPt, duration: 1.0, mode: 'exit_door', lookAt: exitLookAt, doorColliderId },
  ];
}

function routeCitizenSegments(
  world: WorldColliders,
  segs: CitizenSegment[],
  radius = 0.22,
  bypassBoxId?: string | null
): CitizenSegment[] {
  const out: CitizenSegment[] = [];
  for (const seg of segs) {
    if (seg.mode !== 'walk' || seg.isBridge) {
      out.push(seg);
      continue;
    }
    const pts = routeSegmentAroundWorld(
      world,
      seg.from[0],
      seg.from[1],
      seg.to[0],
      seg.to[1],
      radius,
      bypassBoxId
    );
    if (pts.length <= 2) {
      out.push(seg);
      continue;
    }
    const totalLen = Math.max(
      0.01,
      pts.slice(0, -1).reduce((s, p, i) => s + Math.hypot(pts[i + 1][0] - p[0], pts[i + 1][1] - p[1]), 0)
    );
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      out.push({
        ...seg,
        from: a,
        to: b,
        duration: Math.max(0.25, seg.duration * (len / totalLen)),
      });
    }
  }
  return out;
}

function buildDistrictHouseVisitSegments(
  districtId: DistrictId,
  targetBuilding: CityBuilding | undefined,
  fallbackRoadEnd: [number, number],
  laneOffset: number,
  world?: WorldColliders
): CitizenSegment[] {
  const fp = DISTRICT_FOOTPRINTS[districtId];
  const startRoad: [number, number] = [fp.centerX - 6.8, fp.centerZ + laneOffset];
  const crossJunction: [number, number] = [fp.centerX + laneOffset, fp.centerZ + laneOffset];

  if (!targetBuilding) {
    return [
      { from: startRoad, to: crossJunction, duration: 5.0, mode: 'walk' },
      { from: crossJunction, to: fallbackRoadEnd, duration: 4.5, mode: 'walk' },
      { from: fallbackRoadEnd, to: crossJunction, duration: 4.5, mode: 'walk' },
      { from: crossJunction, to: startRoad, duration: 5.0, mode: 'walk' },
    ];
  }

  const door = world?.doorways.find((d) => d.colliderId === targetBuilding.id);
  const bx = targetBuilding.posX;
  const bz = targetBuilding.posZ;
  const roadJoinX = Math.abs(bx - fp.centerX) > Math.abs(bz - fp.centerZ);

  let porchPt: [number, number];
  let doorInside: [number, number];
  if (door) {
    porchPt = [door.x + door.nx * 0.68, door.z + door.nz * 0.68];
    doorInside = [door.x - door.nx * 0.28, door.z - door.nz * 0.28];
  } else {
    const roughJoin: [number, number] = roadJoinX
      ? [bx, fp.centerZ + (bz > fp.centerZ ? 0.55 : -0.55)]
      : [fp.centerX + (bx > fp.centerX ? 0.55 : -0.55), bz];
    const dx = bx - roughJoin[0];
    const dz = bz - roughJoin[1];
    const dist = Math.max(1.2, Math.hypot(dx, dz));
    porchPt = [
      roughJoin[0] + (dx / dist) * Math.max(0.5, dist - 0.92),
      roughJoin[1] + (dz / dist) * Math.max(0.5, dist - 0.92),
    ];
    doorInside = [
      roughJoin[0] + (dx / dist) * Math.max(0.7, dist - 0.35),
      roughJoin[1] + (dz / dist) * Math.max(0.7, dist - 0.35),
    ];
  }

  const joinPt: [number, number] = roadJoinX
    ? [porchPt[0], fp.centerZ + (porchPt[1] > fp.centerZ ? 0.55 : -0.55)]
    : [fp.centerX + (porchPt[0] > fp.centerX ? 0.55 : -0.55), porchPt[1]];

  const bypassStart: [number, number] = roadJoinX
    ? [fp.centerX + (bx > fp.centerX ? 1.8 : -1.8), fp.centerZ + (bz > fp.centerZ ? 0.55 : -0.55)]
    : [fp.centerX + (bx > fp.centerX ? 0.55 : -0.55), fp.centerZ + (bz > fp.centerZ ? 1.8 : -1.8)];

  return [
    { from: bypassStart, to: joinPt, duration: 3.6, mode: 'walk' },
    { from: joinPt, to: porchPt, duration: 2.0, mode: 'walk' },
    ...makeDoorVisitSegments(porchPt, doorInside, targetBuilding.id, joinPt, 3.0),
    { from: porchPt, to: joinPt, duration: 2.0, mode: 'walk' },
    { from: joinPt, to: bypassStart, duration: 3.6, mode: 'walk' },
    { from: bypassStart, to: fallbackRoadEnd, duration: 3.2, mode: 'walk' },
    { from: fallbackRoadEnd, to: bypassStart, duration: 3.2, mode: 'walk' },
  ];
}


const mutedColorCache = new Map<string, string>();
/** Tones saturated palette colours toward natural, believable clothing colours. */
function naturalColor(hex: string, sat = 0.6, light = 0.92): string {
  const key = `${hex}|${sat}|${light}`;
  const hit = mutedColorCache.get(key);
  if (hit) return hit;
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s * sat, hsl.l * light);
  const out = `#${c.getHexString()}`;
  mutedColorCache.set(key, out);
  return out;
}

export function buildCitizenActors(
  buildings: CityBuilding[],
  extraBridges: PlotBridgeSpec[] = [],
  existingWorld?: WorldColliders
): CitizenActorSpec[] {
  const world =
    existingWorld ??
    buildWorldColliders({ buildings, customBridges: extraBridges, includeDoorways: true });
  const pickInDistrict = (d: DistrictId, idx = 0) =>
    buildings.filter((b) => b.districtId === d && b.status !== 'pending')[idx];
  const doorFor = (colliderId: string) => world.doorways.find((d) => d.colliderId === colliderId);

  const westStoreDoor = doorFor('plaza-store-west');
  const westPorch: [number, number] = westStoreDoor
    ? [westStoreDoor.x + westStoreDoor.nx * 0.68, westStoreDoor.z + westStoreDoor.nz * 0.68]
    : [-2.6, -2.5];
  const westInside: [number, number] = westStoreDoor
    ? [westStoreDoor.x - westStoreDoor.nx * 0.28, westStoreDoor.z - westStoreDoor.nz * 0.28]
    : [-3.05, -2.95];

  const eastStoreDoor = doorFor('plaza-store-east');
  const eastPorch: [number, number] = eastStoreDoor
    ? [eastStoreDoor.x + eastStoreDoor.nx * 0.68, eastStoreDoor.z + eastStoreDoor.nz * 0.68]
    : [2.4, -2.2];
  const eastInside: [number, number] = eastStoreDoor
    ? [eastStoreDoor.x - eastStoreDoor.nx * 0.28, eastStoreDoor.z - eastStoreDoor.nz * 0.28]
    : [2.85, -2.95];

  const collegeDoor = doorFor('culture-college');
  const collegePorch: [number, number] = collegeDoor
    ? [collegeDoor.x + collegeDoor.nx * 0.68, collegeDoor.z + collegeDoor.nz * 0.68]
    : [26.8, -3.8];
  const collegeInside: [number, number] = collegeDoor
    ? [collegeDoor.x - collegeDoor.nx * 0.28, collegeDoor.z - collegeDoor.nz * 0.28]
    : [26.35, -3.6];

  const mosqueDoor = doorFor('culture-mosque');
  const mosquePorch: [number, number] = mosqueDoor
    ? [mosqueDoor.x + mosqueDoor.nx * 0.68, mosqueDoor.z + mosqueDoor.nz * 0.68]
    : [4.2, 9.8];
  const mosqueInside: [number, number] = mosqueDoor
    ? [mosqueDoor.x - mosqueDoor.nx * 0.28, mosqueDoor.z - mosqueDoor.nz * 0.28]
    : [4.65, 8.95];

  const neoDoor = doorFor('lq-addon-neo-nw');
  const childTarget = pickInDistrict('childhood-lane', 0);
  const bondsTarget = pickInDistrict('garden-of-bonds', 1);
  const dreamTarget = pickInDistrict('dream-district', 0);

  const groveStroller: CitizenActorSpec = {
    id: 'grove-bridge-walker',
    shirtColor: '#699B89',
    pantsColor: '#252E38',
    skinColor: '#EAC09F',
    hairColor: '#1E1A18',
    style: 'panjabi',
    accessory: 'none',
    phaseOffset: 0.2,
    segments: [
      { from: [-1.0, 21.8], to: [-1.0, 23.6], duration: 2.0, mode: 'walk' },
      { from: [-1.0, 23.6], to: [-1.0, 26.2], duration: 3.2, mode: 'walk', isBridge: true },
      { from: [-1.0, 26.2], to: [-1.0, 28.4], duration: 2.4, mode: 'walk' },
      { from: [-1.0, 28.4], to: [-1.0, 28.4], duration: 3.0, mode: 'pause', lookAt: [-1.0, 31.0] },
      { from: [-1.0, 28.4], to: [-1.0, 26.2], duration: 2.4, mode: 'walk' },
      { from: [-1.0, 26.2], to: [-1.0, 23.6], duration: 3.2, mode: 'walk', isBridge: true },
      { from: [-1.0, 23.6], to: [-1.0, 21.8], duration: 2.0, mode: 'walk' },
    ],
  };

  const plazaStationCrosser: CitizenActorSpec = {
    id: 'plaza-station-crosser',
    shirtColor: '#C98A4E',
    pantsColor: '#222A34',
    skinColor: '#DFB18E',
    hairColor: '#251D18',
    style: 'coat',
    accessory: 'satchel',
    phaseOffset: 0.5,
    segments: [
      { from: [-13.5, 6.4], to: [-11.0, 4.8], duration: 2.6, mode: 'walk' },
      { from: [-11.0, 4.8], to: [-4.6, 1.4], duration: 6.0, mode: 'walk', isBridge: true },
      { from: [-4.6, 1.4], to: [-2.4, 1.6], duration: 2.2, mode: 'walk' },
      { from: [-2.4, 1.6], to: [-4.6, 1.4], duration: 2.2, mode: 'walk' },
      { from: [-4.6, 1.4], to: [-11.0, 4.8], duration: 6.0, mode: 'walk', isBridge: true },
      { from: [-11.0, 4.8], to: [-13.5, 6.4], duration: 2.6, mode: 'walk' },
    ],
  };

  const customBridgeActors: CitizenActorSpec[] = extraBridges.map((br, idx) => ({
    id: `custom-bridge-walker-${br.id}`,
    shirtColor: idx % 2 === 0 ? '#D6A452' : '#7CA6D8',
    pantsColor: '#27303C',
    skinColor: '#EAC09F',
    hairColor: '#1E1A18',
    style: idx % 2 === 0 ? 'saree' : 'panjabi',
    accessory: 'satchel',
    phaseOffset: (idx * 0.27) % 1,
    segments: [
      { from: br.from, to: br.to, duration: Math.max(3.5, Math.hypot(br.to[0] - br.from[0], br.to[1] - br.from[1]) * 0.85), mode: 'walk', isBridge: true },
      { from: br.to, to: br.to, duration: 2.0, mode: 'pause', lookAt: br.from },
      { from: br.to, to: br.from, duration: Math.max(3.5, Math.hypot(br.to[0] - br.from[0], br.to[1] - br.from[1]) * 0.85), mode: 'walk', isBridge: true },
    ],
  }));

  const baseActors: CitizenActorSpec[] = [
    // 1 & 2: Two Plaza Friends walking along West Plaza Promenade (clear of Fountain & Stores), meeting & talking!
    {
      id: 'plaza-friend-a',
      shirtColor: '#C96F55',
      pantsColor: '#2B3543',
      skinColor: '#E4B896',
      hairColor: '#1E1A18',
      style: 'panjabi',
      accessory: 'satchel',
      phaseOffset: 0,
      segments: [
        { from: [-2.35, 2.2], to: [-2.35, -1.2], duration: 4.5, mode: 'walk' },
        { from: [-2.35, -1.2], to: [-2.35, -1.2], duration: 4.5, mode: 'talk', lookAt: [-2.35, -1.9] },
        { from: [-2.35, -1.2], to: [-2.35, 2.2], duration: 4.5, mode: 'walk' },
      ],
    },
    {
      id: 'plaza-friend-b',
      shirtColor: '#4C7BA6',
      pantsColor: '#242D38',
      skinColor: '#F0CCB0',
      hairColor: '#3A281E',
      style: 'saree',
      accessory: 'none',
      phaseOffset: 0,
      segments: [
        { from: [-2.35, -4.3], to: [-2.35, -1.9], duration: 4.5, mode: 'walk' },
        { from: [-2.35, -1.9], to: [-2.35, -1.9], duration: 4.5, mode: 'talk', lookAt: [-2.35, -1.2] },
        { from: [-2.35, -1.9], to: [-2.35, -4.3], duration: 4.5, mode: 'walk' },
      ],
    },
    // 3: Plaza Shopper opening & entering West Corner Store
    {
      id: 'plaza-shopper-west',
      shirtColor: '#D9A452',
      pantsColor: '#2C333D',
      skinColor: '#D8A47F',
      hairColor: '#191716',
      style: 'coat',
      accessory: 'satchel',
      phaseOffset: 0.25,
      doorTargetId: 'plaza-store-west',
      segments: [
        { from: [2.2, 2.0], to: [-2.35, 2.0], duration: 3.8, mode: 'walk' },
        { from: [-2.35, 2.0], to: [-2.4, -1.6], duration: 3.2, mode: 'walk' },
        { from: [-2.4, -1.6], to: westPorch, duration: 1.4, mode: 'walk' },
        ...makeDoorVisitSegments(westPorch, westInside, 'plaza-store-west', [-2.4, -1.6], 2.8),
        { from: westPorch, to: [-2.4, -1.6], duration: 1.4, mode: 'walk' },
        { from: [-2.4, -1.6], to: [-2.35, 2.0], duration: 3.2, mode: 'walk' },
        { from: [-2.35, 2.0], to: [2.2, 2.0], duration: 3.8, mode: 'walk' },
      ],
    },
    // 4: Plaza East Store Shopper opening & entering East Corner Store
    {
      id: 'plaza-shopper-east',
      shirtColor: '#5B8C75',
      pantsColor: '#232B34',
      skinColor: '#EAC09F',
      hairColor: '#2A1D17',
      style: 'saree',
      accessory: 'none',
      phaseOffset: 0.62,
      doorTargetId: 'plaza-store-east',
      segments: [
        { from: [-2.2, 2.2], to: [2.4, 2.2], duration: 3.8, mode: 'walk' },
        { from: [2.4, 2.2], to: [2.4, -1.5], duration: 3.2, mode: 'walk' },
        { from: [2.4, -1.5], to: eastPorch, duration: 1.2, mode: 'walk' },
        ...makeDoorVisitSegments(eastPorch, eastInside, 'plaza-store-east', [2.4, -1.5], 2.8),
        { from: eastPorch, to: [2.4, -1.5], duration: 1.2, mode: 'walk' },
        { from: [2.4, -1.5], to: [2.4, 2.2], duration: 3.2, mode: 'walk' },
        { from: [2.4, 2.2], to: [-2.2, 2.2], duration: 3.8, mode: 'walk' },
      ],
    },
    // 5: Childhood Lane Resident walking along avenue and entering a Childhood house
    {
      id: 'childhood-resident',
      shirtColor: '#769C6F',
      pantsColor: '#2D343E',
      skinColor: '#E5B996',
      hairColor: '#231C18',
      style: 'panjabi',
      accessory: 'none',
      phaseOffset: 0.14,
      doorTargetId: childTarget?.id,
      segments: buildDistrictHouseVisitSegments(
        'childhood-lane',
        childTarget,
        [-27.5, -14.5],
        0.55,
        world
      ),
    },
    // 6 & 7: Childhood <-> Garden of Bonds Bridge Friends who cross Bridge #0, meet & converse
    {
      id: 'bridge-friend-childhood',
      shirtColor: '#C47589',
      pantsColor: '#252E39',
      skinColor: '#EEC3A3',
      hairColor: '#1E1A18',
      style: 'saree',
      accessory: 'satchel',
      phaseOffset: 0,
      segments: [
        { from: [-11.5, -15.2], to: [-10.0, -15.5], duration: 1.8, mode: 'walk' },
        { from: [-10.0, -15.5], to: [-7.0, -16.5], duration: 3.2, mode: 'walk', isBridge: true },
        { from: [-7.0, -16.5], to: [-4.6, -16.6], duration: 2.5, mode: 'walk' },
        { from: [-4.6, -16.6], to: [-4.6, -16.6], duration: 4.5, mode: 'talk', lookAt: [-3.9, -16.6] },
        { from: [-4.6, -16.6], to: [-7.0, -16.5], duration: 2.5, mode: 'walk' },
        { from: [-7.0, -16.5], to: [-10.0, -15.5], duration: 3.2, mode: 'walk', isBridge: true },
        { from: [-10.0, -15.5], to: [-11.5, -15.2], duration: 1.8, mode: 'walk' },
      ],
    },
    {
      id: 'bridge-friend-bonds',
      shirtColor: '#3E6F9E',
      pantsColor: '#202832',
      skinColor: '#DCA782',
      hairColor: '#2A201B',
      style: 'panjabi',
      accessory: 'none',
      phaseOffset: 0,
      segments: [
        { from: [-1.4, -17.2], to: [-3.9, -16.6], duration: 7.5, mode: 'walk' },
        { from: [-3.9, -16.6], to: [-3.9, -16.6], duration: 4.5, mode: 'talk', lookAt: [-4.6, -16.6] },
        { from: [-3.9, -16.6], to: [-1.4, -17.2], duration: 7.5, mode: 'walk' },
      ],
    },
    // 8: Garden of Bonds Resident visiting a cafe/garden building via Bonds road
    {
      id: 'bonds-resident',
      shirtColor: '#DE8F6E',
      pantsColor: '#2D343E',
      skinColor: '#F0CCB0',
      hairColor: '#3B2820',
      style: 'coat',
      accessory: 'satchel',
      phaseOffset: 0.42,
      doorTargetId: bondsTarget?.id,
      segments: buildDistrictHouseVisitSegments(
        'garden-of-bonds',
        bondsTarget,
        [9.2, -16.5],
        -0.55,
        world
      ),
    },
    // 9 & 10: Learning Quarter Students meeting on Avenue, talking, and entering Heritage College
    {
      id: 'learning-student-a',
      shirtColor: '#5B6C94',
      pantsColor: '#232B34',
      skinColor: '#E2B492',
      hairColor: '#1B1817',
      style: 'coat',
      accessory: 'satchel',
      phaseOffset: 0,
      doorTargetId: 'culture-college',
      segments: [
        { from: [21.0, -14.8], to: [21.0, -9.2], duration: 4.5, mode: 'walk' },
        { from: [21.0, -9.2], to: [21.0, -9.2], duration: 4.0, mode: 'talk', lookAt: [21.8, -9.2] },
        { from: [21.0, -9.2], to: [28.4, -9.0], duration: 4.4, mode: 'walk' },
        { from: [28.4, -9.0], to: [28.4, -4.4], duration: 3.4, mode: 'walk' },
        { from: [28.4, -4.4], to: collegePorch, duration: 1.6, mode: 'walk' },
        ...makeDoorVisitSegments(collegePorch, collegeInside, 'culture-college', [28.4, -4.4], 2.6),
        { from: collegePorch, to: [28.4, -4.4], duration: 1.6, mode: 'walk' },
        { from: [28.4, -4.4], to: [28.4, -9.0], duration: 3.4, mode: 'walk' },
        { from: [28.4, -9.0], to: [21.0, -9.2], duration: 4.4, mode: 'walk' },
        { from: [21.0, -9.2], to: [21.0, -14.8], duration: 4.5, mode: 'walk' },
      ],
    },
    {
      id: 'learning-student-b',
      shirtColor: '#A66E8E',
      pantsColor: '#2A303A',
      skinColor: '#EDBE9D',
      hairColor: '#241B17',
      style: 'saree',
      accessory: 'satchel',
      phaseOffset: 0,
      ...(neoDoor ? { doorTargetId: 'lq-addon-neo-nw' } : {}),
      segments: neoDoor
        ? [
            { from: [14.2, -9.2], to: [21.8, -9.2], duration: 4.5, mode: 'walk' },
            { from: [21.8, -9.2], to: [21.8, -9.2], duration: 4.0, mode: 'talk', lookAt: [21.0, -9.2] },
            { from: [21.8, -9.2], to: [neoDoor.x + neoDoor.nx * 0.72, neoDoor.z + neoDoor.nz * 0.72], duration: 3.6, mode: 'walk' },
            ...makeDoorVisitSegments(
              [neoDoor.x + neoDoor.nx * 0.72, neoDoor.z + neoDoor.nz * 0.72],
              [neoDoor.x - neoDoor.nx * 0.28, neoDoor.z - neoDoor.nz * 0.28],
              'lq-addon-neo-nw',
              [21.8, -9.2],
              2.5
            ),
            { from: [neoDoor.x + neoDoor.nx * 0.72, neoDoor.z + neoDoor.nz * 0.72], to: [14.2, -9.2], duration: 4.6, mode: 'walk' },
          ]
        : [
            { from: [14.2, -9.2], to: [21.8, -9.2], duration: 4.5, mode: 'walk' },
            { from: [21.8, -9.2], to: [21.8, -9.2], duration: 4.0, mode: 'talk', lookAt: [21.0, -9.2] },
            { from: [21.8, -9.2], to: [14.2, -9.2], duration: 5.5, mode: 'walk' },
          ],
    },
    // 11: Quiet Gardens Resident walking avenue and entering the White Marble Mosque ([4.7, 8.7])
    {
      id: 'mosque-visitor',
      shirtColor: '#E2DFD5',
      pantsColor: '#E2DFD5',
      skinColor: '#DFB18E',
      hairColor: '#1E1A18',
      style: 'panjabi',
      accessory: 'none',
      phaseOffset: 0.12,
      doorTargetId: 'culture-mosque',
      segments: [
        { from: [-1.0, 5.8], to: [-1.0, 9.8], duration: 3.2, mode: 'walk' },
        { from: [-1.0, 9.8], to: mosquePorch, duration: 4.2, mode: 'walk' },
        ...makeDoorVisitSegments(mosquePorch, mosqueInside, 'culture-mosque', [-1.0, 9.8], 3.2),
        { from: mosquePorch, to: [-1.0, 9.8], duration: 4.2, mode: 'walk' },
        { from: [-1.0, 9.8], to: [-1.0, 5.8], duration: 3.2, mode: 'walk' },
      ],
    },
    // 12 & 13: Forgotten Station Commuters walking out to the West Railway Station Platform & conversing!
    {
      id: 'station-commuter-a',
      shirtColor: '#496E7D',
      pantsColor: '#212933',
      skinColor: '#E7BC9B',
      hairColor: '#1C1917',
      style: 'coat',
      accessory: 'umbrella',
      phaseOffset: 0.05,
      segments: [
        { from: [-20.4, 12.2], to: [-29.0, 12.0], duration: 5.0, mode: 'walk' },
        { from: [-29.0, 12.0], to: [-33.6, 12.0], duration: 3.4, mode: 'walk' },
        { from: [-33.6, 12.0], to: [-33.6, 12.0], duration: 4.2, mode: 'talk', lookAt: [-34.2, 12.7] },
        { from: [-33.6, 12.0], to: [-20.4, 12.2], duration: 6.5, mode: 'walk' },
      ],
    },
    {
      id: 'station-commuter-b',
      shirtColor: '#9E6B52',
      pantsColor: '#262E38',
      skinColor: '#D6A07B',
      hairColor: '#2B201A',
      style: 'panjabi',
      accessory: 'satchel',
      phaseOffset: 0.55,
      segments: [
        { from: [-33.9, 13.0], to: [-33.9, 11.4], duration: 2.2, mode: 'walk' },
        { from: [-33.9, 11.4], to: [-33.9, 11.4], duration: 3.6, mode: 'pause', lookAt: [-35.2, 12.2] },
        { from: [-33.9, 11.4], to: [-28.8, 12.0], duration: 3.8, mode: 'walk' },
        { from: [-28.8, 12.0], to: [-21.5, 12.0], duration: 4.4, mode: 'walk' },
        { from: [-21.5, 12.0], to: [-33.9, 13.0], duration: 6.2, mode: 'walk' },
      ],
    },
    // 14: Dream District Resident visiting Observatory via Dream East avenue
    {
      id: 'dream-resident',
      shirtColor: '#8D7BB0',
      pantsColor: '#222A34',
      skinColor: '#EAC09F',
      hairColor: '#1E1A18',
      style: 'coat',
      accessory: 'satchel',
      phaseOffset: 0.35,
      doorTargetId: dreamTarget?.id,
      segments: buildDistrictHouseVisitSegments(
        'dream-district',
        dreamTarget,
        [27.8, 14.5],
        0.55,
        world
      ),
    },
  ];
  return [...baseActors, groveStroller, plazaStationCrosser, ...customBridgeActors].map((actor) => ({
    ...actor,
    segments: routeCitizenSegments(world, actor.segments, 0.22),
  }));
}

const CITIZEN_VARIANT_CYCLE: ReadonlyArray<0 | 1 | 2 | 3 | 4 | 5> = [
  0, 1, 2, 4, 3, 5, 1, 4,
];

const CITIZEN_PROBE_POS = { x: 0, z: 0 };

export const WalkingCitizens: React.FC<{
  buildings?: CityBuilding[];
  customBridges?: PlotBridgeSpec[];
  reducedMotion: boolean;
  onSelectMemory?: (memoryId: string) => void;
}> = ({ buildings = [], customBridges = [], reducedMotion, onSelectMemory }) => {
  const perf = usePerformanceProfile();
  const world = useMemo(
    () => buildWorldColliders({ buildings, customBridges, includeDoorways: true }),
    [buildings, customBridges]
  );
  const allActors = useMemo(
    () => buildCitizenActors(buildings, customBridges, world),
    [buildings, customBridges, world]
  );
  const actors = useMemo(
    () => allActors.slice(0, Math.min(allActors.length, perf.spec.maxAnimatedRigs)),
    [allActors, perf.spec.maxAnimatedRigs]
  );
  const actorTotalCycles = useMemo(
    () =>
      actors.map((a) => a.segments.reduce((acc, s) => acc + s.duration, 0) || 1),
    [actors]
  );
  const citizenTickRef = useRef(0);
  const citizenAccumRef = useRef(0);
  const rootRefs = useRef<Array<THREE.Group | null>>([]);
  const leftLegRefs = useRef<Array<THREE.Object3D | null>>([]);
  const rightLegRefs = useRef<Array<THREE.Object3D | null>>([]);
  const leftArmRefs = useRef<Array<THREE.Object3D | null>>([]);
  const rightArmRefs = useRef<Array<THREE.Object3D | null>>([]);
  const headRefs = useRef<Array<THREE.Group | null>>([]);
  const chatBubbleRefs = useRef<Array<THREE.Group | null>>([]);
  const citizenAnimRef = useRef<CitizenAnimState[]>([]);

  useEffect(() => {
    return () => {
      actors.forEach((a) => liveActorRegistry.remove(a.id));
    };
  }, [actors]);

  useFrame(({ clock }, delta) => {
    citizenAccumRef.current += Math.min(delta, 0.05);
    citizenTickRef.current = (citizenTickRef.current + 1) % perf.spec.animationTickDivisor;
    if (citizenTickRef.current !== 0 && clock.elapsedTime > 0.1) return;
    const dt = Math.min(citizenAccumRef.current, 0.12);
    citizenAccumRef.current = 0;
    const now = clock.elapsedTime;
    const t = reducedMotion ? 2.5 : now;

    actors.forEach((actor, idx) => {
      const grp = rootRefs.current[idx];
      if (!grp) return;

      const totalCycle = actorTotalCycles[idx];
      let cursor = ((t + actor.phaseOffset * totalCycle) % totalCycle + totalCycle) % totalCycle;

      let activeSeg = actor.segments[0];
      for (const seg of actor.segments) {
        if (cursor <= seg.duration) {
          activeSeg = seg;
          break;
        }
        cursor -= seg.duration;
      }

      const frac = activeSeg.duration > 0 ? cursor / activeSeg.duration : 0;
      CITIZEN_PROBE_POS.x = activeSeg.from[0] + (activeSeg.to[0] - activeSeg.from[0]) * frac;
      CITIZEN_PROBE_POS.z = activeSeg.from[1] + (activeSeg.to[1] - activeSeg.from[1]) * frac;

      if (activeSeg.doorColliderId) {
        doorwayRegistry.requestOpen(activeSeg.doorColliderId, now, 0.72);
      }

      const isInside = activeSeg.mode === 'inside' || activeSeg.mode === 'open_door_out';
      if (!isInside && !activeSeg.isBridge) {
        resolvePointAgainstWorld(world, CITIZEN_PROBE_POS, 0.2, {
          bypassBoxId: activeSeg.doorColliderId,
          includeDynamicCars: true,
        });
      }

      let yaw = grp.rotation.y;
      if (activeSeg.lookAt) {
        yaw = Math.atan2(activeSeg.lookAt[0] - CITIZEN_PROBE_POS.x, activeSeg.lookAt[1] - CITIZEN_PROBE_POS.z);
      } else {
        const dx = activeSeg.to[0] - activeSeg.from[0];
        const dz = activeSeg.to[1] - activeSeg.from[1];
        if (Math.hypot(dx, dz) > 0.02) {
          yaw = Math.atan2(dx, dz);
        }
      }

      const isWalking =
        activeSeg.mode === 'walk' ||
        activeSeg.mode === 'enter_door' ||
        activeSeg.mode === 'exit_door';
      const isTalking = activeSeg.mode === 'talk';

      const desiredIntent = isWalking ? 'walk' : isTalking ? 'talk' : 'idle';
      const variantIdx = CITIZEN_VARIANT_CYCLE[idx % CITIZEN_VARIANT_CYCLE.length];
      let animState = citizenAnimRef.current[idx];
      if (!animState) {
        animState = {
          mode: desiredIntent,
          walkPhase: (actor.phaseOffset * 3.17 + idx * 0.29) % 1,
        };
        citizenAnimRef.current[idx] = animState;
      }
      animState.mode = desiredIntent;
      if (!reducedMotion && isWalking) {
        const segDist = Math.hypot(
          activeSeg.to[0] - activeSeg.from[0],
          activeSeg.to[1] - activeSeg.from[1]
        );
        const speed = activeSeg.duration > 0 ? segDist / activeSeg.duration : 1;
        const isFemaleVariant = variantIdx === 1 || variantIdx === 4;
        const cadence = Math.max(1.1, Math.min(1.7, speed * 0.95 + (isFemaleVariant ? 0.14 : 0)));
        animState.walkPhase = (animState.walkPhase + dt * cadence) % 1;
      }

      const baseDeckY = activeSeg.isBridge
        ? computeBridgeDeckY(activeSeg.from, activeSeg.to, frac)
        : 0.29;
      grp.position.set(CITIZEN_PROBE_POS.x, baseDeckY, CITIZEN_PROBE_POS.z);
      grp.rotation.order = 'YXZ';
      grp.rotation.y = yaw;
      grp.rotation.z = 0;
      grp.rotation.x = 0;
      grp.scale.setScalar(1);
      grp.visible = !isInside;

      liveActorRegistry.upsert(
        actor.id,
        'citizen',
        CITIZEN_PROBE_POS.x,
        CITIZEN_PROBE_POS.z,
        0.22,
        !isInside
      );

      {
        const stride = !reducedMotion && isWalking ? Math.sin(t * 7.8 + idx) * 0.48 : 0;
        const talkGesture =
          !reducedMotion && isTalking ? Math.sin(t * 4.5 + idx * 1.9) * 0.36 + 0.32 : 0;
        const armLeft = isTalking ? talkGesture * 0.75 : -stride * 0.85;
        const armRight = isTalking ? -talkGesture * 0.55 + 0.25 : stride * 0.85;

        if (leftLegRefs.current[idx]) leftLegRefs.current[idx]!.rotation.x = stride;
        if (rightLegRefs.current[idx]) rightLegRefs.current[idx]!.rotation.x = -stride;
        if (leftArmRefs.current[idx]) leftArmRefs.current[idx]!.rotation.x = -armLeft;
        if (rightArmRefs.current[idx]) rightArmRefs.current[idx]!.rotation.x = -armRight;

        const headGrp = headRefs.current[idx];
        if (headGrp) {
          headGrp.rotation.x =
            !reducedMotion && isTalking ? Math.sin(t * 3.8 + idx) * 0.12 : 0;
          headGrp.rotation.y =
            !reducedMotion && activeSeg.mode === 'pause' ? Math.sin(t * 1.1 + idx) * 0.28 : 0;
        }
      }

      const chatGrp = chatBubbleRefs.current[idx];
      if (chatGrp) {
        chatGrp.visible = isTalking;
        if (isTalking && !reducedMotion) {
          chatGrp.position.y = 0.86 + Math.sin(t * 4 + idx) * 0.025;
        }
      }
    });
  });

  return (
    <group>
      {actors.map((actor, idx) => {
        const variantIdx = CITIZEN_VARIANT_CYCLE[idx % CITIZEN_VARIANT_CYCLE.length];
        const capsuleFallback = (
          <>
          {/* Soft ground contact shadow */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]} raycast={NOOP_RAYCAST}>
            <circleGeometry args={[0.14, 14]} />
            <meshBasicMaterial color="#0A1016" transparent opacity={0.28} depthWrite={false} />
          </mesh>

          {/* Legs pivot at the hip, with tapered limbs and dark leather shoes */}
          {[-1, 1].map((side) => (
            <group
              key={`leg-${side}`}
              ref={(el) => {
                if (side < 0) leftLegRefs.current[idx] = el;
                else rightLegRefs.current[idx] = el;
              }}
              position={[side * 0.034, 0.31, 0]}
            >
              <mesh position={[0, -0.15, 0]} castShadow raycast={NOOP_RAYCAST}>
                <capsuleGeometry args={[0.025, 0.25, 4, 10]} />
                <meshStandardMaterial color={naturalColor(actor.pantsColor, 0.55, 0.85)} roughness={0.92} />
              </mesh>
              <mesh position={[0, -0.296, 0.015]} castShadow raycast={NOOP_RAYCAST}>
                <boxGeometry args={[0.04, 0.026, 0.088]} />
                <meshStandardMaterial color="#1A1D23" roughness={0.5} metalness={0.1} />
              </mesh>
            </group>
          ))}

          {/* Torso with realistic proportions (flattened front to back) */}
          <mesh position={[0, 0.42, 0]} scale={[1, 1, 0.66]} castShadow raycast={NOOP_RAYCAST}>
            <capsuleGeometry args={[0.058, 0.13, 6, 14]} />
            <meshStandardMaterial color={naturalColor(actor.shirtColor)} roughness={0.86} />
          </mesh>
          {actor.style === 'saree' && (
            <mesh position={[0.03, 0.4, 0.03]} rotation={[0.15, 0, -0.5]} raycast={NOOP_RAYCAST}>
              <boxGeometry args={[0.03, 0.27, 0.1]} />
              <meshStandardMaterial color={naturalColor('#E6C987', 0.7, 0.9)} roughness={0.72} />
            </mesh>
          )}
          {actor.style === 'panjabi' && (
            <mesh position={[0, 0.3, 0]} scale={[1, 1, 0.75]} raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.062, 0.078, 0.16, 12]} />
              <meshStandardMaterial color={naturalColor(actor.shirtColor)} roughness={0.88} />
            </mesh>
          )}

          {/* Arms pivot at the shoulder, with a relaxed bend at the elbow and visible hands */}
          {[-1, 1].map((side) => (
            <group
              key={`arm-${side}`}
              ref={(el) => {
                if (side < 0) leftArmRefs.current[idx] = el;
                else rightArmRefs.current[idx] = el;
              }}
              position={[side * 0.086, 0.5, 0]}
            >
              <mesh position={[0, -0.065, 0]} castShadow raycast={NOOP_RAYCAST}>
                <capsuleGeometry args={[0.02, 0.09, 4, 8]} />
                <meshStandardMaterial color={naturalColor(actor.shirtColor)} roughness={0.86} />
              </mesh>
              <group position={[0, -0.13, 0]} rotation={[-0.28, 0, 0]}>
                <mesh position={[0, -0.055, 0]} castShadow raycast={NOOP_RAYCAST}>
                  <capsuleGeometry args={[0.016, 0.08, 4, 8]} />
                  <meshStandardMaterial color={naturalColor(actor.shirtColor)} roughness={0.86} />
                </mesh>
                <mesh position={[0, -0.122, 0]} raycast={NOOP_RAYCAST}>
                  <sphereGeometry args={[0.0175, 10, 8]} />
                  <meshStandardMaterial color={actor.skinColor} roughness={0.6} />
                </mesh>
              </group>
            </group>
          ))}

          {actor.accessory === 'satchel' && (
            <mesh position={[0.1, 0.35, -0.01]} raycast={NOOP_RAYCAST}>
              <boxGeometry args={[0.04, 0.09, 0.1]} />
              <meshStandardMaterial color="#5E4330" roughness={0.8} />
            </mesh>
          )}
          {actor.accessory === 'umbrella' && (
            <mesh position={[-0.12, 0.3, 0.06]} rotation={[0.35, 0, 0]} raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.012, 0.018, 0.3, 6]} />
              <meshStandardMaterial color="#27323F" roughness={0.6} />
            </mesh>
          )}

          {/* Neck, head and hair */}
          <group
            ref={(el) => {
              headRefs.current[idx] = el;
            }}
            position={[0, 0.585, 0]}
          >
            <mesh position={[0, -0.05, 0]} raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.02, 0.024, 0.05, 10]} />
              <meshStandardMaterial color={actor.skinColor} roughness={0.6} />
            </mesh>
            <mesh scale={[0.92, 1.1, 1]} castShadow raycast={NOOP_RAYCAST}>
              <sphereGeometry args={[0.044, 18, 14]} />
              <meshStandardMaterial color={actor.skinColor} roughness={0.58} />
            </mesh>
            <mesh position={[0, 0.012, -0.007]} scale={[0.95, 1.05, 1]} raycast={NOOP_RAYCAST}>
              <sphereGeometry args={[0.0475, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
              <meshStandardMaterial color={actor.hairColor} roughness={0.9} />
            </mesh>
          </group>
          </>
        );
        return (
          <group
            key={actor.id}
            ref={(el) => {
              rootRefs.current[idx] = el;
            }}
          >
            <UploadedCitizenModel
              variant={variantIdx}
              gender={variantIdx === 1 || variantIdx === 4 ? 'female' : 'male'}
              animStateRef={citizenAnimRef}
              actorIndex={idx}
              actorSeed={idx * 1.37}
              reducedMotion={reducedMotion}
              fallback={capsuleFallback}
            />

          {/* Warm Animated Conversation Indicator When Talking Face-to-Face */}
          <group
            ref={(el) => {
              chatBubbleRefs.current[idx] = el;
            }}
            position={[0, 0.86, 0]}
            visible={false}
          >
            {[-0.07, 0, 0.07].map((bx, bi) => (
              <mesh key={bi} position={[bx, bi === 1 ? 0.025 : 0, 0]} raycast={NOOP_RAYCAST}>
                <sphereGeometry args={[0.024, 8, 8]} />
                <meshBasicMaterial color="#FFE4A3" />
              </mesh>
            ))}
          </group>

          {onSelectMemory && (
            <mesh
              position={[0, 0.38, 0]}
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
                onSelectMemory('elem-walker-community');
              }}
            >
              <cylinderGeometry args={[0.26, 0.26, 0.85, 8]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          )}
          </group>
        );
      })}
    </group>
  );
};

// ============================================================================
// 6. INTERACTIVE SCULPTED 3D PLAZA CORNER STORES (Curved Awnings & Light ON/OFF)
// ============================================================================

function createBeveledBoxGeometry(w: number, h: number, d: number, bevel = 0.04): THREE.BufferGeometry {
  const b = Math.min(bevel, w * 0.15, h * 0.15, d * 0.15);
  const hw = w / 2 - b;
  const hd = d / 2 - b;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd);
  shape.lineTo(hw, -hd);
  shape.lineTo(hw, hd);
  shape.lineTo(-hw, hd);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: h - b * 2,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 3,
  });
  g.center();
  g.rotateX(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

const SinglePlazaStore3D: React.FC<{
  slot: { id: string; x: number; z: number; rotY: number; variant: ShopVariant };
  lit: boolean;
  isLight: boolean;
  lightSwitchMode: boolean;
  baseGeom: THREE.BufferGeometry;
  bodyGeom: THREE.BufferGeometry;
  parapetGeom: THREE.BufferGeometry;
  onToggleLight: (id: string) => void;
  onSelectMemory?: (memoryId: string) => void;
}> = ({
  slot,
  lit,
  isLight,
  lightSwitchMode,
  baseGeom,
  bodyGeom,
  parapetGeom,
  onToggleLight,
  onSelectMemory,
}) => {
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  const glassColor = lit ? '#FFE7A3' : isLight ? '#8FAEC4' : '#314252';
  const glassEmissive = lit ? '#FFC666' : '#000000';
  const emissiveIntensity = lit ? (isLight ? 0.55 : 1.7) : 0;

  return (
    <group position={[slot.x, 0.29, slot.z]} rotation={[0, slot.rotY, 0]}>
      <UploadedShopModel
        variant={slot.variant}
        lit={lit}
        isLight={isLight}
        fallback={
          <>
            <mesh geometry={baseGeom} position={[0, 0.06, 0]} receiveShadow raycast={NOOP_RAYCAST}>
              <meshStandardMaterial color={isLight ? '#CFC4B2' : '#414C5A'} roughness={0.82} />
            </mesh>
            <mesh geometry={bodyGeom} position={[0, 0.72, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
              <meshStandardMaterial color="#EEBE63" roughness={0.62} />
            </mesh>
            <mesh geometry={parapetGeom} position={[0, 1.38, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
              <meshStandardMaterial color="#F2ECE0" roughness={0.64} />
            </mesh>
            <mesh position={[0.25, 0.54, 0.6]} raycast={NOOP_RAYCAST}>
              <boxGeometry args={[0.58, 0.52, 0.04]} />
              <meshStandardMaterial
                color={glassColor}
                emissive={glassEmissive}
                emissiveIntensity={emissiveIntensity}
                roughness={0.18}
              />
            </mesh>
          </>
        }
      />

      {hovered && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} raycast={NOOP_RAYCAST}>
          <ringGeometry args={[1.18, 1.32, 24]} />
          <meshBasicMaterial color={lit ? '#FFD984' : '#9FB8D4'} transparent opacity={0.9} />
        </mesh>
      )}

      <mesh
        position={[0, 0.78, 0]}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setHovered(false);
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (lightSwitchMode || !onSelectMemory) {
            onToggleLight(slot.id);
            return;
          }
          onSelectMemory(`elem-store-${slot.id}`);
        }}
      >
        <boxGeometry args={[slot.variant === 'shop-02' ? 2.4 : 1.85, 1.6, slot.variant === 'shop-02' ? 2.6 : 1.65]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
};

export const InteractivePlazaStores: React.FC<{
  elementLights: Record<string, boolean>;
  isLight: boolean;
  lightSwitchMode?: boolean;
  sceneTransforms?: Record<string, SceneItemTransform>;
  onToggleLight: (id: string) => void;
  onSelectMemory?: (memoryId: string) => void;
}> = ({
  elementLights,
  isLight,
  lightSwitchMode = false,
  sceneTransforms,
  onToggleLight,
  onSelectMemory,
}) => {
  const baseGeom = useMemo(() => createBeveledBoxGeometry(1.94, 0.14, 1.74, 0.035), []);
  const bodyGeom = useMemo(() => createBeveledBoxGeometry(1.4, 1.2, 1.2, 0.055), []);
  const parapetGeom = useMemo(() => createBeveledBoxGeometry(1.56, 0.16, 1.36, 0.035), []);

  useEffect(() => {
    return () => {
      baseGeom.dispose();
      bodyGeom.dispose();
      parapetGeom.dispose();
    };
  }, [baseGeom, bodyGeom, parapetGeom]);

  return (
    <group>
      {PLAZA_STORE_SLOTS.map((slot) => {
        const tf = resolveSceneItemTransform(
          sceneTransforms,
          slot.id,
          slot.x,
          slot.z - 1,
          slot.rotY,
          1
        );
        return (
          <group
            key={slot.id}
            position={[tf.x, 0.29, tf.z + 1]}
            rotation={[0, tf.rotation, 0]}
            scale={tf.scale}
          >
            <group position={[0, -0.29, 0]}>
              <SinglePlazaStore3D
                slot={{ ...slot, x: 0, z: 0, rotY: 0 }}
                lit={elementLights[slot.id] ?? true}
                isLight={isLight}
                lightSwitchMode={lightSwitchMode}
                baseGeom={baseGeom}
                bodyGeom={bodyGeom}
                parapetGeom={parapetGeom}
                onToggleLight={onToggleLight}
                onSelectMemory={onSelectMemory}
              />
            </group>
          </group>
        );
      })}
    </group>
  );
};

// ============================================================================
// 7. ANIMATED BICYCLE RIDERS CROSSING BRIDGES & AVENUES
// ============================================================================
interface CyclistSegment {
  from: [number, number];
  to: [number, number];
  duration: number;
  isBridge?: boolean;
}

interface CyclistActorSpec {
  id: string;
  frameColor: string;
  jacketColor: string;
  phaseOffset: number;
  segments: CyclistSegment[];
}

export function buildCyclistActors(extraBridges: PlotBridgeSpec[] = []): CyclistActorSpec[] {
  const baseCyclists: CyclistActorSpec[] = [
    {
      id: 'cyclist-childhood-bonds-plaza',
      frameColor: '#D95F43',
      jacketColor: '#3C6E91',
      phaseOffset: 0.05,
      segments: [
        { from: [-16.6, -15.0], to: [-10.0, -15.5], duration: 3.2 },
        { from: [-10.0, -15.5], to: [-7.0, -16.5], duration: 1.8, isBridge: true },
        { from: [-7.0, -16.5], to: [-1.0, -17.0], duration: 3.0 },
        { from: [-1.0, -17.0], to: [0.4, -7.2], duration: 4.2 },
        { from: [0.4, -7.2], to: [0.0, -5.2], duration: 1.5, isBridge: true },
        { from: [0.0, -5.2], to: [0.0, -4.3], duration: 0.8 },
        { from: [0.0, -4.3], to: [2.35, -4.3], duration: 1.6 },
        { from: [2.35, -4.3], to: [2.35, 2.0], duration: 3.0 },
        { from: [2.35, 2.0], to: [2.35, -4.3], duration: 3.0 },
        { from: [2.35, -4.3], to: [0.0, -4.3], duration: 1.6 },
        { from: [0.0, -4.3], to: [0.0, -5.2], duration: 0.8 },
        { from: [0.0, -5.2], to: [0.4, -7.2], duration: 1.5, isBridge: true },
        { from: [0.4, -7.2], to: [-1.0, -17.0], duration: 4.2 },
        { from: [-1.0, -17.0], to: [-7.0, -16.5], duration: 3.0 },
        { from: [-7.0, -16.5], to: [-10.0, -15.5], duration: 1.8, isBridge: true },
        { from: [-10.0, -15.5], to: [-16.6, -15.0], duration: 3.2 },
      ],
    },
    {
      id: 'cyclist-station-quiet-grove',
      frameColor: '#2A8C82',
      jacketColor: '#C98A42',
      phaseOffset: 0.35,
      segments: [
        { from: [-26.0, 12.0], to: [-11.5, 12.5], duration: 5.5 },
        { from: [-11.5, 12.5], to: [-8.5, 13.2], duration: 1.8, isBridge: true },
        { from: [-8.5, 13.2], to: [-4.2, 13.2], duration: 2.2 },
        { from: [-4.2, 13.2], to: [-4.2, 17.2], duration: 2.2 },
        { from: [-4.2, 17.2], to: [-1.0, 17.2], duration: 1.8 },
        { from: [-1.0, 17.2], to: [-1.0, 23.6], duration: 3.0 },
        { from: [-1.0, 23.6], to: [-1.0, 26.2], duration: 1.8, isBridge: true },
        { from: [-1.0, 26.2], to: [-1.0, 28.0], duration: 1.4 },
        { from: [-1.0, 28.0], to: [-1.0, 26.2], duration: 1.4 },
        { from: [-1.0, 26.2], to: [-1.0, 23.6], duration: 1.8, isBridge: true },
        { from: [-1.0, 23.6], to: [-1.0, 17.2], duration: 3.0 },
        { from: [-1.0, 17.2], to: [-4.2, 17.2], duration: 1.8 },
        { from: [-4.2, 17.2], to: [-4.2, 13.2], duration: 2.2 },
        { from: [-4.2, 13.2], to: [-8.5, 13.2], duration: 2.2 },
        { from: [-8.5, 13.2], to: [-11.5, 12.5], duration: 1.8, isBridge: true },
        { from: [-11.5, 12.5], to: [-26.0, 12.0], duration: 5.5 },
      ],
    },
    {
      id: 'cyclist-learning-dream-plaza',
      frameColor: '#C4A24E',
      jacketColor: '#5B6C94',
      phaseOffset: 0.65,
      segments: [
        { from: [27.0, -9.0], to: [19.8, -9.0], duration: 3.2 },
        { from: [19.8, -9.0], to: [19.8, 0.5], duration: 4.0 },
        { from: [19.8, 0.5], to: [19.4, 5.5], duration: 2.4, isBridge: true },
        { from: [19.4, 5.5], to: [19.0, 11.8], duration: 3.0 },
        { from: [19.0, 11.8], to: [19.0, 11.8], duration: 0.2 },
        { from: [19.0, 11.8], to: [10.6, 6.8], duration: 4.0 },
        { from: [10.6, 6.8], to: [4.6, 1.8], duration: 3.4, isBridge: true },
        { from: [4.6, 1.8], to: [2.4, 1.8], duration: 1.2 },
        { from: [2.4, 1.8], to: [4.6, 1.8], duration: 1.2 },
        { from: [4.6, 1.8], to: [10.6, 6.8], duration: 3.4, isBridge: true },
        { from: [10.6, 6.8], to: [19.0, 11.8], duration: 4.0 },
        { from: [19.0, 11.8], to: [19.4, 5.5], duration: 3.0 },
        { from: [19.4, 5.5], to: [19.8, 0.5], duration: 2.4, isBridge: true },
        { from: [19.8, 0.5], to: [19.8, -9.0], duration: 4.0 },
        { from: [19.8, -9.0], to: [27.0, -9.0], duration: 3.2 },
      ],
    },
  ];

  const customCyclists: CyclistActorSpec[] = extraBridges.map((br, idx) => ({
    id: `cyclist-custom-${br.id}`,
    frameColor: idx % 2 === 0 ? '#E89D8B' : '#F4C86A',
    jacketColor: idx % 2 === 0 ? '#4B749F' : '#6A8E6F',
    phaseOffset: (idx * 0.41 + 0.15) % 1,
    segments: [
      {
        from: br.from,
        to: br.to,
        duration: Math.max(2.2, Math.hypot(br.to[0] - br.from[0], br.to[1] - br.from[1]) * 0.48),
        isBridge: true,
      },
      {
        from: br.to,
        to: br.from,
        duration: Math.max(2.2, Math.hypot(br.to[0] - br.from[0], br.to[1] - br.from[1]) * 0.48),
        isBridge: true,
      },
    ],
  }));

  return [...baseCyclists, ...customCyclists];
}

const CYCLIST_PROBE_POS = { x: 0, z: 0 };

function routeCyclistSegments(
  world: WorldColliders,
  segs: CyclistSegment[]
): CyclistSegment[] {
  const out: CyclistSegment[] = [];
  for (const seg of segs) {
    if (seg.isBridge) {
      out.push(seg);
      continue;
    }
    const pts = routeSegmentAroundWorld(
      world,
      seg.from[0],
      seg.from[1],
      seg.to[0],
      seg.to[1],
      0.26
    );
    if (pts.length <= 2) {
      out.push(seg);
      continue;
    }
    const totalLen = Math.max(
      0.01,
      pts.slice(0, -1).reduce((s, p, i) => s + Math.hypot(pts[i + 1][0] - p[0], pts[i + 1][1] - p[1]), 0)
    );
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      out.push({
        ...seg,
        from: a,
        to: b,
        duration: Math.max(0.22, seg.duration * (len / totalLen)),
      });
    }
  }
  return out;
}

export const BicycleRiders: React.FC<{
  buildings?: CityBuilding[];
  customBridges?: PlotBridgeSpec[];
  reducedMotion: boolean;
  onSelectMemory?: (memoryId: string) => void;
}> = ({ buildings = [], customBridges = [], reducedMotion, onSelectMemory }) => {
  const world = useMemo(
    () => buildWorldColliders({ buildings, customBridges, includeDoorways: false }),
    [buildings, customBridges]
  );
  const cyclists = useMemo(
    () =>
      buildCyclistActors(customBridges).map((cyc) => ({
        ...cyc,
        segments: routeCyclistSegments(world, cyc.segments),
      })),
    [customBridges, world]
  );
  const rootRefs = useRef<Array<THREE.Group | null>>([]);
  const frontWheelRefs = useRef<Array<THREE.Group | null>>([]);
  const rearWheelRefs = useRef<Array<THREE.Group | null>>([]);
  const leftKneeRefs = useRef<Array<THREE.Mesh | null>>([]);
  const rightKneeRefs = useRef<Array<THREE.Mesh | null>>([]);
  const cyclistPhysRef = useRef<CyclistPhysicsState[]>(
    cyclists.map((_, i) => ({ wheelAngle: i * 1.4, crankAngle: i * 0.7, steerLean: 0 }))
  );
  const cyclistYawRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      cyclists.forEach((c) => liveActorRegistry.remove(c.id));
    };
  }, [cyclists]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = reducedMotion ? 1.8 : clock.getElapsedTime();
    cyclists.forEach((cyc, idx) => {
      const grp = rootRefs.current[idx];
      if (!grp) return;

      const totalCycle = cyc.segments.reduce((acc, s) => acc + s.duration, 0);
      let cursor = ((t + cyc.phaseOffset * totalCycle) % totalCycle + totalCycle) % totalCycle;

      let active = cyc.segments[0];
      for (const seg of cyc.segments) {
        if (cursor <= seg.duration) {
          active = seg;
          break;
        }
        cursor -= seg.duration;
      }

      const frac = active.duration > 0 ? cursor / active.duration : 0;
      CYCLIST_PROBE_POS.x = active.from[0] + (active.to[0] - active.from[0]) * frac;
      CYCLIST_PROBE_POS.z = active.from[1] + (active.to[1] - active.from[1]) * frac;
      if (!active.isBridge) {
        resolvePointAgainstWorld(world, CYCLIST_PROBE_POS, 0.24, { includeDynamicCars: true });
      }
      const x = CYCLIST_PROBE_POS.x;
      const z = CYCLIST_PROBE_POS.z;
      const baseY = active.isBridge ? computeBridgeDeckY(active.from, active.to, frac) : 0.29;
      liveActorRegistry.upsert(cyc.id, 'cyclist', x, z, 0.26, true);
      const dx = active.to[0] - active.from[0];
      const dz = active.to[1] - active.from[1];
      const segDist = Math.hypot(dx, dz);
      const targetYaw = segDist > 0.01 ? Math.atan2(dx, dz) : (cyclistYawRef.current[idx] ?? 0);
      const prevYaw = cyclistYawRef.current[idx] ?? targetYaw;
      const yawDiff = Math.atan2(Math.sin(targetYaw - prevYaw), Math.cos(targetYaw - prevYaw));
      const smoothYaw = prevYaw + yawDiff * Math.min(1, dt * 8);
      cyclistYawRef.current[idx] = smoothYaw;

      // Speed-coupled rolling & pedaling physics (zero slip!) + corner lean banking
      const speed = active.duration > 0 ? segDist / active.duration : 0;
      const wheelR = BIKE_METRICS.wheelRadius * 0.88 * 0.46; // world tire radius ~0.141m
      let ps = cyclistPhysRef.current[idx];
      if (!ps) {
        ps = { wheelAngle: idx * 1.4, crankAngle: idx * 0.7, steerLean: 0 };
        cyclistPhysRef.current[idx] = ps;
      }
      if (!reducedMotion) {
        const dWheel = (speed * dt) / wheelR;
        ps.wheelAngle += dWheel;
        ps.crankAngle = ps.wheelAngle / BIKE_METRICS.gearRatio;
      }
      const targetLean = reducedMotion ? 0 : Math.max(-0.18, Math.min(0.18, yawDiff * 0.45));
      ps.steerLean += (targetLean - ps.steerLean) * Math.min(1, dt * 7);

      grp.position.set(x, baseY, z);
      grp.rotation.order = 'YXZ';
      grp.rotation.set(0, smoothYaw, -ps.steerLean);

      const spin = ps.wheelAngle;
      if (frontWheelRefs.current[idx]) frontWheelRefs.current[idx]!.rotation.x = spin;
      if (rearWheelRefs.current[idx]) rearWheelRefs.current[idx]!.rotation.x = spin;
      const pedal = Math.sin(ps.crankAngle) * 0.45;
      if (leftKneeRefs.current[idx]) leftKneeRefs.current[idx]!.rotation.x = pedal - 0.35;
      if (rightKneeRefs.current[idx]) rightKneeRefs.current[idx]!.rotation.x = -pedal - 0.35;
    });
  });

  return (
    <group>
      {cyclists.map((cyc, idx) => (
        <group
          key={cyc.id}
          ref={(el) => {
            rootRefs.current[idx] = el;
          }}
        >
          {/* Contact shadow */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} raycast={NOOP_RAYCAST}>
            <circleGeometry args={[0.28, 14]} />
            <meshBasicMaterial color="#0A1016" transparent opacity={0.28} depthWrite={false} />
          </mesh>

          <UploadedBoyCyclistModel
            physicsRef={cyclistPhysRef}
            actorIndex={idx}
            fallback={
              <>
          {/* Front & Rear Spoked Bicycle Wheels */}
          {[0.28, -0.28].map((wz, wIdx) => (
            <group
              key={wz}
              ref={(el) => {
                if (wIdx === 0) frontWheelRefs.current[idx] = el;
                else rearWheelRefs.current[idx] = el;
              }}
              position={[0, 0.16, wz]}
            >
              <mesh rotation={[0, Math.PI / 2, 0]} castShadow raycast={NOOP_RAYCAST}>
                <torusGeometry args={[0.145, 0.022, 8, 18]} />
                <meshStandardMaterial color="#1F242B" roughness={0.7} />
              </mesh>
              <mesh rotation={[0, Math.PI / 2, 0]} raycast={NOOP_RAYCAST}>
                <boxGeometry args={[0.26, 0.014, 0.014]} />
                <meshStandardMaterial color="#C8D3DF" metalness={0.8} roughness={0.3} />
              </mesh>
              <mesh rotation={[Math.PI / 2, Math.PI / 2, 0]} raycast={NOOP_RAYCAST}>
                <boxGeometry args={[0.26, 0.014, 0.014]} />
                <meshStandardMaterial color="#C8D3DF" metalness={0.8} roughness={0.3} />
              </mesh>
            </group>
          ))}

          {/* Diamond Frame & Fork */}
          <mesh position={[0, 0.25, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.018, 0.018, 0.44, 8]} />
            <meshStandardMaterial color={cyc.frameColor} metalness={0.4} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.27, -0.08]} rotation={[-0.2, 0, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.018, 0.018, 0.28, 8]} />
            <meshStandardMaterial color={cyc.frameColor} metalness={0.4} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.29, 0.22]} rotation={[0.25, 0, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.018, 0.018, 0.32, 8]} />
            <meshStandardMaterial color={cyc.frameColor} metalness={0.4} roughness={0.4} />
          </mesh>
          {/* Curved Handlebars & Warm Front Dynamo Lamp */}
          <mesh position={[0, 0.45, 0.19]} rotation={[0, 0, Math.PI / 2]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.014, 0.014, 0.26, 8]} />
            <meshStandardMaterial color="#B9C4D0" metalness={0.7} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.38, 0.26]} raycast={NOOP_RAYCAST}>
            <sphereGeometry args={[0.036, 10, 10]} />
            <meshStandardMaterial color="#FFF4C8" emissive="#FFD475" emissiveIntensity={1.9} />
          </mesh>
          {/* Leather Saddle */}
          <mesh position={[0, 0.4, -0.11]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.075, 0.03, 0.12]} />
            <meshStandardMaterial color="#5E3D2A" roughness={0.8} />
          </mesh>

          {/* Pedaling Rider */}
          <mesh
            ref={(el) => {
              leftKneeRefs.current[idx] = el;
            }}
            position={[-0.06, 0.3, -0.04]}
            raycast={NOOP_RAYCAST}
          >
            <cylinderGeometry args={[0.028, 0.024, 0.22, 8]} />
            <meshStandardMaterial color="#252D38" roughness={0.85} />
          </mesh>
          <mesh
            ref={(el) => {
              rightKneeRefs.current[idx] = el;
            }}
            position={[0.06, 0.3, -0.04]}
            raycast={NOOP_RAYCAST}
          >
            <cylinderGeometry args={[0.028, 0.024, 0.22, 8]} />
            <meshStandardMaterial color="#252D38" roughness={0.85} />
          </mesh>
          {/* Rider leaning slightly forward toward handlebars */}
          <group position={[0, 0.48, -0.05]} rotation={[0.28, 0, 0]}>
            <mesh castShadow raycast={NOOP_RAYCAST}>
              <capsuleGeometry args={[0.082, 0.16, 6, 10]} />
              <meshStandardMaterial color={cyc.jacketColor} roughness={0.75} />
            </mesh>
            <mesh position={[-0.08, 0.06, 0.1]} rotation={[-0.7, 0, 0.2]} raycast={NOOP_RAYCAST}>
              <capsuleGeometry args={[0.022, 0.15, 4, 8]} />
              <meshStandardMaterial color={cyc.jacketColor} roughness={0.75} />
            </mesh>
            <mesh position={[0.08, 0.06, 0.1]} rotation={[-0.7, 0, -0.2]} raycast={NOOP_RAYCAST}>
              <capsuleGeometry args={[0.022, 0.15, 4, 8]} />
              <meshStandardMaterial color={cyc.jacketColor} roughness={0.75} />
            </mesh>
            <mesh position={[0, 0.19, 0.02]} castShadow raycast={NOOP_RAYCAST}>
              <sphereGeometry args={[0.074, 12, 12]} />
              <meshStandardMaterial color="#E6BA98" roughness={0.68} />
            </mesh>
            <mesh position={[0, 0.215, 0.005]} raycast={NOOP_RAYCAST}>
              <sphereGeometry args={[0.078, 10, 10, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
              <meshStandardMaterial color="#231D1A" roughness={0.86} />
            </mesh>
          </group>
              </>
            }
          />

          {onSelectMemory && (
            <mesh
              position={[0, 0.4, 0]}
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
                onSelectMemory('elem-walker-community');
              }}
            >
              <cylinderGeometry args={[0.32, 0.32, 0.9, 8]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
};
