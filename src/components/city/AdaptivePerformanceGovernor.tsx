import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ASSET_BUDGETS } from '@/config/assetManifest';
import {
  performanceProfile,
  usePerformanceProfile,
  type PerformanceProfileId,
} from '@/lib/performanceProfile';
import { qualityTier } from '@/lib/qualityTier';

export interface GovernorStepInput {
  deltaMs: number;
  nowMs: number;
  profileId: PerformanceProfileId;
  detectedProfileId: PerformanceProfileId;
  currentDpr: number;
  minDpr: number;
  maxDpr: number;
  targetFps: number;
}

export interface GovernorStepDecision {
  emaFrameMs: number;
  fps: number;
  action: 'none' | 'dpr-down' | 'dpr-up' | 'profile-down' | 'profile-up';
  nextDpr?: number;
}

/**
 * Pure hysteresis FPS governor so unit tests and runtime share identical stepping logic.
 */
export class FpsGovernorEngine {
  private emaFrameMs: number;
  private startMs = -1;
  private lastActionMs = -1;
  private slowSinceMs: number | null = null;
  private fastSinceMs: number | null = null;
  private autoAdjustCount = 0;

  constructor(initialTargetFps = 60) {
    this.emaFrameMs = 1000 / Math.max(15, initialTargetFps);
  }

  public reset(nowMs: number, targetFps = 60) {
    this.emaFrameMs = 1000 / Math.max(15, targetFps);
    this.startMs = nowMs;
    this.slowSinceMs = null;
    this.fastSinceMs = null;
  }

  public step(input: GovernorStepInput): GovernorStepDecision {
    const {
      deltaMs,
      nowMs,
      profileId,
      detectedProfileId,
      currentDpr,
      minDpr,
      maxDpr,
      targetFps,
    } = input;

    if (this.startMs < 0) {
      this.startMs = nowMs;
      this.emaFrameMs = 1000 / Math.max(15, targetFps);
    }

    // Ignore tab-switch / modal resume spikes so a paused tab never penalizes quality.
    if (!Number.isFinite(deltaMs) || deltaMs <= 0 || deltaMs > 250) {
      this.slowSinceMs = null;
      this.fastSinceMs = null;
      return {
        emaFrameMs: this.emaFrameMs,
        fps: Math.round(1000 / Math.max(1, this.emaFrameMs)),
        action: 'none',
      };
    }

    this.emaFrameMs = this.emaFrameMs * 0.85 + deltaMs * 0.15;
    const fps = Math.max(1, Math.min(240, Math.round(1000 / this.emaFrameMs)));

    // 2.5s initial warmup for first GLB/shader uploads
    if (nowMs - this.startMs < 2500) {
      return { emaFrameMs: this.emaFrameMs, fps, action: 'none' };
    }

    const downgradeMs = Math.max(
      ASSET_BUDGETS.downgradeFrameMsThreshold,
      1000 / Math.max(18, targetFps * 0.72)
    );
    const upgradeMs = Math.min(16.6, (1000 / Math.max(30, targetFps)) * 0.92);

    if (this.emaFrameMs > downgradeMs) {
      this.fastSinceMs = null;
      if (this.slowSinceMs === null) {
        this.slowSinceMs = nowMs;
      }
      const slowElapsed = nowMs - this.slowSinceMs;
      const sinceLastAction = this.lastActionMs < 0 ? 99999 : nowMs - this.lastActionMs;

      if (slowElapsed >= 1500 && currentDpr > minDpr + 0.05 && sinceLastAction >= 1500) {
        this.lastActionMs = nowMs;
        this.slowSinceMs = nowMs;
        const nextDpr = Math.max(minDpr, Number((currentDpr - 0.12).toFixed(2)));
        return {
          emaFrameMs: this.emaFrameMs,
          fps,
          action: 'dpr-down',
          nextDpr,
        };
      }

      if (
        slowElapsed >= ASSET_BUDGETS.downgradeSustainedMs &&
        profileId !== 'fallback' &&
        sinceLastAction >= 2500
      ) {
        this.lastActionMs = nowMs;
        this.slowSinceMs = null;
        this.autoAdjustCount += 1;
        return {
          emaFrameMs: this.emaFrameMs,
          fps,
          action: 'profile-down',
        };
      }
    } else if (this.emaFrameMs <= upgradeMs) {
      this.slowSinceMs = null;
      if (this.fastSinceMs === null) {
        this.fastSinceMs = nowMs;
      }
      const fastElapsed = nowMs - this.fastSinceMs;
      const sinceLastAction = this.lastActionMs < 0 ? 99999 : nowMs - this.lastActionMs;

      if (fastElapsed >= 5000 && currentDpr < maxDpr - 0.05 && sinceLastAction >= 5000) {
        this.lastActionMs = nowMs;
        this.fastSinceMs = nowMs;
        const nextDpr = Math.min(maxDpr, Number((currentDpr + 0.08).toFixed(2)));
        return {
          emaFrameMs: this.emaFrameMs,
          fps,
          action: 'dpr-up',
          nextDpr,
        };
      }

      // Allow recovering one tier if headroom holds cleanly for 9s+, without oscillating endlessly.
      if (
        fastElapsed >= 9000 &&
        sinceLastAction >= 18000 &&
        profileId !== detectedProfileId &&
        this.autoAdjustCount < 3
      ) {
        this.lastActionMs = nowMs;
        this.fastSinceMs = null;
        this.autoAdjustCount += 1;
        return {
          emaFrameMs: this.emaFrameMs,
          fps,
          action: 'profile-up',
        };
      }
    } else {
      this.slowSinceMs = null;
      this.fastSinceMs = null;
    }

    return { emaFrameMs: this.emaFrameMs, fps, action: 'none' };
  }
}

