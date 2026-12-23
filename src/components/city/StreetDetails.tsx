import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { generateStreetProps } from '@/components/city/streetProps';
import { DrivableCarsLayer } from '@/components/city/DrivableCarsLayer';
import { RealModel, type RealModelInstance } from '@/components/city/RealModel';
import { UploadedGardenChairTableBatch } from '@/components/city/UploadedCityAssets';
import { resolveSceneItemTransform, type SceneItemTransform } from '@/config/worldElementsRegistry';
import { usePerformanceProfile } from '@/lib/performanceProfile';
import { useQualityTier } from '@/lib/qualityTier';
import type { CityBuilding } from '@/lib/api/types';

const ROAD_Y = 0.3;
const NO_RAYCAST: THREE.Mesh['raycast'] = () => undefined;

interface StreetDetailsProps {
  buildings?: CityBuilding[];
  reducedMotion?: boolean;
  isLight?: boolean;
  sceneTransforms?: Record<string, SceneItemTransform>;
}

/**
 * Real-world street detail: uploaded Zhiguli Soviet cars (parked + road-crossing
 * traffic, all driveable in walk / first-person view), timber benches, plus
 * optional bins, hydrants, and fences.
 */
export const StreetDetails: React.FC<StreetDetailsProps> = ({
  buildings = [],
  reducedMotion = false,
  isLight = false,
  sceneTransforms,
}) => {
  const { cars, benches, bins, hydrants, fences } = useMemo(() => generateStreetProps(), []);
  const { tier } = useQualityTier();
  const perf = usePerformanceProfile();
  const isRealistic = tier === 'realistic';
  const density = perf.spec.propDensityScale;
  const scaleList = <T,>(arr: T[]): T[] => {
    if (density >= 0.99) return arr;
    const step = Math.max(1, Math.round(1 / Math.max(0.25, density)));
    return arr.filter((_, i) => i % step === 0);
  };

  const seats = useRef<THREE.InstancedMesh>(null);
  const backs = useRef<THREE.InstancedMesh>(null);
  const legs = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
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
      if (r.current) {
        r.current.instanceMatrix.needsUpdate = true;
        r.current.computeBoundingSphere();
      }
    });
  }, [benches]);

  const gardenSetItems = useMemo(
    () =>
      scaleList(benches).map((b, idx) => {
        const tf = resolveSceneItemTransform(sceneTransforms, `garden-table-${idx}`, b.x, b.z, b.yaw, 1);
        return {
          x: tf.x,
          y: 0.285,
          z: tf.z,
          yaw: tf.rotation,
          scale: tf.scale,
        };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [benches, sceneTransforms, density]
  );

  const binInstances = useMemo<RealModelInstance[]>(
    () => scaleList(bins).map((item) => ({ position: [item.x, ROAD_Y, item.z], rotation: [0, item.yaw, 0], scale: 1 })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bins, density]
  );
  const hydrantInstances = useMemo<RealModelInstance[]>(
    () => scaleList(hydrants).map((item) => ({ position: [item.x, ROAD_Y, item.z], rotation: [0, item.yaw, 0], scale: 1 })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hydrants, density]
  );
  const fenceInstances = useMemo<RealModelInstance[]>(
    () => scaleList(fences).map((item) => ({ position: [item.x, ROAD_Y, item.z], rotation: [0, item.yaw, 0], scale: 1 })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fences, density]
  );

  const b = benches.length;
  return (
    <group>
      {/* Uploaded Zhiguli Soviet cars (parked + road-crossing traffic, driveable in walk / 1st-person view) */}
      <DrivableCarsLayer
        parkedCars={cars}
        buildings={buildings}
        reducedMotion={reducedMotion}
        isLight={isLight}
        sceneTransforms={sceneTransforms}
      />

      {/* Garden wooden chair & table sets (replaces procedural wooden benches) */}
      <UploadedGardenChairTableBatch
        items={gardenSetItems}
        fallback={
          <>
            <instancedMesh ref={seats} args={[undefined, undefined, b]} castShadow={perf.spec.shadows} receiveShadow={perf.spec.shadows} raycast={NO_RAYCAST}>
              <boxGeometry args={[0.52, 0.025, 0.17]} />
              <meshStandardMaterial color="#6B4E34" roughness={0.82} />
            </instancedMesh>
            <instancedMesh ref={backs} args={[undefined, undefined, b]} castShadow={perf.spec.shadows} raycast={NO_RAYCAST}>
              <boxGeometry args={[0.52, 0.15, 0.02]} />
              <meshStandardMaterial color="#6B4E34" roughness={0.82} />
            </instancedMesh>
            <instancedMesh ref={legs} args={[undefined, undefined, b * 2]} castShadow={perf.spec.shadows} raycast={NO_RAYCAST}>
              <boxGeometry args={[0.025, 0.18, 0.15]} />
              <meshStandardMaterial color="#20252B" roughness={0.5} metalness={0.6} />
            </instancedMesh>
          </>
        }
      />

      {/* Optional real-asset street props (appear automatically once GLBs exist) */}
      {isRealistic && (
        <>
          <RealModel id="bin" instances={binInstances} fallback={null} />
          <RealModel id="hydrant" instances={hydrantInstances} fallback={null} />
          <RealModel id="fence" instances={fenceInstances} fallback={null} />
        </>
      )}
    </group>
  );
};
