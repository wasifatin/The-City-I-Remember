import * as THREE from 'three';

export type DogAnimMode = 'walk' | 'idle' | 'petted';

export const DOG_BONE = {
  root: 0,
  spineFront: 1,
  head: 2,
  flUpper: 3,
  flLower: 4,
  frUpper: 5,
  frLower: 6,
  blUpper: 7,
  blLower: 8,
  brUpper: 9,
  brLower: 10,
  tail1: 11,
  tail2: 12,
} as const;

export interface DogTemplate {
  parts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material }>;
}

export interface DogRigInstance {
  root: THREE.Group;
  bones: THREE.Bone[];
  skeleton: THREE.Skeleton;
  blend: number;
  dispose: () => void;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

function addW(ids: number[], ws: number[], id: number, w: number): void {
  if (w <= 1e-4) return;
  const idx = ids.indexOf(id);
  if (idx >= 0) ws[idx] += w;
  else {
    ids.push(id);
    ws.push(w);
  }
}

function skinHuskyStandingGeometry(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position;
  const count = pos.count;
  const si = new Uint16Array(count * 4);
  const sw = new Float32Array(count * 4);

  // Landmarks measured from dog-husky-standing.glb: min=[-0.077,0,-0.269], max=[0.077,0.45,0.269]
  // front legs z≈+0.112, back legs z≈-0.125, tail z<-0.16, head z>+0.135 y>0.27
  for (let i = 0; i < count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ids: number[] = [];
    const ws: number[] = [];

    if (z < -0.175 && y > 0.08) {
      const tAttach = smoothstep(-0.175, -0.205, z);
      const t2w = smoothstep(-0.20, -0.25, z);
      addW(ids, ws, DOG_BONE.root, 1 - tAttach);
      addW(ids, ws, DOG_BONE.tail1, tAttach * (1 - t2w));
      addW(ids, ws, DOG_BONE.tail2, tAttach * t2w);
    } else if (z > 0.125 && y > 0.255) {
      const hw = smoothstep(0.125, 0.18, z);
      addW(ids, ws, DOG_BONE.head, hw);
      addW(ids, ws, DOG_BONE.spineFront, 1 - hw);
    } else if (y < 0.21) {
      // Four legs with crisp empty belly gap between z=-0.04 and z=+0.03
      const isFront = z >= -0.005;
      const isLeft = x >= 0;
      const zMask = isFront ? smoothstep(0.01, 0.06, z) : smoothstep(-0.04, -0.09, z);
      const legShare = smoothstep(0.21, 0.155, y) * zMask;
      const bodyBone = isFront ? DOG_BONE.spineFront : DOG_BONE.root;
      addW(ids, ws, bodyBone, 1 - legShare);

      const upperBone = isFront
        ? (isLeft ? DOG_BONE.flUpper : DOG_BONE.frUpper)
        : (isLeft ? DOG_BONE.blUpper : DOG_BONE.brUpper);
      const lowerBone = isFront
        ? (isLeft ? DOG_BONE.flLower : DOG_BONE.frLower)
        : (isLeft ? DOG_BONE.blLower : DOG_BONE.brLower);

      const lowW = smoothstep(0.115, 0.065, y);
      addW(ids, ws, upperBone, legShare * (1 - lowW));
      addW(ids, ws, lowerBone, legShare * lowW);
    } else {
      const frontW = smoothstep(-0.06, 0.06, z);
      addW(ids, ws, DOG_BONE.spineFront, frontW);
      addW(ids, ws, DOG_BONE.root, 1 - frontW);
    }

    const pairs = ids.map((id, k) => ({ id, w: ws[k] })).sort((a, b) => b.w - a.w).slice(0, 4);
    const sum = pairs.reduce((a, p) => a + p.w, 0) || 1;
    const o = i * 4;
    for (let k = 0; k < pairs.length; k += 1) {
      si[o + k] = pairs[k].id;
      sw[o + k] = pairs[k].w / sum;
    }
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
}

export function buildDogTemplate(scene: THREE.Object3D): DogTemplate {
  scene.updateMatrixWorld(true);
  const parts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material }> = [];
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    skinHuskyStandingGeometry(geo);
    const rawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const mat = rawMat.clone();
    if (mat instanceof THREE.MeshStandardMaterial) {
      mat.envMapIntensity = 0.72;
      mat.needsUpdate = true;
    }
    parts.push({ geometry: geo, material: mat });
  });
  return { parts };
}

