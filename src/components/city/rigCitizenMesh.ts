import * as THREE from 'three';
import {
  FEMALE_WALK_MOTION,
  MALE_WALK_MOTION,
  createSampledWalkPose,
  sampleWalkFrame,
  type SampledWalkPose,
  type Vec3Tuple,
} from '@/data/npcWalkMotion';

export type CitizenGender = 'male' | 'female';
export type CitizenAnimMode = 'walk' | 'talk' | 'idle';

export const BONE_NAMES = [
  'hips',
  'spine',
  'head',
  'lUpperArm',
  'lForearm',
  'rUpperArm',
  'rForearm',
  'lThigh',
  'lCalf',
  'lFoot',
  'rThigh',
  'rCalf',
  'rFoot',
] as const;

export const BONE_INDEX = {
  hips: 0,
  spine: 1,
  head: 2,
  lUpperArm: 3,
  lForearm: 4,
  rUpperArm: 5,
  rForearm: 6,
  lThigh: 7,
  lCalf: 8,
  lFoot: 9,
  rThigh: 10,
  rCalf: 11,
  rFoot: 12,
} as const;

export interface CitizenTemplatePart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  role: 'body' | 'head' | 'hands';
}

export interface CitizenRigMeta {
  height: number;
  hipY: number;
  waistY: number;
  neckY: number;
  kneeY: number;
  ankleY: number;
  lHipX: number;
  rHipX: number;
  lShoulder: [number, number, number];
  rShoulder: [number, number, number];
  lElbow: [number, number, number];
  rElbow: [number, number, number];
  lHand: [number, number, number];
  rHand: [number, number, number];
  restLA: [number, number, number];
  restLE: [number, number, number];
  restRA: [number, number, number];
  restRE: [number, number, number];
  thighLen: number;
  calfLen: number;
  isTPose: boolean;
}

export interface CitizenRigTemplate {
  parts: CitizenTemplatePart[];
  meta: CitizenRigMeta;
}

export interface CitizenRigInstance {
  root: THREE.Group;
  bones: THREE.Bone[];
  skeleton: THREE.Skeleton;
  meshes: THREE.SkinnedMesh[];
  meta: CitizenRigMeta;
  poseScratch: SampledWalkPose;
  blend: number;
  dispose: () => void;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

function norm3(x: number, y: number, z: number): [number, number, number] {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

function lerp3(
  a: Vec3Tuple,
  b: Vec3Tuple,
  t: number,
  out: THREE.Vector3
): THREE.Vector3 {
  out.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
  if (out.lengthSq() < 1e-8) out.set(0, -1, 0);
  return out.normalize();
}

function detectArmGapX(pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): number {
  // Scan positive X in torso/arm mid-height to find the cleanest gap between torso and A-pose arm.
  const binSize = 0.006;
  const binCount = 30;
  const bins = new Int32Array(binCount);
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    if (y < 0.30 || y > 0.43) continue;
    const ax = Math.abs(pos.getX(i));
    const b = Math.min(binCount - 1, Math.floor(ax / binSize));
    bins[b] += 1;
  }
  // Search between 0.054 and 0.144 for the lowest-count bin (empty space between ribs & arm)
  let bestBin = 15; // 0.090 fallback
  let bestScore = Infinity;
  for (let b = 9; b <= 24; b += 1) {
    const score = bins[b] * 2 + bins[b - 1] + bins[b + 1];
    if (score < bestScore) {
      bestScore = score;
      bestBin = b;
    }
  }
  return (bestBin + 0.5) * binSize;
}

function analyzeBodyGeometry(
  bodyGeos: THREE.BufferGeometry[],
  headGeo: THREE.BufferGeometry | null
): { meta: CitizenRigMeta; armGapX: number } {
  let minY = Infinity;
  let maxY = -Infinity;
  let maxAbsX = 0;

  for (const g of bodyGeos) {
    g.computeBoundingBox();
    const b = g.boundingBox!;
    if (b.min.y < minY) minY = b.min.y;
    if (b.max.y > maxY) maxY = b.max.y;
    maxAbsX = Math.max(maxAbsX, Math.abs(b.min.x), Math.abs(b.max.x));
  }

  let headMinY = 0.52;
  let totalMaxY = maxY;
  if (headGeo) {
    headGeo.computeBoundingBox();
    const hb = headGeo.boundingBox!;
    headMinY = hb.min.y;
    totalMaxY = Math.max(totalMaxY, hb.max.y);
  }
  const height = Math.max(0.5, totalMaxY - minY);
  const armGapX = detectArmGapX(bodyGeos[0].attributes.position);

  let lxSum = 0, lySum = 0, lzSum = 0, ln = 0;
  let rxSum = 0, rySum = 0, rzSum = 0, rn = 0;
  let lshX = 0, lshY = 0, lshZ = 0, lshN = 0;
  let rshX = 0, rshY = 0, rshZ = 0, rshN = 0;
  let lLegXSum = 0, lLegN = 0;
  let rLegXSum = 0, rLegN = 0;

  for (const g of bodyGeos) {
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (y > 0.22 && x > maxAbsX - 0.04) {
        lxSum += x; lySum += y; lzSum += z; ln += 1;
      } else if (y > 0.22 && x < -(maxAbsX - 0.04)) {
        rxSum += x; rySum += y; rzSum += z; rn += 1;
      }
      if (y > 0.45 && y < 0.53 && x > 0.052 && x < Math.max(0.115, armGapX + 0.02)) {
        lshX += x; lshY += y; lshZ += z; lshN += 1;
      } else if (y > 0.45 && y < 0.53 && x < -0.052 && x > -Math.max(0.115, armGapX + 0.02)) {
        rshX += x; rshY += y; rshZ += z; rshN += 1;
      }
      if (y > 0.03 && y < 0.19) {
        if (x > 0.005) { lLegXSum += x; lLegN += 1; }
        else if (x < -0.005) { rLegXSum += x; rLegN += 1; }
      }
    }
  }

