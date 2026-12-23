import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  FEMALE_WALK_MOTION,
  MALE_WALK_MOTION,
  createSampledWalkPose,
  sampleWalkFrame,
} from '@/data/npcWalkMotion';
import {
  BONE_INDEX,
  buildCitizenRigTemplate,
  instantiateCitizenRig,
  poseCitizenRig,
} from '@/components/city/rigCitizenMesh';

function makeSyntheticCitizenScene(armSpanX = 0.22): THREE.Group {
  const grp = new THREE.Group();
  const bodyGeo = new THREE.BufferGeometry();
  // Vertices spanning feet, calves, thighs, waist, torso, shoulders, A-pose arms, and neck
  const pts: number[] = [];
  const push = (x: number, y: number, z: number) => pts.push(x, y, z);

  // Legs (left +X, right -X)
  for (const side of [-1, 1]) {
    for (const y of [0.0, 0.04, 0.12, 0.18, 0.25, 0.30]) {
      push(side * 0.045, y, 0.02);
      push(side * 0.045, y, -0.02);
    }
    // A-pose arm extending outward from shoulder (0.075, 0.48) to hand (armSpanX, 0.34)
    for (let s = 0; s <= 5; s += 1) {
      const f = s / 5;
      push(
        side * (0.08 + (armSpanX - 0.08) * f),
        0.48 + (0.34 - 0.48) * f,
        0.01 * f
      );
    }
  }
  // Torso column
  for (const y of [0.30, 0.36, 0.42, 0.48, 0.52]) {
    push(-0.06, y, 0);
    push(0.06, y, 0);
    push(0, y, 0.04);
    push(0, y, -0.04);
  }
  bodyGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const bodyMesh = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial());
  bodyMesh.name = 'Citizen_BODY_0';
  grp.add(bodyMesh);

  const headGeo = new THREE.BoxGeometry(0.08, 0.12, 0.08);
  headGeo.translate(0, 0.59, 0);
  const headMesh = new THREE.Mesh(headGeo, new THREE.MeshStandardMaterial());
  headMesh.name = 'Citizen_HEAD_0';
  grp.add(headMesh);
  return grp;
}

describe('NPC male & female walk motion curves', () => {
  it('stores seamless 31-frame loops for both male and female clips', () => {
    for (const clip of [MALE_WALK_MOTION, FEMALE_WALK_MOTION]) {
      expect(clip.duration).toBeCloseTo(1.0, 3);
      expect(clip.frames).toHaveLength(31);
      const first = clip.frames[0];
      const last = clip.frames[30];
      expect(first.bob).toBeCloseTo(last.bob, 3);
      expect(first.sway).toBeCloseTo(last.sway, 3);
      expect(first.pYaw).toBeCloseTo(last.pYaw, 3);
      expect(first.lT[2]).toBeCloseTo(last.lT[2], 3);
      expect(first.rA[2]).toBeCloseTo(last.rA[2], 3);
    }
  });

  it('preserves distinct female hip sway/bounce vs male walk', () => {
    const maleSwaySpan =
      Math.max(...MALE_WALK_MOTION.frames.map((f) => f.sway)) -
      Math.min(...MALE_WALK_MOTION.frames.map((f) => f.sway));
    const femaleSwaySpan =
      Math.max(...FEMALE_WALK_MOTION.frames.map((f) => f.sway)) -
      Math.min(...FEMALE_WALK_MOTION.frames.map((f) => f.sway));
    const maleBobSpan =
      Math.max(...MALE_WALK_MOTION.frames.map((f) => f.bob)) -
      Math.min(...MALE_WALK_MOTION.frames.map((f) => f.bob));
    const femaleBobSpan =
      Math.max(...FEMALE_WALK_MOTION.frames.map((f) => f.bob)) -
      Math.min(...FEMALE_WALK_MOTION.frames.map((f) => f.bob));

    expect(femaleSwaySpan).toBeGreaterThan(maleSwaySpan + 0.015);
    expect(femaleBobSpan).toBeGreaterThan(maleBobSpan * 1.4);
  });

  it('interpolates limbs cleanly without NaNs or zero-length directions', () => {
    const pose = createSampledWalkPose();
    for (const clip of [MALE_WALK_MOTION, FEMALE_WALK_MOTION]) {
      for (const phase of [0, 0.125, 0.25, 0.5, 0.77, 1.0]) {
        sampleWalkFrame(clip, phase, pose);
        for (const key of ['sp', 'hd', 'lT', 'lC', 'rT', 'rC', 'lA', 'lE', 'rA', 'rE'] as const) {
          const [x, y, z] = pose[key];
          expect(Number.isFinite(x + y + z)).toBe(true);
          expect(Math.hypot(x, y, z)).toBeCloseTo(1, 3);
        }
      }
    }
  });
});

