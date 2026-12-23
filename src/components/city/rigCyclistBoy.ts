import * as THREE from 'three';

export const BOY_BONE = {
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

// Measured bicycle pivots in bicycle.glb space (+Z forward, ground y=0)
export const BIKE_METRICS = {
  wheelRadius: 0.348,
  rearWheelPos: [0.003, 0.348, -0.435] as const,
  frontWheelPos: [0, 0.348, 0.655] as const,
  crankPos: [0, 0.285, 0] as const,
  pedalLRest: [0.14, 0.052, -0.162] as const, // relative to crankPos
  pedalRRest: [-0.14, -0.052, 0.162] as const,
  saddleTop: [0, 1.00, -0.195] as const,
  gripL: [0.252, 1.095, 0.372] as const,
  gripR: [-0.243, 1.098, 0.381] as const,
  gearRatio: 2.05, // wheel radians per crank radian
} as const;

export interface BoyCyclistTemplate {
  parts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material; role: string }>;
}

export interface BoyCyclistRig {
  root: THREE.Group;
  bones: THREE.Bone[];
  skeleton: THREE.Skeleton;
  thighLen: number;
  calfLen: number;
  upperArmLen: number;
  foreArmLen: number;
  boyScale: number;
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

function writeWeights(geo: THREE.BufferGeometry, fn: (x: number, y: number, z: number, ids: number[], ws: number[]) => void): void {
  const pos = geo.attributes.position;
  const n = pos.count;
  const si = new Uint16Array(n * 4);
  const sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i += 1) {
    const ids: number[] = [];
    const ws: number[] = [];
    fn(pos.getX(i), pos.getY(i), pos.getZ(i), ids, ws);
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

// Standing boy-rider.glb landmarks (h = 1.48m, A-pose, +Z forward)
const STAND = {
  hipY: 0.80,
  hipX: 0.095,
  waistY: 0.88,
  neckY: 1.24,
  kneeY: 0.44,
  ankleY: 0.11,
  shX: 0.155,
  shY: 1.18,
  elX: 0.27,
  elY: 0.99,
  handX: 0.37,
  handY: 0.81,
};

function restDir(ax: number, ay: number, az: number, bx: number, by: number, bz: number): THREE.Vector3 {
  return new THREE.Vector3(bx - ax, by - ay, bz - az).normalize();
}

const REST_LA = restDir(STAND.shX, STAND.shY, 0, STAND.elX, STAND.elY, 0);
const REST_LE = restDir(STAND.elX, STAND.elY, 0, STAND.handX, STAND.handY, 0);
const REST_RA = restDir(-STAND.shX, STAND.shY, 0, -STAND.elX, STAND.elY, 0);
const REST_RE = restDir(-STAND.elX, STAND.elY, 0, -STAND.handX, STAND.handY, 0);

export function buildBoyCyclistTemplate(scene: THREE.Object3D): BoyCyclistTemplate {
  scene.updateMatrixWorld(true);
  const parts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material; role: string }> = [];

  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    const name = mesh.name.toUpperCase();
    const rawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const mat = rawMat.clone();
    if (mat instanceof THREE.MeshStandardMaterial) {
      mat.envMapIntensity = 0.72;
      mat.needsUpdate = true;
    }

    if (name.includes('EYE') || name.includes('HAIR') || name.includes('TEETH') || name.includes('SKIN')) {
      writeWeights(geo, (_x, _y, _z, ids, ws) => addW(ids, ws, BOY_BONE.head, 1));
    } else if (name.includes('BODY')) {
      // Hands in ReadyPlayerMe boy-rider.glb
      writeWeights(geo, (x, _y, _z, ids, ws) =>
        addW(ids, ws, x >= 0 ? BOY_BONE.lForearm : BOY_BONE.rForearm, 1)
      );
    } else if (name.includes('FOOTWEAR')) {
      writeWeights(geo, (x, _y, _z, ids, ws) =>
        addW(ids, ws, x >= 0 ? BOY_BONE.lFoot : BOY_BONE.rFoot, 1)
      );
    } else if (name.includes('BOTTOM')) {
      // Shorts/pants -> pelvis + smooth left/right thighs/knees/ankles
      writeWeights(geo, (x, y, _z, ids, ws) => {
        const legShare = smoothstep(0.86, 0.72, y);
        addW(ids, ws, BOY_BONE.hips, 1 - legShare);
        if (legShare > 1e-4) {
          const halfW = 0.02 + smoothstep(0.45, 0.72, y) * 0.04;
          const lf = smoothstep(-halfW, halfW, x);
          const rf = 1 - lf;
          const footW = smoothstep(0.16, 0.08, y);
          const calfW = (1 - footW) * smoothstep(0.50, 0.36, y);
          const thighW = Math.max(0, 1 - footW - calfW);
          addW(ids, ws, BOY_BONE.lThigh, legShare * lf * thighW);
          addW(ids, ws, BOY_BONE.lCalf, legShare * lf * calfW);
          addW(ids, ws, BOY_BONE.lFoot, legShare * lf * footW);
          addW(ids, ws, BOY_BONE.rThigh, legShare * rf * thighW);
          addW(ids, ws, BOY_BONE.rCalf, legShare * rf * calfW);
          addW(ids, ws, BOY_BONE.rFoot, legShare * rf * footW);
        }
      });
    } else {
      // BOY_OUTFIT_TOP (shirt/jacket + A-pose sleeves)
      writeWeights(geo, (x, y, _z, ids, ws) => {
        const ax = Math.abs(x);
        const shoulderBlend = smoothstep(1.10, 1.22, y);
        const armCutX = 0.145 * (1 - shoulderBlend) + 0.13 * shoulderBlend;
        if (ax >= armCutX && y < 1.25 && y > 0.78) {
          const isLeft = x >= 0;
          const t = clamp((ax - STAND.shX) / (STAND.handX - STAND.shX), 0, 1);
          const armShare = smoothstep(armCutX - 0.015, armCutX + 0.045, ax);
          const foreShare = smoothstep(0.38, 0.62, t);
          addW(ids, ws, BOY_BONE.spine, 1 - armShare);
          addW(ids, ws, isLeft ? BOY_BONE.lUpperArm : BOY_BONE.rUpperArm, armShare * (1 - foreShare));
          addW(ids, ws, isLeft ? BOY_BONE.lForearm : BOY_BONE.rForearm, armShare * foreShare);
        } else {
          const hipW = smoothstep(0.92, 0.80, y);
          addW(ids, ws, BOY_BONE.hips, hipW);
          addW(ids, ws, BOY_BONE.spine, 1 - hipW);
        }
      });
    }
    parts.push({ geometry: geo, material: mat, role: name });
  });

  return { parts };
}