  const lHand: [number, number, number] = ln
    ? [lxSum / ln, lySum / ln, lzSum / ln]
    : [maxAbsX * 0.92, 0.34, 0.02];
  const rHand: [number, number, number] = rn
    ? [rxSum / rn, rySum / rn, rzSum / rn]
    : [-maxAbsX * 0.92, 0.34, 0.02];

  const isTPose = maxAbsX > 0.26 && lHand[1] > 0.45 && rHand[1] > 0.45;
  const rawShX = ((lshN ? Math.abs(lshX / lshN) : 0.075) + (rshN ? Math.abs(rshX / rshN) : 0.075)) * 0.5;
  const shHalfX = isTPose ? 0.072 : clamp(rawShX, 0.064, 0.092);
  const rawShY = ((lshN ? lshY / lshN : 0.48) + (rshN ? rshY / rshN : 0.48)) * 0.5;
  const shY = isTPose ? clamp((lHand[1] + rHand[1]) * 0.5 - 0.005, 0.495, 0.525) : clamp(rawShY, 0.455, 0.505);
  const shZ = isTPose
    ? (lHand[2] + rHand[2]) * 0.5
    : ((lshN ? lshZ / lshN : 0) + (rshN ? rshZ / rshN : 0)) * 0.5;

  const lShoulder: [number, number, number] = [shHalfX, shY, shZ];
  const rShoulder: [number, number, number] = [-shHalfX, shY, shZ];

  const lElbow: [number, number, number] = [
    (lShoulder[0] + lHand[0]) * 0.5,
    (lShoulder[1] + lHand[1]) * 0.5,
    (lShoulder[2] + lHand[2]) * 0.5,
  ];
  const rElbow: [number, number, number] = [
    (rShoulder[0] + rHand[0]) * 0.5,
    (rShoulder[1] + rHand[1]) * 0.5,
    (rShoulder[2] + rHand[2]) * 0.5,
  ];

  const hipHalfX = clamp(
    ((lLegN ? Math.abs(lLegXSum / lLegN) : 0.044) + (rLegN ? Math.abs(rLegXSum / rLegN) : 0.044)) * 0.5,
    0.035,
    0.06
  );

  const hipY = 0.295;
  const waistY = 0.345;
  const kneeY = 0.165;
  const ankleY = 0.045;
  const neckY = clamp(headMinY + 0.015, 0.505, 0.535);

