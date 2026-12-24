import { useWalkMode } from '@/lib/walkMode';
import React, { Component, Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useCityGLTF as useGLTF } from '@/components/city/gltfLoader';
import * as THREE from 'three';
import { CAR_VARIANT_LABELS, type CarSpec } from '@/components/city/streetProps';
import { getTrafficRoutes, sampleRoadY, spawnTrafficCars } from '@/components/city/roadNetwork';
import {
  carForward,
  carRegistry,
  driveMode,
  useDriveMode,
  yawFromDirection,
  type CarRuntime,
} from '@/lib/driveMode';
import {
  buildWorldColliders,
  liveActorRegistry,
  resolveCarCapsuleAgainstWorld,
} from '@/components/city/worldColliders';
import type { SceneItemTransform } from '@/config/worldElementsRegistry';
import { usePerformanceProfile } from '@/lib/performanceProfile';
import type { CityBuilding } from '@/lib/api/types';

const ROAD_Y = 0.305;
const NO_RAYCAST: THREE.Mesh['raycast'] = () => undefined;
const CAR_URLS = [
  '/assets/models/props/car-01.glb',
  '/assets/models/props/car-02.glb',
  '/assets/models/props/car-03.glb',
  '/assets/models/props/car-04.glb',
] as const;

const lerpAngle = (a: number, b: number, t: number) =>
  a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

interface CarVariantGeo {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

function buildInitialCars(parked: CarSpec[], includeTraffic: boolean): CarRuntime[] {
  const parkedRuntime: CarRuntime[] = parked.map((c, idx) => ({
    id: `parked-${idx}`,
    variant: c.variant,
    label: CAR_VARIANT_LABELS[c.variant],
    x: c.x,
    y: sampleRoadY(c.x, c.z),
    z: c.z,
    yaw: c.yaw,
    pitch: 0,
    speed: 0,
    steerAngle: 0,
    headlightsOn: false,
    kind: 'parked',
  }));
  return includeTraffic ? [...parkedRuntime, ...spawnTrafficCars()] : parkedRuntime;
}

class CarErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

const ZhiguliCarsScene: React.FC<{
  parkedCars: CarSpec[];
  buildings: CityBuilding[];
  includeTraffic: boolean;
  reducedMotion: boolean;
  isLight: boolean;
  sceneTransforms?: Record<string, SceneItemTransform>;
}> = ({ parkedCars, buildings, includeTraffic, reducedMotion, isLight, sceneTransforms }) => {
  const world = useMemo(
    () => buildWorldColliders({ buildings, includeDoorways: false }),
    [buildings]
  );
  const g0 = useGLTF(CAR_URLS[0]);
  const g1 = useGLTF(CAR_URLS[1]);
  const g2 = useGLTF(CAR_URLS[2]);
  const g3 = useGLTF(CAR_URLS[3]);
  const { drivingCarId, drivingVariant } = useDriveMode();

  const variantAssets = useMemo<CarVariantGeo[]>(() => {
    const scenes = [g0.scene, g1.scene, g2.scene, g3.scene];
    return scenes.map((scene) => {
      scene.updateMatrixWorld(true);
      let foundMesh: THREE.Mesh | null = null;
      scene.traverse((obj) => {
        if (!foundMesh && (obj as THREE.Mesh).isMesh) {
          foundMesh = obj as THREE.Mesh;
        }
      });
      if (!foundMesh) {
        return {
          geometry: new THREE.BoxGeometry(1.68, 0.56, 0.74),
          material: new THREE.MeshStandardMaterial({ color: '#8A8F94', roughness: 0.45 }),
        };
      }
      const mesh = foundMesh as THREE.Mesh;
      const geo = mesh.geometry.clone();
      geo.applyMatrix4(mesh.matrixWorld);
      const rawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const mat = rawMat.clone();
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.envMapIntensity = 1.15;
        mat.side = THREE.DoubleSide;
        mat.needsUpdate = true;
      }
      return { geometry: geo, material: mat };
    });
  }, [g0.scene, g1.scene, g2.scene, g3.scene]);

