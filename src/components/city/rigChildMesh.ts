import * as THREE from 'three';
import {
  FEMALE_WALK_MOTION,
  MALE_WALK_MOTION,
  createSampledWalkPose,
  sampleWalkFrame,
  type SampledWalkPose,
} from '@/data/npcWalkMotion';

export type ChildVariant = 'boy-hoodie' | 'girl-dress' | 'boy-tshirt' | 'girl-jeans';
export type ChildPlayMode = 'run' | 'swing' | 'slide' | 'idle';

export const CHILD_BONE = {
  hips: 0,
  spine: 1,
  head: 2,
  lUpperArm: 3,
  lForearm: 4,
  rUpperArm: 5,
  rForearm: 6,
  lThigh: 7,
  lCalf: 8,
  rThigh: 9,
  rCalf: 10,
} as const;

export interface ChildTemplate {
  parts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material }>;
  isFemale: boolean;
  armsForward: boolean;
}

export interface ChildRigInstance {
  root: THREE.Group;
  bones: THREE.Bone[];
  skeleton: THREE.Skeleton;
  isFemale: boolean;
  armsForward: boolean;
  poseScratch: SampledWalkPose;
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
  const i = ids.indexOf(id);
  if (i >= 0) ws[i] += w;
  else {
    ids.push(id);
    ws.push(w);
  }
}