  return {
    armGapX,
    meta: {
      height,
      hipY,
      waistY,
      neckY,
      kneeY,
      ankleY,
      lHipX: hipHalfX,
      rHipX: -hipHalfX,
      lShoulder,
      rShoulder,
      lElbow,
      rElbow,
      lHand,
      rHand,
      restLA: norm3(lElbow[0] - lShoulder[0], lElbow[1] - lShoulder[1], lElbow[2] - lShoulder[2]),
      restLE: norm3(lHand[0] - lElbow[0], lHand[1] - lElbow[1], lHand[2] - lElbow[2]),
      restRA: norm3(rElbow[0] - rShoulder[0], rElbow[1] - rShoulder[1], rElbow[2] - rShoulder[2]),
      restRE: norm3(rHand[0] - rElbow[0], rHand[1] - rElbow[1], rHand[2] - rElbow[2]),
      thighLen: hipY - kneeY,
      calfLen: kneeY - ankleY,
      isTPose,
    },
  };
}

function addWeight(
  ids: number[],
  ws: number[],
  bone: number,
  w: number
): void {
  if (w <= 1e-4) return;
  const existing = ids.indexOf(bone);
  if (existing >= 0) {
    ws[existing] += w;
    return;
  }
  ids.push(bone);
  ws.push(w);
}

function normalizeWeights(
  ids: number[],
  ws: number[]
): [[number, number, number, number], [number, number, number, number]] {
  // Keep top 4 weights and normalize to sum exactly 1.0
  const pairs = ids.map((id, i) => ({ id, w: ws[i] })).sort((a, b) => b.w - a.w).slice(0, 4);
  const sum = pairs.reduce((acc, p) => acc + p.w, 0);
  const outI: [number, number, number, number] = [0, 0, 0, 0];
  const outW: [number, number, number, number] = [0, 0, 0, 0];
  if (sum <= 1e-6) {
    outI[0] = BONE_INDEX.spine;
    outW[0] = 1;
    return [outI, outW];
  }
  for (let i = 0; i < pairs.length; i += 1) {
    outI[i] = pairs[i].id;
    outW[i] = pairs[i].w / sum;
  }
  return [outI, outW];
}