  useEffect(() => {
    return () => {
      variantAssets.forEach((a) => {
        a.geometry.dispose();
        a.material.dispose();
      });
    };
  }, [variantAssets]);

  const initialCars = useMemo(() => {
    const list = buildInitialCars(parkedCars, includeTraffic);
    carRegistry.init(list);
    return list;
  }, [parkedCars, includeTraffic]);

  useEffect(() => {
    if (!sceneTransforms) return;
    carRegistry.getAll().forEach((c) => {
      if (c.kind !== 'parked') return;
      const ov = sceneTransforms[`car-${c.id}`];
      if (!ov || driveMode.get().drivingCarId === c.id) return;
      c.x = ov.x;
      c.z = ov.z;
      c.y = sampleRoadY(ov.x, ov.z);
      if (ov.rotation !== undefined) c.yaw = ov.rotation;
    });
  }, [sceneTransforms]);

  const routes = useMemo(() => getTrafficRoutes(), []);

  // Add headroom so personal-world spawned cars render cleanly in instanced slots once parked
  const capacities = useMemo<[number, number, number, number]>(() => {
    const c: [number, number, number, number] = [0, 0, 0, 0];
    initialCars.forEach((car) => {
      c[car.variant] += 1;
    });
    return [c[0] + 4, c[1] + 4, c[2] + 4, c[3] + 4];
  }, [initialCars]);

  const maxLights = initialCars.length + 16;
  const meshRefs = useRef<(THREE.InstancedMesh | null)[]>([null, null, null, null]);
  const drivenCarGroupRef = useRef<THREE.Group>(null);
  const headBulbRef = useRef<THREE.InstancedMesh>(null);
  const headConeRef = useRef<THREE.InstancedMesh>(null);
  const tailBulbRef = useRef<THREE.InstancedMesh>(null);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const subDummy = useMemo(() => new THREE.Object3D(), []);
  const hiddenMatrix = useMemo(() => new THREE.Matrix4().makeScale(0, 0, 0), []);
  const bulbGeo = useMemo(() => new THREE.BoxGeometry(0.025, 0.048, 0.11), []);
  const coneGeo = useMemo(() => {
    const g = new THREE.ConeGeometry(0.32, 2.2, 16, 1, true);
    g.rotateZ(Math.PI / 2);
    g.translate(1.1, 0, 0);
    return g;
  }, []);

