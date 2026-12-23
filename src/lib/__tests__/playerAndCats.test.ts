import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  CAT_TROT_DURATION,
  CAT_TROT_FRAMES,
  createSampledCatTrot,
  sampleCatTrot,
} from '@/data/catTrotMotion';
import {
  REAL_CAT_BONE,
  buildRealisticCatTemplate,
  instantiateRealisticCatRig,
  poseCatRig,
} from '@/components/city/rigCatMesh';
import {
  BONE_INDEX,
  buildCitizenRigTemplate,
  instantiateCitizenRig,
  poseCitizenRig,
} from '@/components/city/rigCitizenMesh';

describe('Trotting cat motion & quadruped rigger', () => {
  it('stores a seamless 25-frame cat trot loop with finite unit vectors', () => {
    expect(CAT_TROT_DURATION).toBeCloseTo(0.8, 3);
    expect(CAT_TROT_FRAMES).toHaveLength(25);
    expect(CAT_TROT_FRAMES[0].bob).toBeCloseTo(CAT_TROT_FRAMES[24].bob, 4);
    expect(CAT_TROT_FRAMES[0].flU[2]).toBeCloseTo(CAT_TROT_FRAMES[24].flU[2], 3);

    const out = createSampledCatTrot();
    for (const p of [0, 0.25, 0.5, 0.75, 1]) {
      sampleCatTrot(p, out);
      for (const k of ['flU', 'flF', 'frU', 'frF', 'blT', 'blS', 'brT', 'brS'] as const) {
        expect(Math.hypot(out[k][0], out[k][1], out[k][2])).toBeCloseTo(1, 3);
      }
    }
  });

  it('skins realistic cat geometry cleanly and drives diagonal trot phases', () => {
    const grp = new THREE.Group();
    const geo = new THREE.BoxGeometry(0.12, 0.36, 0.78, 4, 8, 12);
    geo.translate(0, 0.18, 0);
    const mat = new THREE.MeshStandardMaterial({ name: 'material' });
    grp.add(new THREE.Mesh(geo, mat));

    const tpl = buildRealisticCatTemplate(grp);
    const sw = tpl.parts[0].geometry.attributes.skinWeight;
    for (let i = 0; i < sw.count; i += 1) {
      const sum = sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i);
      expect(sum).toBeCloseTo(1.0, 4);
    }

    const rig = instantiateRealisticCatRig(tpl);
    poseCatRig(rig, { mode: 'walk', phase01: 0.25, time: 0.25, seed: 0, dt: 1, reducedMotion: false });
    const flQ1 = rig.bones[REAL_CAT_BONE.flUpper].quaternion.clone();
    const frQ1 = rig.bones[REAL_CAT_BONE.frUpper].quaternion.clone();
    // Diagonal trot: front-left and front-right move out of phase!
    expect(flQ1.angleTo(frQ1)).toBeGreaterThan(0.45);
    rig.dispose();
  });
});

describe('T-pose player bodyguard rigger support', () => {
  it('binds hands cleanly to forearms and lowers T-pose arms during idle & walk', () => {
    const grp = new THREE.Group();
    const pts: number[] = [];
    const push = (x: number, y: number, z: number) => pts.push(x, y, z);
    for (const s of [-1, 1]) {
      for (const y of [0.02, 0.15, 0.28]) push(s * 0.04, y, 0);
      for (let k = 0; k <= 5; k += 1) push(s * (0.07 + k * 0.04), 0.51, 0);
    }
    for (const y of [0.32, 0.42, 0.51]) {
      push(-0.05, y, 0);
      push(0.05, y, 0);
    }
    const bodyGeo = new THREE.BufferGeometry();
    bodyGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const body = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial());
    body.name = 'PLAYER_BODY_OUTFIT';
    grp.add(body);

    const handL = new THREE.BoxGeometry(0.06, 0.03, 0.03);
    handL.translate(0.31, 0.52, 0);
    const handLM = new THREE.Mesh(handL, new THREE.MeshStandardMaterial());
    handLM.name = 'PLAYER_HANDS_L';
    grp.add(handLM);

    const handR = new THREE.BoxGeometry(0.06, 0.03, 0.03);
    handR.translate(-0.31, 0.52, 0);
    const handRM = new THREE.Mesh(handR, new THREE.MeshStandardMaterial());
    handRM.name = 'PLAYER_HANDS_R';
    grp.add(handRM);

    const headGeo = new THREE.BoxGeometry(0.07, 0.11, 0.07);
    headGeo.translate(0, 0.59, 0);
    const head = new THREE.Mesh(headGeo, new THREE.MeshStandardMaterial());
    head.name = 'PLAYER_HEAD';
    grp.add(head);

    const tpl = buildCitizenRigTemplate(grp);
    expect(tpl.meta.isTPose).toBe(true);
    const handsPart = tpl.parts.find((p) => p.role === 'hands')!;
    expect(handsPart.geometry.attributes.skinIndex.getX(0)).toBe(BONE_INDEX.lForearm);

    const rig = instantiateCitizenRig(tpl);
    poseCitizenRig(rig, { gender: 'male', mode: 'idle', walkPhase01: 0, time: 0, actorSeed: 0, dt: 1, reducedMotion: false });
    expect(rig.bones[BONE_INDEX.lUpperArm].quaternion.angleTo(new THREE.Quaternion())).toBeGreaterThan(1.1);
    rig.dispose();
  });
});