function assignHeadWeights(geo: THREE.BufferGeometry): void {
  const count = geo.attributes.position.count;
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  for (let i = 0; i < count; i += 1) {
    skinIndex[i * 4] = BONE_INDEX.head;
    skinWeight[i * 4] = 1;
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
}

function assignHandsWeights(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position;
  const count = pos.count;
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  for (let i = 0; i < count; i += 1) {
    skinIndex[i * 4] = pos.getX(i) >= 0 ? BONE_INDEX.lForearm : BONE_INDEX.rForearm;
    skinWeight[i * 4] = 1;
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
}
function assignBodyWeights(
  geo: THREE.BufferGeometry,
  meta: CitizenRigMeta,
  armGapX: number
): void {
  const pos = geo.attributes.position;
  const count = pos.count;
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);

  const lAx = meta.lHand[0] - meta.lShoulder[0];
  const lAy = meta.lHand[1] - meta.lShoulder[1];
  const lAz = meta.lHand[2] - meta.lShoulder[2];
  const lALenSq = lAx * lAx + lAy * lAy + lAz * lAz || 1;

  const rAx = meta.rHand[0] - meta.rShoulder[0];
  const rAy = meta.rHand[1] - meta.rShoulder[1];
  const rAz = meta.rHand[2] - meta.rShoulder[2];
  const rALenSq = rAx * rAx + rAy * rAy + rAz * rAz || 1;

  for (let i = 0; i < count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(x);
    const ids: number[] = [];
    const ws: number[] = [];

    let isArm: boolean;
    let shoulderBlend: number;
    if (meta.isTPose) {
      shoulderBlend = 1;
      isArm = y >= 0.445 && y <= 0.58 && ax >= meta.lShoulder[0] - 0.004;
    } else {
      shoulderBlend = smoothstep(meta.lShoulder[1] - 0.065, meta.lShoulder[1] + 0.02, y);
      const armCutX = armGapX * (1 - shoulderBlend) + (meta.lShoulder[0] - 0.004) * shoulderBlend;
      isArm = y >= 0.22 && y <= meta.lShoulder[1] + 0.055 && ax >= armCutX;
    }

    if (meta.isTPose && y >= 0.44 && y <= 0.58 && ax >= meta.lShoulder[0] - 0.014) {
      const isLeft = x >= 0;
      const sh = isLeft ? meta.lShoulder : meta.rShoulder;
      const dX = isLeft ? lAx : rAx;
      const dY = isLeft ? lAy : rAy;
      const dZ = isLeft ? lAz : rAz;
      const lenSq = isLeft ? lALenSq : rALenSq;
      const t = clamp(((x - sh[0]) * dX + (y - sh[1]) * dY + (z - sh[2]) * dZ) / lenSq, 0, 1);
      const upperBone = isLeft ? BONE_INDEX.lUpperArm : BONE_INDEX.rUpperArm;
      const foreBone = isLeft ? BONE_INDEX.lForearm : BONE_INDEX.rForearm;
      // Smooth armpit & deltoid transition so dark suit sleeve bends down cleanly from T-pose
      const armShare = smoothstep(meta.lShoulder[0] - 0.014, meta.lShoulder[0] + 0.036, ax);
      const foreShare = smoothstep(0.38, 0.62, t);
      addWeight(ids, ws, BONE_INDEX.spine, 1 - armShare);
      addWeight(ids, ws, upperBone, armShare * (1 - foreShare));
      addWeight(ids, ws, foreBone, armShare * foreShare);
    } else if (isArm) {
      const isLeft = x >= 0;
      const sh = isLeft ? meta.lShoulder : meta.rShoulder;
      const dX = isLeft ? lAx : rAx;
      const dY = isLeft ? lAy : rAy;
      const dZ = isLeft ? lAz : rAz;
      const lenSq = isLeft ? lALenSq : rALenSq;
      const t = clamp(
        ((x - sh[0]) * dX + (y - sh[1]) * dY + (z - sh[2]) * dZ) / lenSq,
        0,
        1
      );
      const upperBone = isLeft ? BONE_INDEX.lUpperArm : BONE_INDEX.rUpperArm;
      const foreBone = isLeft ? BONE_INDEX.lForearm : BONE_INDEX.rForearm;

      const spineLeak = (1 - smoothstep(0.0, 0.34, t)) * shoulderBlend * 0.68;
      const foreShare = smoothstep(0.38, 0.62, t);
      const upperShare = 1 - foreShare;
      addWeight(ids, ws, BONE_INDEX.spine, spineLeak);
      addWeight(ids, ws, upperBone, (1 - spineLeak) * upperShare);
      addWeight(ids, ws, foreBone, (1 - spineLeak) * foreShare);
    } else if (y < meta.waistY + 0.025) {
      // Lower body: smooth skirt/crotch/thigh/knee/ankle blend
      const legShare = smoothstep(meta.waistY + 0.025, meta.hipY - 0.075, y);
      const hipShare = (1 - legShare) * (1 - smoothstep(meta.hipY, meta.waistY + 0.025, y));
      const spineShare = Math.max(0, 1 - legShare - hipShare);

      addWeight(ids, ws, BONE_INDEX.spine, spineShare);
      addWeight(ids, ws, BONE_INDEX.hips, hipShare);

      if (legShare > 1e-4) {
        // Tight split below knee, soft inner-thigh / skirt split above knee
        const splitHalfW = 0.012 + smoothstep(0.16, 0.28, y) * 0.032;
        const leftFrac = smoothstep(-splitHalfW, splitHalfW, x);
        const rightFrac = 1 - leftFrac;

        const footW = smoothstep(meta.ankleY + 0.026, meta.ankleY - 0.016, y);
        const calfW = (1 - footW) * smoothstep(meta.kneeY + 0.032, meta.kneeY - 0.032, y);
        const thighW = Math.max(0, 1 - footW - calfW);

        if (leftFrac > 1e-4) {
          addWeight(ids, ws, BONE_INDEX.lThigh, legShare * leftFrac * thighW);
          addWeight(ids, ws, BONE_INDEX.lCalf, legShare * leftFrac * calfW);
          addWeight(ids, ws, BONE_INDEX.lFoot, legShare * leftFrac * footW);
        }
        if (rightFrac > 1e-4) {
          addWeight(ids, ws, BONE_INDEX.rThigh, legShare * rightFrac * thighW);
          addWeight(ids, ws, BONE_INDEX.rCalf, legShare * rightFrac * calfW);
          addWeight(ids, ws, BONE_INDEX.rFoot, legShare * rightFrac * footW);
        }
      }
    } else {
      // Upper torso + collar blend into head
      const headBlend = smoothstep(meta.neckY - 0.012, meta.neckY + 0.04, y) * 0.85;
      addWeight(ids, ws, BONE_INDEX.head, headBlend);
      addWeight(ids, ws, BONE_INDEX.spine, 1 - headBlend);
    }

    const [nI, nW] = normalizeWeights(ids, ws);
    const o = i * 4;
    skinIndex[o] = nI[0];
    skinIndex[o + 1] = nI[1];
    skinIndex[o + 2] = nI[2];
    skinIndex[o + 3] = nI[3];
    skinWeight[o] = nW[0];
    skinWeight[o + 1] = nW[1];
    skinWeight[o + 2] = nW[2];
    skinWeight[o + 3] = nW[3];
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
}

/**
 * Extracts original citizen GLB meshes (keeping exact baked diffuse textures/materials)
 * and builds shared skinned geometries plus auto-fitted anatomical joint metadata.
 */
export function buildCitizenRigTemplate(scene: THREE.Object3D): CitizenRigTemplate {
  scene.updateMatrixWorld(true);
  const raw: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material; role: 'body' | 'head' | 'hands'; minY: number }> = [];

  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    geo.computeBoundingBox();
    const bb = geo.boundingBox!;
    const minY = bb.min.y;
    const maxAbsX = Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x));
    const rawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const mat = rawMat.clone();
    if (mat instanceof THREE.MeshStandardMaterial) {
      mat.envMapIntensity = 0.72;
      mat.needsUpdate = true;
    }
    const upperName = mesh.name.toUpperCase();
    let role: 'body' | 'head' | 'hands' = 'body';
    if (upperName.includes('HAND')) {
      role = 'hands';
    } else if (upperName.includes('HEAD') || (!upperName.includes('BODY') && !upperName.includes('SHOE') && minY > 0.42 && maxAbsX < 0.12)) {
      role = 'head';
    }
    raw.push({ geo, mat, role, minY });
  });

  const bodyGeos = raw.filter((r) => r.role === 'body' || r.role === 'hands').map((r) => r.geo);
  const headPart = raw.find((r) => r.role === 'head') ?? null;
  const { meta, armGapX } = analyzeBodyGeometry(bodyGeos.length ? bodyGeos : [raw[0].geo], headPart ? headPart.geo : null);

  for (const part of raw) {
    if (part.role === 'head') assignHeadWeights(part.geo);
    else if (part.role === 'hands') assignHandsWeights(part.geo);
    else assignBodyWeights(part.geo, meta, armGapX);
  }

  return {
    parts: raw.map((r) => ({ geometry: r.geo, material: r.mat, role: r.role })),
    meta,
  };
}