export function instantiateDogRig(template: DogTemplate): DogRigInstance {
  const bones = Array.from({ length: 13 }, () => new THREE.Bone());
  bones[DOG_BONE.root].position.set(0, 0.24, -0.11);
  bones[DOG_BONE.spineFront].position.set(0, 0.01, 0.22); // world z = +0.11
  bones[DOG_BONE.head].position.set(0, 0.08, 0.06); // world z = +0.17

  bones[DOG_BONE.flUpper].position.set(0.04, -0.04, 0.002); // world z = +0.112
  bones[DOG_BONE.flLower].position.set(0, -0.10, 0);
  bones[DOG_BONE.frUpper].position.set(-0.04, -0.04, 0.002);
  bones[DOG_BONE.frLower].position.set(0, -0.10, 0);

  bones[DOG_BONE.blUpper].position.set(0.042, -0.04, -0.015); // world z = -0.125
  bones[DOG_BONE.blLower].position.set(0, -0.10, 0);
  bones[DOG_BONE.brUpper].position.set(-0.042, -0.04, -0.015);
  bones[DOG_BONE.brLower].position.set(0, -0.10, 0);

  bones[DOG_BONE.tail1].position.set(0, 0.05, -0.075);
  bones[DOG_BONE.tail2].position.set(0, -0.06, -0.045);

  bones[DOG_BONE.root].add(bones[DOG_BONE.spineFront]);
  bones[DOG_BONE.spineFront].add(bones[DOG_BONE.head]);
  bones[DOG_BONE.spineFront].add(bones[DOG_BONE.flUpper]);
  bones[DOG_BONE.flUpper].add(bones[DOG_BONE.flLower]);
  bones[DOG_BONE.spineFront].add(bones[DOG_BONE.frUpper]);
  bones[DOG_BONE.frUpper].add(bones[DOG_BONE.frLower]);
  bones[DOG_BONE.root].add(bones[DOG_BONE.blUpper]);
  bones[DOG_BONE.blUpper].add(bones[DOG_BONE.blLower]);
  bones[DOG_BONE.root].add(bones[DOG_BONE.brUpper]);
  bones[DOG_BONE.brUpper].add(bones[DOG_BONE.brLower]);
  bones[DOG_BONE.root].add(bones[DOG_BONE.tail1]);
  bones[DOG_BONE.tail1].add(bones[DOG_BONE.tail2]);

  const root = new THREE.Group();
  root.add(bones[DOG_BONE.root]);
  root.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(bones);
  for (const p of template.parts) {
    const sm = new THREE.SkinnedMesh(p.geometry, p.material);
    sm.castShadow = false;
    sm.receiveShadow = true;
    sm.frustumCulled = false;
    sm.raycast = () => {};
    sm.bind(skeleton);
    root.add(sm);
  }
  return { root, bones, skeleton, blend: 0, dispose: () => skeleton.dispose() };
}

/** Bouncy diagonal dog trot (FL+BR / FR+BL) with ground-pinned paws and happy wagging tail. */
export function poseDogRig(
  rig: DogRigInstance,
  opts: {
    mode: DogAnimMode;
    phase: number;
    time: number;
    seed: number;
    dt: number;
    reducedMotion: boolean;
  }
): void {
  const { mode, phase, time, seed, dt, reducedMotion } = opts;
  const targetBlend = !reducedMotion && mode === 'walk' ? 1 : 0;
  const rate = dt > 0 ? Math.min(1, dt * 9) : 1;
  rig.blend = targetBlend === rig.blend ? rig.blend : rig.blend + (targetBlend - rig.blend) * rate;
  const b = rig.blend;
  const bones = rig.bones;

  const sFL = Math.sin(phase) * 0.34 * b;
  const sBR = Math.sin(phase) * 0.34 * b;
  const sFR = Math.sin(phase + Math.PI) * 0.34 * b;
  const sBL = Math.sin(phase + Math.PI) * 0.34 * b;

  const bendFL = Math.max(0, Math.cos(phase)) * 0.32 * b;
  const bendBR = Math.max(0, Math.cos(phase)) * 0.24 * b;
  const bendFR = Math.max(0, Math.cos(phase + Math.PI)) * 0.32 * b;
  const bendBL = Math.max(0, Math.cos(phase + Math.PI)) * 0.24 * b;

  const maxSwing = Math.max(Math.abs(sFL), Math.abs(sFR));
  const dropLift = -(1 - Math.cos(maxSwing)) * 0.14;
  const bob = reducedMotion ? 0 : Math.abs(Math.sin(phase)) * 0.012 * b;
  bones[DOG_BONE.root].position.set(0, 0.24 + dropLift + bob, -0.11);
  bones[DOG_BONE.root].rotation.set(Math.sin(phase * 2) * 0.03 * b, Math.sin(phase) * 0.04 * b, Math.sin(phase) * 0.03 * b);

  bones[DOG_BONE.flUpper].rotation.x = -sFL;
  bones[DOG_BONE.flLower].rotation.x = bendFL;
  bones[DOG_BONE.frUpper].rotation.x = -sFR;
  bones[DOG_BONE.frLower].rotation.x = bendFR;
  bones[DOG_BONE.blUpper].rotation.x = -sBL;
  bones[DOG_BONE.blLower].rotation.x = -bendBL;
  bones[DOG_BONE.brUpper].rotation.x = -sBR;
  bones[DOG_BONE.brLower].rotation.x = -bendBR;

  const headBob = Math.sin(phase * 2) * 0.06 * b;
  bones[DOG_BONE.head].rotation.set(headBob, !reducedMotion && mode === 'idle' ? Math.sin(time * 0.9 + seed) * 0.22 : 0, 0);

  const wagFreq = mode === 'petted' ? 16 : 6.5;
  const wagAmp = mode === 'petted' ? 0.55 : 0.32;
  const wag = reducedMotion ? 0 : Math.sin(time * wagFreq + seed) * wagAmp;
  bones[DOG_BONE.tail1].rotation.z = wag;
  bones[DOG_BONE.tail2].rotation.z = wag * 1.25;
}
