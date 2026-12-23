import * as THREE from 'three';

export type CowAnimMode = 'walk' | 'idle' | 'petted';

export const COW_BONE = {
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

export interface CowTemplate {
  parts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material }>;
}

export interface CowRigInstance {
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

function skinCowGeometry(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position;
  const count = pos.count;
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);

  // Landmarks measured from cow-realistic.glb (min=[-0.191,0,-0.5], max=[0.191,0.691,0.5])
  // Huge empty gap at y < 0.22 between back legs (z < -0.25) and front legs (z > +0.08)!
  for (let i = 0; i < count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ids: number[] = [];
    const ws: number[] = [];

    if (z < -0.345 && y < 0.56) {
      // Hanging tail cleanly isolated behind the hindquarters
      const tailAttach = smoothstep(-0.345, -0.39, z);
      const t2w = smoothstep(0.42, 0.20, y);
      addW(ids, ws, COW_BONE.root, 1 - tailAttach);
      addW(ids, ws, COW_BONE.tail1, tailAttach * (1 - t2w));
      addW(ids, ws, COW_BONE.tail2, tailAttach * t2w);
    } else if (z > 0.25 && y > 0.24) {
      // Neck & head dip smoothly for grazing
      const hdW = smoothstep(0.25, 0.34, z);
      addW(ids, ws, COW_BONE.head, hdW);
      addW(ids, ws, COW_BONE.spineFront, 1 - hdW);
    } else if (y < 0.25) {
      // Four sturdy legs separated cleanly below brisket/belly (empty gap z ∈ [-0.18..+0.08])
      const isFront = z >= -0.05;
      const isLeft = x >= 0;
      const zMask = isFront ? smoothstep(0.06, 0.13, z) : smoothstep(-0.15, -0.23, z);
      const legShare = smoothstep(0.25, 0.19, y) * zMask;
      const bodyBone = isFront ? COW_BONE.spineFront : COW_BONE.root;
      addW(ids, ws, bodyBone, 1 - legShare);

      const upperBone = isFront
        ? (isLeft ? COW_BONE.flUpper : COW_BONE.frUpper)
        : (isLeft ? COW_BONE.blUpper : COW_BONE.brUpper);
      const lowerBone = isFront
        ? (isLeft ? COW_BONE.flLower : COW_BONE.frLower)
        : (isLeft ? COW_BONE.blLower : COW_BONE.brLower);

      const lowW = smoothstep(0.14, 0.08, y);
      addW(ids, ws, upperBone, legShare * (1 - lowW));
      addW(ids, ws, lowerBone, legShare * lowW);
    } else {
      const frontW = smoothstep(-0.12, 0.12, z);
      addW(ids, ws, COW_BONE.spineFront, frontW);
      addW(ids, ws, COW_BONE.root, 1 - frontW);
    }

    const pairs = ids.map((id, k) => ({ id, w: ws[k] })).sort((a, b) => b.w - a.w).slice(0, 4);
    const sum = pairs.reduce((a, p) => a + p.w, 0) || 1;
    const o = i * 4;
    for (let k = 0; k < pairs.length; k += 1) {
      skinIndex[o + k] = pairs[k].id;
      skinWeight[o + k] = pairs[k].w / sum;
    }
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
}

export function buildCowTemplate(scene: THREE.Object3D): CowTemplate {
  scene.updateMatrixWorld(true);
  const parts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material }> = [];
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    skinCowGeometry(geo);
    const rawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const mat = rawMat.clone();
    if (mat instanceof THREE.MeshStandardMaterial) {
      mat.envMapIntensity = 0.7;
      mat.needsUpdate = true;
    }
    parts.push({ geometry: geo, material: mat });
  });
  return { parts };
}

