import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { generateStreetProps, type CarSpec } from '@/components/city/streetProps';
import { RealModel, useAssetAvailable, type RealModelInstance } from '@/components/city/RealModel';
import { useQualityTier } from '@/lib/qualityTier';
import type { AssetId } from '@/config/assetManifest';

const ROAD_Y = 0.3;
const NO_RAYCAST: THREE.Mesh['raycast'] = () => undefined;
const CAR_ASSET_IDS: readonly [AssetId, AssetId, AssetId, AssetId] = [
  'car-01',
  'car-02',
  'car-03',
  'car-04',
];

const ProceduralCarsBatch: React.FC<{ cars: CarSpec[] }> = ({ cars }) => {
  const body = useRef<THREE.InstancedMesh>(null);
  const roof = useRef<THREE.InstancedMesh>(null);
  const cabin = useRef<THREE.InstancedMesh>(null);
  const wheels = useRef<THREE.InstancedMesh>(null);
  const headLights = useRef<THREE.InstancedMesh>(null);
  const tailLights = useRef<THREE.InstancedMesh>(null);

  const cabinGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.31, 0.43, 0.22, 4, 1);
    g.rotateY(Math.PI / 4);
    g.scale(1.5, 1, 1);
    return g;
  }, []);
  const wheelGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.13, 0.13, 0.1, 18);
    g.rotateX(Math.PI / 2);
    return g;
  }, []);

  useEffect(() => {
    return () => {
      cabinGeo.dispose();
      wheelGeo.dispose();
    };
  }, [cabinGeo, wheelGeo]);

  useLayoutEffect(() => {
    const carM = new THREE.Matrix4();
    const local = new THREE.Matrix4();
    const out = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const one = new THREE.Vector3(1, 1, 1);
    const tint = new THREE.Color();
    const put = (mesh: THREE.InstancedMesh | null, index: number, pos: [number, number, number]) => {
      if (!mesh) return;
      local.compose(new THREE.Vector3(...pos), q.identity(), one);
      mesh.setMatrixAt(index, out.multiplyMatrices(carM, local));
    };
    cars.forEach((c, i) => {
      carM.compose(new THREE.Vector3(c.x, ROAD_Y, c.z), q.setFromEuler(e.set(0, c.yaw, 0)), one);
      put(body.current, i, [0, 0.2, 0]);
      put(cabin.current, i, [-0.06, 0.43, 0]);
      put(roof.current, i, [-0.06, 0.55, 0]);
      tint.set(c.color);
      body.current?.setColorAt(i, tint);
      roof.current?.setColorAt(i, tint);
      let w = 0;
      [-1, 1].forEach((sx) =>
        [-1, 1].forEach((sz) => {
          put(wheels.current, i * 4 + w, [sx * 0.5, 0.13, sz * 0.32]);
          w += 1;
        })
      );
      [-1, 1].forEach((sz, k) => {
        put(headLights.current, i * 2 + k, [0.78, 0.22, sz * 0.22]);
        put(tailLights.current, i * 2 + k, [-0.78, 0.24, sz * 0.22]);
      });
    });
    [body, roof, cabin, wheels, headLights, tailLights].forEach((r) => {
      if (!r.current) return;
      r.current.instanceMatrix.needsUpdate = true;
      if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true;
    });
  }, [cars]);

  const n = cars.length;
  if (n === 0) return null;
  return (
    <group>
      <instancedMesh ref={body} args={[undefined, undefined, n]} castShadow receiveShadow raycast={NO_RAYCAST} frustumCulled={false}>
        <boxGeometry args={[1.55, 0.24, 0.66]} />
        <meshPhysicalMaterial metalness={0.55} roughness={0.3} clearcoat={1} clearcoatRoughness={0.08} />
      </instancedMesh>
      <instancedMesh ref={cabin} args={[cabinGeo, undefined, n]} castShadow raycast={NO_RAYCAST} frustumCulled={false}>
        <meshPhysicalMaterial color="#0B1319" metalness={0.9} roughness={0.06} />
      </instancedMesh>
      <instancedMesh ref={roof} args={[undefined, undefined, n]} castShadow raycast={NO_RAYCAST} frustumCulled={false}>
        <boxGeometry args={[0.66, 0.025, 0.44]} />
        <meshPhysicalMaterial metalness={0.55} roughness={0.3} clearcoat={1} clearcoatRoughness={0.08} />
      </instancedMesh>
      <instancedMesh ref={wheels} args={[wheelGeo, undefined, n * 4]} castShadow raycast={NO_RAYCAST} frustumCulled={false}>
        <meshStandardMaterial color="#0F1113" roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={headLights} args={[undefined, undefined, n * 2]} raycast={NO_RAYCAST} frustumCulled={false}>
        <boxGeometry args={[0.025, 0.05, 0.14]} />
        <meshStandardMaterial color="#EDEBE0" emissive="#FFF3D6" emissiveIntensity={0.25} roughness={0.2} />
      </instancedMesh>
      <instancedMesh ref={tailLights} args={[undefined, undefined, n * 2]} raycast={NO_RAYCAST} frustumCulled={false}>
        <boxGeometry args={[0.025, 0.045, 0.14]} />
        <meshStandardMaterial color="#6A0E12" emissive="#FF2A2A" emissiveIntensity={0.7} roughness={0.3} />
      </instancedMesh>
    </group>
  );
};