/** Instantiates a live 13-bone SkinnedMesh hierarchy sharing geometry & textures from `template`. */
export function instantiateCitizenRig(template: CitizenRigTemplate): CitizenRigInstance {
  const { meta, parts } = template;
  const bones: THREE.Bone[] = BONE_NAMES.map((name) => {
    const b = new THREE.Bone();
    b.name = name;
    return b;
  });

  bones[BONE_INDEX.hips].position.set(0, meta.hipY, 0);
  bones[BONE_INDEX.spine].position.set(0, meta.waistY - meta.hipY, 0);
  bones[BONE_INDEX.head].position.set(0, meta.neckY - meta.waistY, 0);

  bones[BONE_INDEX.lUpperArm].position.set(
    meta.lShoulder[0],
    meta.lShoulder[1] - meta.waistY,
    meta.lShoulder[2]
  );
  bones[BONE_INDEX.lForearm].position.set(
    meta.lElbow[0] - meta.lShoulder[0],
    meta.lElbow[1] - meta.lShoulder[1],
    meta.lElbow[2] - meta.lShoulder[2]
  );
  bones[BONE_INDEX.rUpperArm].position.set(
    meta.rShoulder[0],
    meta.rShoulder[1] - meta.waistY,
    meta.rShoulder[2]
  );
  bones[BONE_INDEX.rForearm].position.set(
    meta.rElbow[0] - meta.rShoulder[0],
    meta.rElbow[1] - meta.rShoulder[1],
    meta.rElbow[2] - meta.rShoulder[2]
  );

  bones[BONE_INDEX.lThigh].position.set(meta.lHipX, 0, 0);
  bones[BONE_INDEX.lCalf].position.set(0, meta.kneeY - meta.hipY, 0);
  bones[BONE_INDEX.lFoot].position.set(0, meta.ankleY - meta.kneeY, 0);

  bones[BONE_INDEX.rThigh].position.set(meta.rHipX, 0, 0);
  bones[BONE_INDEX.rCalf].position.set(0, meta.kneeY - meta.hipY, 0);
  bones[BONE_INDEX.rFoot].position.set(0, meta.ankleY - meta.kneeY, 0);

  // Build skeleton parent-child tree
  bones[BONE_INDEX.hips].add(bones[BONE_INDEX.spine]);
  bones[BONE_INDEX.spine].add(bones[BONE_INDEX.head]);
  bones[BONE_INDEX.spine].add(bones[BONE_INDEX.lUpperArm]);
  bones[BONE_INDEX.lUpperArm].add(bones[BONE_INDEX.lForearm]);
  bones[BONE_INDEX.spine].add(bones[BONE_INDEX.rUpperArm]);
  bones[BONE_INDEX.rUpperArm].add(bones[BONE_INDEX.rForearm]);

  bones[BONE_INDEX.hips].add(bones[BONE_INDEX.lThigh]);
  bones[BONE_INDEX.lThigh].add(bones[BONE_INDEX.lCalf]);
  bones[BONE_INDEX.lCalf].add(bones[BONE_INDEX.lFoot]);

  bones[BONE_INDEX.hips].add(bones[BONE_INDEX.rThigh]);
  bones[BONE_INDEX.rThigh].add(bones[BONE_INDEX.rCalf]);
  bones[BONE_INDEX.rCalf].add(bones[BONE_INDEX.rFoot]);

  const root = new THREE.Group();
  root.add(bones[BONE_INDEX.hips]);
  root.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(bones);
  const meshes: THREE.SkinnedMesh[] = parts.map((p) => {
    const sm = new THREE.SkinnedMesh(p.geometry, p.material);
    sm.castShadow = true;
    sm.receiveShadow = true;
    sm.frustumCulled = false;
    sm.raycast = () => {};
    sm.bind(skeleton);
    root.add(sm);
    return sm;
  });

  return {
    root,
    bones,
    skeleton,
    meshes,
    meta,
    poseScratch: createSampledWalkPose(),
    blend: 0,
    dispose: () => {
      skeleton.dispose();
    },
  };
}

