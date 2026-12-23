import * as THREE from 'three';

export type PigeonAnimMode = 'walk' | 'idle' | 'fly';

export const PIGEON_BONE = {
  root: 0,
  head: 1,
  legL: 2,
  legR: 3,
  wingL: 4,
  wingR: 5,
} as const;

export interface PigeonTemplate {
  parts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material }>;
}

export interface PigeonRigInstance {
  root: THREE.Group;
  bones: THREE.Bone[];
  skeleton: THREE.Skeleton;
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

function skinPigeonGeometry(geo: THREE.BufferGeometry): void {
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const h = Math.max(0.1, bb.max.y - bb.min.y);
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

    if (y < bb.min.y + h * 0.28 && Math.abs(z) < 0.09) {
      // Legs & claws underneath torso
      const legShare = smoothstep(bb.min.y + h * 0.28, bb.min.y + h * 0.14, y);
      const isLeft = x >= 0;
      addW(ids, ws, PIGEON_BONE.root, 1 - legShare);
      addW(ids, ws, isLeft ? PIGEON_BONE.legL : PIGEON_BONE.legR, legShare);
    } else if (y > bb.min.y + h * 0.56 && z > 0.01) {
      // Neck & head bobbing cleanly forward/back
      const headW = smoothstep(bb.min.y + h * 0.56, bb.min.y + h * 0.72, y);
      addW(ids, ws, PIGEON_BONE.head, headW);
      addW(ids, ws, PIGEON_BONE.root, 1 - headW);
    } else if (Math.abs(x) > 0.026 && y > bb.min.y + h * 0.28 && y < bb.min.y + h * 0.72 && z < 0.06) {
      // Outer wing feathers (flap visibly during scatter/flight!)
      const wingW = smoothstep(0.026, 0.056, Math.abs(x));
      addW(ids, ws, PIGEON_BONE.root, 1 - wingW);
      addW(ids, ws, x >= 0 ? PIGEON_BONE.wingL : PIGEON_BONE.wingR, wingW);
    } else {
      addW(ids, ws, PIGEON_BONE.root, 1);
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

export function buildPigeonTemplate(scene: THREE.Object3D): PigeonTemplate {
  scene.updateMatrixWorld(true);
  const parts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material }> = [];
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    skinPigeonGeometry(geo);
    const rawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const mat = rawMat.clone();
    if (mat instanceof THREE.MeshStandardMaterial) {
      mat.transparent = false;
      mat.alphaTest = 0.35;
      mat.depthWrite = true;
      mat.side = THREE.DoubleSide;
      // Preserve soft feather readability (original GLB used subtle emissive fill for slate plumage)
      mat.emissive.set('#445260');
      mat.emissiveIntensity = 0.42;
      mat.roughness = 0.68;
      mat.metalness = 0.08;
      mat.envMapIntensity = 1.45;
      mat.needsUpdate = true;
    }
    parts.push({ geometry: geo, material: mat });
  });
  return { parts };
}

export function instantiatePigeonRig(template: PigeonTemplate): PigeonRigInstance {
  const bones = Array.from({ length: 6 }, () => new THREE.Bone());
  bones[PIGEON_BONE.root].position.set(0, 0.12, 0);
  bones[PIGEON_BONE.head].position.set(0, 0.06, 0.04);
  bones[PIGEON_BONE.legL].position.set(0.025, -0.04, 0);
  bones[PIGEON_BONE.legR].position.set(-0.025, -0.04, 0);
  bones[PIGEON_BONE.wingL].position.set(0.04, 0.02, 0.01);
  bones[PIGEON_BONE.wingR].position.set(-0.04, 0.02, 0.01);

  bones[PIGEON_BONE.root].add(bones[PIGEON_BONE.head]);
  bones[PIGEON_BONE.root].add(bones[PIGEON_BONE.legL]);
  bones[PIGEON_BONE.root].add(bones[PIGEON_BONE.legR]);
  bones[PIGEON_BONE.root].add(bones[PIGEON_BONE.wingL]);
  bones[PIGEON_BONE.root].add(bones[PIGEON_BONE.wingR]);

  const root = new THREE.Group();
  root.add(bones[PIGEON_BONE.root]);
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
  return { root, bones, skeleton, dispose: () => skeleton.dispose() };
}

/**
 * Animates a pigeon with classic walking head-bob, quick alternating step cycle,
 * idle ground pecking, and rapid wing-flapping during scatter flight.
 */
export function posePigeonRig(
  rig: PigeonRigInstance,
  opts: {
    mode: PigeonAnimMode;
    phase: number;
    time: number;
    seed: number;
    reducedMotion: boolean;
  }
): void {
  const { mode, phase, time, seed, reducedMotion } = opts;
  const bones = rig.bones;

  if (reducedMotion) {
    bones[PIGEON_BONE.root].position.set(0, 0.12, 0);
    bones[PIGEON_BONE.root].rotation.set(0, 0, 0);
    bones[PIGEON_BONE.head].position.set(0, 0.06, 0.04);
    bones[PIGEON_BONE.head].rotation.set(0, 0, 0);
    bones[PIGEON_BONE.legL].rotation.x = 0;
    bones[PIGEON_BONE.legR].rotation.x = 0;
    bones[PIGEON_BONE.wingL].rotation.z = 0;
    bones[PIGEON_BONE.wingR].rotation.z = 0;
    return;
  }

  if (mode === 'fly') {
    const flap = Math.sin(time * 24 + seed) * 0.85;
    bones[PIGEON_BONE.root].position.set(0, 0.14 + Math.sin(time * 24 + seed) * 0.018, 0);
    bones[PIGEON_BONE.root].rotation.set(-0.26, 0, Math.sin(time * 4 + seed) * 0.08);
    bones[PIGEON_BONE.head].position.set(0, 0.06, 0.05);
    bones[PIGEON_BONE.head].rotation.set(0.18, 0, 0);
    bones[PIGEON_BONE.legL].rotation.x = 0.85;
    bones[PIGEON_BONE.legR].rotation.x = 0.85;
    bones[PIGEON_BONE.wingL].rotation.z = 0.55 + flap;
    bones[PIGEON_BONE.wingR].rotation.z = -0.55 - flap;
    return;
  }

  const walking = mode === 'walk';
  const step = Math.sin(phase);
  const waddle = walking ? step * 0.07 : 0;
  const bounce = walking ? Math.abs(step) * 0.01 : 0;

  bones[PIGEON_BONE.root].position.set(0, 0.12 + bounce, 0);
  bones[PIGEON_BONE.root].rotation.set(walking ? 0.06 : 0, 0, waddle);

  // Classic pigeon forward-back head bob while walking; curious pecking while idle
  const peck = !walking ? Math.max(0, Math.sin(time * 1.45 + seed) - 0.62) * 1.7 : 0;
  const glance = !walking ? Math.sin(time * 0.9 + seed) * 0.26 : 0;
  bones[PIGEON_BONE.head].position.set(
    0,
    0.06 - peck * 0.02,
    0.04 + (walking ? Math.sin(phase * 2) * 0.018 : peck * 0.012)
  );
  bones[PIGEON_BONE.head].rotation.set(peck * 0.65, glance, 0);

  bones[PIGEON_BONE.legL].rotation.x = walking ? step * 0.58 : 0;
  bones[PIGEON_BONE.legR].rotation.x = walking ? -step * 0.58 : 0;
  bones[PIGEON_BONE.wingL].rotation.z = walking ? Math.abs(step) * 0.06 : 0.02;
  bones[PIGEON_BONE.wingR].rotation.z = walking ? -Math.abs(step) * 0.06 : -0.02;
}