function splitAndSkinChildGeometry(
  rawGeo: THREE.BufferGeometry,
  matName: string,
  armsForward: boolean
): THREE.BufferGeometry {
  const isPantsOrShoes = /^(m0|m1|m3|m9|m14|m15|m17|m19)$/.test(matName);
  const isHeadOnly = /^(m5|m6|m7|m8|m11)$/.test(matName);
  const isDressMain = matName === 'm10';
  const isDressOverlay = matName === 'm13';
  const isTopClothing = /^(m2|m10|m16|m18)$/.test(matName);
  const isSkin = matName === 'm4';
  const isBelt = matName === 'm12';

  const rawPos = rawGeo.attributes.position;
  // Determine hard region tag per triangle so no triangle bridges torso<->arm.
  // Models with sculpted clasped hands (girl-dress, boy-tshirt) keep arms unified on spine
  // so the fused hands never split into hollow shells.
  const classifyTri = (cx: number, cy: number): number => {
    if (armsForward) return 0;
    if (isSkin && cy >= 0.20 && cy < 0.355) {
      return cx >= 0 ? 1 : 2;
    }
    if (isTopClothing) {
      const sleeveMinY = isDressMain ? 0.248 : 0.215;
      const sleeveMinX = isDressMain && cy < 0.265 ? 0.041 : 0.0385;
      if (cy >= sleeveMinY && cy < 0.325 && Math.abs(cx) >= sleeveMinX) {
        return cx >= 0 ? 1 : 2;
      }
    }
    return 0;
  };

  let geo = rawGeo;
  const vertRegion: number[] = [];

  if (!armsForward && (isSkin || isTopClothing) && rawGeo.index) {
    const idx = rawGeo.index.array;
    const triCount = Math.floor(idx.length / 3);
    const triTags = new Uint8Array(triCount);
    const remap = new Map<string, number>();
    const newIndices: number[] = [];
    const srcOrder: number[] = [];
    const posArr = rawGeo.attributes.position;
    const normArr = rawGeo.attributes.normal;
    const uvArr = rawGeo.attributes.uv;

    let anySplit = false;
    const firstTagForVert = new Int8Array(rawPos.count).fill(-1);
    for (let t = 0; t < triCount; t += 1) {
      const i0 = idx[t * 3];
      const i1 = idx[t * 3 + 1];
      const i2 = idx[t * 3 + 2];
      const cx = (posArr.getX(i0) + posArr.getX(i1) + posArr.getX(i2)) / 3;
      const cy = (posArr.getY(i0) + posArr.getY(i1) + posArr.getY(i2)) / 3;
      const tag = classifyTri(cx, cy);
      triTags[t] = tag;
      for (const vi of [i0, i1, i2]) {
        if (firstTagForVert[vi] === -1) firstTagForVert[vi] = tag;
        else if (firstTagForVert[vi] !== tag) anySplit = true;
      }
    }

    if (anySplit) {
      for (let t = 0; t < triCount; t += 1) {
        const tag = triTags[t];
        for (let k = 0; k < 3; k += 1) {
          const orig = idx[t * 3 + k];
          const key = `${orig}:${tag}`;
          let mapped = remap.get(key);
          if (mapped === undefined) {
            mapped = srcOrder.length;
            remap.set(key, mapped);
            srcOrder.push(orig);
            vertRegion.push(tag);
          }
          newIndices.push(mapped);
        }
      }
      const nextGeo = new THREE.BufferGeometry();
      const newPos = new Float32Array(srcOrder.length * 3);
      const newNorm = normArr ? new Float32Array(srcOrder.length * 3) : null;
      const newUv = uvArr ? new Float32Array(srcOrder.length * 2) : null;
      for (let i = 0; i < srcOrder.length; i += 1) {
        const o = srcOrder[i];
        newPos[i * 3] = posArr.getX(o);
        newPos[i * 3 + 1] = posArr.getY(o);
        newPos[i * 3 + 2] = posArr.getZ(o);
        if (newNorm && normArr) {
          newNorm[i * 3] = normArr.getX(o);
          newNorm[i * 3 + 1] = normArr.getY(o);
          newNorm[i * 3 + 2] = normArr.getZ(o);
        }
        if (newUv && uvArr) {
          newUv[i * 2] = uvArr.getX(o);
          newUv[i * 2 + 1] = uvArr.getY(o);
        }
      }
      nextGeo.setAttribute('position', new THREE.BufferAttribute(newPos, 3));
      if (newNorm) nextGeo.setAttribute('normal', new THREE.BufferAttribute(newNorm, 3));
      if (newUv) nextGeo.setAttribute('uv', new THREE.BufferAttribute(newUv, 2));
      nextGeo.setIndex(newIndices);
      rawGeo.dispose();
      geo = nextGeo;
    } else {
      for (let i = 0; i < rawPos.count; i += 1) {
        vertRegion.push(Math.max(0, firstTagForVert[i]));
      }
    }
  }

  const pos = geo.attributes.position;
  const count = pos.count;
  const si = new Uint16Array(count * 4);
  const sw = new Float32Array(count * 4);

  // Child models are normalized to h = 0.46m, upright +Z forward, feet at y = 0
  for (let i = 0; i < count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const region = vertRegion.length === count ? vertRegion[i] : classifyTri(x, y);
    const ids: number[] = [];
    const ws: number[] = [];

    if (isHeadOnly) {
      addW(ids, ws, CHILD_BONE.head, 1);
    } else if (isBelt) {
      addW(ids, ws, CHILD_BONE.hips, 1);
    } else if (matName === 'm1' && y > 0.18) {
      // White inner T-shirt inside boy_hoodie (separate from white shoe soles at y < 0.05)
      const hipW = smoothstep(0.265, 0.215, y);
      addW(ids, ws, CHILD_BONE.hips, hipW);
      addW(ids, ws, CHILD_BONE.spine, 1 - hipW);
    } else if (isPantsOrShoes) {
      const legShare = smoothstep(0.228, 0.172, y);
      addW(ids, ws, CHILD_BONE.hips, 1 - legShare);
      const halfW = 0.006 + smoothstep(0.11, 0.20, y) * 0.016;
      const lf = smoothstep(-halfW, halfW, x);
      const rf = 1 - lf;
      const calfW = smoothstep(0.125, 0.085, y);
      const thighW = 1 - calfW;
      addW(ids, ws, CHILD_BONE.lThigh, legShare * lf * thighW);
      addW(ids, ws, CHILD_BONE.lCalf, legShare * lf * calfW);
      addW(ids, ws, CHILD_BONE.rThigh, legShare * rf * thighW);
      addW(ids, ws, CHILD_BONE.rCalf, legShare * rf * calfW);
    } else if (isDressOverlay || (isDressMain && y < 0.248)) {
      // Entire floral overlay (m13) & lower dress skirt (m10 y < 0.248) stay on hips/thighs
      const legShare = smoothstep(0.248, 0.165, y) * 0.88;
      addW(ids, ws, CHILD_BONE.hips, 1 - legShare);
      const lf = smoothstep(-0.025, 0.025, x);
      addW(ids, ws, CHILD_BONE.lThigh, legShare * lf);
      addW(ids, ws, CHILD_BONE.rThigh, legShare * (1 - lf));
    } else if (isSkin && y >= 0.36) {
      const hw = smoothstep(0.36, 0.38, y);
      addW(ids, ws, CHILD_BONE.head, hw);
      addW(ids, ws, CHILD_BONE.spine, 1 - hw);
    } else if (isSkin && y < 0.19) {
      // Bare legs (dress / shorts)
      const lf = smoothstep(-0.008, 0.008, x);
      const calfW = smoothstep(0.125, 0.085, y);
      const thighW = 1 - calfW;
      addW(ids, ws, CHILD_BONE.lThigh, lf * thighW);
      addW(ids, ws, CHILD_BONE.lCalf, lf * calfW);
      addW(ids, ws, CHILD_BONE.rThigh, (1 - lf) * thighW);
      addW(ids, ws, CHILD_BONE.rCalf, (1 - lf) * calfW);
    } else if (armsForward && isSkin && y >= 0.20 && y < 0.355) {
      addW(ids, ws, CHILD_BONE.spine, 1);
    } else if (armsForward && isTopClothing && y >= (isDressMain ? 0.248 : 0.215) && y < 0.36) {
      const hipW = y < 0.26 ? smoothstep(0.26, 0.22, y) * 0.35 : 0;
      addW(ids, ws, CHILD_BONE.hips, hipW);
      addW(ids, ws, CHILD_BONE.spine, 1 - hipW);
    } else if (region === 1 || region === 2) {
      // 100% solid arm/hand/sleeve assignment with seam-split triangles (zero ribbons!)
      const isLeft = region === 1;
      const foreW = smoothstep(0.295, 0.25, y);
      addW(ids, ws, isLeft ? CHILD_BONE.lUpperArm : CHILD_BONE.rUpperArm, 1 - foreW);
      addW(ids, ws, isLeft ? CHILD_BONE.lForearm : CHILD_BONE.rForearm, foreW);
    } else if (!armsForward && isTopClothing && y >= 0.325 && Math.abs(x) >= 0.042) {
      // Smooth shoulder cap blend above the sleeve split
      const armShare = smoothstep(0.038, 0.052, Math.abs(x)) * smoothstep(0.365, 0.33, y);
      const isLeft = x >= 0;
      addW(ids, ws, isLeft ? CHILD_BONE.lUpperArm : CHILD_BONE.rUpperArm, armShare);
      addW(ids, ws, CHILD_BONE.spine, 1 - armShare);
    } else if (y >= 0.345 && Math.abs(x) < 0.05) {
      const hw = smoothstep(0.345, 0.375, y);
      addW(ids, ws, CHILD_BONE.head, hw);
      addW(ids, ws, CHILD_BONE.spine, 1 - hw);
    } else {
      const hipW = smoothstep(0.265, 0.215, y);
      addW(ids, ws, CHILD_BONE.hips, hipW);
      addW(ids, ws, CHILD_BONE.spine, 1 - hipW);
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
  return geo;
}

export function buildChildTemplate(scene: THREE.Object3D, isFemale: boolean): ChildTemplate {
  scene.updateMatrixWorld(true);
  const rawMeshes: Array<{ cloned: THREE.BufferGeometry; rawMat: THREE.Material; matName: string }> = [];
  let armsForward = false;
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const cloned = mesh.geometry.clone();
    cloned.applyMatrix4(mesh.matrixWorld);
    const rawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const matName = rawMat?.name ?? '';
    if (matName === 'm4') {
      const p = cloned.attributes.position;
      for (let i = 0; i < p.count; i += 1) {
        const y = p.getY(i);
        if (y >= 0.21 && y <= 0.31 && p.getZ(i) > 0.04) {
          armsForward = true;
          break;
        }
      }
    }
    rawMeshes.push({ cloned, rawMat, matName });
  });
  const parts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material }> = [];
  for (const { cloned, rawMat, matName } of rawMeshes) {
    const geo = splitAndSkinChildGeometry(cloned, matName, armsForward);
    const mat = rawMat.clone();
    if (mat instanceof THREE.MeshStandardMaterial) {
      mat.envMapIntensity = 0.72;
      if (/^(m2|m3|m10|m13|m15|m16|m18|m19|m4)$/.test(matName)) {
        mat.side = THREE.DoubleSide;
      }
      mat.needsUpdate = true;
    }
    parts.push({ geometry: geo, material: mat });
  }
  return { parts, isFemale, armsForward };
}