  useEffect(() => {
    return () => {
      bulbGeo.dispose();
      coneGeo.dispose();
    };
  }, [bulbGeo, coneGeo]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const activeDriveId = driveMode.get().drivingCarId;
    const allCars = carRegistry.getAll();

    // 1. Advance AI traffic cars along city road-and-bridge loops
    if (!reducedMotion) {
      for (const car of allCars) {
        if (car.kind !== 'traffic' || car.id === activeDriveId) continue;
        const route = routes[car.routeIndex ?? 0];
        if (!route) continue;
        const wpIdx = car.waypointIndex ?? 0;
        const [tx, tz] = route.waypoints[wpIdx];
        const dx = tx - car.x;
        const dz = tz - car.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 0.55) {
          car.waypointIndex = (wpIdx + 1) % route.waypoints.length;
        }

        const targetYaw = yawFromDirection(dx, dz);
        car.yaw = lerpAngle(car.yaw, targetYaw, Math.min(1, dt * 6.5));

        const [fx, fz] = carForward(car.yaw);
        let desiredSpeed = car.baseSpeed ?? route.speed;

        for (const other of allCars) {
          if (other.id === car.id) continue;
          const ox = other.x - car.x;
          const oz = other.z - car.z;
          const od2 = ox * ox + oz * oz;
          if (od2 > 14) continue;
          const od = Math.sqrt(od2);
          const forwardDot = (ox * fx + oz * fz) / (od || 1);
          const lateralDist = Math.abs(ox * -fz + oz * fx);
          if (forwardDot > 0.72 && lateralDist < 0.86) {
            if (od < 2.2) {
              desiredSpeed = 0;
              break;
            }
            if (od < 3.6) {
              desiredSpeed = Math.min(desiredSpeed, (car.baseSpeed ?? route.speed) * ((od - 2.2) / 1.4));
            }
          }
        }

        // Yield smoothly for walking citizens, cyclists, animals, and WalkMode player ahead
        if (desiredSpeed > 0.05) {
          for (const actor of liveActorRegistry.values()) {
            if (!actor.active) continue;
            const ox = actor.x - car.x;
            const oz = actor.z - car.z;
            const od2 = ox * ox + oz * oz;
            if (od2 > 9) continue;
            const od = Math.sqrt(od2);
            const forwardDot = (ox * fx + oz * fz) / (od || 1);
            const lateralDist = Math.abs(ox * -fz + oz * fx);
            if (forwardDot > 0.76 && lateralDist < 0.72 + actor.radius) {
              if (od < 1.55 + actor.radius) {
                desiredSpeed = 0;
                break;
              }
              if (od < 2.75) {
                desiredSpeed = Math.min(
                  desiredSpeed,
                  (car.baseSpeed ?? route.speed) * ((od - 1.55) / 1.2)
                );
              }
            }
          }
        }

        const prevX = car.x;
        const prevZ = car.z;
        car.speed += (desiredSpeed - car.speed) * Math.min(1, dt * 5.0);
        car.x += fx * car.speed * dt;
        car.z += fz * car.speed * dt;

        // Enforce real-world static & dynamic collision capsule on traffic cars too
        resolveCarCapsuleAgainstWorld(world, car, car.yaw, 0.34, car.id);
        if (Math.hypot(car.x - prevX, car.z - prevZ) < car.speed * dt * 0.2 && car.speed > 0.3) {
          car.speed *= 0.4;
        }

        const targetY = sampleRoadY(car.x, car.z);
        const yAhead = sampleRoadY(car.x + fx * 0.42, car.z + fz * 0.42);
        const yBehind = sampleRoadY(car.x - fx * 0.42, car.z - fz * 0.42);
        car.y += (targetY - car.y) * Math.min(1, dt * 16);
        car.pitch += (Math.atan2(yAhead - yBehind, 0.84) - car.pitch) * Math.min(1, dt * 12);
      }
    }

    // 2. Render non-driven cars via instanced meshes; render driven car as dedicated hero mesh
    const idxCursor: [number, number, number, number] = [0, 0, 0, 0];
    let lightIdx = 0;
    const headBulbs = headBulbRef.current;
    const headCones = headConeRef.current;
    const tailBulbs = tailBulbRef.current;