// Reusable scratch math objects (zero allocations per frame)
const _vRest = new THREE.Vector3();
const _vTarget = new THREE.Vector3();
const _qWorld = new THREE.Quaternion();
const _qInvParent = new THREE.Quaternion();
const _qHip = new THREE.Quaternion();
const _qSpine = new THREE.Quaternion();
const _qHead = new THREE.Quaternion();
const _qLThigh = new THREE.Quaternion();
const _qLCalf = new THREE.Quaternion();
const _qRThigh = new THREE.Quaternion();
const _qRCalf = new THREE.Quaternion();
const _qLArm = new THREE.Quaternion();
const _qRArm = new THREE.Quaternion();
const _qFoot = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _vDown = new THREE.Vector3(0, -1, 0);

const RELAXED_L_ARM: Vec3Tuple = [0.105, -0.994, 0.02];
const RELAXED_L_FORE: Vec3Tuple = [0.06, -0.968, 0.242];
const RELAXED_R_ARM: Vec3Tuple = [-0.105, -0.994, 0.02];
const RELAXED_R_FORE: Vec3Tuple = [-0.06, -0.968, 0.242];
const DOWN_VEC: Vec3Tuple = [0, -1, 0];

function orientBoneWorldDir(
  bone: THREE.Bone,
  restDir: Vec3Tuple,
  targetDir: THREE.Vector3,
  parentWorldQ: THREE.Quaternion,
  outWorldQ: THREE.Quaternion
): void {
  _vRest.set(restDir[0], restDir[1], restDir[2]).normalize();
  _qWorld.setFromUnitVectors(_vRest, targetDir);
  _qInvParent.copy(parentWorldQ).invert();
  bone.quaternion.multiplyQuaternions(_qInvParent, _qWorld);
  outWorldQ.copy(_qWorld);
}

