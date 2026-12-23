import React, { useEffect, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

interface CityHtmlProps {
  position?: [number, number, number];
  center?: boolean;
  style?: React.CSSProperties;
  className?: string;
  zIndexRange?: [number, number];
  distanceFactor?: number;
  occlude?: unknown;
  children?: React.ReactNode;
}

const PROJ_VEC = new THREE.Vector3();

/**
 * React 19 + R3F-safe 3D-to-screen HTML label overlay that creates its portal root
 * inside useEffect and defers root unmount off the commit stack.
 */
export const CityHtml: React.FC<CityHtmlProps> = ({
  position = [0, 0, 0],
  center = true,
  style,
  className,
  zIndexRange = [16777271, 0],
  children,
}) => {
  const { gl, camera, size } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const elRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<Root | null>(null);
  const lastTransformRef = useRef('');

  const content = (
    <div
      className={className}
      style={{
        transform: center ? 'translate3d(-50%, -50%, 0)' : 'none',
        whiteSpace: 'nowrap',
        ...style,
      }}
    >
      {children}
    </div>
  );
  const latestContentRef = useRef(content);
  latestContentRef.current = content;

  useEffect(() => {
    const container = gl.domElement?.parentElement;
    if (!container || typeof document === 'undefined') return;

    const el = document.createElement('div');
    el.style.position = 'absolute';
    el.style.top = '0';
    el.style.left = '0';
    el.style.transformOrigin = '0 0';
    el.style.pointerEvents = style?.pointerEvents ?? 'none';
    el.style.zIndex = String(zIndexRange[0] > 50 ? 25 : zIndexRange[0]);
    elRef.current = el;
    container.appendChild(el);

    const root = createRoot(el);
    rootRef.current = root;
    root.render(latestContentRef.current);

    return () => {
      rootRef.current = null;
      elRef.current = null;
      lastTransformRef.current = '';
      if (el.parentNode) {
        el.parentNode.removeChild(el);
      }
      queueMicrotask(() => {
        root.unmount();
      });
    };
  }, [gl]);

  useEffect(() => {
    if (elRef.current) {
      elRef.current.style.pointerEvents = style?.pointerEvents ?? 'none';
      elRef.current.style.zIndex = String(zIndexRange[0] > 50 ? 25 : zIndexRange[0]);
    }
    rootRef.current?.render(content);
  });

  useFrame(() => {
    const grp = groupRef.current;
    const el = elRef.current;
    if (!grp || !el) return;
    PROJ_VEC.setFromMatrixPosition(grp.matrixWorld).project(camera);
    const behind = PROJ_VEC.z < -1 || PROJ_VEC.z > 1;
    if (behind) {
      if (el.style.display !== 'none') el.style.display = 'none';
      return;
    }
    if (el.style.display === 'none') el.style.display = 'block';
    const sx = Math.round((PROJ_VEC.x * 0.5 + 0.5) * size.width * 10) / 10;
    const sy = Math.round((-PROJ_VEC.y * 0.5 + 0.5) * size.height * 10) / 10;
    const tr = `translate3d(${sx}px, ${sy}px, 0)`;
    if (tr !== lastTransformRef.current) {
      lastTransformRef.current = tr;
      el.style.transform = tr;
    }
  });

  return <group ref={groupRef} position={position} />;
};
