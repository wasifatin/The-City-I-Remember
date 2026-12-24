import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  WEATHER_PRESETS,
  type WeatherAtmospherePreset,
  type WeatherCategory,
} from '@/config/weatherConfig';
import {
  getEnvironmentPreset,
  type EnvironmentPresetId,
} from '@/config/environmentPresets';
import { getSunDirectionForHdri, resolveHdriMood } from '@/components/city/RealismKit';
import { usePerformanceProfile } from '@/lib/performanceProfile';
import { useQualityTier } from '@/lib/qualityTier';

const DAY_WEATHER_TINTS: Record<
  WeatherCategory,
  { bg: string; fog: string; sun: string; sunScale: number }
> = {
  happiness: { bg: '#CFE4F2', fog: '#DDECF5', sun: '#FFF2D0', sunScale: 1.04 },
  nostalgia: { bg: '#E3D9CB', fog: '#ECE3D6', sun: '#F9D8A4', sunScale: 0.96 },
  sadness: { bg: '#BAC9D4', fog: '#C8D4DD', sun: '#DCE6EE', sunScale: 0.78 },
  hope: { bg: '#E1DDEA', fog: '#EBE6F2', sun: '#FFE1CE', sunScale: 0.98 },
  peace: { bg: '#C9DFEE', fog: '#DCEBF4', sun: '#FFF4DC', sunScale: 1.0 },
  mixed: { bg: '#D2DCE6', fog: '#DFE6EF', sun: '#FBE8D2', sunScale: 0.94 },
};

interface CityAtmosphereProps {
  themeMode?: 'dark' | 'light';
  presetId?: EnvironmentPresetId;
  enteredCity: boolean;
  reducedMotion: boolean;
  weatherEnabled: boolean;
  weatherPreset: WeatherAtmospherePreset;
  calmMode: boolean;
  festivalLightsActive: boolean;
  timeTravelActive: boolean;
  timeTravelMidYear: number;
  autoLowFpsDisabled: boolean;
  shadowMapSize?: number;
  onLowFpsTrigger: () => void;
}