export function instantiateBoyCyclistRig(template: BoyCyclistTemplate): BoyCyclistRig {
  const bones = Array.from({ length: 13 }, () => new THREE.Bone());
  bones[BOY_BONE.hips].position.set(0, STAND.hipY, 0);
  bones[BOY_BONE.spine].position.set(0, STAND.waistY - STAND.hipY, 0);
  bones[BOY_BONE.head].position.set(0, STAND.neckY - STAND.waistY, 0);

  bones[BOY_BONE.lUpperArm].position.set(STAND.shX, STAND.shY - STAND.waistY, 0);
  bones[BOY_BONE.lForearm].position.set(STAND.elX - STAND.shX, STAND.elY - STAND.shY, 0);
  bones[BOY_BONE.rUpperArm].position.set(-STAND.shX, STAND.shY - STAND.waistY, 0);
  bones[BOY_BONE.rForearm].position.set(-STAND.elX + STAND.shX, STAND.elY - STAND.shY, 0);

  bones[BOY_BONE.lThigh].position.set(STAND.hipX, 0, 0);
  bones[BOY_BONE.lCalf].position.set(0, STAND.kneeY - STAND.hipY, 0);
  bones[BOY_BONE.lFoot].position.set(0, STAND.ankleY - STAND.kneeY, 0);

  bones[BOY_BONE.rThigh].position.set(-STAND.hipX, 0, 0);
  bones[BOY_BONE.rCalf].position.set(0, STAND.kneeY - STAND.hipY, 0);
  bones[BOY_BONE.rFoot].position.set(0, STAND.ankleY - STAND.kneeY, 0);

  bones[BOY_BONE.hips].add(bones[BOY_BONE.spine]);
  bones[BOY_BONE.spine].add(bones[BOY_BONE.head]);
  bones[BOY_BONE.spine].add(bones[BOY_BONE.lUpperArm]);
  bones[BOY_BONE.lUpperArm].add(bones[BOY_BONE.lForearm]);
  bones[BOY_BONE.spine].add(bones[BOY_BONE.rUpperArm]);
  bones[BOY_BONE.rUpperArm].add(bones[BOY_BONE.rForearm]);
  bones[BOY_BONE.hips].add(bones[BOY_BONE.lThigh]);
  bones[BOY_BONE.lThigh].add(bones[BOY_BONE.lCalf]);
  bones[BOY_BONE.lCalf].add(bones[BOY_BONE.lFoot]);
  bones[BOY_BONE.hips].add(bones[BOY_BONE.rThigh]);
  bones[BOY_BONE.rThigh].add(bones[BOY_BONE.rCalf]);
  bones[BOY_BONE.rCalf].add(bones[BOY_BONE.rFoot]);

  // Scale boy so his legs reach bottom-dead-center pedals cleanly while seated on saddle
  const boyScale = 1.18;
  const root = new THREE.Group();
  root.scale.setScalar(boyScale);
  root.add(bones[BOY_BONE.hips]);
  root.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(bones);
  for (const p of template.parts) {
    const sm = new THREE.SkinnedMesh(p.geometry, p.material);
    sm.castShadow = true;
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
    thighLen: STAND.hipY - STAND.kneeY, // 0.36
    calfLen: STAND.kneeY - STAND.ankleY, // 0.33
    upperArmLen: Math.hypot(STAND.elX - STAND.shX, STAND.elY - STAND.shY), // 0.222
    foreArmLen: Math.hypot(STAND.handX - STAND.elX, STAND.handY - STAND.elY), // 0.206
    boyScale,
    dispose: () => skeleton.dispose(),
  };
}

