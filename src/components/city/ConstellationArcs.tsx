import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import { buildGlobalConstellationEdges } from '@/lib/similarity';
import type { CityBuilding, MemoryConnectionItem } from '@/lib/api/types';

interface ConstellationArcsProps {
  themeMode?: 'dark' | 'light';
  buildings: CityBuilding[];
  selectedMemoryId: string | null;
  connectedMemories: MemoryConnectionItem[];
  echoBackId: string | null;
  layerEnabled: boolean;
  wholeConstellationEnabled: boolean;
  reducedMotion: boolean;
}

interface ArcSpec {
  id: string;
  points: [number, number, number][];
  curve: THREE.QuadraticBezierCurve3;
  isEcho: boolean;
}

export const ConstellationArcs: React.FC<ConstellationArcsProps> = ({
  themeMode = 'dark',
  buildings,
  selectedMemoryId,
  connectedMemories,
  echoBackId,
  layerEnabled,
  wholeConstellationEnabled,
  reducedMotion,
}) => {
  const isLight = themeMode === 'light';
  const seqRef = useRef(reducedMotion ? 1 : 0);
  const arcsGroupRef = useRef<THREE.Group>(null);
  const beadsRef = useRef<THREE.Group>(null);

  const buildingByMemId = useMemo(() => {
    const map = new Map<string, CityBuilding>();
    for (const b of buildings) map.set(b.memoryId, b);
    return map;
  }, [buildings]);

  // Single LineSegments buffer for global low-opacity network (hard cap 150 lines)
  const globalSegmentsGeometry = useMemo(() => {
    if (!layerEnabled || !wholeConstellationEnabled) return null;
    const edges = buildGlobalConstellationEdges(buildings, 150);
    const positions = new Float32Array(edges.length * 6);
    edges.forEach((e, idx) => {
      positions[idx * 6] = e.a.posX;
      positions[idx * 6 + 1] = 1.65;
      positions[idx * 6 + 2] = e.a.posZ;
      positions[idx * 6 + 3] = e.b.posX;
      positions[idx * 6 + 4] = 1.65;
      positions[idx * 6 + 5] = e.b.posZ;
    });
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geom;
  }, [buildings, layerEnabled, wholeConstellationEnabled]);

  useEffect(() => {
    return () => {
      globalSegmentsGeometry?.dispose();
    };
  }, [globalSegmentsGeometry]);

  // Build curved arcs for connected stories + active echo
  const arcs = useMemo<ArcSpec[]>(() => {
    if (!layerEnabled || !selectedMemoryId) return [];
    const src = buildingByMemId.get(selectedMemoryId);
    if (!src) return [];

    const result: ArcSpec[] = [];
    const seen = new Set<string>();

    if (echoBackId && echoBackId !== selectedMemoryId) {
      const origin = buildingByMemId.get(echoBackId);
      if (origin) {
        const start = new THREE.Vector3(origin.posX, 1.85, origin.posZ);
        const end = new THREE.Vector3(src.posX, 1.85, src.posZ);
        const mid = start.clone().add(end).multiplyScalar(0.5);
        mid.y += Math.min(7.5, start.distanceTo(end) * 0.28 + 1.4);
        const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
        result.push({
          id: `echo-${echoBackId}-${selectedMemoryId}`,
          points: curve.getPoints(28).map((p) => [p.x, p.y, p.z]),
          curve,
          isEcho: true,
        });
        seen.add(echoBackId);
      }
    }

    for (const conn of connectedMemories) {
      if (seen.has(conn.relatedMemoryId)) continue;
      const target = buildingByMemId.get(conn.relatedMemoryId);
      if (!target) continue;
      const start = new THREE.Vector3(src.posX, 1.75, src.posZ);
      const end = new THREE.Vector3(target.posX, 1.75, target.posZ);
      const mid = start.clone().add(end).multiplyScalar(0.5);
      mid.y += Math.min(6.5, start.distanceTo(end) * 0.25 + 1.1);
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      result.push({
        id: `conn-${selectedMemoryId}-${conn.relatedMemoryId}`,
        points: curve.getPoints(24).map((p) => [p.x, p.y, p.z]),
        curve,
        isEcho: false,
      });
    }

    return result;
  }, [layerEnabled, selectedMemoryId, connectedMemories, echoBackId, buildingByMemId]);

  // Sequential ~1.1s fade-in reveal without triggering React re-renders per frame
  useEffect(() => {
    if (arcs.length === 0) return;
    seqRef.current = reducedMotion ? 1 : 0.05;
  }, [selectedMemoryId, arcs.length, reducedMotion]);

  useFrame((state, delta) => {
    if (seqRef.current < 1 && arcs.length > 0 && arcsGroupRef.current) {
      seqRef.current = reducedMotion ? 1 : Math.min(1, seqRef.current + delta / 1.1);
      let idx = 0;
      arcsGroupRef.current.traverse((obj) => {
        const mesh = obj as THREE.Mesh & { material?: THREE.Material & { opacity?: number } };
        if (mesh.material && typeof mesh.material.opacity === 'number') {
          const arc = arcs[idx];
          const baseOp = arc?.isEcho ? 0.92 : 0.78;
          const threshold = (idx / Math.max(1, arcs.length)) * 0.65;
          const localProgress = Math.max(0, Math.min(1, (seqRef.current - threshold) / 0.35));
          mesh.material.opacity = baseOp * localProgress;
          idx += 1;
        }
      });
    }

    if (!beadsRef.current || reducedMotion) return;
    const t = state.clock.elapsedTime;
    beadsRef.current.children.forEach((child, idx) => {
      const arc = arcs[idx];
      if (!arc) return;
      const u = (t * (arc.isEcho ? 0.35 : 0.24) + idx * 0.17) % 1;
      child.position.copy(arc.curve.getPoint(u));
    });
  });

  if (!layerEnabled) return null;

  return (
    <group>
      {globalSegmentsGeometry && (
        <lineSegments geometry={globalSegmentsGeometry}>
          <lineBasicMaterial
            color={isLight ? '#5B4689' : '#A99CC7'}
            transparent
            opacity={isLight ? 0.32 : 0.22}
          />
        </lineSegments>
      )}

      <group ref={arcsGroupRef}>
        {arcs.map((arc) => (
          <Line
            key={arc.id}
            points={arc.points}
            color={
              arc.isEcho
                ? isLight
                  ? '#18232E'
                  : '#F1E7D0'
                : isLight
                  ? '#8C5E12'
                  : '#D6B574'
            }
            lineWidth={arc.isEcho ? 2.1 : 1.5}
            transparent
            opacity={reducedMotion ? (arc.isEcho ? 0.92 : 0.78) : 0.04}
          />
        ))}
      </group>

      <group ref={beadsRef}>
        {arcs.map((arc) => (
          <mesh key={`bead-${arc.id}`} position={arc.points[0]}>
            <sphereGeometry args={[arc.isEcho ? 0.14 : 0.1, 8, 8]} />
            <meshBasicMaterial
              color={
                arc.isEcho
                  ? isLight
                    ? '#18232E'
                    : '#FFF2CE'
                  : isLight
                    ? '#8C5E12'
                    : '#D6B574'
              }
            />
          </mesh>
        ))}
      </group>
    </group>
  );
};
