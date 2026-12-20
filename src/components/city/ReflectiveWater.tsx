import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MeshReflectorMaterial } from '@react-three/drei';
import * as THREE from 'three';
import { loadPbrMapSet } from '@/components/city/pbrMaterials';
import { useQualityTier } from '@/lib/qualityTier';

interface ReflectiveWaterProps {
  themeMode?: 'dark' | 'light';
  tintColor: string;
  shimmerColor: string;
  reducedMotion: boolean;
  /** Enable desktop planar reflections (walk mode only, disabled on mobile & low FPS). */
  planarReflections?: boolean;
}

const RealisticPlanarWater: React.FC<{
  isLight: boolean;
  tintColor: string;
  normalMap: THREE.Texture;
  reducedMotion: boolean;
}> = ({ isLight, tintColor, normalMap, reducedMotion }) => {
  const normalRef = useRef<THREE.Texture>(normalMap);
  const secondaryOffsetRef = useRef(0);

  const clonedNormal = useMemo(() => {
    const tex = normalMap.clone();
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 16);
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, [normalMap]);

  normalRef.current = clonedNormal;

  useEffect(() => {
    return () => {
      clonedNormal.dispose();
    };
  }, [clonedNormal]);

  useFrame((_, delta) => {
    if (reducedMotion) return;
    const dt = Math.min(delta, 0.05);
    secondaryOffsetRef.current += dt;
    // Scroll wave normal diagonally with subtle cross-current oscillation
    clonedNormal.offset.x += dt * 0.032;
    clonedNormal.offset.y += dt * 0.021 + Math.sin(secondaryOffsetRef.current * 0.45) * dt * 0.008;
  });

  return (
    <mesh position={[0, -0.05, 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[170, 170, 1, 1]} />
      <MeshReflectorMaterial
        resolution={512}
        blur={[220, 80]}
        mixBlur={0.45}
        mixStrength={isLight ? 0.55 : 0.72}
        roughness={0.22}
        metalness={0.45}
        mirror={isLight ? 0.55 : 0.68}
        depthScale={0.6}
        minDepthThreshold={0.45}
        maxDepthThreshold={1.2}
        color={isLight ? '#2D7DA5' : tintColor || '#0E1C28'}
        normalMap={clonedNormal}
        normalScale={new THREE.Vector2(0.45, 0.45)}
        envMapIntensity={isLight ? 1.1 : 0.85}
      />
    </mesh>
  );
};

export const ReflectiveWater: React.FC<ReflectiveWaterProps> = ({
  themeMode = 'dark',
  tintColor,
  shimmerColor,
  reducedMotion,
  planarReflections = false,
}) => {
  const { gl } = useThree();
  const { tier } = useQualityTier();
  const [waterNormalMap, setWaterNormalMap] = useState<THREE.Texture | null>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const isLight = themeMode === 'light';

  useEffect(() => {
    if (tier !== 'realistic') {
      setWaterNormalMap(null);
      return;
    }
    let alive = true;
    void loadPbrMapSet(gl, 'tex-water-normal', [10, 10]).then((set) => {
      if (alive) setWaterNormalMap(set?.normal ?? null);
    });
    return () => {
      alive = false;
    };
  }, [gl, tier]);

  const defaultNormal = useMemo(() => {
    const tex = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, []);

  useEffect(() => {
    return () => {
      defaultNormal.dispose();
    };
  }, [defaultNormal]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uBaseColor: { value: new THREE.Color(isLight ? '#2D7DA5' : '#0B131B') },
      uTintColor: { value: new THREE.Color(isLight ? '#4FA6C8' : tintColor) },
      uShimmerColor: { value: new THREE.Color(isLight ? '#FFF7DF' : shimmerColor) },
      uHorizonColor: { value: new THREE.Color(isLight ? '#D0E4F0' : '#0A1017') },
      uCanalColor: { value: new THREE.Color(isLight ? '#6EC3DE' : '#1F6185') },
      uIsLight: { value: isLight ? 1 : 0 },
      uNormalMap: { value: defaultNormal as THREE.Texture },
      uHasNormalMap: { value: 0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const targetBase = useMemo(() => new THREE.Color(isLight ? '#2D7DA5' : '#0B131B'), [isLight]);
  const targetTint = useMemo(
    () => new THREE.Color(isLight ? '#53A8C9' : tintColor),
    [isLight, tintColor]
  );
  const targetShimmer = useMemo(
    () => new THREE.Color(isLight ? '#FFF8E2' : shimmerColor),
    [isLight, shimmerColor]
  );
  const targetHorizon = useMemo(() => new THREE.Color(isLight ? '#D4E6F1' : '#0A1017'), [isLight]);
  const targetCanal = useMemo(() => new THREE.Color(isLight ? '#78CAE2' : '#1F6185'), [isLight]);

  useFrame((_, delta) => {
    if (!materialRef.current) return;
    if (!reducedMotion) {
      materialRef.current.uniforms.uTime.value += delta;
    }
    const lerpSpeed = reducedMotion ? 1 : Math.min(1, delta * 3.0);
    materialRef.current.uniforms.uBaseColor.value.lerp(targetBase, lerpSpeed);
    materialRef.current.uniforms.uTintColor.value.lerp(targetTint, lerpSpeed);
    materialRef.current.uniforms.uShimmerColor.value.lerp(targetShimmer, lerpSpeed);
    materialRef.current.uniforms.uHorizonColor.value.lerp(targetHorizon, lerpSpeed);
    materialRef.current.uniforms.uCanalColor.value.lerp(targetCanal, lerpSpeed);
    materialRef.current.uniforms.uIsLight.value = THREE.MathUtils.lerp(
      materialRef.current.uniforms.uIsLight.value,
      isLight ? 1 : 0,
      lerpSpeed
    );
    materialRef.current.uniforms.uNormalMap.value = waterNormalMap ?? defaultNormal;
    materialRef.current.uniforms.uHasNormalMap.value = waterNormalMap ? 1 : 0;
  });

  if (tier === 'realistic' && planarReflections && waterNormalMap) {
    return (
      <RealisticPlanarWater
        isLight={isLight}
        tintColor={tintColor}
        normalMap={waterNormalMap}
        reducedMotion={reducedMotion}
      />
    );
  }

  return (
    <mesh position={[0, -0.05, 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[170, 170, 1, 1]} />
      <shaderMaterial
        ref={materialRef}
        uniforms={uniforms}
        vertexShader={`
          varying vec2 vUv;
          varying vec3 vWorldPos;
          void main() {
            vUv = uv;
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vWorldPos = worldPos.xyz;
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `}
        fragmentShader={`
          uniform float uTime;
          uniform vec3 uBaseColor;
          uniform vec3 uTintColor;
          uniform vec3 uShimmerColor;
          uniform vec3 uHorizonColor;
          uniform vec3 uCanalColor;
          uniform float uIsLight;
          uniform sampler2D uNormalMap;
          uniform float uHasNormalMap;
          varying vec2 vUv;
          varying vec3 vWorldPos;

          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                       mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
          }
          float heightAt(vec2 p, float t) {
            float h = noise(p * 0.55 + vec2(t * 0.12, t * 0.07)) * 0.9;
            h += noise(p * 1.35 - vec2(t * 0.18, -t * 0.10)) * 0.5;
            h += noise(p * 3.2 + vec2(-t * 0.30, t * 0.22)) * 0.22;
            return h;
          }
          float islandEdge(vec2 p) {
            float d = length(p - vec2(-19.0, -15.0)) - 12.6;
            d = min(d, length(p - vec2(1.0, -17.0)) - 12.6);
            d = min(d, length(p - vec2(21.0, -9.0)) - 12.6);
            d = min(d, length(p - vec2(-20.0, 12.0)) - 12.6);
            d = min(d, length(p - vec2(19.0, 15.0)) - 12.6);
            d = min(d, length(p - vec2(-1.0, 14.0)) - 12.6);
            d = min(d, length(p - vec2(-1.0, 31.0)) - 7.4);
            return d;
          }

          void main() {
            vec2 p = vWorldPos.xz;
            float t = uTime;
            float e = 0.09;
            float h0 = heightAt(p, t);
            float hx = heightAt(p + vec2(e, 0.0), t);
            float hz = heightAt(p + vec2(0.0, e), t);
            vec3 N = normalize(vec3(-(hx - h0) / e * 0.30, 1.0, -(hz - h0) / e * 0.30));

            // Dual-direction real normal map scroll when water-normal texture is installed
            if (uHasNormalMap > 0.5) {
              vec3 n1 = texture2D(uNormalMap, p * 0.14 + vec2(t * 0.025, t * 0.017)).xyz * 2.0 - 1.0;
              vec3 n2 = texture2D(uNormalMap, p * 0.21 + vec2(-t * 0.019, t * 0.028)).xyz * 2.0 - 1.0;
              N = normalize(N + vec3((n1.x + n2.x) * 0.22, 0.0, (n1.y + n2.y) * 0.22));
            }

            vec3 V = normalize(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]));
            vec3 L = normalize(vec3(32.0, 42.0, 26.0));

            float edge = islandEdge(p);
            float shallow = smoothstep(7.0, 0.2, max(edge, 0.0));
            vec3 deep = mix(uBaseColor, uCanalColor * 0.35, 0.25);
            vec3 shallowCol = mix(uTintColor, uCanalColor, 0.55);
            vec3 body = mix(deep, shallowCol, shallow * 0.8);

            // Sky reflection with Fresnel
            vec3 R = reflect(-V, N);
            float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
            vec3 skyLow = mix(vec3(0.045, 0.075, 0.105), vec3(0.62, 0.78, 0.9), uIsLight);
            vec3 skyHigh = mix(vec3(0.10, 0.17, 0.25), vec3(0.34, 0.58, 0.82), uIsLight);
            vec3 sky = mix(skyLow, skyHigh, clamp(R.y * 1.4, 0.0, 1.0));
            vec3 col = mix(body, sky, clamp(fres * 1.25, 0.0, 0.85));

            // Sun glint
            vec3 H = normalize(L + V);
            float spec = pow(max(dot(N, H), 0.0), 260.0);
            vec3 sunCol = mix(vec3(1.0, 0.82, 0.55), vec3(1.0, 0.97, 0.88), uIsLight);
            col += sunCol * spec * mix(1.5, 2.1, uIsLight);

            // Soft warm reflections of window light near the shoreline
            float warm = smoothstep(5.5, 0.4, max(edge, 0.0)) * (0.55 + 0.45 * noise(p * 1.7 + t * 0.4));
            col += vec3(1.0, 0.70, 0.40) * warm * 0.07 * (1.0 - uIsLight);
            col += uShimmerColor * smoothstep(0.55, 0.95, h0) * shallow * 0.06;

            // Shoreline foam
            float foamBand = smoothstep(1.1, 0.0, max(edge, 0.0)) * (1.0 - step(0.0, -edge));
            float foamNoise = noise(p * 4.5 + vec2(t * 0.5, -t * 0.35));
            col = mix(col, vec3(0.86, 0.92, 0.95) * mix(0.55, 1.0, uIsLight), foamBand * smoothstep(0.35, 0.8, foamNoise) * 0.55);

            float harborDist = length(p - vec2(0.0, 2.0));
            float outerFade = smoothstep(78.0, 32.0, harborDist);
            col = mix(uHorizonColor, col, outerFade);
            gl_FragColor = vec4(col, 1.0);
          }
        `}
      />
    </mesh>
  );
};
