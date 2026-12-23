import * as THREE from 'three';

export type GoatAnimMode = 'walk' | 'idle' | 'petted';

export const GOAT_BONE = {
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
  tail: 11,
  bell: 12,
} as const;

export interface GoatTemplate {
  parts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material; isBody: boolean }>;
}

export interface GoatRigInstance {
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

function skinGoatGeometry(geo: THREE.BufferGeometry, matName: string, meshName: string): void {
  const pos = geo.attributes.position;
  const count = pos.count;
  const si = new Uint16Array(count * 4);
  const sw = new Float32Array(count * 4);

  const isBell = /bell/i.test(matName) || /^_1_0_/.test(meshName);
  const isBelt = !isBell && /^_2_0_/.test(meshName);

  // Landmarks measured from goat-paper.glb: size=[0.136, 0.360, 0.504], +Z forward, hooves y=0
  // front legs z≈+0.073, back legs z≈-0.146, belly gap z∈[-0.08, 0.00], tail z<-0.175 y>0.21, head z>+0.115 y>0.22
  for (let i = 0; i < count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ids: number[] = [];
    const ws: number[] = [];

    if (isBell) {
      addW(ids, ws, GOAT_BONE.bell, 1);
    } else if (isBelt) {
      const hShare = smoothstep(0.22, 0.28, y);
      addW(ids, ws, GOAT_BONE.spineFront, 1 - hShare * 0.45);
      addW(ids, ws, GOAT_BONE.head, hShare * 0.45);
    } else if (z < -0.175 && y > 0.205) {
      const tw = smoothstep(-0.175, -0.205, z);
      addW(ids, ws, GOAT_BONE.tail, tw);
      addW(ids, ws, GOAT_BONE.root, 1 - tw);
    } else if (z > 0.09 && y > 0.215) {
      const hw = smoothstep(0.09, 0.145, z);
      addW(ids, ws, GOAT_BONE.head, hw);
      addW(ids, ws, GOAT_BONE.spineFront, 1 - hw);
    } else if (y < 0.165) {
      const isFront = z >= -0.025;
      const isLeft = x >= 0;
      const zMask = isFront ? smoothstep(-0.01, 0.035, z) : smoothstep(-0.06, -0.11, z);
      const legShare = smoothstep(0.165, 0.115, y) * zMask;
      const bodyBone = isFront ? GOAT_BONE.spineFront : GOAT_BONE.root;
      addW(ids, ws, bodyBone, 1 - legShare);

      const upperBone = isFront
        ? (isLeft ? GOAT_BONE.flUpper : GOAT_BONE.frUpper)
        : (isLeft ? GOAT_BONE.blUpper : GOAT_BONE.brUpper);
      const lowerBone = isFront
        ? (isLeft ? GOAT_BONE.flLower : GOAT_BONE.frLower)
        : (isLeft ? GOAT_BONE.blLower : GOAT_BONE.brLower);

      const lowW = smoothstep(0.085, 0.045, y);
      addW(ids, ws, upperBone, legShare * (1 - lowW));
      addW(ids, ws, lowerBone, legShare * lowW);
    } else {
      const frontW = smoothstep(-0.08, 0.04, z);
      addW(ids, ws, GOAT_BONE.spineFront, frontW);
      addW(ids, ws, GOAT_BONE.root, 1 - frontW);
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

export function buildGoatTemplate(scene: THREE.Object3D): GoatTemplate {
  scene.updateMatrixWorld(true);
  const parts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material; isBody: boolean }> = [];
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    const rawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const matName = rawMat?.name ?? '';
    const meshName = mesh.name ?? '';
    const isBell = /bell/i.test(matName) || /^_1_0_/.test(meshName);
    const isBelt = !isBell && /^_2_0_/.test(meshName);
    skinGoatGeometry(geo, matName, meshName);
    const mat = rawMat.clone();
    if (mat instanceof THREE.MeshStandardMaterial) {
      mat.envMapIntensity = isBell ? 1.1 : 0.72;
      mat.side = THREE.DoubleSide;
      mat.needsUpdate = true;
    }
    parts.push({ geometry: geo, material: mat, isBody: !isBell && !isBelt });
  });
  return { parts };
}

export function instantiateGoatRig(template: GoatTemplate, coatTint?: string): GoatRigInstance {
  const bones = Array.from({ length: 13 }, () => new THREE.Bone());
  bones[GOAT_BONE.root].position.set(0, 0.19, -0.10);
  bones[GOAT_BONE.spineFront].position.set(0, 0.01, 0.17); // world z = +0.07
  bones[GOAT_BONE.head].position.set(0, 0.06, 0.055); // world z = +0.125

  bones[GOAT_BONE.flUpper].position.set(0.036, -0.045, 0.003); // world z = +0.073
  bones[GOAT_BONE.flLower].position.set(0, -0.075, 0);
  bones[GOAT_BONE.frUpper].position.set(-0.036, -0.045, 0.003);
  bones[GOAT_BONE.frLower].position.set(0, -0.075, 0);

  bones[GOAT_BONE.blUpper].position.set(0.038, -0.04, -0.046); // world z = -0.146
  bones[GOAT_BONE.blLower].position.set(0, -0.075, 0);
  bones[GOAT_BONE.brUpper].position.set(-0.038, -0.04, -0.046);
  bones[GOAT_BONE.brLower].position.set(0, -0.075, 0);

  bones[GOAT_BONE.tail].position.set(0, 0.04, -0.085); // world z = -0.185
  bones[GOAT_BONE.bell].position.set(0, -0.01, 0.086); // world (0, 0.19, 0.156)

  bones[GOAT_BONE.root].add(bones[GOAT_BONE.spineFront]);
  bones[GOAT_BONE.spineFront].add(bones[GOAT_BONE.head]);
  bones[GOAT_BONE.spineFront].add(bones[GOAT_BONE.bell]);
  bones[GOAT_BONE.spineFront].add(bones[GOAT_BONE.flUpper]);
  bones[GOAT_BONE.flUpper].add(bones[GOAT_BONE.flLower]);
  bones[GOAT_BONE.spineFront].add(bones[GOAT_BONE.frUpper]);
  bones[GOAT_BONE.frUpper].add(bones[GOAT_BONE.frLower]);
  bones[GOAT_BONE.root].add(bones[GOAT_BONE.blUpper]);
  bones[GOAT_BONE.blUpper].add(bones[GOAT_BONE.blLower]);
  bones[GOAT_BONE.root].add(bones[GOAT_BONE.brUpper]);
  bones[GOAT_BONE.brUpper].add(bones[GOAT_BONE.brLower]);
  bones[GOAT_BONE.root].add(bones[GOAT_BONE.tail]);

  const root = new THREE.Group();
  root.add(bones[GOAT_BONE.root]);
  root.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(bones);
  const ownedMats: THREE.Material[] = [];
  for (const p of template.parts) {
    let mat = p.material;
    if (coatTint && p.isBody && mat instanceof THREE.MeshStandardMaterial) {
      const tinted = mat.clone();
      tinted.color.set(coatTint);
      mat = tinted;
      ownedMats.push(tinted);
    }
    const sm = new THREE.SkinnedMesh(p.geometry, mat);
    sm.castShadow = false;
    sm.receiveShadow = true;
    sm.frustumCulled = false;
    sm.raycast = () => {};
    sm.bind(skeleton);
    root.add(sm);
  }
  return {
    root,
    bones,
    skeleton,
    blend: 0,
    dispose: () => {
      skeleton.dispose();
      ownedMats.forEach((m) => m.dispose());
    },
  };
}

/** Smooth 4-beat diagonal goat walk with ground-pinned hooves, grazing idle nod, swinging bell & tail wag. */
export function poseGoatRig(
  rig: GoatRigInstance,
  opts: {
    mode: GoatAnimMode;
    phase: number;
    time: number;
    seed: number;
    dt: number;
    reducedMotion: boolean;
  }
): void {
  const { mode, phase, time, seed, dt, reducedMotion } = opts;
  const targetBlend = !reducedMotion && mode === 'walk' ? 1 : 0;
  const rate = dt > 0 ? Math.min(1, dt * 8) : 1;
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
  const dropLift = -(1 - Math.cos(maxSwing)) * 0.12;
  const bob = reducedMotion ? 0 : Math.abs(Math.sin(phase)) * 0.011 * b;
  bones[GOAT_BONE.root].position.set(0, 0.19 + dropLift + bob, -0.10);
  bones[GOAT_BONE.root].rotation.set(
    Math.sin(phase * 2) * 0.025 * b,
    Math.sin(phase) * 0.03 * b,
    Math.sin(phase) * 0.025 * b
  );

  bones[GOAT_BONE.flUpper].rotation.x = -sFL;
  bones[GOAT_BONE.flLower].rotation.x = bendFL;
  bones[GOAT_BONE.frUpper].rotation.x = -sFR;
  bones[GOAT_BONE.frLower].rotation.x = bendFR;
  bones[GOAT_BONE.blUpper].rotation.x = -sBL;
  bones[GOAT_BONE.blLower].rotation.x = -bendBL;
  bones[GOAT_BONE.brUpper].rotation.x = -sBR;
  bones[GOAT_BONE.brLower].rotation.x = -bendBR;

  // Grazing head dip when idle, gentle head bob while walking, happy perk when petted
  const graze = !reducedMotion && mode === 'idle' ? Math.max(0, Math.sin(time * 0.65 + seed)) * 0.42 : 0;
  const walkNod = Math.sin(phase * 2) * 0.055 * b;
  const petNod = mode === 'petted' && !reducedMotion ? -0.12 + Math.sin(time * 9 + seed) * 0.08 : 0;
  bones[GOAT_BONE.head].rotation.set(
    walkNod + graze + petNod,
    !reducedMotion && mode === 'idle' ? Math.sin(time * 0.55 + seed) * 0.18 : 0,
    0
  );

  // Swinging brass bell & lively tail wag
  bones[GOAT_BONE.bell].rotation.z = reducedMotion ? 0 : Math.sin(phase) * 0.24 * b + Math.sin(time * 2.4 + seed) * 0.06;
  bones[GOAT_BONE.bell].rotation.x = reducedMotion ? 0 : Math.cos(phase * 2) * 0.14 * b;
  bones[GOAT_BONE.tail].rotation.y = reducedMotion
    ? 0
    : Math.sin(time * (mode === 'petted' ? 14 : 4.2) + seed) * (mode === 'petted' ? 0.55 : 0.28);
}
