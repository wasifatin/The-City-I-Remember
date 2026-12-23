import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  CAT_TROT_FRAMES,
  createSampledCatTrot,
  sampleCatTrot,
  type CatVec3,
  type SampledCatTrot,
} from '@/data/catTrotMotion';

export type CatSkinId = 'sumpi' | 'realistic';
export type CatAnimMode = 'walk' | 'idle' | 'petted';

interface SumpiBoneRecord {
  bone: THREE.Object3D;
  restLocalPos: THREE.Vector3;
  restWorldQuat: THREE.Quaternion;
  restWorldDir: THREE.Vector3;
}

export interface SumpiCatRig {
  kind: 'sumpi';
  root: THREE.Group;
  modelRoot: THREE.Object3D;
  butt: SumpiBoneRecord;
  back: SumpiBoneRecord | null;
  neck: SumpiBoneRecord | null;
  head: SumpiBoneRecord | null;
  // Note: cat-sumpi bone labels are mirrored across X (L_* sits at -X right, R_* sits at +X left).
  flUpper: SumpiBoneRecord | null;
  flFore: SumpiBoneRecord | null;
  frUpper: SumpiBoneRecord | null;
  frFore: SumpiBoneRecord | null;
  blThigh: SumpiBoneRecord | null;
  blShin: SumpiBoneRecord | null;
  brThigh: SumpiBoneRecord | null;
  brShin: SumpiBoneRecord | null;
  tail0: SumpiBoneRecord | null;
  tail1: SumpiBoneRecord | null;
  tail2: SumpiBoneRecord | null;
  poseScratch: SampledCatTrot;
  blend: number;
  baseY: number;
  dispose: () => void;
}

export const REAL_CAT_BONE = {
  root: 0,
  spineFront: 1,
  head: 2,
  flUpper: 3,
  flFore: 4,
  frUpper: 5,
  frFore: 6,
  blThigh: 7,
  blShin: 8,
  brThigh: 9,
  brShin: 10,
  tail1: 11,
  tail2: 12,
  tail3: 13,
} as const;

export interface RealisticCatTemplate {
  parts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material }>;
}

export interface RealisticCatRig {
  kind: 'realistic';
  root: THREE.Group;
  bones: THREE.Bone[];
  skeleton: THREE.Skeleton;
  poseScratch: SampledCatTrot;
  blend: number;
  baseY: number;
  dispose: () => void;
}

export type CatRigInstance = SumpiCatRig | RealisticCatRig;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerpDir(a: CatVec3, b: CatVec3, t: number, out: THREE.Vector3): THREE.Vector3 {
  out.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
  if (out.lengthSq() < 1e-8) out.set(0, -1, 0);
  return out.normalize();
}

// ---------------------------------------------------------------------------
// 1. cat_by_sumpitueslag (native 21-bone skinned rig)
// ---------------------------------------------------------------------------
function captureBone(root: THREE.Object3D, name: string, childName?: string): SumpiBoneRecord | null {
  const bone = root.getObjectByName(name);
  if (!bone) return null;
  const wp = new THREE.Vector3();
  const wq = new THREE.Quaternion();
  bone.getWorldPosition(wp);
  bone.getWorldQuaternion(wq);
  const dir = new THREE.Vector3(0, -1, 0);
  if (childName) {
    const ch = root.getObjectByName(childName);
    if (ch) {
      const cp = new THREE.Vector3();
      ch.getWorldPosition(cp);
      if (cp.distanceToSquared(wp) > 1e-8) dir.subVectors(cp, wp).normalize();
    }
  }
  return {
    bone,
    restLocalPos: bone.position.clone(),
    restWorldQuat: wq,
    restWorldDir: dir,
  };
}