export const CityAtmosphere: React.FC<CityAtmosphereProps> = ({
  themeMode = 'dark',
  presetId = 'city-default',
  enteredCity,
  reducedMotion,
  weatherEnabled,
  weatherPreset,
  calmMode,
  festivalLightsActive,
  timeTravelActive,
  timeTravelMidYear,
  autoLowFpsDisabled,
  shadowMapSize = 1024,
  onLowFpsTrigger: _onLowFpsTrigger,
}) => {
  const { gl, scene } = useThree();
  const activeWeather = weatherEnabled ? weatherPreset : WEATHER_PRESETS.peace;
  const isLight = themeMode === 'light';
  const { tier } = useQualityTier();
  const perf = usePerformanceProfile();
  const isRealistic = tier === 'realistic';
  const effectiveShadowSize = perf.spec.shadowMapSize || shadowMapSize;
  const shadowsEnabled = perf.spec.shadows;
  const iblBoost = perf.spec.enableIbl ? 0 : isRealistic ? 0.08 : isLight ? 0.16 : 0.14;
  const preset = useMemo(() => getEnvironmentPreset(presetId), [presetId]);
  const lightingCfg = isLight ? preset.day : preset.night;

  const mood = useMemo(
    () =>
      resolveHdriMood({
        isLight,
        weatherId: activeWeather.id,
        timeTravelActive,
        timeTravelMidYear,
      }),
    [isLight, activeWeather.id, timeTravelActive, timeTravelMidYear]
  );

  const weatherTint = DAY_WEATHER_TINTS[activeWeather.id] ?? DAY_WEATHER_TINTS.peace;
  const targetSunPos = useMemo(() => {
    if (presetId !== 'city-default') {
      return new THREE.Vector3(...lightingCfg.sunPosition);
    }
    if (isRealistic) {
      return new THREE.Vector3(...getSunDirectionForHdri(mood));
    }
    return new THREE.Vector3(...lightingCfg.sunPosition);
  }, [presetId, lightingCfg.sunPosition, isRealistic, mood]);

  const ambientRef = useRef<THREE.AmbientLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const rimLightRef = useRef<THREE.DirectionalLight>(null);
  const starsRef = useRef<THREE.Points>(null);
  const rainRef = useRef<THREE.Points>(null);
  const lanternsRef = useRef<THREE.Group>(null);
  const skyUniformsRef = useRef({
    uZenith: { value: new THREE.Color(lightingCfg.skyZenith) },
    uHorizon: { value: new THREE.Color(lightingCfg.skyHorizon) },
    uGlowColor: { value: new THREE.Color(isLight ? '#FFF1CE' : '#73A7C9') },
    uGlowStrength: { value: isLight ? 0.24 : 0.16 },
  });

  const bgColorRef = useRef(new THREE.Color(lightingCfg.bgColor));
  const targetBgColor = useMemo(() => new THREE.Color(), []);
  const targetFogColor = useMemo(() => new THREE.Color(), []);
  const targetAmbColor = useMemo(() => new THREE.Color(), []);
  const targetKeyColor = useMemo(() => new THREE.Color(), []);
  const targetRimColor = useMemo(() => new THREE.Color(), []);
  const targetHemiSky = useMemo(() => new THREE.Color(), []);
  const targetHemiGround = useMemo(() => new THREE.Color(), []);
  const targetSkyZenith = useMemo(() => new THREE.Color(), []);
  const targetSkyHorizon = useMemo(() => new THREE.Color(), []);
  const targetSkyGlow = useMemo(() => new THREE.Color(), []);
  const vintageTint = useMemo(() => new THREE.Color('#F2C57C'), []);
  const vintageFog = useMemo(() => new THREE.Color('#232024'), []);
  const modernTint = useMemo(() => new THREE.Color('#D5E3EE'), []);
  const weatherBgMix = useMemo(() => new THREE.Color(), []);

  const skyGeo = useMemo(() => new THREE.SphereGeometry(148, 32, 18), []);
  useEffect(() => () => skyGeo.dispose(), [skyGeo]);

  const starPositions = useMemo(() => {
    const count = 240;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      arr[i * 3] = (Math.random() - 0.5) * 116;
      arr[i * 3 + 1] = 10 + Math.random() * 26;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 116;
    }
    return arr;
  }, []);

  const rainPositions = useMemo(() => {
    const count = 260;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      arr[i * 3] = (Math.random() - 0.5) * 76;
      arr[i * 3 + 1] = Math.random() * 16;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 76;
    }
    return arr;
  }, []);

  const starCount = Math.max(24, Math.round(240 * perf.spec.particleDensityScale));
  const rainCount = Math.max(36, Math.round(260 * perf.spec.particleDensityScale));
  const lanternSeeds = useMemo(
    () =>
      Array.from({ length: 42 }).map((_, i) => ({
        x: ((i * 19) % 58) - 29,
        y: 1.5 + ((i * 7) % 14),
        z: ((i * 23) % 58) - 29,
        speed: 0.45 + (i % 5) * 0.12,
        sway: i * 0.7,
      })),
    []
  );
  const visibleLanternSeeds = useMemo(
    () =>
      lanternSeeds.slice(
        0,
        Math.max(8, Math.round(lanternSeeds.length * perf.spec.particleDensityScale))
      ),
    [lanternSeeds, perf.spec.particleDensityScale]
  );

  useFrame((state, delta) => {
    // AdaptivePerformanceGovernor handles hysteresis FPS scaling; no duplicate timer needed here.
    void _onLowFpsTrigger;

    // Smooth cinematic cross-fade between Day/Night & environment presets (~1.6s)
    const alpha = reducedMotion ? 1 : Math.min(1, delta * 1.6);

    targetBgColor.set(lightingCfg.bgColor);
    targetFogColor.set(lightingCfg.fogColor);
    targetAmbColor.set(lightingCfg.ambientColor);
    targetKeyColor.set(lightingCfg.sunColor);
    targetRimColor.set(lightingCfg.rimColor);
    targetHemiSky.set(lightingCfg.hemiSky);
    targetHemiGround.set(lightingCfg.hemiGround);
    targetSkyZenith.set(lightingCfg.skyZenith);
    targetSkyHorizon.set(lightingCfg.skyHorizon);
    targetSkyGlow.set(isLight ? '#FFF0C8' : preset.id === 'cobblestone-street-night' ? '#D6A15A' : '#6F9FC2');

    // Subtle weather personality without washing out preset identity
    if (weatherEnabled && activeWeather.id !== 'peace') {
      if (isLight) {
        targetBgColor.lerp(weatherBgMix.set(weatherTint.bg), 0.35);
        targetFogColor.lerp(weatherBgMix.set(weatherTint.fog), 0.35);
        targetKeyColor.lerp(weatherBgMix.set(weatherTint.sun), 0.3);
      } else {
        targetBgColor.lerp(weatherBgMix.set(activeWeather.bgColor), 0.32);
        targetFogColor.lerp(weatherBgMix.set(activeWeather.fogColor), 0.32);
        targetKeyColor.lerp(weatherBgMix.set(activeWeather.keyLightColor), 0.28);
      }
    }

    if (timeTravelActive) {
      if (timeTravelMidYear < 2005) {
        targetKeyColor.lerp(vintageTint, isLight ? 0.22 : 0.34);
        if (!isLight) targetFogColor.lerp(vintageFog, 0.24);
      } else if (timeTravelMidYear >= 2020) {
        targetKeyColor.lerp(modernTint, isLight ? 0.18 : 0.26);
      }
    }

    bgColorRef.current.lerp(targetBgColor, alpha);
    scene.background = bgColorRef.current;

    gl.toneMappingExposure = THREE.MathUtils.lerp(
      gl.toneMappingExposure,
      lightingCfg.exposure,
      alpha
    );

    skyUniformsRef.current.uZenith.value.lerp(targetSkyZenith, alpha);
    skyUniformsRef.current.uHorizon.value.lerp(targetSkyHorizon, alpha);
    skyUniformsRef.current.uGlowColor.value.lerp(targetSkyGlow, alpha);
    skyUniformsRef.current.uGlowStrength.value = THREE.MathUtils.lerp(
      skyUniformsRef.current.uGlowStrength.value,
      isLight ? 0.22 : 0.15,
      alpha
    );

    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.lerp(targetFogColor, alpha);
      const desiredNear = enteredCity ? lightingCfg.fogNear : lightingCfg.fogNear + 8;
      const desiredFar = enteredCity ? lightingCfg.fogFar : lightingCfg.fogFar + 18;
      scene.fog.near = THREE.MathUtils.lerp(scene.fog.near, desiredNear, alpha);
      scene.fog.far = THREE.MathUtils.lerp(scene.fog.far, desiredFar, alpha);
    }

    if (ambientRef.current) {
      ambientRef.current.color.lerp(targetAmbColor, alpha);
      ambientRef.current.intensity = THREE.MathUtils.lerp(
        ambientRef.current.intensity,
        lightingCfg.ambientIntensity + iblBoost,
        alpha
      );
    }

    if (hemiRef.current) {
      hemiRef.current.color.lerp(targetHemiSky, alpha);
      hemiRef.current.groundColor.lerp(targetHemiGround, alpha);
      hemiRef.current.intensity = THREE.MathUtils.lerp(
        hemiRef.current.intensity,
        lightingCfg.hemiIntensity + iblBoost * 0.75,
        alpha
      );
    }

    if (keyLightRef.current) {
      const sunScale = (isLight && weatherEnabled ? weatherTint.sunScale : 1) * (isRealistic ? 1.18 : 1);
      keyLightRef.current.color.lerp(targetKeyColor, alpha);
      keyLightRef.current.intensity = THREE.MathUtils.lerp(
        keyLightRef.current.intensity,
        lightingCfg.sunIntensity * sunScale,
        alpha
      );
      keyLightRef.current.position.lerp(targetSunPos, alpha);
    }

    if (rimLightRef.current) {
      rimLightRef.current.color.lerp(targetRimColor, alpha);
      rimLightRef.current.intensity = THREE.MathUtils.lerp(
        rimLightRef.current.intensity,
        lightingCfg.rimIntensity,
        alpha
      );
    }

    if (reducedMotion || calmMode || autoLowFpsDisabled) return;

    const t = state.clock.elapsedTime;
    if (starsRef.current) {
      starsRef.current.rotation.y += delta * 0.004;
    }

    if (rainRef.current && weatherEnabled && activeWeather.particleKind === 'rain') {
      const pos = rainRef.current.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i += 1) {
        let y = pos.getY(i) - delta * 8.2;
        if (y < 0) y = 16;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    }

    if (lanternsRef.current && festivalLightsActive) {
      lanternsRef.current.children.forEach((child, idx) => {
        const seed = lanternSeeds[idx];
        if (!seed) return;
        child.position.y += delta * seed.speed;
        child.position.x = seed.x + Math.sin(t * 0.6 + seed.sway) * 0.55;
        if (child.position.y > 19) child.position.y = 0.9;
      });
    }
  });

  const showParticles = !calmMode && !autoLowFpsDisabled && !reducedMotion;
  const showDuskShafts =
    (isRealistic || preset.effects.duskGlow) &&
    mood === 'dusk' &&
    showParticles &&
    perf.activeProfile !== 'performance' &&
    perf.activeProfile !== 'fallback';
  const showNightStars = showParticles && (!isLight || activeWeather.particleKind === 'dust');

  useEffect(() => {
    starsRef.current?.geometry.setDrawRange(0, starCount);
  }, [starCount, showNightStars]);

  useEffect(() => {
    rainRef.current?.geometry.setDrawRange(0, rainCount);
  }, [rainCount, showParticles, weatherEnabled, activeWeather.particleKind]);

  return (
    <>
      <color attach="background" args={[lightingCfg.bgColor]} />
      <fog attach="fog" args={[lightingCfg.fogColor, lightingCfg.fogNear, lightingCfg.fogFar]} />

      {/* Atmospheric gradient sky dome visible in low-angle vistas & walk mode */}
      <mesh geometry={skyGeo} raycast={() => undefined} renderOrder={-10}>
        <shaderMaterial
          side={THREE.BackSide}
          depthWrite={false}
          fog={false}
          uniforms={skyUniformsRef.current}
          vertexShader={`
            varying vec3 vWorldDir;
            void main() {
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vWorldDir = normalize(wp.xyz);
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `}
          fragmentShader={`
            uniform vec3 uZenith;
            uniform vec3 uHorizon;
            uniform vec3 uGlowColor;
            uniform float uGlowStrength;
            varying vec3 vWorldDir;
            void main() {
              float h = clamp(vWorldDir.y * 0.85 + 0.15, 0.0, 1.0);
              vec3 col = mix(uHorizon, uZenith, smoothstep(0.0, 0.72, h));
              float band = exp(-pow(abs(vWorldDir.y - 0.06) * 4.5, 2.0));
              col += uGlowColor * band * uGlowStrength;
              gl_FragColor = vec4(col, 1.0);
            }
          `}
        />
      </mesh>

      <ambientLight
        ref={ambientRef}
        color={lightingCfg.ambientColor}
        intensity={lightingCfg.ambientIntensity + iblBoost}
      />
      <hemisphereLight
        ref={hemiRef}
        color={lightingCfg.hemiSky}
        groundColor={lightingCfg.hemiGround}
        intensity={lightingCfg.hemiIntensity + iblBoost * 0.75}
      />
      <directionalLight
        ref={keyLightRef}
        position={lightingCfg.sunPosition}
        color={lightingCfg.sunColor}
        intensity={lightingCfg.sunIntensity}
        castShadow={shadowsEnabled}
        shadow-radius={3}
        shadow-bias={isRealistic ? -0.00035 : -0.0005}
        shadow-normalBias={isRealistic ? 0.025 : 0.035}
        shadow-mapSize-width={effectiveShadowSize}
        shadow-mapSize-height={effectiveShadowSize}
        shadow-camera-near={5}
        shadow-camera-far={135}
        shadow-camera-left={-48}
        shadow-camera-right={48}
        shadow-camera-top={48}
        shadow-camera-bottom={-48}
      />
      <directionalLight
        ref={rimLightRef}
        position={[-28, 22, -24]}
        color={lightingCfg.rimColor}
        intensity={lightingCfg.rimIntensity}
      />

      {/* Ambient stars / fireflies in Night Mode (soft dust motes only on sunny dust mood) */}
      {showNightStars && (preset.effects.stars || !isLight) && (
        <points ref={starsRef}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[starPositions, 3]} />
          </bufferGeometry>
          <pointsMaterial
            color={
              isLight
                ? '#F7E7C6'
                : activeWeather.particleKind === 'fireflies' || preset.effects.fireflies
                  ? '#F4D382'
                  : '#DCE6F2'
            }
            size={isLight ? 0.1 : activeWeather.particleKind === 'fireflies' ? 0.16 : 0.13}
            transparent
            opacity={isLight ? 0.25 : 0.58}
            depthWrite={false}
          />
        </points>
      )}

      {/* Rain particles */}
      {showParticles && weatherEnabled && activeWeather.particleKind === 'rain' && (
        <points ref={rainRef}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[rainPositions, 3]} />
          </bufferGeometry>
          <pointsMaterial
            color={isLight ? '#7E9AA8' : '#9BB4C4'}
            size={0.12}
            transparent
            opacity={0.42}
            depthWrite={false}
          />
        </points>
      )}

      {/* Subtle volumetric warm shafts at dusk */}
      {showDuskShafts && (
        <group position={[18, 9, 8]} rotation={[0.18, -0.45, 0.72]}>
          {[
            { pos: [0, 0, -6] as [number, number, number], r: 4.4, op: 0.042 },
            { pos: [-2.8, 0.8, 3.5] as [number, number, number], r: 5.2, op: 0.036 },
            { pos: [3.2, -0.5, 11.5] as [number, number, number], r: 3.9, op: 0.038 },
          ].map((shaft, idx) => (
            <mesh key={idx} position={shaft.pos} raycast={() => undefined}>
              <coneGeometry args={[shaft.r, 28, 28, 1, true]} />
              <shaderMaterial
                transparent
                depthWrite={false}
                blending={THREE.AdditiveBlending}
                side={THREE.DoubleSide}
                uniforms={{
                  uColor: { value: new THREE.Color('#FFD39A') },
                  uOpacity: { value: shaft.op },
                }}
                vertexShader={`
                  varying vec2 vUv;
                  varying vec3 vNormalView;
                  varying vec3 vViewPos;
                  void main() {
                    vUv = uv;
                    vNormalView = normalize(normalMatrix * normal);
                    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
                    vViewPos = -mvPos.xyz;
                    gl_Position = projectionMatrix * mvPos;
                  }
                `}
                fragmentShader={`
                  uniform vec3 uColor;
                  uniform float uOpacity;
                  varying vec2 vUv;
                  varying vec3 vNormalView;
                  varying vec3 vViewPos;
                  void main() {
                    float edge = pow(abs(dot(normalize(vNormalView), normalize(vViewPos))), 2.8);
                    float vertical = smoothstep(0.0, 0.42, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
                    float alpha = edge * vertical * uOpacity;
                    gl_FragColor = vec4(uColor, alpha);
                  }
                `}
              />
            </mesh>
          ))}
        </group>
      )}

      {/* Festival of Lights rising lanterns */}
      {festivalLightsActive && (
        <group ref={lanternsRef}>
          {visibleLanternSeeds.map((seed, idx) => (
            <mesh key={idx} position={[seed.x, seed.y, seed.z]}>
              <cylinderGeometry args={[0.14, 0.1, 0.25, 6]} />
              <meshStandardMaterial
                color="#FFF2CE"
                emissive="#D6B574"
                emissiveIntensity={2.1}
              />
            </mesh>
          ))}
        </group>
      )}
    </>
  );
};
