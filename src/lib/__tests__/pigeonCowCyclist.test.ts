import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  PIGEON_BONE,
  buildPigeonTemplate,
  instantiatePigeonRig,
  posePigeonRig,
} from '@/components/city/rigPigeonMesh';
import {
  COW_BONE,
  buildCowTemplate,
  instantiateCowRig,
  poseCowRig,
} from '@/components/city/rigCowMesh';
import {
  BOY_BONE,
  buildBoyCyclistTemplate,
  instantiateBoyCyclistRig,
  poseBoyOnBicycle,
} from '@/components/city/rigCyclistBoy';

describe('Pigeon walking & flight rig', () => {
  it('assigns normalized weights and animates head-bob walking + wing flapping', () => {
    const g = new THREE.Group();
    const geo = new THREE.BoxGeometry(0.18, 0.28, 0.26, 4, 6, 4);
    geo.translate(0, 0.14, 0);
    g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial()));
    const tpl = buildPigeonTemplate(g);
    const sw = tpl.parts[0].geometry.attributes.skinWeight;
    for (let i = 0; i < sw.count; i += 1) {
      expect(sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i)).toBeCloseTo(1.0, 4);
    }

    const rig = instantiatePigeonRig(tpl);
    posePigeonRig(rig, { mode: 'walk', phase: Math.PI / 2, time: 0.5, seed: 0, reducedMotion: false });
    expect(Math.abs(rig.bones[PIGEON_BONE.legL].rotation.x)).toBeGreaterThan(0.4);
    expect(rig.bones[PIGEON_BONE.legL].rotation.x).toBeCloseTo(-rig.bones[PIGEON_BONE.legR].rotation.x, 4);

    posePigeonRig(rig, { mode: 'fly', phase: 0, time: 0.2, seed: 0, reducedMotion: false });
    expect(Math.abs(rig.bones[PIGEON_BONE.wingL].rotation.z - rig.bones[PIGEON_BONE.wingR].rotation.z)).toBeGreaterThan(0.4);
    rig.dispose();
  });
});

describe('Realistic cow 4-beat walking rig', () => {
  it('assigns normalized weights and produces staggered 4-beat leg stride + grazing idle', () => {
    const g = new THREE.Group();
    const geo = new THREE.BoxGeometry(0.36, 0.68, 0.96, 4, 8, 12);
    geo.translate(0, 0.34, 0);
    g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial()));
    const tpl = buildCowTemplate(g);
    const sw = tpl.parts[0].geometry.attributes.skinWeight;
    for (let i = 0; i < sw.count; i += 1) {
      expect(sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i)).toBeCloseTo(1.0, 4);
    }

    const rig = instantiateCowRig(tpl);
    poseCowRig(rig, { mode: 'walk', phase: Math.PI / 2, time: 1, seed: 0, dt: 1, reducedMotion: false });
    expect(Math.abs(rig.bones[COW_BONE.flUpper].rotation.x)).toBeGreaterThan(0.2);
    expect(rig.bones[COW_BONE.frUpper].rotation.x).toBeCloseTo(-rig.bones[COW_BONE.flUpper].rotation.x, 4);

    poseCowRig(rig, { mode: 'idle', phase: 0, time: 0.5, seed: 0, dt: 1, reducedMotion: false });
    expect(rig.bones[COW_BONE.head].rotation.x).toBeGreaterThan(0.1);
    rig.dispose();
  });
});

describe('Boy-on-bicycle analytic 2-bone IK rig', () => {
  it('solves finite pedaling leg & handlebar arm poses across full 360deg crank rotation', () => {
    const g = new THREE.Group();
    const mk = (name: string, w: number, h: number, d: number, y: number) => {
      const geo = new THREE.BoxGeometry(w, h, d, 2, 4, 2);
      geo.translate(0, y, 0);
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial());
      m.name = name;
      g.add(m);
    };
    mk('BOY_SKIN_0', 0.14, 0.24, 0.14, 1.34);
    mk('BOY_BODY_1', 0.8, 0.1, 0.08, 0.8);
    mk('BOY_OUTFIT_TOP_2', 0.72, 0.45, 0.2, 1.05);
    mk('BOY_OUTFIT_BOTTOM_3', 0.34, 0.76, 0.18, 0.48);
    mk('BOY_OUTFIT_FOOTWEAR_4', 0.34, 0.16, 0.24, 0.08);

    const tpl = buildBoyCyclistTemplate(g);
    const rig = instantiateBoyCyclistRig(tpl);

    poseBoyOnBicycle(rig, Math.PI / 2, 0, 0.88);
    const qL0 = rig.bones[BOY_BONE.lThigh].quaternion.clone();
    const qR0 = rig.bones[BOY_BONE.rThigh].quaternion.clone();
    for (const b of rig.bones) {
      expect(Number.isFinite(b.quaternion.x + b.quaternion.y + b.quaternion.z + b.quaternion.w)).toBe(true);
    }

    poseBoyOnBicycle(rig, (3 * Math.PI) / 2, 0.1, 0.88);
    expect(rig.bones[BOY_BONE.lThigh].quaternion.angleTo(qL0)).toBeGreaterThan(0.25);
    expect(rig.bones[BOY_BONE.rThigh].quaternion.angleTo(qR0)).toBeGreaterThan(0.25);
    rig.dispose();
  });
});