export function instantiateSumpiCatRig(scene: THREE.Object3D): SumpiCatRig {
  const root = new THREE.Group();
  const cloned = cloneSkinned(scene);
  root.add(cloned);
  root.updateMatrixWorld(true);

  cloned.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m) => {
      if (m instanceof THREE.MeshStandardMaterial) {
        m.envMapIntensity = 0.72;
        if (m.transparent) {
          m.alphaTest = 0.35;
          m.depthWrite = true;
          m.side = THREE.DoubleSide;
        }
        m.needsUpdate = true;
      }
    });
  });

  const butt = captureBone(cloned, 'Butt_19', 'Back_9');
  if (!butt) throw new Error('cat-sumpi missing root bone Butt_19');

  return {
    kind: 'sumpi',
    root,
    modelRoot: cloned,
    butt,
    back: captureBone(cloned, 'Back_9', 'Neck_2'),
    neck: captureBone(cloned, 'Neck_2', 'Head_1'),
    head: captureBone(cloned, 'Head_1', 'Mouth_0'),
    // R_* sits at +X (character left in +Z-forward), L_* sits at -X (character right)
    flUpper: captureBone(cloned, 'R_Shoulder_8', 'R_Arm_7'),
    flFore: captureBone(cloned, 'R_Arm_7', 'R_FrontPaw_6'),
    frUpper: captureBone(cloned, 'L_Shoulder_5', 'L_Arm_4'),
    frFore: captureBone(cloned, 'L_Arm_4', 'L__FrontPaw_3'),
    blThigh: captureBone(cloned, 'R_Thigh_12', 'R_Leg_11'),
    blShin: captureBone(cloned, 'R_Leg_11', 'R_BackPaw_10'),
    brThigh: captureBone(cloned, 'L_Thigh_15', 'L_Leg_14'),
    brShin: captureBone(cloned, 'L_Leg_14', 'L_BackPaw_13'),
    tail0: captureBone(cloned, 'Tail_18', 'Tail1_17'),
    tail1: captureBone(cloned, 'Tail1_17', 'Tail2_16'),
    tail2: captureBone(cloned, 'Tail2_16'),
    poseScratch: createSampledCatTrot(),
    blend: 0,
    baseY: butt.restLocalPos.y,
    dispose: () => {
      cloned.traverse((obj) => {
        const sm = obj as THREE.SkinnedMesh;
        if (sm.isSkinnedMesh && sm.skeleton) sm.skeleton.dispose();
      });
    },
  };
}

// ---------------------------------------------------------------------------
// 2. realistic_cat (17 static meshes -> runtime 14-bone SkinnedMesh)
// ---------------------------------------------------------------------------
function addW(ids: number[], ws: number[], id: number, w: number): void {
  if (w <= 1e-4) return;
  const idx = ids.indexOf(id);
  if (idx >= 0) ws[idx] += w;
  else { ids.push(id); ws.push(w); }
}