// Reusable scratch math objects (zero allocations per frame)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vD = new THREE.Vector3();
const _vSide = new THREE.Vector3();
const _vBend = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _vDown = new THREE.Vector3(0, -1, 0);
const _qW = new THREE.Quaternion();
const _qInv = new THREE.Quaternion();
const _qHip = new THREE.Quaternion();
const _qSpine = new THREE.Quaternion();
const _qUpper = new THREE.Quaternion();
const _qLower = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

/** Analytic 2-bone IK solver in boy local coordinates (returns elbow/knee mid position). */
function solveTwoBoneIK(
  origin: THREE.Vector3,
  target: THREE.Vector3,
  len1: number,
  len2: number,
  poleDir: THREE.Vector3,
  outMid: THREE.Vector3
): THREE.Vector3 {
  _vD.subVectors(target, origin);
  const rawDist = _vD.length();
  const minD = Math.abs(len1 - len2) + 0.005;
  const maxD = len1 + len2 - 0.006;
  const d = clamp(rawDist, minD, maxD);
  if (rawDist > 1e-6) _vD.divideScalar(rawDist);
  else _vD.set(0, -1, 0);

  const cosA = clamp((len1 * len1 + d * d - len2 * len2) / (2 * len1 * d), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  // Project pole direction perpendicular to origin->target axis
  const proj = poleDir.dot(_vD);
  _vBend.copy(poleDir).addScaledVector(_vD, -proj);
  if (_vBend.lengthSq() < 1e-6) _vBend.set(0, 0, 1);
  _vBend.normalize();

  return outMid
    .copy(origin)
    .addScaledVector(_vD, cosA * len1)
    .addScaledVector(_vBend, sinA * len1);
}

function orientDir(
  bone: THREE.Bone,
  rest: THREE.Vector3,
  targetDir: THREE.Vector3,
  parentWorldQ: THREE.Quaternion,
  outWorldQ: THREE.Quaternion
): void {
  _qW.setFromUnitVectors(rest, targetDir);
  _qInv.copy(parentWorldQ).invert();
  bone.quaternion.multiplyQuaternions(_qInv, _qW);
  outWorldQ.copy(_qW);
}

/**
 * Solves exact seated boy-on-bicycle IK every frame:
 * - Pelvis anchored squarely on bicycle saddle
 * - Hands locked onto left & right handlebar grips
 * - Feet locked continuously onto left & right spinning pedals with natural forward knee bend
 */
export function poseBoyOnBicycle(
  rig: BoyCyclistRig,
  crankAngle: number,
  steerBias = 0,
  bikeScale = 0.88
): void {
  const s = rig.boyScale;
  const b2boy = bikeScale / s; // convert bike-local coords into boy-local coords
  const bones = rig.bones;

  // Seat pelvis squarely on the leather saddle with subtle pedaling hip rock
  const hipRockZ = Math.sin(crankAngle) * 0.028;
  const saddleX = 0;
  const saddleY = BIKE_METRICS.saddleTop[1] * b2boy - 0.005;
  const saddleZ = (BIKE_METRICS.saddleTop[2] - 0.02) * b2boy;
  bones[BOY_BONE.hips].position.set(saddleX, saddleY, saddleZ);
  _euler.set(0.08, 0, hipRockZ, 'YXZ');
  _qHip.setFromEuler(_euler);
  bones[BOY_BONE.hips].quaternion.copy(_qHip);

  // Forward-leaning torso toward handlebar cockpit
  _euler.set(0.42, steerBias * 0.25, -hipRockZ * 0.65, 'YXZ');
  _qSpine.setFromEuler(_euler);
  bones[BOY_BONE.spine].quaternion.copy(_qSpine);
  const spineWorldQ = _qSpine.premultiply(_qHip);

  // Head counter-pitches up so boy looks straight ahead down the road!
  _euler.set(-0.46, steerBias * 0.45, 0, 'YXZ');
  bones[BOY_BONE.head].quaternion.setFromEuler(_euler);

  // 1. Arms IK -> handlebar grips
  const lSh = _vA.set(STAND.shX, STAND.shY - STAND.waistY, 0).applyQuaternion(spineWorldQ).add(
    _vB.set(0, STAND.waistY - STAND.hipY, 0).applyQuaternion(_qHip)
  ).add(bones[BOY_BONE.hips].position);
  const lGrip = _vC.set(BIKE_METRICS.gripL[0] * b2boy, BIKE_METRICS.gripL[1] * b2boy, BIKE_METRICS.gripL[2] * b2boy);
  _vSide.set(0.75, -0.45, -0.65).normalize();
  const lElbow = solveTwoBoneIK(lSh, lGrip, rig.upperArmLen, rig.foreArmLen, _vSide, _vMid);
  orientDir(bones[BOY_BONE.lUpperArm], REST_LA, _vD.subVectors(lElbow, lSh).normalize(), spineWorldQ, _qUpper);
  orientDir(bones[BOY_BONE.lForearm], REST_LE, _vD.subVectors(lGrip, lElbow).normalize(), _qUpper, _qLower);

  const rSh = _vA.set(-STAND.shX, STAND.shY - STAND.waistY, 0).applyQuaternion(spineWorldQ).add(
    _vB.set(0, STAND.waistY - STAND.hipY, 0).applyQuaternion(_qHip)
  ).add(bones[BOY_BONE.hips].position);
  const rGrip = _vC.set(BIKE_METRICS.gripR[0] * b2boy, BIKE_METRICS.gripR[1] * b2boy, BIKE_METRICS.gripR[2] * b2boy);
  _vSide.set(-0.75, -0.45, -0.65).normalize();
  const rElbow = solveTwoBoneIK(rSh, rGrip, rig.upperArmLen, rig.foreArmLen, _vSide, _vMid);
  orientDir(bones[BOY_BONE.rUpperArm], REST_RA, _vD.subVectors(rElbow, rSh).normalize(), spineWorldQ, _qUpper);
  orientDir(bones[BOY_BONE.rForearm], REST_RE, _vD.subVectors(rGrip, rElbow).normalize(), _qUpper, _qLower);

  // 2. Legs IK -> exact spinning left & right pedals (+X crank rotation!)
  const cosA = Math.cos(crankAngle);
  const sinA = Math.sin(crankAngle);
  const cx = BIKE_METRICS.crankPos[0];
  const cy = BIKE_METRICS.crankPos[1];
  const cz = BIKE_METRICS.crankPos[2];

  const solveLeg = (
    isLeft: boolean,
    pRest: readonly [number, number, number],
    thighBone: THREE.Bone,
    calfBone: THREE.Bone,
    footBone: THREE.Bone
  ) => {
    const hipOff = _vA.set(isLeft ? STAND.hipX : -STAND.hipX, 0, 0).applyQuaternion(_qHip).add(bones[BOY_BONE.hips].position);
    const py = cy + pRest[1] * cosA - pRest[2] * sinA;
    const pz = cz + pRest[1] * sinA + pRest[2] * cosA;
    const targetAnkle = _vC.set(
      (cx + pRest[0]) * b2boy,
      (py + 0.075) * b2boy,
      pz * b2boy
    );
    _vSide.set(isLeft ? 0.06 : -0.06, 0.35, 1.0).normalize();
    const knee = solveTwoBoneIK(hipOff, targetAnkle, rig.thighLen, rig.calfLen, _vSide, _vMid);
    orientDir(thighBone, _vDown, _vD.subVectors(knee, hipOff).normalize(), _qHip, _qUpper);
    orientDir(calfBone, _vDown, _vD.subVectors(targetAnkle, knee).normalize(), _qUpper, _qLower);
    // Keep shoes level on horizontal pedal platforms regardless of crank angle
    _qInv.copy(_qLower).invert();
    _euler.set(-0.08, 0, 0, 'YXZ');
    _qW.setFromEuler(_euler);
    footBone.quaternion.multiplyQuaternions(_qInv, _qW);
  };

  solveLeg(true, BIKE_METRICS.pedalLRest, bones[BOY_BONE.lThigh], bones[BOY_BONE.lCalf], bones[BOY_BONE.lFoot]);
  solveLeg(false, BIKE_METRICS.pedalRRest, bones[BOY_BONE.rThigh], bones[BOY_BONE.rCalf], bones[BOY_BONE.rFoot]);
}