export function instantiateChildRig(template: ChildTemplate): ChildRigInstance {
  const bones = Array.from({ length: 11 }, () => new THREE.Bone());
  bones[CHILD_BONE.hips].position.set(0, 0.21, 0);
  bones[CHILD_BONE.spine].position.set(0, 0.04, 0);
  bones[CHILD_BONE.head].position.set(0, 0.11, 0);

  bones[CHILD_BONE.lUpperArm].position.set(0.055, 0.08, 0);
  bones[CHILD_BONE.lForearm].position.set(0.01, -0.06, 0);
  bones[CHILD_BONE.rUpperArm].position.set(-0.055, 0.08, 0);
  bones[CHILD_BONE.rForearm].position.set(-0.01, -0.06, 0);

  bones[CHILD_BONE.lThigh].position.set(0.028, 0, 0);
  bones[CHILD_BONE.lCalf].position.set(0, -0.10, 0);
  bones[CHILD_BONE.rThigh].position.set(-0.028, 0, 0);
  bones[CHILD_BONE.rCalf].position.set(0, -0.10, 0);

  bones[CHILD_BONE.hips].add(bones[CHILD_BONE.spine]);
  bones[CHILD_BONE.spine].add(bones[CHILD_BONE.head]);
  bones[CHILD_BONE.spine].add(bones[CHILD_BONE.lUpperArm]);
  bones[CHILD_BONE.lUpperArm].add(bones[CHILD_BONE.lForearm]);
  bones[CHILD_BONE.spine].add(bones[CHILD_BONE.rUpperArm]);
  bones[CHILD_BONE.rUpperArm].add(bones[CHILD_BONE.rForearm]);
  bones[CHILD_BONE.hips].add(bones[CHILD_BONE.lThigh]);
  bones[CHILD_BONE.lThigh].add(bones[CHILD_BONE.lCalf]);
  bones[CHILD_BONE.hips].add(bones[CHILD_BONE.rThigh]);
  bones[CHILD_BONE.rThigh].add(bones[CHILD_BONE.rCalf]);

  const root = new THREE.Group();
  root.add(bones[CHILD_BONE.hips]);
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
    root,
    bones,
    skeleton,
    isFemale: template.isFemale,
    armsForward: template.armsForward,
    poseScratch: createSampledWalkPose(),
    dispose: () => skeleton.dispose(),
  };
}