function skinRealisticCatGeometry(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position;
  const count = pos.count;
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);

  for (let i = 0; i < count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ids: number[] = [];
    const ws: number[] = [];

    if (z > 0.205 && y > 0.185) {
      // Head, ears, eyes, cornea, whiskers, mouth, teeth, tongue
      const headW = smoothstep(0.205, 0.255, z) * 0.7 + smoothstep(0.23, 0.28, y) * 0.3;
      const hw = clamp(headW, 0, 1);
      addW(ids, ws, REAL_CAT_BONE.head, hw);
      addW(ids, ws, REAL_CAT_BONE.spineFront, 1 - hw);
    } else if (z < -0.135 && y > 0.185) {
      // Tail extending along -Z (-0.14 -> -0.41)
      const tailAttach = smoothstep(-0.135, -0.175, z);
      const t1w = 1 - smoothstep(-0.20, -0.26, z);
      const t3w = smoothstep(-0.29, -0.35, z);
      const t2w = Math.max(0, 1 - t1w - t3w);
      addW(ids, ws, REAL_CAT_BONE.root, 1 - tailAttach);
      addW(ids, ws, REAL_CAT_BONE.tail1, tailAttach * t1w);
      addW(ids, ws, REAL_CAT_BONE.tail2, tailAttach * t2w);
      addW(ids, ws, REAL_CAT_BONE.tail3, tailAttach * t3w);
    } else if (y < 0.185) {
      // Four legs: wide empty gap cleanly separates front (+Z > 0.145) vs back (-Z < 0.055)
      // Belly vertices in [0.055..0.145] stay bound to spine so belly never sags during trot.
      const isFront = z >= 0.11;
      const isLeft = x >= 0;
      const zLegMask = isFront
        ? smoothstep(0.115, 0.165, z)
        : smoothstep(0.105, 0.045, z);
      const legShare = smoothstep(0.185, 0.135, y) * zLegMask;
      const bodyBone = isFront ? REAL_CAT_BONE.spineFront : REAL_CAT_BONE.root;
      addW(ids, ws, bodyBone, 1 - legShare);

      const upperBone = isFront
        ? (isLeft ? REAL_CAT_BONE.flUpper : REAL_CAT_BONE.frUpper)
        : (isLeft ? REAL_CAT_BONE.blThigh : REAL_CAT_BONE.brThigh);
      const lowerBone = isFront
        ? (isLeft ? REAL_CAT_BONE.flFore : REAL_CAT_BONE.frFore)
        : (isLeft ? REAL_CAT_BONE.blShin : REAL_CAT_BONE.brShin);

      const lowW = smoothstep(0.115, 0.065, y);
      addW(ids, ws, upperBone, legShare * (1 - lowW));
      addW(ids, ws, lowerBone, legShare * lowW);
    } else {
      // Torso spine bridge
      const frontW = smoothstep(0.02, 0.16, z);
      addW(ids, ws, REAL_CAT_BONE.spineFront, frontW);
      addW(ids, ws, REAL_CAT_BONE.root, 1 - frontW);
    }

    const pairs = ids.map((id, k) => ({ id, w: ws[k] })).sort((a, b) => b.w - a.w).slice(0, 4);
    const sum = pairs.reduce((acc, p) => acc + p.w, 0) || 1;
    const o = i * 4;
    for (let k = 0; k < pairs.length; k += 1) {
      skinIndex[o + k] = pairs[k].id;
      skinWeight[o + k] = pairs[k].w / sum;
    }
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
}

export function buildRealisticCatTemplate(scene: THREE.Object3D): RealisticCatTemplate {
  scene.updateMatrixWorld(true);
  const parts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material }> = [];
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    skinRealisticCatGeometry(geo);
    const rawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const mat = rawMat.clone();
    if (mat instanceof THREE.MeshStandardMaterial) {
      mat.envMapIntensity = 0.72;
      if (mat.name === 'Whiskers') {
        mat.side = THREE.DoubleSide;
      }
      mat.needsUpdate = true;
    }
    parts.push({ geometry: geo, material: mat });
  });
  return { parts };
}

