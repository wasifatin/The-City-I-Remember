import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  DOG_BONE,
  buildDogTemplate,
  instantiateDogRig,
  poseDogRig,
} from '@/components/city/rigDogMesh';
import {
  CHILD_BONE,
  buildChildTemplate,
  instantiateChildRig,
  poseChildRig,
} from '@/components/city/rigChildMesh';
import {
  GOAT_BONE,
  buildGoatTemplate,
  instantiateGoatRig,
  poseGoatRig,
} from '@/components/city/rigGoatMesh';

describe('Husky dog walking rig', () => {
  it('skins standing husky with normalized weights and drives diagonal trot + tail wag', () => {
    const g = new THREE.Group();
    const geo = new THREE.BoxGeometry(0.15, 0.44, 0.52, 4, 6, 8);
    geo.translate(0, 0.22, 0);
    g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial()));

    const tpl = buildDogTemplate(g);
    const sw = tpl.parts[0].geometry.attributes.skinWeight;
    for (let i = 0; i < sw.count; i += 1) {
      expect(sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i)).toBeCloseTo(1.0, 4);
    }

    const rig = instantiateDogRig(tpl);
    poseDogRig(rig, { mode: 'walk', phase: Math.PI / 2, time: 0.4, seed: 0, dt: 1, reducedMotion: false });
    expect(Math.abs(rig.bones[DOG_BONE.flUpper].rotation.x)).toBeGreaterThan(0.25);
    expect(rig.bones[DOG_BONE.flUpper].rotation.x).toBeCloseTo(rig.bones[DOG_BONE.brUpper].rotation.x, 4);
    expect(rig.bones[DOG_BONE.frUpper].rotation.x).toBeCloseTo(-rig.bones[DOG_BONE.flUpper].rotation.x, 4);
    rig.dispose();
  });
});

describe('Playground children rig & play physics', () => {
  it('skins children with normalized weights and supports swing, slide, and run poses', () => {
    const g = new THREE.Group();
    const geo = new THREE.BoxGeometry(0.16, 0.46, 0.1, 4, 8, 2);
    geo.translate(0, 0.23, 0);
    g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial()));

    const tpl = buildChildTemplate(g, false);
    const sw = tpl.parts[0].geometry.attributes.skinWeight;
    for (let i = 0; i < sw.count; i += 1) {
      expect(sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i)).toBeCloseTo(1.0, 4);
    }

    const rig = instantiateChildRig(tpl);
    poseChildRig(rig, { mode: 'swing', phase01: 0, swingAngle: 0.4, time: 0.5, reducedMotion: false });
    expect(rig.bones[CHILD_BONE.lThigh].rotation.x).toBeLessThan(-1.0);
    expect(rig.bones[CHILD_BONE.lUpperArm].rotation.x).toBeLessThan(-1.0);

    poseChildRig(rig, { mode: 'slide', phase01: 0, time: 0.5, reducedMotion: false });
    expect(rig.bones[CHILD_BONE.lUpperArm].rotation.x).toBeLessThan(-2.0);

    poseChildRig(rig, { mode: 'run', phase01: 0.0, time: 0.0, reducedMotion: false });
    const l0 = rig.bones[CHILD_BONE.lThigh].rotation.x;
    poseChildRig(rig, { mode: 'run', phase01: 0.5, time: 0.5, reducedMotion: false });
    expect(Math.abs(rig.bones[CHILD_BONE.lThigh].rotation.x - l0)).toBeGreaterThan(0.25);
    rig.dispose();
  });
});

describe('Goat walking rig', () => {
  it('skins goat geometry with normalized weights and drives diagonal walk + bell swing', () => {
    const g = new THREE.Group();
    const geo = new THREE.BoxGeometry(0.14, 0.36, 0.5, 4, 6, 8);
    geo.translate(0, 0.18, 0);
    g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ name: 'MT_body_mat' })));

    const tpl = buildGoatTemplate(g);
    const sw = tpl.parts[0].geometry.attributes.skinWeight;
    for (let i = 0; i < sw.count; i += 1) {
      expect(sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i)).toBeCloseTo(1.0, 4);
    }

    const rig = instantiateGoatRig(tpl, '#C9A984');
    poseGoatRig(rig, { mode: 'walk', phase: Math.PI / 2, time: 0.5, seed: 0, dt: 1, reducedMotion: false });
    expect(Math.abs(rig.bones[GOAT_BONE.flUpper].rotation.x)).toBeGreaterThan(0.25);
    expect(rig.bones[GOAT_BONE.flUpper].rotation.x).toBeCloseTo(rig.bones[GOAT_BONE.brUpper].rotation.x, 4);
    expect(rig.bones[GOAT_BONE.frUpper].rotation.x).toBeCloseTo(-rig.bones[GOAT_BONE.flUpper].rotation.x, 4);
    expect(Math.abs(rig.bones[GOAT_BONE.bell].rotation.z)).toBeGreaterThan(0.1);
    rig.dispose();
  });
});