export function instantiateCowRig(template: CowTemplate): CowRigInstance {
  const bones = Array.from({ length: 13 }, () => new THREE.Bone());
  // Exact bone pivots measured from cow-realistic.glb (front legs z≈+0.19, back legs z≈-0.25, tail z≈-0.38)
  bones[COW_BONE.root].position.set(0, 0.34, -0.22);
  bones[COW_BONE.spineFront].position.set(0, 0.01, 0.40); // world z = +0.18
  bones[COW_BONE.head].position.set(0, 0.08, 0.12); // world z = +0.30

  bones[COW_BONE.flUpper].position.set(0.08, -0.08, 0.01); // world (0.08, 0.27, +0.19)
  bones[COW_BONE.flLower].position.set(0, -0.13, 0); // world y = 0.14
  bones[COW_BONE.frUpper].position.set(-0.08, -0.08, 0.01);
  bones[COW_BONE.frLower].position.set(0, -0.13, 0);

  bones[COW_BONE.blUpper].position.set(0.08, -0.07, -0.03); // world (0.08, 0.27, -0.25)
  bones[COW_BONE.blLower].position.set(0, -0.13, 0); // world y = 0.14
  bones[COW_BONE.brUpper].position.set(-0.08, -0.07, -0.03);
  bones[COW_BONE.brLower].position.set(0, -0.13, 0);

  bones[COW_BONE.tail1].position.set(0, 0.12, -0.16); // world z = -0.38
  bones[COW_BONE.tail2].position.set(0, -0.16, -0.02);

  bones[COW_BONE.root].add(bones[COW_BONE.spineFront]);
  bones[COW_BONE.spineFront].add(bones[COW_BONE.head]);
  bones[COW_BONE.spineFront].add(bones[COW_BONE.flUpper]);
  bones[COW_BONE.flUpper].add(bones[COW_BONE.flLower]);
  bones[COW_BONE.spineFront].add(bones[COW_BONE.frUpper]);
  bones[COW_BONE.frUpper].add(bones[COW_BONE.frLower]);
  bones[COW_BONE.root].add(bones[COW_BONE.blUpper]);
  bones[COW_BONE.blUpper].add(bones[COW_BONE.blLower]);
  bones[COW_BONE.root].add(bones[COW_BONE.brUpper]);
  bones[COW_BONE.brUpper].add(bones[COW_BONE.brLower]);
  bones[COW_BONE.root].add(bones[COW_BONE.tail1]);
  bones[COW_BONE.tail1].add(bones[COW_BONE.tail2]);

  const root = new THREE.Group();
  root.add(bones[COW_BONE.root]);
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

/**
 * Heavy, grounded 4-beat cow walking gait with shoulder sway, grazing head dip, and lazy tail swish.
 */
export function poseCowRig(
  rig: CowRigInstance,
  opts: {
    mode: CowAnimMode;
    phase: number;
    time: number;
    seed: number;
    dt: number;
    reducedMotion: boolean;
  }
): void {
  const { mode, phase, time, seed, dt, reducedMotion } = opts;
  const targetBlend = !reducedMotion && mode === 'walk' ? 1 : 0;
  const rate = dt > 0 ? Math.min(1, dt * 6) : 1;
  rig.blend = targetBlend === rig.blend ? rig.blend : rig.blend + (targetBlend - rig.blend) * rate;
  const b = rig.blend;
  const bones = rig.bones;

  // Heavy 4-beat walk sequence: FL -> BR -> FR -> BL
  const aFL = Math.sin(phase) * 0.24 * b;
  const aBR = Math.sin(phase + Math.PI * 0.5) * 0.24 * b;
  const aFR = Math.sin(phase + Math.PI) * 0.24 * b;
  const aBL = Math.sin(phase + Math.PI * 1.5) * 0.24 * b;

  const bendFL = Math.max(0, Math.cos(phase)) * 0.16 * b;
  const bendBR = Math.max(0, Math.cos(phase + Math.PI * 0.5)) * 0.16 * b;
  const bendFR = Math.max(0, Math.cos(phase + Math.PI)) * 0.16 * b;
  const bendBL = Math.max(0, Math.cos(phase + Math.PI * 1.5)) * 0.16 * b;

  // Ground-pin lowest hoof slightly downward when legs swing
  const maxSwing = Math.max(Math.abs(aFL), Math.abs(aFR), Math.abs(aBL), Math.abs(aBR));
  const dropLift = -(1 - Math.cos(maxSwing)) * 0.22;
  const bob = reducedMotion ? 0 : Math.abs(Math.sin(phase)) * 0.008 * b;
  bones[COW_BONE.root].position.set(0, 0.34 + dropLift + bob, -0.22);
  bones[COW_BONE.root].rotation.set(0, Math.sin(phase) * 0.03 * b, Math.sin(phase) * 0.025 * b);
  bones[COW_BONE.spineFront].rotation.set(0, -Math.sin(phase) * 0.04 * b, 0);

  bones[COW_BONE.flUpper].rotation.x = -aFL;
  bones[COW_BONE.flLower].rotation.x = bendFL;
  bones[COW_BONE.frUpper].rotation.x = -aFR;
  bones[COW_BONE.frLower].rotation.x = bendFR;
  bones[COW_BONE.blUpper].rotation.x = -aBL;
  bones[COW_BONE.blLower].rotation.x = -bendBL;
  bones[COW_BONE.brUpper].rotation.x = -aBR;
  bones[COW_BONE.brLower].rotation.x = -bendBR;

  // Slow head grazing dip when idle, warm nod when petted
  const graze = !reducedMotion && mode === 'idle' ? 0.26 + Math.sin(time * 0.6 + seed) * 0.12 : 0;
  const petNod = !reducedMotion && mode === 'petted' ? Math.sin(time * 3.2 + seed) * 0.1 : 0;
  const headBob = Math.sin(phase * 2) * 0.04 * b;
  bones[COW_BONE.head].rotation.set(graze + petNod + headBob, !reducedMotion && mode === 'idle' ? Math.sin(time * 0.45 + seed) * 0.18 : 0, 0);

  // Lazy fly-swatting tail sway
  const swish = reducedMotion ? 0 : Math.sin(time * 1.9 + seed) * 0.28;
  bones[COW_BONE.tail1].rotation.z = swish;
  bones[COW_BONE.tail2].rotation.z = swish * 1.25;
}