export function instantiateRealisticCatRig(template: RealisticCatTemplate): RealisticCatRig {
  const bones = Array.from({ length: 14 }, () => new THREE.Bone());
  bones[REAL_CAT_BONE.root].position.set(0, 0.21, -0.05);
  bones[REAL_CAT_BONE.spineFront].position.set(0, 0.01, 0.24);
  bones[REAL_CAT_BONE.head].position.set(0, 0.06, 0.06);

  bones[REAL_CAT_BONE.flUpper].position.set(0.04, -0.03, 0.04);
  bones[REAL_CAT_BONE.flFore].position.set(0, -0.085, 0);
  bones[REAL_CAT_BONE.frUpper].position.set(-0.04, -0.03, 0.04);
  bones[REAL_CAT_BONE.frFore].position.set(0, -0.085, 0);

  bones[REAL_CAT_BONE.blThigh].position.set(0.042, -0.025, 0.01);
  bones[REAL_CAT_BONE.blShin].position.set(0, -0.085, 0);
  bones[REAL_CAT_BONE.brThigh].position.set(-0.042, -0.025, 0.01);
  bones[REAL_CAT_BONE.brShin].position.set(0, -0.085, 0);

  bones[REAL_CAT_BONE.tail1].position.set(0, 0.04, -0.11);
  bones[REAL_CAT_BONE.tail2].position.set(0, 0.005, -0.09);
  bones[REAL_CAT_BONE.tail3].position.set(0, 0.005, -0.09);

  bones[REAL_CAT_BONE.root].add(bones[REAL_CAT_BONE.spineFront]);
  bones[REAL_CAT_BONE.spineFront].add(bones[REAL_CAT_BONE.head]);
  bones[REAL_CAT_BONE.spineFront].add(bones[REAL_CAT_BONE.flUpper]);
  bones[REAL_CAT_BONE.flUpper].add(bones[REAL_CAT_BONE.flFore]);
  bones[REAL_CAT_BONE.spineFront].add(bones[REAL_CAT_BONE.frUpper]);
  bones[REAL_CAT_BONE.frUpper].add(bones[REAL_CAT_BONE.frFore]);
  bones[REAL_CAT_BONE.root].add(bones[REAL_CAT_BONE.blThigh]);
  bones[REAL_CAT_BONE.blThigh].add(bones[REAL_CAT_BONE.blShin]);
  bones[REAL_CAT_BONE.root].add(bones[REAL_CAT_BONE.brThigh]);
  bones[REAL_CAT_BONE.brThigh].add(bones[REAL_CAT_BONE.brShin]);
  bones[REAL_CAT_BONE.root].add(bones[REAL_CAT_BONE.tail1]);
  bones[REAL_CAT_BONE.tail1].add(bones[REAL_CAT_BONE.tail2]);
  bones[REAL_CAT_BONE.tail2].add(bones[REAL_CAT_BONE.tail3]);

  const root = new THREE.Group();
  root.add(bones[REAL_CAT_BONE.root]);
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

  return {
    kind: 'realistic',
    root,
    bones,
    skeleton,
    poseScratch: createSampledCatTrot(),
    blend: 0,
    baseY: 0.21,
    dispose: () => {
      skeleton.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// 3. Shared Trot Posing Function (zero per-frame allocations)
// ---------------------------------------------------------------------------
const _qDelta = new THREE.Quaternion();
const _qWorld = new THREE.Quaternion();
const _qInvParent = new THREE.Quaternion();
const _qRoot = new THREE.Quaternion();
const _qSpine = new THREE.Quaternion();
const _qFL = new THREE.Quaternion();
const _qFR = new THREE.Quaternion();
const _qBL = new THREE.Quaternion();
const _qBR = new THREE.Quaternion();
const _qT1 = new THREE.Quaternion();
const _qT2 = new THREE.Quaternion();
const _vDir = new THREE.Vector3();
const _vDown = new THREE.Vector3(0, -1, 0);
const _vTailRest = new THREE.Vector3(0, 0, -1);
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const DOWN: CatVec3 = [0, -1, 0];
const TAIL_REST: CatVec3 = [0, 0.08, -0.997];

function applySumpiBone(
  rec: SumpiBoneRecord | null,
  targetDir: THREE.Vector3,
  parentWorldQ: THREE.Quaternion,
  outWorldQ: THREE.Quaternion
): void {
  if (!rec) {
    outWorldQ.copy(parentWorldQ);
    return;
  }
  _qDelta.setFromUnitVectors(rec.restWorldDir, targetDir);
  _qWorld.multiplyQuaternions(_qDelta, rec.restWorldQuat);
  _qInvParent.copy(parentWorldQ).invert();
  rec.bone.quaternion.multiplyQuaternions(_qInvParent, _qWorld);
  outWorldQ.copy(_qWorld);
}

function orientRealBone(
  bone: THREE.Bone,
  restDir: THREE.Vector3,
  targetDir: THREE.Vector3,
  parentWorldQ: THREE.Quaternion,
  outWorldQ: THREE.Quaternion
): void {
  _qWorld.setFromUnitVectors(restDir, targetDir);
  _qInvParent.copy(parentWorldQ).invert();
  bone.quaternion.multiplyQuaternions(_qInvParent, _qWorld);
  outWorldQ.copy(_qWorld);
}

/**
 * Converts an FBX upper-leg swing curve into a clean grounded quadruped direction
 * with natural vertical fore/aft stride (prevents tucked/flying front legs from Blender humerus offset).
 */
function buildLegTarget(
  srcZ: number,
  phaseAngle: number,
  isFront: boolean,
  isUpper: boolean,
  out: THREE.Vector3
): THREE.Vector3 {
  // Smooth diagonal gait: blend FBX longitudinal direction with clean sinusoidal paw arc
  const cleanSwing = Math.sin(phaseAngle) * (isFront ? 0.36 : 0.38);
  const fbxBias = clamp(srcZ, -0.5, 0.5) * 0.25;
  const swingZ = cleanSwing + fbxBias;
  if (isUpper) {
    out.set(0, -1, swingZ);
  } else {
    // Lower leg flexes naturally backward during forward lift (front) and forward during push (back)
    const lift = Math.max(0, Math.cos(phaseAngle));
    const kneeFlex = isFront ? -lift * 0.48 : lift * 0.32;
    out.set(0, -1, swingZ + kneeFlex);
  }
  return out.normalize();
}

/**
 * Applies the extracted 24-frame trotting cat curve to either cat skin (`sumpi` or `realistic`).
 */
export function poseCatRig(
  rig: CatRigInstance,
  opts: {
    mode: CatAnimMode;
    phase01: number;
    time: number;
    seed: number;
    dt: number;
    reducedMotion: boolean;
  }
): void {
  const { mode, phase01, time, seed, dt, reducedMotion } = opts;
  const targetBlend = !reducedMotion && mode === 'walk' ? 1 : 0;
  const rate = dt > 0 ? Math.min(1, dt * 8) : 1;
  rig.blend = targetBlend === rig.blend ? rig.blend : rig.blend + (targetBlend - rig.blend) * rate;
  const b = rig.blend;
  const trot = sampleCatTrot(phase01, rig.poseScratch);

  // Diagonal trot phase (FL + BR advance together, FR + BL offset by PI)
  const theta = ((phase01 % 1) + 1) % 1 * Math.PI * 2;
  const flPhase = theta;
  const brPhase = theta;
  const frPhase = theta + Math.PI;
  const blPhase = theta + Math.PI;

  // Subtle idle breathing, gentle tail swish, and petted purr bob
  const sway = reducedMotion ? 0 : Math.sin(time * (mode === 'petted' ? 5.5 : 1.7) + seed) * (mode === 'petted' ? 0.28 : 0.14);
  const headGlance = !reducedMotion && mode === 'idle' ? Math.sin(time * 0.7 + seed) * 0.22 : 0;
  const headTilt = !reducedMotion && mode === 'petted' ? 0.18 : 0;
  const purrBob = !reducedMotion && mode === 'petted' ? Math.sin(time * 28) * 0.0025 : 0;

  if (rig.kind === 'realistic') {
    const bones = rig.bones;
    const spPitch = (trot.spPitch - 0.09) * 0.7 * b;
    _euler.set(spPitch, 0, 0, 'YXZ');
    _qRoot.setFromEuler(_euler);
    bones[REAL_CAT_BONE.root].quaternion.copy(_qRoot);

    _euler.set(-spPitch * 0.65, 0, 0, 'YXZ');
    _qSpine.setFromEuler(_euler);
    bones[REAL_CAT_BONE.spineFront].quaternion.copy(_qSpine);
    _qSpine.premultiply(_qRoot);

    const hdPitch = (trot.hdPitch - 0.29) * 0.45 * b + headTilt;
    _euler.set(hdPitch, trot.hdYaw * 0.35 * b + headGlance, 0, 'YXZ');
    bones[REAL_CAT_BONE.head].quaternion.setFromEuler(_euler);

    // Front legs (diagonal pair)
    buildLegTarget(trot.flU[2], flPhase, true, true, _vDir);
    lerpDir(DOWN, [_vDir.x, _vDir.y, _vDir.z], b, _vDir);
    orientRealBone(bones[REAL_CAT_BONE.flUpper], _vDown, _vDir, _qSpine, _qFL);
    const flDrop = _vDir.y;
    buildLegTarget(trot.flF[2], flPhase, true, false, _vDir);
    lerpDir(DOWN, [_vDir.x, _vDir.y, _vDir.z], b, _vDir);
    orientRealBone(bones[REAL_CAT_BONE.flFore], _vDown, _vDir, _qFL, _qWorld);
    const flForeDrop = _vDir.y;

    buildLegTarget(trot.frU[2], frPhase, true, true, _vDir);
    lerpDir(DOWN, [_vDir.x, _vDir.y, _vDir.z], b, _vDir);
    orientRealBone(bones[REAL_CAT_BONE.frUpper], _vDown, _vDir, _qSpine, _qFR);
    const frDrop = _vDir.y;
    buildLegTarget(trot.frF[2], frPhase, true, false, _vDir);
    lerpDir(DOWN, [_vDir.x, _vDir.y, _vDir.z], b, _vDir);
    orientRealBone(bones[REAL_CAT_BONE.frFore], _vDown, _vDir, _qFR, _qWorld);
    const frForeDrop = _vDir.y;

    // Back legs (diagonal pair)
    buildLegTarget(trot.blT[2], blPhase, false, true, _vDir);
    lerpDir(DOWN, [_vDir.x, _vDir.y, _vDir.z], b, _vDir);
    orientRealBone(bones[REAL_CAT_BONE.blThigh], _vDown, _vDir, _qRoot, _qBL);
    const blDrop = _vDir.y;
    buildLegTarget(trot.blS[2], blPhase, false, false, _vDir);
    lerpDir(DOWN, [_vDir.x, _vDir.y, _vDir.z], b, _vDir);
    orientRealBone(bones[REAL_CAT_BONE.blShin], _vDown, _vDir, _qBL, _qWorld);
    const blShinDrop = _vDir.y;

    buildLegTarget(trot.brT[2], brPhase, false, true, _vDir);
    lerpDir(DOWN, [_vDir.x, _vDir.y, _vDir.z], b, _vDir);
    orientRealBone(bones[REAL_CAT_BONE.brThigh], _vDown, _vDir, _qRoot, _qBR);
    const brDrop = _vDir.y;
    buildLegTarget(trot.brS[2], brPhase, false, false, _vDir);
    lerpDir(DOWN, [_vDir.x, _vDir.y, _vDir.z], b, _vDir);
    orientRealBone(bones[REAL_CAT_BONE.brShin], _vDown, _vDir, _qBR, _qWorld);
    const brShinDrop = _vDir.y;

    // Ground-pin lowest paw to floor line so cat never floats during mid-trot!
    const restDrop = 0.17;
    const longestDrop = Math.max(
      -(flDrop * 0.085 + flForeDrop * 0.085),
      -(frDrop * 0.085 + frForeDrop * 0.085),
      -(blDrop * 0.085 + blShinDrop * 0.085),
      -(brDrop * 0.085 + brShinDrop * 0.085)
    );
    const groundLift = (longestDrop - restDrop) * b;
    bones[REAL_CAT_BONE.root].position.y = rig.baseY + groundLift + trot.bob * 0.14 * b + purrBob;

    // Tail lifts gracefully with sway
    const tailUp: CatVec3 = [sway * 0.5, 0.45, -0.88];
    const tailMid: CatVec3 = [sway * 0.85, 0.78, -0.62];
    const tailTip: CatVec3 = [sway * 1.1, 0.65, -0.75];
    lerpDir(TAIL_REST, tailUp, Math.max(b * 0.85, mode === 'petted' ? 0.9 : 0.3), _vDir);
    orientRealBone(bones[REAL_CAT_BONE.tail1], _vTailRest, _vDir, _qRoot, _qT1);
    lerpDir(TAIL_REST, tailMid, Math.max(b * 0.8, mode === 'petted' ? 0.85 : 0.25), _vDir);
    orientRealBone(bones[REAL_CAT_BONE.tail2], _vTailRest, _vDir, _qT1, _qT2);
    lerpDir(TAIL_REST, tailTip, Math.max(b * 0.75, mode === 'petted' ? 0.8 : 0.15), _vDir);
    orientRealBone(bones[REAL_CAT_BONE.tail3], _vTailRest, _vDir, _qT2, _qWorld);
    return;
  }

  // Native skinned cat_by_sumpitueslag
  const buttParentQ = _qWorld.identity();
  const spPitch = (trot.spPitch - 0.09) * 0.7 * b;
  _euler.set(spPitch, 0, 0, 'YXZ');
  _qDelta.setFromEuler(_euler);
  _qRoot.multiplyQuaternions(_qDelta, rig.butt.restWorldQuat);
  rig.butt.bone.quaternion.copy(_qRoot);

  if (rig.back) {
    _euler.set(-spPitch * 0.55, 0, 0, 'YXZ');
    _qDelta.setFromEuler(_euler);
    _qSpine.multiplyQuaternions(_qDelta, rig.back.restWorldQuat);
    _qInvParent.copy(_qRoot).invert();
    rig.back.bone.quaternion.multiplyQuaternions(_qInvParent, _qSpine);
  } else {
    _qSpine.copy(_qRoot);
  }
  const neckQ = _qT1.copy(_qSpine);
  if (rig.neck) {
    _euler.set((trot.hdPitch - 0.29) * 0.35 * b + headTilt * 0.5, headGlance * 0.5, 0, 'YXZ');
    _qDelta.setFromEuler(_euler);
    neckQ.multiplyQuaternions(_qDelta, rig.neck.restWorldQuat);
    _qInvParent.copy(_qSpine).invert();
    rig.neck.bone.quaternion.multiplyQuaternions(_qInvParent, neckQ);
  }
  if (rig.head) {
    _euler.set(headTilt * 0.5, headGlance * 0.5 + trot.hdYaw * 0.3 * b, 0, 'YXZ');
    _qDelta.setFromEuler(_euler);
    _qWorld.multiplyQuaternions(_qDelta, rig.head.restWorldQuat);
    _qInvParent.copy(neckQ).invert();
    rig.head.bone.quaternion.multiplyQuaternions(_qInvParent, _qWorld);
  }

  let flDrop = -1, flForeDrop = -1, frDrop = -1, frForeDrop = -1;
  let blDrop = -1, blShinDrop = -1, brDrop = -1, brShinDrop = -1;

  if (rig.flUpper) {
    buildLegTarget(trot.flU[2], flPhase, true, true, _vDir);
    lerpDir([rig.flUpper.restWorldDir.x, rig.flUpper.restWorldDir.y, rig.flUpper.restWorldDir.z], [_vDir.x, _vDir.y, _vDir.z], b, _vDir);
    flDrop = _vDir.y;
    applySumpiBone(rig.flUpper, _vDir, _qSpine, _qFL);
  }
  if (rig.flFore) {
    buildLegTarget(trot.flF[2], flPhase, true, false, _vDir);
    lerpDir([rig.flFore.restWorldDir.x, rig.flFore.restWorldDir.y, rig.flFore.restWorldDir.z], [_vDir.x, _vDir.y, _vDir.z], b, _vDir);
    flForeDrop = _vDir.y;
    applySumpiBone(rig.flFore, _vDir, _qFL, _qWorld);
  }
  if (rig.frUpper) {
    buildLegTarget(trot.frU[2], frPhase, true, true, _vDir);
    lerpDir([rig.frUpper.restWorldDir.x, rig.frUpper.restWorldDir.y, rig.frUpper.restWorldDir.z], [_vDir.x, _vDir.y, _vDir.z], b, _vDir);
    frDrop = _vDir.y;
    applySumpiBone(rig.frUpper, _vDir, _qSpine, _qFR);
  }
  if (rig.frFore) {
    buildLegTarget(trot.frF[2], frPhase, true, false, _vDir);
    lerpDir([rig.frFore.restWorldDir.x, rig.frFore.restWorldDir.y, rig.frFore.restWorldDir.z], [_vDir.x, _vDir.y, _vDir.z], b, _vDir);
    frForeDrop = _vDir.y;
    applySumpiBone(rig.frFore, _vDir, _qFR, _qWorld);
  }
  if (rig.blThigh) {
    buildLegTarget(trot.blT[2], blPhase, false, true, _vDir);
    lerpDir([rig.blThigh.restWorldDir.x, rig.blThigh.restWorldDir.y, rig.blThigh.restWorldDir.z], [_vDir.x, _vDir.y, _vDir.z], b, _vDir);
    blDrop = _vDir.y;
    applySumpiBone(rig.blThigh, _vDir, _qRoot, _qBL);
  }
  if (rig.blShin) {
    buildLegTarget(trot.blS[2], blPhase, false, false, _vDir);
    lerpDir([rig.blShin.restWorldDir.x, rig.blShin.restWorldDir.y, rig.blShin.restWorldDir.z], [_vDir.x, _vDir.y, _vDir.z], b, _vDir);
    blShinDrop = _vDir.y;
    applySumpiBone(rig.blShin, _vDir, _qBL, _qWorld);
  }
  if (rig.brThigh) {
    buildLegTarget(trot.brT[2], brPhase, false, true, _vDir);
    lerpDir([rig.brThigh.restWorldDir.x, rig.brThigh.restWorldDir.y, rig.brThigh.restWorldDir.z], [_vDir.x, _vDir.y, _vDir.z], b, _vDir);
    brDrop = _vDir.y;
    applySumpiBone(rig.brThigh, _vDir, _qRoot, _qBR);
  }
  if (rig.brShin) {
    buildLegTarget(trot.brS[2], brPhase, false, false, _vDir);
    lerpDir([rig.brShin.restWorldDir.x, rig.brShin.restWorldDir.y, rig.brShin.restWorldDir.z], [_vDir.x, _vDir.y, _vDir.z], b, _vDir);
    brShinDrop = _vDir.y;
    applySumpiBone(rig.brShin, _vDir, _qBR, _qWorld);
  }

  // Ground-pin lowest planted paw on cat-sumpi too
  const longestDrop = Math.max(
    -(flDrop * 0.05 + flForeDrop * 0.11),
    -(frDrop * 0.05 + frForeDrop * 0.11),
    -(blDrop * 0.09 + blShinDrop * 0.07),
    -(brDrop * 0.09 + brShinDrop * 0.07)
  );
  const groundLift = (longestDrop - 0.16) * b;
  rig.butt.bone.position.set(
    rig.butt.restLocalPos.x,
    rig.baseY + groundLift + trot.bob * 0.12 * b + purrBob,
    rig.butt.restLocalPos.z
  );

  // Tail lifts gracefully with sway during trot/petted
  const tailLift = Math.max(b * 0.85, mode === 'petted' ? 0.9 : 0.2);
  if (rig.tail0) {
    lerpDir([rig.tail0.restWorldDir.x, rig.tail0.restWorldDir.y, rig.tail0.restWorldDir.z], [sway * 0.5, 0.72, -0.68], tailLift, _vDir);
    applySumpiBone(rig.tail0, _vDir, _qRoot, _qT1);
  }
  if (rig.tail1) {
    lerpDir([rig.tail1.restWorldDir.x, rig.tail1.restWorldDir.y, rig.tail1.restWorldDir.z], [sway * 0.9, 0.92, -0.35], tailLift, _vDir);
    applySumpiBone(rig.tail1, _vDir, _qT1, _qT2);
  }
  if (rig.tail2) {
    _euler.set(0, sway * 0.5, 0, 'YXZ');
    _qDelta.setFromEuler(_euler);
    _qWorld.multiplyQuaternions(_qDelta, rig.tail2.restWorldQuat);
    _qInvParent.copy(_qT2).invert();
    rig.tail2.bone.quaternion.multiplyQuaternions(_qInvParent, _qWorld);
  }
  void buttParentQ;
  void CAT_TROT_FRAMES;
}