describe('Citizen skeletal auto-rigger', () => {
  it('assigns normalized skin weights summing to 1.0 and preserves original material', () => {
    const scene = makeSyntheticCitizenScene(0.22);
    const origMat = (scene.children[0] as THREE.Mesh).material;
    const origTex = new THREE.Texture();
    (origMat as THREE.MeshStandardMaterial).map = origTex;

    const template = buildCitizenRigTemplate(scene);
    expect(template.parts).toHaveLength(2);
    const bodyPart = template.parts.find((p) => p.role === 'body')!;
    const headPart = template.parts.find((p) => p.role === 'head')!;

    expect((bodyPart.material as THREE.MeshStandardMaterial).map).toBe(origTex);

    for (const part of [bodyPart, headPart]) {
      const sw = part.geometry.attributes.skinWeight;
      const si = part.geometry.attributes.skinIndex;
      expect(sw).toBeDefined();
      expect(si).toBeDefined();
      for (let i = 0; i < sw.count; i += 1) {
        const sum = sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i);
        expect(Number.isFinite(sum)).toBe(true);
        expect(sum).toBeCloseTo(1.0, 4);
      }
    }

    // Verify head vertices are 100% bound to head bone
    const hsi = headPart.geometry.attributes.skinIndex;
    expect(hsi.getX(0)).toBe(BONE_INDEX.head);
  });

  it('articulates legs, arms, and pelvis across walk phase and lowers A-pose arms at idle', () => {
    const template = buildCitizenRigTemplate(makeSyntheticCitizenScene(0.24));
    const rig = instantiateCitizenRig(template);

    poseCitizenRig(rig, {
      gender: 'male',
      mode: 'idle',
      walkPhase01: 0,
      time: 0,
      actorSeed: 0,
      dt: 0,
      reducedMotion: false,
    });
    // Arms must rotate away from A-pose identity even in idle
    expect(rig.bones[BONE_INDEX.lUpperArm].quaternion.angleTo(new THREE.Quaternion())).toBeGreaterThan(0.4);

    // Sample two opposite phases of the walk cycle and verify leg/arm swing
    poseCitizenRig(rig, {
      gender: 'female',
      mode: 'walk',
      walkPhase01: 0.0,
      time: 0,
      actorSeed: 0,
      dt: 1,
      reducedMotion: false,
    });
    const lThighQ0 = rig.bones[BONE_INDEX.lThigh].quaternion.clone();
    const lArmQ0 = rig.bones[BONE_INDEX.lUpperArm].quaternion.clone();
    const hipX0 = rig.bones[BONE_INDEX.hips].position.x;

    poseCitizenRig(rig, {
      gender: 'female',
      mode: 'walk',
      walkPhase01: 0.5,
      time: 0.5,
      actorSeed: 0,
      dt: 1,
      reducedMotion: false,
    });
    expect(rig.bones[BONE_INDEX.lThigh].quaternion.angleTo(lThighQ0)).toBeGreaterThan(0.35);
    expect(rig.bones[BONE_INDEX.lUpperArm].quaternion.angleTo(lArmQ0)).toBeGreaterThan(0.35);

    // Check lateral hip sway extrema across the cycle (quarter-turn vs three-quarter-turn)
    const hipXs: number[] = [];
    for (let i = 0; i < 16; i += 1) {
      poseCitizenRig(rig, {
        gender: 'female',
        mode: 'walk',
        walkPhase01: i / 16,
        time: i / 16,
        actorSeed: 0,
        dt: 1,
        reducedMotion: false,
      });
      hipXs.push(rig.bones[BONE_INDEX.hips].position.x);
    }
    expect(Math.max(...hipXs) - Math.min(...hipXs)).toBeGreaterThan(0.008);
    expect(Number.isFinite(hipX0)).toBe(true);
    rig.dispose();
  });
});