/**
 * Real-world street detail: four parked car slots (car-01..car-04 with clear-coat
 * procedural fallback), timber benches, plus optional bins, hydrants, and fences.
 * Every group swaps independently via RealModel when matching GLBs exist.
 */
export const StreetDetails: React.FC = () => {
  const { cars, benches, bins, hydrants, fences } = useMemo(() => generateStreetProps(), []);
  const { tier, isMobile } = useQualityTier();
  const isRealistic = tier === 'realistic';
  const halfOnMobile = <T,>(arr: T[]): T[] => (isMobile ? arr.filter((_, i) => i % 2 === 0) : arr);
  const car0Avail = useAssetAvailable(isRealistic ? 'car-01' : null);
  const car1Avail = useAssetAvailable(isRealistic ? 'car-02' : null);
  const car2Avail = useAssetAvailable(isRealistic ? 'car-03' : null);
  const car3Avail = useAssetAvailable(isRealistic ? 'car-04' : null);
  const benchAvail = useAssetAvailable(isRealistic ? 'bench' : null);

  const carAvail = [
    isRealistic && (car0Avail.high || car0Avail.low),
    isRealistic && (car1Avail.high || car1Avail.low),
    isRealistic && (car2Avail.high || car2Avail.low),
    isRealistic && (car3Avail.high || car3Avail.low),
  ];
  const useRealBenches = isRealistic && (benchAvail.high || benchAvail.low);

  const seats = useRef<THREE.InstancedMesh>(null);
  const backs = useRef<THREE.InstancedMesh>(null);
  const legs = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    if (useRealBenches) return;
    const carM = new THREE.Matrix4();
    const local = new THREE.Matrix4();
    const out = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const one = new THREE.Vector3(1, 1, 1);
    const put = (mesh: THREE.InstancedMesh | null, index: number, pos: [number, number, number]) => {
      if (!mesh) return;
      local.compose(new THREE.Vector3(...pos), q.identity(), one);
      mesh.setMatrixAt(index, out.multiplyMatrices(carM, local));
    };
    benches.forEach((b, i) => {
      carM.compose(new THREE.Vector3(b.x, ROAD_Y, b.z), q.setFromEuler(e.set(0, b.yaw, 0)), one);
      put(seats.current, i, [0, 0.19, 0]);
      put(backs.current, i, [0, 0.3, -0.08]);
      put(legs.current, i * 2, [-0.2, 0.09, 0]);
      put(legs.current, i * 2 + 1, [0.2, 0.09, 0]);
    });
    [seats, backs, legs].forEach((r) => {
      if (r.current) r.current.instanceMatrix.needsUpdate = true;
    });
  }, [benches, useRealBenches]);

  const carsByVariant = useMemo(() => {
    const groups: [CarSpec[], CarSpec[], CarSpec[], CarSpec[]] = [[], [], [], []];
    cars.forEach((c) => groups[c.variant].push(c));
    return groups;
  }, [cars]);

  const fallbackCars = useMemo(
    () => cars.filter((c) => !carAvail[c.variant]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cars, carAvail[0], carAvail[1], carAvail[2], carAvail[3]]
  );

  const benchInstances = useMemo<RealModelInstance[]>(
    () =>
      benches.map((b) => ({
        position: [b.x, ROAD_Y, b.z],
        rotation: [0, b.yaw, 0],
        scale: 1,
      })),
    [benches]
  );

  const binInstances = useMemo<RealModelInstance[]>(
    () => halfOnMobile(bins).map((item) => ({ position: [item.x, ROAD_Y, item.z], rotation: [0, item.yaw, 0], scale: 1 })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bins, isMobile]
  );
  const hydrantInstances = useMemo<RealModelInstance[]>(
    () => halfOnMobile(hydrants).map((item) => ({ position: [item.x, ROAD_Y, item.z], rotation: [0, item.yaw, 0], scale: 1 })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hydrants, isMobile]
  );
  const fenceInstances = useMemo<RealModelInstance[]>(
    () => halfOnMobile(fences).map((item) => ({ position: [item.x, ROAD_Y, item.z], rotation: [0, item.yaw, 0], scale: 1 })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fences, isMobile]
  );

  const b = benches.length;
  return (
    <group>
      {/* Swap any subset of the 4 car models independently; fallback cars batch in one instanced set */}
      {CAR_ASSET_IDS.map((assetId, idx) =>
        carAvail[idx] && carsByVariant[idx].length > 0 ? (
          <RealModel
            key={assetId}
            id={assetId}
            instances={carsByVariant[idx].map((c) => ({
              position: [c.x, ROAD_Y, c.z],
              rotation: [0, c.yaw, 0],
              scale: 1,
              color: c.color,
            }))}
            castShadow
            receiveShadow
            fallback={null}
          />
        ) : null
      )}
      <ProceduralCarsBatch cars={fallbackCars} />

      {/* Benches: swap to bench.glb when present */}
      {useRealBenches ? (
        <RealModel id="bench" instances={benchInstances} castShadow receiveShadow fallback={null} />
      ) : (
        <>
          <instancedMesh ref={seats} args={[undefined, undefined, b]} castShadow receiveShadow raycast={NO_RAYCAST} frustumCulled={false}>
            <boxGeometry args={[0.52, 0.025, 0.17]} />
            <meshStandardMaterial color="#6B4E34" roughness={0.82} />
          </instancedMesh>
          <instancedMesh ref={backs} args={[undefined, undefined, b]} castShadow raycast={NO_RAYCAST} frustumCulled={false}>
            <boxGeometry args={[0.52, 0.15, 0.02]} />
            <meshStandardMaterial color="#6B4E34" roughness={0.82} />
          </instancedMesh>
          <instancedMesh ref={legs} args={[undefined, undefined, b * 2]} castShadow raycast={NO_RAYCAST} frustumCulled={false}>
            <boxGeometry args={[0.025, 0.18, 0.15]} />
            <meshStandardMaterial color="#20252B" roughness={0.5} metalness={0.6} />
          </instancedMesh>
        </>
      )}

      {/* Optional real-asset street props (appear automatically once GLBs exist) */}
      <RealModel id="bin" instances={binInstances} fallback={null} />
      <RealModel id="hydrant" instances={hydrantInstances} fallback={null} />
      <RealModel id="fence" instances={fenceInstances} fallback={null} />
    </group>
  );
};