    for (const car of allCars) {
      if (car.id === activeDriveId) {
        if (drivenCarGroupRef.current) {
          drivenCarGroupRef.current.position.set(car.x, car.y, car.z);
          drivenCarGroupRef.current.rotation.order = 'YXZ';
          drivenCarGroupRef.current.rotation.set(0, car.yaw, car.pitch);
          drivenCarGroupRef.current.visible = true;
        }
      } else {
        const m = meshRefs.current[car.variant];
        const slot = idxCursor[car.variant];
        if (m && slot < capacities[car.variant]) {
          dummy.position.set(car.x, car.y, car.z);
          dummy.rotation.order = 'YXZ';
          dummy.rotation.set(0, car.yaw, car.pitch);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          m.setMatrixAt(slot, dummy.matrix);
          idxCursor[car.variant] += 1;
        }
      }

      if (lightIdx >= maxLights * 2 - 1) continue;
      const showBeam = car.headlightsOn && !isLight;
      const showBulbs = car.headlightsOn;
      const [fx, fz] = carForward(car.yaw);
      const rx = -fz;
      const rz = fx;
      const cp = Math.cos(car.pitch);
      const sp = Math.sin(car.pitch);

      [-0.22, 0.22].forEach((lat) => {
        if (headBulbs) {
          if (showBulbs) {
            subDummy.position.set(
              car.x + fx * 0.83 * cp + rx * lat,
              car.y + 0.24 + sp * 0.83,
              car.z + fz * 0.83 * cp + rz * lat
            );
            subDummy.rotation.order = 'YXZ';
            subDummy.rotation.set(0, car.yaw, car.pitch);
            subDummy.scale.set(1, 1, 1);
            subDummy.updateMatrix();
            headBulbs.setMatrixAt(lightIdx, subDummy.matrix);
          } else {
            headBulbs.setMatrixAt(lightIdx, hiddenMatrix);
          }
        }
        if (headCones) {
          if (showBeam && (car.kind === 'traffic' || car.id === activeDriveId)) {
            subDummy.position.set(
              car.x + fx * 0.85 * cp + rx * lat,
              car.y + 0.21 + sp * 0.85,
              car.z + fz * 0.85 * cp + rz * lat
            );
            subDummy.rotation.order = 'YXZ';
            subDummy.rotation.set(0, car.yaw, car.pitch - 0.08);
            subDummy.scale.set(1, 0.55, 1);
            subDummy.updateMatrix();
            headCones.setMatrixAt(lightIdx, subDummy.matrix);
          } else {
            headCones.setMatrixAt(lightIdx, hiddenMatrix);
          }
        }
        if (tailBulbs) {
          if (showBulbs) {
            subDummy.position.set(
              car.x - fx * 0.81 * cp + rx * lat,
              car.y + 0.22 - sp * 0.81,
              car.z - fz * 0.81 * cp + rz * lat
            );
            subDummy.rotation.order = 'YXZ';
            subDummy.rotation.set(0, car.yaw, car.pitch);
            subDummy.scale.set(1, 1, 1);
            subDummy.updateMatrix();
            tailBulbs.setMatrixAt(lightIdx, subDummy.matrix);
          } else {
            tailBulbs.setMatrixAt(lightIdx, hiddenMatrix);
          }
        }
        lightIdx += 1;
      });
    }

    // Hide any unused instance capacity slots
    meshRefs.current.forEach((m, vIdx) => {
      if (!m) return;
      for (let s = idxCursor[vIdx]; s < capacities[vIdx]; s += 1) {
        m.setMatrixAt(s, hiddenMatrix);
      }
      m.instanceMatrix.needsUpdate = true;
    });
    for (let s = lightIdx; s < maxLights * 2; s += 1) {
      headBulbs?.setMatrixAt(s, hiddenMatrix);
      headCones?.setMatrixAt(s, hiddenMatrix);
      tailBulbs?.setMatrixAt(s, hiddenMatrix);
    }
    if (headBulbs) headBulbs.instanceMatrix.needsUpdate = true;
    if (headCones) headCones.instanceMatrix.needsUpdate = true;
    if (tailBulbs) tailBulbs.instanceMatrix.needsUpdate = true;
  });

  const activeHeroAsset =
    drivingCarId !== null && drivingVariant !== null ? variantAssets[drivingVariant] : null;

  return (
    <group>
      {variantAssets.map((asset, vIdx) => (
        <instancedMesh
          key={`zhiguli-${vIdx}`}
          ref={(el) => {
            meshRefs.current[vIdx] = el;
          }}
          args={[asset.geometry, asset.material, capacities[vIdx]]}
          castShadow
          receiveShadow
          raycast={NO_RAYCAST}
          frustumCulled={false}
        />
      ))}

      {/* Standalone hero mesh for the car you are currently driving — always 100% visible */}
      <group ref={drivenCarGroupRef} visible={Boolean(activeHeroAsset)}>
        {activeHeroAsset && (
          <mesh
            geometry={activeHeroAsset.geometry}
            material={activeHeroAsset.material}
            castShadow
            receiveShadow
            raycast={NO_RAYCAST}
            frustumCulled={false}
          />
        )}
      </group>

      {/* Active headlight & taillight bulbs */}
      <instancedMesh
        ref={headBulbRef}
        args={[bulbGeo, undefined, maxLights * 2]}
        raycast={NO_RAYCAST}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color="#FFF7DD"
          emissive="#FFE4A3"
          emissiveIntensity={isLight ? 0.65 : 2.6}
          roughness={0.2}
          toneMapped={false}
        />
      </instancedMesh>
      <instancedMesh
        ref={tailBulbRef}
        args={[bulbGeo, undefined, maxLights * 2]}
        raycast={NO_RAYCAST}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color="#8E151B"
          emissive="#FF2E2E"
          emissiveIntensity={isLight ? 0.45 : 2.0}
          roughness={0.28}
          toneMapped={false}
        />
      </instancedMesh>

      {/* Soft additive headlight beams at night */}
      <instancedMesh
        ref={headConeRef}
        args={[coneGeo, undefined, maxLights * 2]}
        raycast={NO_RAYCAST}
        frustumCulled={false}
      >
        <meshBasicMaterial
          color="#FFF0C4"
          transparent
          opacity={0.075}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          side={THREE.DoubleSide}
        />
      </instancedMesh>
    </group>
  );
};

