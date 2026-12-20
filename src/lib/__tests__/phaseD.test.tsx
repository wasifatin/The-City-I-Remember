// @vitest-environment jsdom
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  MAX_ANIMATED_CITIZENS,
  MAX_ANIMATED_DISTANCE,
  findBestClip,
  shouldUseAnimatedRig,
} from '@/components/city/AnimatedGlbActor';
import { ASSET_BUDGETS } from '@/config/assetManifest';
import { qualityTier } from '@/lib/qualityTier';

describe('Phase D — Animated rigs, camera-aware caps, and auto-downgrade thresholds', () => {
  it('matches Mixamo/Quaternius animation clips by intent with clean fallbacks', () => {
    const idle = new THREE.AnimationClip('Armature|Idle_Loop', 2, []);
    const walk = new THREE.AnimationClip('mixamo.com|Walking', 1.2, []);
    const run = new THREE.AnimationClip('Character_Run_Fast', 0.8, []);
    const talk = new THREE.AnimationClip('Talking_01', 2.5, []);
    const fly = new THREE.AnimationClip('Pigeon_Fly', 0.9, []);
    const clips = [idle, walk, run, talk, fly];

    expect(findBestClip(clips, 'idle')).toBe(idle);
    expect(findBestClip(clips, 'walk')).toBe(walk);
    expect(findBestClip(clips, 'run')).toBe(run);
    expect(findBestClip(clips, 'talk')).toBe(talk);
    expect(findBestClip(clips, 'fly')).toBe(fly);
    // Missing 'wave' falls back cleanly to idle
    expect(findBestClip([idle, walk], 'wave')).toBe(idle);
    // Missing 'run' falls back cleanly to walk
    expect(findBestClip([idle, walk], 'run')).toBe(walk);
    // Empty clips return null
    expect(findBestClip([], 'idle')).toBeNull();
  });

  it('caps simultaneous animated citizens at 40 and respects distance cutoff', () => {
    expect(MAX_ANIMATED_CITIZENS).toBe(40);
    expect(
      shouldUseAnimatedRig({
        isRealistic: true,
        hasAsset: true,
        index: 0,
        distanceToCamera: 12,
      })
    ).toBe(true);
    expect(
      shouldUseAnimatedRig({
        isRealistic: true,
        hasAsset: true,
        index: 40, // hits cap
        distanceToCamera: 12,
      })
    ).toBe(false);
    expect(
      shouldUseAnimatedRig({
        isRealistic: true,
        hasAsset: true,
        index: 5,
        distanceToCamera: MAX_ANIMATED_DISTANCE + 4,
      })
    ).toBe(false);
    expect(
      shouldUseAnimatedRig({
        isRealistic: false,
        hasAsset: true,
        index: 0,
        distanceToCamera: 5,
      })
    ).toBe(false);
  });

  it('configures 22 ms / 3 s auto-downgrade budgets and sets explanatory notice', () => {
    expect(ASSET_BUDGETS.downgradeFrameMsThreshold).toBe(22);
    expect(ASSET_BUDGETS.downgradeSustainedMs).toBe(3000);

    qualityTier.setTier('realistic', { persist: false });
    qualityTier.downgrade('Switched to Standard graphics (frame time > 22 ms for 3s).');
    expect(qualityTier.get().tier).toBe('standard');
    expect(qualityTier.get().autoDowngraded).toBe(true);
    expect(qualityTier.get().notice?.text).toContain('22 ms');
  });
});
