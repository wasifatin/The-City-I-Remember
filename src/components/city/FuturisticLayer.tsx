import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { CityBuilding } from '@/lib/api/types';
import { pickMemoryOfTheDay, publicMemoryBuildings } from '@/lib/futureFx';
import { usePerformanceProfile } from '@/lib/performanceProfile';

interface FuturisticLayerProps {
  buildings: CityBuilding[];
  reducedMotion: boolean;
  calmMode: boolean;
  isLight: boolean;
}

const CYAN = new THREE.Color('#5ED6E8');
const GOLD = new THREE.Color('#FFD98A');
const MAX_BEACONS = 36;
const DRONE_COUNT = 22;
const MOTE_COUNT = 360;

/* ------------------------------------------------------------------ */
/* Holographic beacons: light columns over featured + Memory of the Day */
/* ------------------------------------------------------------------ */
const beaconVertex = /* glsl */ `
  varying float vH;
  varying vec3 vInst;
  void main() {
    vH = uv.y;
    #ifdef USE_INSTANCING_COLOR
      vInst = instanceColor;
    #else
      vInst = vec3(0.37, 0.84, 0.91);
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;
const beaconFragment = /* glsl */ `
  uniform float uTime;
  varying float vH;
  varying vec3 vInst;
  void main() {
    float topFade = pow(1.0 - vH, 1.6);
    float bottomFade = smoothstep(0.0, 0.16, vH);
    float fade = topFade * bottomFade;
    float scan = 0.55 + 0.45 * sin(vH * 38.0 - uTime * 3.2);
    gl_FragColor = vec4(vInst * (1.25 + scan * 0.85), fade * (0.16 + 0.14 * scan));
  }