/** Procedural fallback rendered only while the Zhiguli GLBs suspend or if loading fails. */
const ProceduralCarsFallback: React.FC<{ cars: CarSpec[] }> = ({ cars }) => {
  const body = useRef<THREE.InstancedMesh>(null);
  const n = cars.length;
  useEffect(() => {
    if (!body.current) return;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    cars.forEach((c, i) => {
      dummy.position.set(c.x, ROAD_Y + 0.2, c.z);
      dummy.rotation.set(0, c.yaw, 0);
      dummy.updateMatrix();
      body.current!.setMatrixAt(i, dummy.matrix);
      col.set(c.color);
      body.current!.setColorAt(i, col);
    });
    body.current.instanceMatrix.needsUpdate = true;
    if (body.current.instanceColor) body.current.instanceColor.needsUpdate = true;
  }, [cars]);

  if (n === 0) return null;
  return (
    <instancedMesh
      ref={body}
      args={[undefined, undefined, n]}
      castShadow
      receiveShadow
      raycast={NO_RAYCAST}
      frustumCulled={false}
    >
      <boxGeometry args={[1.65, 0.36, 0.72]} />
      <meshStandardMaterial metalness={0.45} roughness={0.35} />
    </instancedMesh>
  );
};

/** Renders all 4 uploaded Zhiguli Soviet car models (parked + road-crossing traffic), all driveable in Walk/First-Person mode. */
export const DrivableCarsLayer: React.FC<{
  parkedCars: CarSpec[];
  buildings?: CityBuilding[];
  includeTraffic?: boolean;
  reducedMotion: boolean;
  isLight: boolean;
  sceneTransforms?: Record<string, SceneItemTransform>;
}> = ({ parkedCars, buildings = [], includeTraffic = true, reducedMotion, isLight, sceneTransforms }) => {
  const perf = usePerformanceProfile();
  const fallback = <ProceduralCarsFallback cars={parkedCars} />;
  const { active: walking } = useWalkMode();
  if (!walking && perf.spec.assetDetailLevel !== 'full') {
    return fallback;
  }
  return (
    <CarErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <ZhiguliCarsScene
          parkedCars={parkedCars}
          buildings={buildings}
          includeTraffic={includeTraffic}
          reducedMotion={reducedMotion}
          isLight={isLight}
          sceneTransforms={sceneTransforms}
        />
      </Suspense>
    </CarErrorBoundary>
  );
};