declare global {
  interface Window {
    __cityCaptureRender?: () => void;
    __cityPerfTelemetry?: () => {
      profile: PerformanceProfileId;
      dpr: number;
      fps: number;
      frameMs: number;
      drawCalls: number;
      triangles: number;
      frameLoop: string;
    };
  }
}

interface AdaptivePerformanceGovernorProps {
  active: boolean;
  onFallbackLowFps?: () => void;
}

export const AdaptivePerformanceGovernor: React.FC<AdaptivePerformanceGovernorProps> = ({
  active,
  onFallbackLowFps,
}) => {
  const { gl, scene, camera, setDpr, get } = useThree();
  const perf = usePerformanceProfile();
  const governorRef = useRef<FpsGovernorEngine | null>(null);
  if (!governorRef.current) {
    governorRef.current = new FpsGovernorEngine(perf.spec.targetFps);
  }
  const lastReportRef = useRef<number>(0);
  const stalledFrames = useRef(0);

  // Register synchronous pre-capture render hook (lets preserveDrawingBuffer stay false)
  // and lightweight performance telemetry for diagnostics/tests.
  useEffect(() => {
    window.__cityCaptureRender = () => {
      gl.render(scene, camera);
    };
    window.__cityPerfTelemetry = () => {
      const state = performanceProfile.get();
      return {
        profile: state.activeProfile,
        dpr: state.currentDpr,
        fps: state.currentFps,
        frameMs: state.averageFrameMs,
        drawCalls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        frameLoop: get().frameloop,
      };
    };
    return () => {
      delete window.__cityCaptureRender;
      delete window.__cityPerfTelemetry;
    };
  }, [gl, scene, camera]);

  // React cleanly to viewport resize & display DPR switches (moving across monitors, zooming)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let raf = 0;
    const onResizeOrDpr = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        performanceProfile.refreshViewportMetrics();
        const nextDpr = performanceProfile.get().currentDpr;
        setDpr(nextDpr);
        gl.setPixelRatio(nextDpr);
      });
    };
    window.addEventListener('resize', onResizeOrDpr, { passive: true });
    window.addEventListener('orientationchange', onResizeOrDpr, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResizeOrDpr);
      window.removeEventListener('orientationchange', onResizeOrDpr);
    };
  }, [gl, setDpr]);

  useFrame((_, delta) => {
    if (!active) {
      stalledFrames.current = 0;
      return;
    }
    const engine = governorRef.current!;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const state = performanceProfile.get();

    // Repeated very slow frames can exceed the governor's pause-spike cutoff.
    // Respond to a sustained run, never to a single tab resume or asset upload.
    stalledFrames.current = delta > 0.09 ? stalledFrames.current + 1 : 0;
    if (stalledFrames.current >= 8) {
      stalledFrames.current = 0;
      if (state.activeProfile !== 'fallback') {
        qualityTier.downgrade();
        engine.reset(nowMs, performanceProfile.get().spec.targetFps);
      } else {
        performanceProfile.setDynamicDpr(state.spec.minDpr);
        onFallbackLowFps?.();
      }
      return;
    }

    const decision = engine.step({
      deltaMs: delta * 1000,
      nowMs,
      profileId: state.activeProfile,
      detectedProfileId: state.detectedProfile,
      currentDpr: state.currentDpr,
      minDpr: state.spec.minDpr,
      maxDpr: state.spec.maxDpr,
      targetFps: state.spec.targetFps,
    });

    if (nowMs - lastReportRef.current >= 1000) {
      lastReportRef.current = nowMs;
      performanceProfile.reportFrameSample(decision.emaFrameMs, decision.fps);
    }

    if (decision.action === 'dpr-down' || decision.action === 'dpr-up') {
      if (typeof decision.nextDpr === 'number') {
        performanceProfile.setDynamicDpr(decision.nextDpr);
        setDpr(decision.nextDpr);
      }
    } else if (decision.action === 'profile-down') {
      if (state.activeProfile === 'high') {
        qualityTier.downgrade('Switched to Balanced graphics to keep frame rate smooth.');
      } else {
        const next = performanceProfile.stepDown();
        if (next === 'fallback') {
          onFallbackLowFps?.();
        }
      }
      const nextSpec = performanceProfile.get().spec;
      setDpr(performanceProfile.get().currentDpr);
      engine.reset(nowMs, nextSpec.targetFps);
    } else if (decision.action === 'profile-up') {
      const next = performanceProfile.stepUp();
      if (next === 'high') {
        qualityTier.setTier('realistic', { persist: false });
      }
      const nextSpec = performanceProfile.get().spec;
      setDpr(performanceProfile.get().currentDpr);
      engine.reset(nowMs, nextSpec.targetFps);
    }
  });

  // Reset governor clock whenever profile updates externally
  useEffect(() => {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    governorRef.current?.reset(now, perf.spec.targetFps);
  }, [perf.activeProfile, perf.spec.targetFps]);

  // Apply tone mapping & texture anisotropy ceiling consistently
  useEffect(() => {
    THREE.ColorManagement.enabled = true;
    gl.toneMappingExposure = 1;
  }, [gl]);

  return null;
};