/**
 * Drives playground children with real play physics:
 * - 'swing': seated with counter-phase leg pumping matched to pendulum swing angle
 * - 'slide': seated upright, legs forward, arms joyfully raised while descending
 * - 'run': bouncy running/chasing stride sampled from male/female walk curves
 */
export function poseChildRig(
  rig: ChildRigInstance,
  opts: {
    mode: ChildPlayMode;
    phase01: number;
    swingAngle?: number;
    time: number;
    reducedMotion: boolean;
  }
): void {
  const { mode, phase01, swingAngle = 0, time, reducedMotion } = opts;
  const bones = rig.bones;

  if (mode === 'swing') {
    // Seated on swing seat, knees bend backward on downswing and extend forward on upswing!
    bones[CHILD_BONE.hips].position.set(0, 0.21, 0);
    bones[CHILD_BONE.hips].rotation.set(0, 0, 0);
    bones[CHILD_BONE.spine].rotation.set(-swingAngle * 0.45 - 0.14, 0, 0);
    bones[CHILD_BONE.head].rotation.set(swingAngle * 0.35 + 0.08, 0, 0);
    // Arms grip swing chains upward-outward (compensate forward-sculpted hands on dress/tshirt models)
    const armPitch = rig.armsForward ? -0.9 : -1.35;
    const forePitch = rig.armsForward ? -0.15 : -0.55;
    bones[CHILD_BONE.lUpperArm].rotation.set(armPitch, 0, 0.26);
    bones[CHILD_BONE.lForearm].rotation.set(forePitch, 0, 0);
    bones[CHILD_BONE.rUpperArm].rotation.set(armPitch, 0, -0.26);
    bones[CHILD_BONE.rForearm].rotation.set(forePitch, 0, 0);
    // Seated thighs forward (-X rotates down->+Z!) + pumping calves
    const kick = Math.sin(time * 2.5) * 0.42;
    bones[CHILD_BONE.lThigh].rotation.set(-1.42, 0, 0);
    bones[CHILD_BONE.rThigh].rotation.set(-1.42, 0, 0);
    bones[CHILD_BONE.lCalf].rotation.set(0.75 + kick, 0, 0);
    bones[CHILD_BONE.rCalf].rotation.set(0.75 + kick, 0, 0);
    return;
  }

  if (mode === 'slide') {
    bones[CHILD_BONE.hips].position.set(0, 0.21, 0);
    bones[CHILD_BONE.hips].rotation.set(0, 0, 0);
    bones[CHILD_BONE.spine].rotation.set(-0.18, 0, 0);
    bones[CHILD_BONE.head].rotation.set(0.18, 0, 0);
    // Hands up in joy!
    bones[CHILD_BONE.lUpperArm].rotation.set(-2.3, 0, 0.45);
    bones[CHILD_BONE.lForearm].rotation.set(-0.2, 0, 0);
    bones[CHILD_BONE.rUpperArm].rotation.set(-2.3, 0, -0.45);
    bones[CHILD_BONE.rForearm].rotation.set(-0.2, 0, 0);
    bones[CHILD_BONE.lThigh].rotation.set(-1.45, 0, 0);
    bones[CHILD_BONE.rThigh].rotation.set(-1.45, 0, 0);
    bones[CHILD_BONE.lCalf].rotation.set(0.12, 0, 0);
    bones[CHILD_BONE.rCalf].rotation.set(0.12, 0, 0);
    return;
  }

  if (mode === 'idle' || reducedMotion) {
    bones[CHILD_BONE.hips].position.set(0, 0.21, 0);
    bones[CHILD_BONE.hips].rotation.set(0, 0, 0);
    bones[CHILD_BONE.spine].rotation.set(0, 0, 0);
    bones[CHILD_BONE.head].rotation.set(0, reducedMotion ? 0 : Math.sin(time * 1.4) * 0.16, 0);
    bones[CHILD_BONE.lUpperArm].rotation.set(0, 0, 0.08);
    bones[CHILD_BONE.lForearm].rotation.set(-0.15, 0, 0);
    bones[CHILD_BONE.rUpperArm].rotation.set(0, 0, -0.08);
    bones[CHILD_BONE.rForearm].rotation.set(-0.15, 0, 0);
    bones[CHILD_BONE.lThigh].rotation.set(0, 0, 0);
    bones[CHILD_BONE.lCalf].rotation.set(0, 0, 0);
    bones[CHILD_BONE.rThigh].rotation.set(0, 0, 0);
    bones[CHILD_BONE.rCalf].rotation.set(0, 0, 0);
    return;
  }

  // Joyful tag-chasing running/walking stride using the uploaded male/female curves
  const clip = rig.isFemale ? FEMALE_WALK_MOTION : MALE_WALK_MOTION;
  const pose = sampleWalkFrame(clip, phase01, rig.poseScratch);
  const bounce = Math.abs(Math.sin(phase01 * Math.PI * 2)) * 0.025;
  bones[CHILD_BONE.hips].position.set(pose.sway * 0.45, 0.21 + bounce, 0);
  bones[CHILD_BONE.hips].rotation.set(0.12, pose.pYaw * 1.1, 0);
  bones[CHILD_BONE.spine].rotation.set(0.18, (pose.cYaw - pose.pYaw) * 0.9, pose.cRoll * 0.7);
  bones[CHILD_BONE.head].rotation.set(-0.18, -pose.cYaw * 0.6, 0);

  bones[CHILD_BONE.lThigh].rotation.set(Math.asin(clamp(-pose.lT[2], -0.95, 0.95)) * 1.25, 0, 0);
  bones[CHILD_BONE.lCalf].rotation.set(Math.max(0, Math.asin(clamp(pose.lT[2] - pose.lC[2], 0, 0.95))) * 1.25, 0, 0);
  bones[CHILD_BONE.rThigh].rotation.set(Math.asin(clamp(-pose.rT[2], -0.95, 0.95)) * 1.25, 0, 0);
  bones[CHILD_BONE.rCalf].rotation.set(Math.max(0, Math.asin(clamp(pose.rT[2] - pose.rC[2], 0, 0.95))) * 1.25, 0, 0);

  bones[CHILD_BONE.lUpperArm].rotation.set(Math.asin(clamp(-pose.lA[2], -0.95, 0.95)) * 1.35, 0, 0.26);
  bones[CHILD_BONE.lForearm].rotation.set(-0.65, 0, 0);
  bones[CHILD_BONE.rUpperArm].rotation.set(Math.asin(clamp(-pose.rA[2], -0.95, 0.95)) * 1.35, 0, -0.26);
  bones[CHILD_BONE.rForearm].rotation.set(-0.65, 0, 0);
}