`;

const Beacons: React.FC<{ buildings: CityBuilding[]; reducedMotion: boolean; calmMode: boolean }> = ({
  buildings,
  reducedMotion,
  calmMode,
}) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const ringRef = useRef<THREE.InstancedMesh>(null);
  const beacons = useMemo(() => {
    const day = pickMemoryOfTheDay(buildings);
    const pool = publicMemoryBuildings(buildings).filter((b) => b.featured || b.id === day?.id);
    return pool.slice(0, MAX_BEACONS).map((b) => ({
      x: b.posX,
      z: b.posZ,
      gold: b.id === day?.id,
      phase: (b.posX * 12.9898 + b.posZ * 78.233) % 6.28,
    }));
  }, [buildings]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
        uniforms: { uTime: { value: 0 } },
        vertexShader: beaconVertex,
        fragmentShader: beaconFragment,
      }),
    []
  );
  useEffect(() => () => material.dispose(), [material]);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    const ring = ringRef.current;
    if (!mesh || !ring) return;
    beacons.forEach((b, i) => {
      const height = b.gold ? 22 : 14;
      dummy.position.set(b.x, 0.2 + height / 2, b.z);
      dummy.scale.set(b.gold ? 1.5 : 1, height, b.gold ? 1.5 : 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, b.gold ? GOLD : CYAN);
      ring.setColorAt(i, b.gold ? GOLD : CYAN);
    });
    mesh.count = beacons.length;
    ring.count = beacons.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    if (ring.instanceColor) ring.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [beacons, dummy]);

  useFrame((state) => {
    const ring = ringRef.current;
    if (!ring) return;
    const t = reducedMotion ? 0 : state.clock.elapsedTime;
    material.uniforms.uTime.value = t;
    beacons.forEach((b, i) => {
      const pulse = calmMode ? 0.6 : (t * 0.8 + b.phase) % 1;
      const s = 0.9 + pulse * 2.6;
      dummy.position.set(b.x, 0.12, b.z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(s, s, 1);
      dummy.updateMatrix();
      ring.setMatrixAt(i, dummy.matrix);
    });
    ring.instanceMatrix.needsUpdate = true;
  });

  if (beacons.length === 0) return null;
  return (
    <group renderOrder={5}>
      <instancedMesh ref={meshRef} args={[undefined, undefined, MAX_BEACONS]} frustumCulled={false}>
        <cylinderGeometry args={[0.28, 0.5, 1, 12, 1, true]} />
        <primitive object={material} attach="material" />
      </instancedMesh>
      <instancedMesh ref={ringRef} args={[undefined, undefined, MAX_BEACONS]} frustumCulled={false}>
        <ringGeometry args={[0.85, 1, 40]} />
        <meshBasicMaterial
          transparent
          opacity={0.55}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </instancedMesh>
    </group>
  );
};

/* ------------------------------------------------------------------ */
/* Drone traffic: light-trailed drones on smooth orbital routes        */
/* ------------------------------------------------------------------ */
const TRAIL = 5;

const Drones: React.FC<{ reducedMotion: boolean; maxDrones: number; tickDivisor: number }> = ({
  reducedMotion,
  maxDrones,
  tickDivisor,
}) => {
  const bodyRef = useRef<THREE.InstancedMesh>(null);
  const trailRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const frameStepRef = useRef(0);
  const activeCount = Math.min(DRONE_COUNT, Math.max(0, maxDrones));
  const routes = useMemo(
    () =>
      Array.from({ length: DRONE_COUNT }, (_, i) => {
        const r = (n: number) => {
          const x = Math.sin(i * 91.7 + n * 17.3) * 43758.5453;
          return x - Math.floor(x);
        };
        return {
          rx: 14 + r(1) * 30,
          rz: 12 + r(2) * 28,
          cx: -2 + (r(3) - 0.5) * 8,
          cz: 6 + (r(4) - 0.5) * 8,
          speed: (0.05 + r(5) * 0.07) * (r(6) > 0.5 ? 1 : -1),
          alt: 7 + r(7) * 9,
          bob: r(8) * 6.28,
          phase: r(9) * 6.28,
          warm: r(10) > 0.78,
        };
      }),
    []
  );
  const pos = (i: number, t: number, out: THREE.Vector3) => {
    const d = routes[i];
    const a = d.phase + t * d.speed;
    out.set(
      d.cx + Math.cos(a) * d.rx,
      d.alt + Math.sin(t * 0.6 + d.bob) * 0.5,
      d.cz + Math.sin(a * 1.0) * d.rz
    );
    return out;
  };
  const v = useMemo(() => new THREE.Vector3(), []);
  const tint = useMemo(() => new THREE.Color(), []);

  useLayoutEffect(() => {
    const body = bodyRef.current;
    const trail = trailRef.current;
    if (!body || !trail) return;
    for (let i = 0; i < activeCount; i++) {
      const d = routes[i];
      tint.set(d.warm ? '#FFC46B' : '#7BEAFF');
      body.setColorAt(i, tint);
      for (let k = 0; k < TRAIL; k++) {
        trail.setColorAt(i * TRAIL + k, tint);
      }
    }
    body.count = activeCount;
    trail.count = activeCount * TRAIL;
    if (body.instanceColor) body.instanceColor.needsUpdate = true;
    if (trail.instanceColor) trail.instanceColor.needsUpdate = true;
  }, [activeCount, routes, tint]);

  useFrame((state) => {
    if (activeCount <= 0) return;
    frameStepRef.current = (frameStepRef.current + 1) % Math.max(1, tickDivisor);
    if (frameStepRef.current !== 0 && state.clock.elapsedTime > 0.1) return;

    const body = bodyRef.current;
    const trail = trailRef.current;
    if (!body || !trail) return;
    const t = reducedMotion ? 0 : state.clock.elapsedTime;
    for (let i = 0; i < activeCount; i++) {
      pos(i, t, v);
      dummy.position.copy(v);
      dummy.scale.setScalar(1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      body.setMatrixAt(i, dummy.matrix);
      for (let k = 0; k < TRAIL; k++) {
        pos(i, t - (k + 1) * 1.1, v);
        dummy.position.copy(v);
        dummy.scale.setScalar(0.75 - k * 0.13);
        dummy.updateMatrix();
        trail.setMatrixAt(i * TRAIL + k, dummy.matrix);
      }
    }
    body.instanceMatrix.needsUpdate = true;
    trail.instanceMatrix.needsUpdate = true;
  });

  if (activeCount <= 0) return null;

  return (
    <group>
      <instancedMesh ref={bodyRef} args={[undefined, undefined, DRONE_COUNT]} frustumCulled={false}>
        <sphereGeometry args={[0.2, 10, 8]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={trailRef} args={[undefined, undefined, DRONE_COUNT * TRAIL]} frustumCulled={false}>
        <sphereGeometry args={[0.13, 6, 5]} />
        <meshBasicMaterial toneMapped={false} transparent opacity={0.4} depthWrite={false} />
      </instancedMesh>
    </group>
  );
};

/* ------------------------------------------------------------------ */
/* Data motes: drifting light particles + a slow radar pulse           */
/* ------------------------------------------------------------------ */
const Motes: React.FC<{
  reducedMotion: boolean;
  calmMode: boolean;
  densityScale: number;
}> = ({ reducedMotion, calmMode, densityScale }) => {
  const ref = useRef<THREE.Points>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const activeMotes = Math.max(24, Math.round(MOTE_COUNT * densityScale));
  const data = useMemo(() => {
    const p = new Float32Array(MOTE_COUNT * 3);
    const s = new Float32Array(MOTE_COUNT);
    for (let i = 0; i < MOTE_COUNT; i++) {
      p[i * 3] = (Math.random() - 0.5) * 80;
      p[i * 3 + 1] = Math.random() * 18;
      p[i * 3 + 2] = (Math.random() - 0.5) * 80 + 6;
      s[i] = 0.3 + Math.random() * 0.7;
    }
    return { p, s };
  }, []);

  useLayoutEffect(() => {
    ref.current?.geometry.setDrawRange(0, activeMotes);
  }, [activeMotes]);

  useFrame((state, delta) => {
    const pts = ref.current;
    if (pts && !reducedMotion && !calmMode) {
      const arr = (pts.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
      for (let i = 0; i < activeMotes; i++) {
        arr[i * 3 + 1] += delta * (0.25 + data.s[i] * 0.4);
        arr[i * 3] += Math.sin(state.clock.elapsedTime * 0.3 + i) * delta * 0.15;
        if (arr[i * 3 + 1] > 18) arr[i * 3 + 1] = 0;
      }
      pts.geometry.attributes.position.needsUpdate = true;
    }
    const ring = ringRef.current;
    if (ring && !reducedMotion) {
      const k = (state.clock.elapsedTime % 14) / 14;
      const s = 4 + k * 70;
      ring.scale.set(s, s, 1);
      (ring.material as THREE.MeshBasicMaterial).opacity = (1 - k) * (1 - k) * 0.35;
    }
  });

  return (
    <group>
      <points ref={ref} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[data.p, 3]} />
        </bufferGeometry>
        <pointsMaterial
          color="#8FEFFF"
          size={0.16}
          sizeAttenuation
          transparent
          opacity={0.7}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </points>
      <mesh ref={ringRef} position={[-1, 0.08, 6]} rotation={[-Math.PI / 2, 0, 0]} frustumCulled={false}>
        <ringGeometry args={[0.97, 1, 96]} />
        <meshBasicMaterial
          color="#5ED6E8"
          transparent
          opacity={0.3}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
};

export const FuturisticLayer: React.FC<FuturisticLayerProps> = ({
  buildings,
  reducedMotion,
  calmMode,
  isLight,
}) => {
  const perf = usePerformanceProfile();
  return (
    <group visible>
      <Beacons buildings={buildings} reducedMotion={reducedMotion} calmMode={calmMode} />
      {!isLight && perf.spec.enableFuturisticDrones && (
        <Drones
          reducedMotion={reducedMotion}
          maxDrones={perf.spec.maxFuturisticDrones}
          tickDivisor={perf.spec.animationTickDivisor}
        />
      )}
      {!isLight && perf.activeProfile !== 'fallback' && (
        <Motes
          reducedMotion={reducedMotion}
          calmMode={calmMode}
          densityScale={perf.spec.particleDensityScale}
        />
      )}
    </group>
  );
};