/**
 * Updates a live citizen rig's 13 bones from the extracted male or female 30-frame walk curve.
 * Automatically lowers A-pose arms naturally at idle/talk and grounds the planted stance foot.
 */
export function poseCitizenRig(
  rig: CitizenRigInstance,
  opts: {
    gender: CitizenGender;
    mode: CitizenAnimMode;
    walkPhase01: number;
    time: number;
    actorSeed: number;
    dt: number;
    reducedMotion: boolean;
  }
): void {
  const { gender, mode, walkPhase01, time, actorSeed, dt, reducedMotion } = opts;
  const clip = gender === 'female' ? FEMALE_WALK_MOTION : MALE_WALK_MOTION;
  const bones = rig.bones;
  const meta = rig.meta;

  const targetBlend = !reducedMotion && mode === 'walk' ? 1 : 0;
  const rate = dt > 0 ? Math.min(1, dt * 7.5) : 1;
  rig.blend = targetBlend === rig.blend ? rig.blend : rig.blend + (targetBlend - rig.blend) * rate;
  const b = rig.blend;

  const pose = sampleWalkFrame(clip, walkPhase01, rig.poseScratch);

  // Subtle idle breathing & talking gesture overlay
  const breathe = reducedMotion ? 0 : Math.sin(time * 2.1 + actorSeed) * 0.008;
  const talkAmt = !reducedMotion && mode === 'talk' ? 1 : 0;
  const talkWave = talkAmt ? Math.sin(time * 4.2 + actorSeed * 1.7) : 0;

  // 1. Pelvis twist, sway, bob
  const hipYaw = pose.pYaw * b;
  const hipRoll = pose.pRoll * b;
  _euler.set(0, hipYaw, hipRoll, 'YXZ');
  _qHip.setFromEuler(_euler);
  bones[BONE_INDEX.hips].quaternion.copy(_qHip);

  // 2. Spine counter-twist + subtle forward lean
  const spForward = (pose.sp[2] * 0.55) * b + talkWave * 0.03 * talkAmt;
  const spSide = (pose.cRoll - pose.pRoll) * 0.65 * b;
  const spYaw = (pose.cYaw - pose.pYaw) * 0.9 * b;
  _euler.set(spForward + breathe, spYaw, spSide, 'YXZ');
  _qSpine.setFromEuler(_euler);
  bones[BONE_INDEX.spine].quaternion.copy(_qSpine);
  const spineWorldQ = _qSpine.premultiply(_qHip);

  // 3. Head stabilization (looks ahead along path; gentle nod/glance during talk/idle)
  const headCounterYaw = -(hipYaw + spYaw) * 0.85;
  const headNod =
    talkAmt > 0
      ? Math.sin(time * 3.8 + actorSeed) * 0.09
      : b < 0.2 && !reducedMotion
        ? 0
        : -0.02 * b;
  const headGlance =
    !reducedMotion && mode === 'idle' ? Math.sin(time * 1.05 + actorSeed) * 0.22 : 0;
  _euler.set(headNod, headCounterYaw + headGlance, -spSide * 0.6, 'YXZ');
  _qHead.setFromEuler(_euler);
  bones[BONE_INDEX.head].quaternion.copy(_qHead);

  // 4. Arms: smoothly blend from relaxed natural hang (never A-pose!) into FBX swing + elbow bend
  // Clamp arm X slightly outward so coats & dresses never clip under arms during hip sway.
  const lAX = Math.max(pose.lA[0], 0.075);
  const rAX = Math.min(pose.rA[0], -0.075);
  const lEX = Math.max(pose.lE[0], 0.045);
  const rEX = Math.min(pose.rE[0], -0.045);

  const lTalkA: Vec3Tuple = [0.14, -0.82, 0.55 + talkWave * 0.16];
  const lTalkE: Vec3Tuple = [0.02, -0.18 + talkWave * 0.18, 0.96];
  const rTalkA: Vec3Tuple = [-0.14, -0.88, 0.44 - talkWave * 0.12];
  const rTalkE: Vec3Tuple = [-0.04, -0.35 - talkWave * 0.14, 0.92];

  const idleLA = talkAmt > 0 ? lTalkA : RELAXED_L_ARM;
  const idleLE = talkAmt > 0 ? lTalkE : RELAXED_L_FORE;
  const idleRA = talkAmt > 0 ? rTalkA : RELAXED_R_ARM;
  const idleRE = talkAmt > 0 ? rTalkE : RELAXED_R_FORE;

  lerp3(idleLA, [lAX, pose.lA[1], pose.lA[2]], b, _vTarget);
  orientBoneWorldDir(bones[BONE_INDEX.lUpperArm], meta.restLA, _vTarget, spineWorldQ, _qLArm);
  lerp3(idleLE, [lEX, pose.lE[1], pose.lE[2]], b, _vTarget);
  orientBoneWorldDir(bones[BONE_INDEX.lForearm], meta.restLE, _vTarget, _qLArm, _qWorld);

  lerp3(idleRA, [rAX, pose.rA[1], pose.rA[2]], b, _vTarget);
  orientBoneWorldDir(bones[BONE_INDEX.rUpperArm], meta.restRA, _vTarget, spineWorldQ, _qRArm);
  lerp3(idleRE, [rEX, pose.rE[1], pose.rE[2]], b, _vTarget);
  orientBoneWorldDir(bones[BONE_INDEX.rForearm], meta.restRE, _vTarget, _qRArm, _qWorld);

  // 5. Legs: thigh -> calf -> ankle pitch (keep shoes flat during mid-stance!)
  lerp3(DOWN_VEC, pose.lT, b, _vTarget);
  orientBoneWorldDir(bones[BONE_INDEX.lThigh], DOWN_VEC, _vTarget, _qHip, _qLThigh);
  const lThighDrop = _vRest.copy(_vDown).applyQuaternion(_qLThigh).y;
  lerp3(DOWN_VEC, pose.lC, b, _vTarget);
  orientBoneWorldDir(bones[BONE_INDEX.lCalf], DOWN_VEC, _vTarget, _qLThigh, _qLCalf);
  const lCalfDrop = _vRest.copy(_vDown).applyQuaternion(_qLCalf).y;

  // World foot pitch delta: positive = toes down (push-off), negative = toes up (heel strike)
  const lWorldFootPitch = pose.lFp * b * 0.62;
  _euler.set(lWorldFootPitch, hipYaw * 0.25, 0, 'YXZ');
  _qFoot.setFromEuler(_euler);
  _qInvParent.copy(_qLCalf).invert();
  bones[BONE_INDEX.lFoot].quaternion.multiplyQuaternions(_qInvParent, _qFoot);

  lerp3(DOWN_VEC, pose.rT, b, _vTarget);
  orientBoneWorldDir(bones[BONE_INDEX.rThigh], DOWN_VEC, _vTarget, _qHip, _qRThigh);
  const rThighDrop = _vRest.copy(_vDown).applyQuaternion(_qRThigh).y;
  lerp3(DOWN_VEC, pose.rC, b, _vTarget);
  orientBoneWorldDir(bones[BONE_INDEX.rCalf], DOWN_VEC, _vTarget, _qRThigh, _qRCalf);
  const rCalfDrop = _vRest.copy(_vDown).applyQuaternion(_qRCalf).y;

  const rWorldFootPitch = pose.rFp * b * 0.62;
  _euler.set(rWorldFootPitch, hipYaw * 0.25, 0, 'YXZ');
  _qFoot.setFromEuler(_euler);
  _qInvParent.copy(_qRCalf).invert();
  bones[BONE_INDEX.rFoot].quaternion.multiplyQuaternions(_qInvParent, _qFoot);

  // 6. Ground-pin stance foot cleanly so shoes never sink into or float above pavement
  const restDrop = meta.thighLen + meta.calfLen;
  const lLegDrop = -(lThighDrop * meta.thighLen + lCalfDrop * meta.calfLen);
  const rLegDrop = -(rThighDrop * meta.thighLen + rCalfDrop * meta.calfLen);
  const longestDrop = Math.max(lLegDrop, rLegDrop);
  const groundLift = longestDrop - restDrop;
  const bobOffset = pose.bob * meta.height * 0.65 * b;
  const swayOffset = pose.sway * meta.height * b;

  bones[BONE_INDEX.hips].position.set(swayOffset, meta.hipY + groundLift + bobOffset, 0);
}
