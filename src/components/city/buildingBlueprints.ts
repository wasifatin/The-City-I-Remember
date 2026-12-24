import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BuildingType } from '@/lib/api/types';

export interface BuildingBlueprint {
  walls: THREE.BufferGeometry;
  roof: THREE.BufferGeometry;
  windows: THREE.BufferGeometry;
  accent?: THREE.BufferGeometry;
  wallColor: string;
  roofColor: string;
  accentColor?: string;
  useClapboard?: boolean;
  useAwningStripe?: boolean;
}

export type BuildingVariantKey =
  | BuildingType
  | 'house_coastal'
  | 'house_amber'
  | 'station_express'
  | 'station_grand';

function part(
  geom: THREE.BufferGeometry,
  pos: [number, number, number],
  scale: [number, number, number] = [1, 1, 1],
  rot: [number, number, number] = [0, 0, 0]
): THREE.BufferGeometry {
  const g = geom.index ? geom.toNonIndexed() : geom.clone();
  const mat = new THREE.Matrix4();
  const quat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(rot[0], rot[1], rot[2])
  );
  mat.compose(
    new THREE.Vector3(pos[0], pos[1], pos[2]),
    quat,
    new THREE.Vector3(scale[0], scale[1], scale[2])
  );
  g.applyMatrix4(mat);
  geom.dispose();
  if (!g.getAttribute('uv')) {
    const count = g.getAttribute('position').count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  return g;
}

function mergeNormalized(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  if (!merged) {
    return new THREE.BoxGeometry(0.5, 0.5, 0.5);
  }
  return merged;
}

function smoothBox(
  w: number,
  h: number,
  d: number,
  bevel = 0.025,
  bevelSegments = 2
): THREE.BufferGeometry {
  // At city scale the bevel on a thin trim or window frame is subpixel.
  // A box uses 12 triangles instead of hundreds of extruded curve faces.
  if (Math.min(w, h, d) <= 0.18 || bevel <= 0.012) return new THREE.BoxGeometry(w, h, d);
  const b = Math.min(bevel, w * 0.16, h * 0.16, d * 0.16);
  const iw = Math.max(0.01, w - b * 2);
  const id = Math.max(0.01, d - b * 2);
  const ih = Math.max(0.01, h - b * 2);
  const r = Math.min(b * 1.1, iw * 0.25, id * 0.25);

  const shape = new THREE.Shape();
  const hw = iw / 2;
  const hd = id / 2;
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: ih,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: Math.min(1, bevelSegments),
    curveSegments: 2,
  });
  geom.center();
  geom.rotateX(-Math.PI / 2);
  return geom;
}

function gableWall(w: number, h: number, d: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -0.02);
  shape.lineTo(w / 2, -0.02);
  shape.lineTo(0, h - 0.02);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: false,
  });
  geom.translate(0, 0, -d / 2);
  return geom;
}

function gableBargeboard(
  spanWidth: number,
  ridgeHeight: number,
  zFront: number,
  thickness = 0.045
): THREE.BufferGeometry[] {
  const hw = spanWidth / 2;
  const slopeLen = Math.hypot(hw, ridgeHeight);
  const angle = Math.atan2(ridgeHeight, hw);
  const dx = hw / 2;
  const dy = ridgeHeight / 2;
  return [
    part(
      smoothBox(slopeLen + 0.05, thickness, thickness, 0.01),
      [-dx, dy, zFront],
      [1, 1, 1],
      [0, 0, angle]
    ),
    part(
      smoothBox(slopeLen + 0.05, thickness, thickness, 0.01),
      [dx, dy, zFront],
      [1, 1, 1],
      [0, 0, -angle]
    ),
  ];
}

function pitchedGableRoof(
  spanWidth: number,
  ridgeHeight: number,
  length: number,
  thickness = 0.065
): THREE.BufferGeometry {
  const hw = spanWidth / 2;
  const slopeLen = Math.hypot(hw, ridgeHeight);
  const angle = Math.atan2(ridgeHeight, hw);
  const dx = hw / 2;
  const dy = ridgeHeight / 2;

  const leftSlope = part(
    smoothBox(slopeLen + 0.06, thickness, length, 0.02, 2),
    [-dx, dy, 0],
    [1, 1, 1],
    [0, 0, angle]
  );
  const rightSlope = part(
    smoothBox(slopeLen + 0.06, thickness, length, 0.02, 2),
    [dx, dy, 0],
    [1, 1, 1],
    [0, 0, -angle]
  );
  const ridgeCap = part(
    new THREE.CylinderGeometry(thickness * 0.55, thickness * 0.55, length, 10),
    [0, ridgeHeight + thickness * 0.25, 0],
    [1, 1, 1],
    [Math.PI / 2, 0, 0]
  );
  return mergeNormalized([leftSlope, rightSlope, ridgeCap]);
}

function archMolding(outerR: number, innerR: number, depth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, 0, Math.PI, false);
  if (innerR > 0.01) {
    shape.absarc(0, 0, innerR, Math.PI, 0, true);
  } else {
    shape.lineTo(-outerR, 0);
  }
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
    curveSegments: 14,
  });
  g.translate(0, 0, -depth / 2);
  return g;
}

function barrelAwning(width: number, radius: number, segments = 16): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(
    radius,
    radius,
    width,
    segments,
    1,
    false,
    0,
    Math.PI * 0.52
  );
  g.rotateZ(Math.PI / 2);
  return g;
}

function turnedColumn(
  x: number,
  yBottom: number,
  z: number,
  height: number,
  r = 0.042
): THREE.BufferGeometry[] {
  return [
    part(smoothBox(r * 3.0, height * 0.14, r * 3.0, 0.01), [x, yBottom + height * 0.07, z]),
    part(
      new THREE.CylinderGeometry(r * 0.84, r, height * 0.76, 14),
      [x, yBottom + height * 0.5, z]
    ),
    part(
      new THREE.CylinderGeometry(r * 1.4, r * 0.9, height * 0.08, 14),
      [x, yBottom + height * 0.89, z]
    ),
    part(smoothBox(r * 3.0, height * 0.08, r * 3.0, 0.01), [x, yBottom + height * 0.96, z]),
  ];
}

function steppedStaircase(
  x: number,
  yBottom: number,
  zFront: number,
  width: number,
  steps = 4,
  stepHeight = 0.055,
  stepDepth = 0.11
): THREE.BufferGeometry[] {
  const arr: THREE.BufferGeometry[] = [];
  for (let i = 0; i < steps; i += 1) {
    const h = (steps - i) * stepHeight;
    arr.push(
      part(
        smoothBox(width, h, stepDepth + 0.02, 0.01),
        [x, yBottom + h / 2, zFront + i * stepDepth]
      )
    );
  }
  return arr;
}

function spindleRailing(
  xStart: number,
  xEnd: number,
  yBottom: number,
  z: number,
  height = 0.25,
  spindles = 6
): THREE.BufferGeometry[] {
  const w = Math.abs(xEnd - xStart);
  const cx = (xStart + xEnd) / 2;
  const parts: THREE.BufferGeometry[] = [
    part(smoothBox(w, 0.036, 0.048, 0.008), [cx, yBottom + height, z]),
    part(smoothBox(w, 0.03, 0.04, 0.008), [cx, yBottom + 0.02, z]),
  ];
  for (let i = 0; i < spindles; i += 1) {
    const t = spindles === 1 ? 0.5 : i / (spindles - 1);
    const sx = xStart + (xEnd - xStart) * (0.1 + t * 0.8);
    parts.push(
      part(new THREE.CylinderGeometry(0.014, 0.016, height, 8), [sx, yBottom + height / 2, z])
    );
  }
  return parts;
}

function buildCoastalWhiteHouse(): BuildingBlueprint {
  // Smooth two-story white clapboard coastal home with twin pitched gables, stepped porch & turned spindles
  const wallParts: THREE.BufferGeometry[] = [
    // Chamfered limestone plinth & stone garden walkway pad
    part(smoothBox(2.04, 0.18, 1.88, 0.03), [0, 0.09, -0.02]),
    part(smoothBox(0.68, 0.05, 0.62, 0.012), [-0.46, 0.025, 1.05]),
    // Stepped front stairs leading onto veranda
    ...steppedStaircase(-0.46, 0.02, 0.72, 0.54, 4, 0.05, 0.095),
    // Lower veranda deck
    part(smoothBox(1.86, 0.08, 0.62, 0.02), [0, 0.21, 0.62]),
    // Main two-story white clapboard core + projecting front gable wing
    part(smoothBox(1.58, 1.08, 1.12, 0.025), [0, 0.72, -0.14]),
    part(smoothBox(0.8, 0.92, 0.48, 0.022), [0.3, 1.1, 0.44]),
    // Pitched triangular gable infill walls (main ridge left-to-right & projecting wing front-to-back)
    part(gableWall(1.52, 0.56, 1.06), [-0.04, 1.24, -0.14]),
    part(gableWall(0.74, 0.44, 0.46), [0.3, 1.54, 0.44]),
    // Crisp white bargeboard fascia trims framing the front gables
    ...gableBargeboard(1.76, 0.62, 0.49, 0.045).map((g) => part(g, [-0.04, 1.21, 0])),
    ...gableBargeboard(0.94, 0.48, 0.77, 0.045).map((g) => part(g, [0.3, 1.51, 0])),
    // Side chimney stack with cap
    part(smoothBox(0.2, 0.65, 0.22, 0.02), [-0.54, 1.66, -0.24]),
    part(smoothBox(0.26, 0.06, 0.28, 0.015), [-0.54, 1.99, -0.24]),
    // Four turned porch columns + porch frieze beam
    ...turnedColumn(-0.78, 0.24, 0.84, 0.68, 0.042),
    ...turnedColumn(-0.18, 0.24, 0.84, 0.68, 0.042),
    ...turnedColumn(0.26, 0.24, 0.84, 0.68, 0.042),
    ...turnedColumn(0.78, 0.24, 0.84, 0.68, 0.042),
    part(smoothBox(1.74, 0.08, 0.1, 0.015), [0, 0.94, 0.84]),
    // Turned spindle veranda balustrades (right of steps & side return)
    ...spindleRailing(-0.14, 0.74, 0.25, 0.84, 0.26, 8),
    ...spindleRailing(-0.78, -0.68, 0.25, 0.84, 0.26, 2),
    // Window trims & circular porthole ring frames
    part(new THREE.TorusGeometry(0.11, 0.022, 10, 18), [-0.54, 1.08, 0.43]),
    part(new THREE.TorusGeometry(0.11, 0.022, 10, 18), [-0.22, 1.08, 0.43]),
    part(new THREE.TorusGeometry(0.11, 0.022, 10, 18), [-0.04, 1.52, 0.42]),
    part(smoothBox(0.5, 0.05, 0.08, 0.012), [0.3, 0.94, 0.69]),
    part(smoothBox(0.5, 0.05, 0.08, 0.012), [0.32, 0.34, 0.45]),
  ];

  const roofParts: THREE.BufferGeometry[] = [
    // Crisp pitched main gable roof
    part(pitchedGableRoof(1.76, 0.62, 1.28, 0.07), [-0.04, 1.24, -0.14]),
    // Crisp projecting front wing gable roof
    part(pitchedGableRoof(0.94, 0.48, 0.64, 0.06), [0.3, 1.54, 0.46]),
    // Gentle sloped veranda porch roof with overhanging fascia
    part(
      smoothBox(1.88, 0.08, 0.66, 0.02),
      [0, 1.02, 0.62],
      [1, 1, 1],
      [0.24, 0, 0]
    ),
  ];

  const accentParts: THREE.BufferGeometry[] = [
    // Paneled charcoal front door + rounded evergreen hedge row & garden bushes
    part(smoothBox(0.28, 0.56, 0.06, 0.015), [-0.46, 0.52, 0.43]),
    part(new THREE.SphereGeometry(0.19, 14, 10), [0.02, 0.22, 1.0]),
    part(new THREE.SphereGeometry(0.17, 14, 10), [0.32, 0.21, 1.02]),
    part(new THREE.SphereGeometry(0.18, 14, 10), [0.62, 0.21, 1.0]),
    part(new THREE.SphereGeometry(0.16, 14, 10), [0.88, 0.2, 0.94]),
    part(new THREE.SphereGeometry(0.2, 14, 10), [-0.86, 0.24, 0.9]),
  ];

  const windowParts: THREE.BufferGeometry[] = [
    part(smoothBox(0.38, 0.4, 0.05, 0.01), [0.3, 1.18, 0.68]),
    part(archMolding(0.13, 0, 0.05), [0.3, 1.66, 0.68]),
    part(new THREE.CylinderGeometry(0.095, 0.095, 0.05, 16), [-0.04, 1.52, 0.42], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 16), [-0.54, 1.08, 0.43], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 16), [-0.22, 1.08, 0.43], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(smoothBox(0.4, 0.42, 0.05, 0.01), [0.34, 0.56, 0.44]),
    part(smoothBox(0.05, 0.36, 0.34, 0.01), [0.8, 0.72, -0.14]),
    part(smoothBox(0.05, 0.36, 0.34, 0.01), [-0.8, 0.72, -0.14]),
    part(new THREE.SphereGeometry(0.065, 12, 10), [-0.3, 0.74, 0.5]),
  ];

  return {
    wallColor: '#F3F0EA',
    roofColor: '#5C6A7B',
    accentColor: '#486F40',
    useClapboard: true,
    walls: mergeNormalized(wallParts),
    roof: mergeNormalized(roofParts),
    accent: mergeNormalized(accentParts),
    windows: mergeNormalized(windowParts),
  };
}

function buildAmberShutterHouse(): BuildingBlueprint {
  // Smooth honey-amber craftsman home with arched veranda brackets, black shutters, octagonal gable & stairs
  const wallParts: THREE.BufferGeometry[] = [
    part(smoothBox(1.98, 0.18, 1.78, 0.03), [0, 0.09, 0]),
    ...steppedStaircase(0, 0.02, 0.72, 0.54, 4, 0.05, 0.09),
    part(smoothBox(1.84, 0.08, 0.56, 0.02), [0, 0.21, 0.62]),
    // Two-story honey-amber clapboard volume + pitched gable infill + front center dormer
    part(smoothBox(1.66, 1.12, 1.12, 0.025), [0, 0.75, -0.12]),
    part(gableWall(1.6, 0.58, 1.06), [0, 1.3, -0.12]),
    part(smoothBox(0.68, 0.38, 0.48, 0.02), [0, 1.46, 0.3]),
    part(gableWall(0.62, 0.36, 0.46), [0, 1.64, 0.3]),
    ...gableBargeboard(1.84, 0.62, 0.51, 0.045).map((g) => part(g, [0, 1.27, 0])),
    ...gableBargeboard(0.8, 0.4, 0.62, 0.04).map((g) => part(g, [0, 1.61, 0])),
    // Side chimney stack
    part(smoothBox(0.2, 0.58, 0.2, 0.02), [0.62, 1.66, -0.26]),
    // Four crisp turned white columns + delicate arched porch trim spandrels
    ...turnedColumn(-0.8, 0.24, 0.84, 0.68, 0.042),
    ...turnedColumn(-0.28, 0.24, 0.84, 0.68, 0.042),
    ...turnedColumn(0.28, 0.24, 0.84, 0.68, 0.042),
    ...turnedColumn(0.8, 0.24, 0.84, 0.68, 0.042),
    part(smoothBox(1.72, 0.075, 0.09, 0.015), [0, 0.94, 0.84]),
    part(archMolding(0.26, 0.21, 0.045), [-0.54, 0.7, 0.84]),
    part(archMolding(0.26, 0.21, 0.045), [0, 0.7, 0.84]),
    part(archMolding(0.26, 0.21, 0.045), [0.54, 0.7, 0.84]),
    // Turned balusters on left & right of center steps
    ...spindleRailing(-0.78, -0.32, 0.25, 0.84, 0.25, 5),
    ...spindleRailing(0.32, 0.78, 0.25, 0.84, 0.25, 5),
    // White entry door frame & octagonal gable trim ring
    part(smoothBox(0.3, 0.56, 0.06, 0.012), [0, 0.52, 0.45]),
    part(new THREE.TorusGeometry(0.11, 0.022, 10, 8), [0, 1.72, 0.55]),
  ];

  const roofParts: THREE.BufferGeometry[] = [
    part(pitchedGableRoof(1.84, 0.62, 1.28, 0.07), [0, 1.3, -0.12]),
    part(pitchedGableRoof(0.8, 0.4, 0.62, 0.055), [0, 1.64, 0.32]),
    part(
      smoothBox(1.88, 0.08, 0.64, 0.02),
      [0, 1.0, 0.62],
      [1, 1, 1],
      [0.24, 0, 0]
    ),
  ];

  const accentParts: THREE.BufferGeometry[] = [
    // Classic charcoal paneled shutters flanking every front sash window
    part(smoothBox(0.08, 0.34, 0.04, 0.01), [-0.68, 1.06, 0.45]),
    part(smoothBox(0.08, 0.34, 0.04, 0.01), [-0.36, 1.06, 0.45]),
    part(smoothBox(0.08, 0.34, 0.04, 0.01), [-0.16, 1.06, 0.45]),
    part(smoothBox(0.08, 0.34, 0.04, 0.01), [0.16, 1.06, 0.45]),
    part(smoothBox(0.08, 0.34, 0.04, 0.01), [0.36, 1.06, 0.45]),
    part(smoothBox(0.08, 0.34, 0.04, 0.01), [0.68, 1.06, 0.45]),
    part(smoothBox(0.08, 0.38, 0.04, 0.01), [-0.68, 0.54, 0.45]),
    part(smoothBox(0.08, 0.38, 0.04, 0.01), [-0.32, 0.54, 0.45]),
    part(smoothBox(0.08, 0.38, 0.04, 0.01), [0.32, 0.54, 0.45]),
    part(smoothBox(0.08, 0.38, 0.04, 0.01), [0.68, 0.54, 0.45]),
    // Small rounded shrubs beside brick stairs
    part(new THREE.SphereGeometry(0.16, 12, 10), [-0.62, 0.2, 0.94]),
    part(new THREE.SphereGeometry(0.16, 12, 10), [0.62, 0.2, 0.94]),
  ];

  const windowParts: THREE.BufferGeometry[] = [
    part(smoothBox(0.24, 0.34, 0.05, 0.01), [-0.52, 1.06, 0.46]),
    part(smoothBox(0.24, 0.34, 0.05, 0.01), [0, 1.06, 0.46]),
    part(smoothBox(0.24, 0.34, 0.05, 0.01), [0.52, 1.06, 0.46]),
    part(new THREE.CylinderGeometry(0.095, 0.095, 0.05, 8), [0, 1.72, 0.55], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(smoothBox(0.28, 0.38, 0.05, 0.01), [-0.5, 0.54, 0.46]),
    part(smoothBox(0.28, 0.38, 0.05, 0.01), [0.5, 0.54, 0.46]),
    part(smoothBox(0.05, 0.36, 0.34, 0.01), [0.84, 0.72, -0.12]),
    part(smoothBox(0.05, 0.36, 0.34, 0.01), [-0.84, 0.72, -0.12]),
    part(new THREE.SphereGeometry(0.065, 10, 10), [-0.21, 0.66, 0.48]),
  ];

  return {
    wallColor: '#DC9A4F',
    roofColor: '#66717F',
    accentColor: '#232B34',
    useClapboard: true,
    walls: mergeNormalized(wallParts),
    roof: mergeNormalized(roofParts),
    accent: mergeNormalized(accentParts),
    windows: mergeNormalized(windowParts),
  };
}

function buildCornerShopStore(): BuildingBlueprint {
  // Smooth rounded-corner sunny neighbourhood corner store with curved striped barrel awnings & rooftop fan unit
  const wallParts: THREE.BufferGeometry[] = [
    // Chamfered sandstone corner curb apron
    part(smoothBox(2.16, 0.14, 2.0, 0.035), [0, 0.07, 0]),
    // Softly beveled main golden plaster shop cube
    part(smoothBox(1.48, 1.2, 1.4, 0.055, 3), [-0.04, 0.74, -0.08]),
    // Stepped molded cream cornice & parapet roof
    part(smoothBox(1.66, 0.12, 1.58, 0.035), [-0.04, 1.38, -0.08]),
    part(smoothBox(1.52, 0.12, 1.42, 0.03), [-0.04, 1.49, -0.08]),
    // Smooth rooftop HVAC shroud with twin recessed round fan vents
    part(smoothBox(0.56, 0.17, 0.38, 0.03), [-0.26, 1.63, -0.2]),
    part(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 14), [-0.38, 1.72, -0.2]),
    part(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 14), [-0.14, 1.72, -0.2]),
    // Window frames & mullions + corner ornamental lamp standard
    part(smoothBox(0.7, 0.05, 0.06, 0.01), [0.28, 0.26, 0.63]),
    part(smoothBox(0.04, 0.58, 0.06, 0.01), [0.28, 0.56, 0.63]),
    part(new THREE.CylinderGeometry(0.035, 0.055, 0.96, 12), [0.92, 0.58, 0.44]),
    part(new THREE.CylinderGeometry(0.09, 0.11, 0.08, 12), [0.92, 0.18, 0.44]),
  ];

  const roofParts: THREE.BufferGeometry[] = [
    // Smooth quarter-barrel curved pink-white striped awnings projecting clearly in front of showcase
    part(barrelAwning(0.62, 0.4, 20), [-0.36, 0.86, 0.64]),
    part(barrelAwning(0.62, 0.4, 20), [0.32, 0.86, 0.64]),
  ];

  const accentParts: THREE.BufferGeometry[] = [
    // Curved lush boxwood hedge planters flanking the sidewalk
    part(smoothBox(0.32, 0.3, 1.34, 0.08, 3), [-0.88, 0.28, -0.04]),
    part(smoothBox(1.3, 0.3, 0.32, 0.08, 3), [0.02, 0.28, 0.82]),
    part(new THREE.SphereGeometry(0.13, 12, 10), [-0.88, 0.42, 0.52]),
    part(new THREE.SphereGeometry(0.13, 12, 10), [0.58, 0.42, 0.82]),
  ];

  const windowParts: THREE.BufferGeometry[] = [
    part(smoothBox(0.36, 0.62, 0.05, 0.012), [-0.4, 0.52, 0.63]),
    part(smoothBox(0.64, 0.56, 0.05, 0.012), [0.28, 0.56, 0.63]),
    part(smoothBox(0.05, 0.38, 0.38, 0.012), [-0.78, 0.84, 0.06]),
    part(smoothBox(0.05, 0.38, 0.38, 0.012), [0.7, 0.84, -0.14]),
    part(new THREE.SphereGeometry(0.105, 14, 12), [0.92, 1.1, 0.44]),
  ];

  return {
    wallColor: '#F3C760',
    roofColor: '#FFFFFF',
    accentColor: '#69B642',
    useAwningStripe: true,
    walls: mergeNormalized(wallParts),
    roof: mergeNormalized(roofParts),
    accent: mergeNormalized(accentParts),
    windows: mergeNormalized(windowParts),
  };
}

function buildExpressTerminalStation(): BuildingBlueprint {
  // Warm ochre neoclassical railway terminal with pitched terracotta roof, curved glass atrium & arched Tuscan portico
  const wallParts: THREE.BufferGeometry[] = [
    part(smoothBox(2.38, 0.16, 1.84, 0.03), [0, 0.08, 0]),
    // Main terminal hall + wing block + cornice moldings
    part(smoothBox(2.04, 1.04, 1.08, 0.035), [0, 0.68, -0.18]),
    part(smoothBox(2.12, 0.08, 1.14, 0.02), [0, 1.21, -0.18]),
    part(smoothBox(0.86, 1.24, 0.74, 0.035), [0.34, 0.78, -0.34]),
    part(gableWall(2.0, 0.48, 1.06), [0, 1.22, -0.18]),
    part(gableWall(0.84, 0.38, 0.72), [0.34, 1.4, -0.34]),
    // Arched Tuscan entry portico with 4 smooth rounded pillars
    part(smoothBox(0.92, 0.08, 0.5, 0.02), [-0.04, 0.19, 0.54]),
    ...turnedColumn(-0.4, 0.22, 0.72, 0.56, 0.045),
    ...turnedColumn(-0.14, 0.22, 0.72, 0.56, 0.045),
    ...turnedColumn(0.14, 0.22, 0.72, 0.56, 0.045),
    ...turnedColumn(0.4, 0.22, 0.72, 0.56, 0.045),
    part(smoothBox(0.96, 0.12, 0.52, 0.02), [-0.04, 0.82, 0.54]),
    // Portico arched tympanum
    part(archMolding(0.24, 0.18, 0.06), [-0.04, 0.72, 0.76]),
    // Curved window hood arches along front concourse
    part(archMolding(0.15, 0.1, 0.06), [-0.72, 0.88, 0.37]),
    part(archMolding(0.15, 0.1, 0.06), [-0.44, 0.88, 0.37]),
    part(archMolding(0.15, 0.1, 0.06), [0.46, 0.88, 0.37]),
    part(archMolding(0.15, 0.1, 0.06), [0.76, 0.88, 0.37]),
  ];

  const roofParts: THREE.BufferGeometry[] = [
    part(pitchedGableRoof(1.22, 0.52, 2.14, 0.065), [0, 1.22, -0.18], [1, 1, 1], [0, Math.PI / 2, 0]),
    part(pitchedGableRoof(0.96, 0.42, 0.86, 0.06), [0.34, 1.4, -0.34]),
    part(pitchedGableRoof(1.04, 0.24, 0.58, 0.05), [-0.04, 0.88, 0.54]),
  ];

  const accentParts: THREE.BufferGeometry[] = [
    // Rounded barrel-vaulted atrium skylight frame + landscaped platform hedges & cypress trees
    part(
      new THREE.CylinderGeometry(0.28, 0.28, 1.38, 16, 1, false, 0, Math.PI),
      [-0.08, 1.54, -0.18],
      [1, 1, 1],
      [0, 0, Math.PI / 2]
    ),
    part(smoothBox(0.24, 0.16, 1.64, 0.05), [-1.06, 0.22, 0]),
    part(new THREE.SphereGeometry(0.17, 12, 10), [-0.66, 0.28, 0.58]),
    part(new THREE.SphereGeometry(0.17, 12, 10), [0.66, 0.28, 0.58]),
  ];

  const windowParts: THREE.BufferGeometry[] = [
    part(smoothBox(0.24, 0.42, 0.05, 0.01), [-0.72, 0.68, 0.37]),
    part(smoothBox(0.24, 0.42, 0.05, 0.01), [-0.44, 0.68, 0.37]),
    part(archMolding(0.11, 0, 0.05), [-0.72, 0.88, 0.37]),
    part(archMolding(0.11, 0, 0.05), [-0.44, 0.88, 0.37]),
    part(smoothBox(0.32, 0.44, 0.05, 0.01), [-0.04, 0.46, 0.37]),
    part(smoothBox(0.24, 0.42, 0.05, 0.01), [0.46, 0.68, 0.37]),
    part(smoothBox(0.24, 0.42, 0.05, 0.01), [0.76, 0.68, 0.37]),
    part(archMolding(0.11, 0, 0.05), [0.46, 0.88, 0.37]),
    part(archMolding(0.11, 0, 0.05), [0.76, 0.88, 0.37]),
    // Glowing arched skylight glass
    part(
      new THREE.CylinderGeometry(0.24, 0.24, 1.24, 14, 1, false, 0, Math.PI),
      [-0.08, 1.56, -0.18],
      [1, 1, 1],
      [0, 0, Math.PI / 2]
    ),
    part(new THREE.SphereGeometry(0.095, 12, 10), [-0.92, 0.84, 0.74]),
  ];

  return {
    wallColor: '#E8CC99',
    roofColor: '#D6693A',
    accentColor: '#5693BA',
    walls: mergeNormalized(wallParts),
    roof: mergeNormalized(roofParts),
    accent: mergeNormalized(accentParts),
    windows: mergeNormalized(windowParts),
  };
}

function buildGrandBrickStation(): BuildingBlueprint {
  // Smooth Belle-Epoque twin-tower brick terminal with ogee curved domes, vaulted station clock hall & teal arched island canopy
  const mansardDomeProfile = [
    new THREE.Vector2(0.01, 0.56),
    new THREE.Vector2(0.14, 0.48),
    new THREE.Vector2(0.26, 0.32),
    new THREE.Vector2(0.36, 0.14),
    new THREE.Vector2(0.42, 0),
  ];

  const wallParts: THREE.BufferGeometry[] = [
    part(smoothBox(2.4, 0.16, 1.9, 0.03), [0, 0.08, 0]),
    // Stepped sandstone entry podium
    ...steppedStaircase(0, 0.06, 0.05, 0.92, 3, 0.045, 0.09),
    // Twin rounded corner brick towers + central arched concourse
    part(smoothBox(0.64, 1.38, 0.72, 0.04), [-0.74, 0.85, -0.38]),
    part(smoothBox(0.64, 1.38, 0.72, 0.04), [0.74, 0.85, -0.38]),
    part(smoothBox(1.18, 1.06, 0.66, 0.03), [0, 0.69, -0.38]),
    // Molded tower belt courses & central pediment ring
    part(smoothBox(0.7, 0.07, 0.78, 0.02), [-0.74, 1.54, -0.38]),
    part(smoothBox(0.7, 0.07, 0.78, 0.02), [0.74, 1.54, -0.38]),
    part(archMolding(0.46, 0.36, 0.1), [0, 1.16, -0.05]),
    part(new THREE.TorusGeometry(0.14, 0.025, 10, 20), [0, 1.36, -0.02]),
    // Island passenger shelter turned cast-iron columns
    ...turnedColumn(-0.74, 0.16, 0.58, 0.74, 0.042),
    ...turnedColumn(0, 0.16, 0.58, 0.74, 0.042),
    ...turnedColumn(0.74, 0.16, 0.58, 0.74, 0.042),
  ];

  const roofParts: THREE.BufferGeometry[] = [
    // Smooth ogee/mansard station tower domes + finial spheres
    part(new THREE.LatheGeometry(mansardDomeProfile, 16), [-0.74, 1.56, -0.38]),
    part(new THREE.LatheGeometry(mansardDomeProfile, 16), [0.74, 1.56, -0.38]),
    part(new THREE.SphereGeometry(0.07, 12, 10), [-0.74, 2.14, -0.38]),
    part(new THREE.SphereGeometry(0.07, 12, 10), [0.74, 2.14, -0.38]),
    part(
      new THREE.CylinderGeometry(0.36, 0.36, 1.16, 16, 1, false, 0, Math.PI),
      [0, 1.22, -0.38],
      [1, 1, 1],
      [0, 0, Math.PI / 2]
    ),
  ];

  const accentParts: THREE.BufferGeometry[] = [
    // Smooth curved barrel-vault teal passenger island canopy with arched ribs
    part(
      new THREE.CylinderGeometry(0.36, 0.36, 1.84, 18, 1, false, 0, Math.PI),
      [0, 0.9, 0.58],
      [1, 1, 1],
      [0, 0, Math.PI / 2]
    ),
  ];

  const windowParts: THREE.BufferGeometry[] = [
    part(archMolding(0.36, 0, 0.06), [0, 0.58, -0.04]),
    part(smoothBox(0.84, 0.36, 0.05, 0.01), [0, 0.62, -0.04]),
    part(new THREE.CylinderGeometry(0.115, 0.115, 0.05, 20), [0, 1.36, -0.02], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(smoothBox(0.28, 0.34, 0.05, 0.01), [-0.74, 1.08, -0.01]),
    part(smoothBox(0.28, 0.34, 0.05, 0.01), [0.74, 1.08, -0.01]),
    part(smoothBox(0.28, 0.34, 0.05, 0.01), [-0.74, 0.54, -0.01]),
    part(smoothBox(0.28, 0.34, 0.05, 0.01), [0.74, 0.54, -0.01]),
    part(new THREE.SphereGeometry(0.1, 12, 10), [-0.62, 0.84, 0.58]),
    part(new THREE.SphereGeometry(0.1, 12, 10), [0.62, 0.84, 0.58]),
  ];

  return {
    wallColor: '#C9755A',
    roofColor: '#985E4C',
    accentColor: '#569799',
    walls: mergeNormalized(wallParts),
    roof: mergeNormalized(roofParts),
    accent: mergeNormalized(accentParts),
    windows: mergeNormalized(windowParts),
  };
}

function buildGardenArbor(): BuildingBlueprint {
  return {
    wallColor: '#DCD0BC',
    roofColor: '#E597B0',
    accentColor: '#4E8058',
    walls: mergeNormalized([
      part(smoothBox(1.94, 0.16, 1.76, 0.03), [0, 0.08, 0]),
      part(smoothBox(1.8, 0.24, 0.14, 0.025), [0, 0.28, -0.76]),
      part(smoothBox(0.14, 0.24, 1.56, 0.025), [-0.84, 0.28, 0]),
      part(smoothBox(0.14, 0.24, 1.56, 0.025), [0.84, 0.28, 0]),
      ...turnedColumn(-0.62, 0.16, -0.52, 1.04, 0.046),
      ...turnedColumn(0.62, 0.16, -0.52, 1.04, 0.046),
      ...turnedColumn(-0.62, 0.16, 0.42, 1.04, 0.046),
      ...turnedColumn(0.62, 0.16, 0.42, 1.04, 0.046),
      part(smoothBox(1.52, 0.09, 1.18, 0.02), [0, 1.24, -0.05]),
      part(new THREE.CylinderGeometry(0.42, 0.48, 0.22, 20), [0, 0.26, 0.05]),
    ]),
    roof: mergeNormalized([
      part(new THREE.SphereGeometry(0.44, 22, 16), [-0.52, 1.18, -0.18]),
      part(new THREE.SphereGeometry(0.42, 22, 16), [0.54, 1.2, 0.1]),
      part(new THREE.SphereGeometry(0.38, 22, 16), [0.05, 1.38, -0.35]),
      part(new THREE.SphereGeometry(0.32, 20, 14), [-0.2, 1.34, 0.22]),
    ]),
    accent: mergeNormalized([
      part(new THREE.SphereGeometry(0.19, 12, 10), [-0.72, 0.34, 0.6]),
      part(new THREE.SphereGeometry(0.19, 12, 10), [0.72, 0.34, 0.6]),
    ]),
    windows: mergeNormalized([
      part(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 20), [0, 0.35, 0.05]),
      part(new THREE.SphereGeometry(0.13, 12, 10), [0, 0.62, 0.05]),
      part(new THREE.SphereGeometry(0.1, 10, 10), [-0.54, 0.48, 0.66]),
      part(new THREE.SphereGeometry(0.1, 10, 10), [0.54, 0.48, 0.66]),
    ]),
  };
}

function buildLighthouseTower(): BuildingBlueprint {
  const lighthouseProfile = [
    new THREE.Vector2(0.66, 0.0),
    new THREE.Vector2(0.58, 0.65),
    new THREE.Vector2(0.5, 1.35),
    new THREE.Vector2(0.44, 1.98),
    new THREE.Vector2(0.58, 2.08),
    new THREE.Vector2(0.56, 2.2),
  ];
  return {
    wallColor: '#EDE5D8',
    roofColor: '#48637E',
    accentColor: '#3A5066',
    walls: mergeNormalized([
      part(new THREE.CylinderGeometry(1.08, 1.24, 0.32, 32), [0, 0.16, 0]),
      part(smoothBox(0.68, 0.14, 0.72, 0.025), [0, 0.18, 0.96]),
      part(new THREE.LatheGeometry(lighthouseProfile, 32), [0, 0.32, 0]),
      part(smoothBox(0.76, 0.56, 0.68, 0.03), [-0.54, 0.58, -0.14]),
    ]),
    roof: mergeNormalized([
      part(new THREE.ConeGeometry(0.52, 0.5, 28), [0, 3.04, 0]),
      part(new THREE.SphereGeometry(0.08, 16, 12), [0, 3.3, 0]),
      part(pitchedGableRoof(0.84, 0.36, 0.76, 0.055), [-0.54, 0.86, -0.14]),
    ]),
    accent: mergeNormalized([
      part(new THREE.TorusGeometry(0.54, 0.028, 12, 32), [0, 2.52, 0], [1, 1, 1], [Math.PI / 2, 0, 0]),
    ]),
    windows: mergeNormalized([
      part(new THREE.CylinderGeometry(0.36, 0.36, 0.44, 28), [0, 2.58, 0]),
      part(smoothBox(0.16, 0.24, 0.06, 0.01), [0, 1.56, 0.51]),
      part(smoothBox(0.16, 0.24, 0.06, 0.01), [0, 0.96, 0.58]),
      part(smoothBox(0.28, 0.24, 0.05, 0.01), [-0.54, 0.58, 0.21]),
    ]),
  };
}

function buildObservatoryDome(): BuildingBlueprint {
  return {
    wallColor: '#E1D9CB',
    roofColor: '#4F7191',
    accentColor: '#7A90A3',
    walls: mergeNormalized([
      part(new THREE.CylinderGeometry(1.16, 1.28, 0.22, 32), [0, 0.11, 0]),
      part(new THREE.CylinderGeometry(0.88, 0.96, 0.14, 32), [0, 0.29, 0]),
      part(new THREE.CylinderGeometry(0.78, 0.84, 1.18, 32), [0, 0.92, 0]),
      part(new THREE.TorusGeometry(0.8, 0.04, 12, 36), [0, 1.5, 0], [1, 1, 1], [Math.PI / 2, 0, 0]),
      ...turnedColumn(-0.26, 0.28, 0.98, 0.66, 0.04),
      ...turnedColumn(0.26, 0.28, 0.98, 0.66, 0.04),
      part(smoothBox(0.76, 0.68, 0.36, 0.03), [0, 0.66, 0.8]),
    ]),
    roof: mergeNormalized([
      part(new THREE.SphereGeometry(0.76, 32, 22, 0, Math.PI * 2, 0, Math.PI * 0.56), [0, 1.5, 0]),
      part(smoothBox(0.84, 0.12, 0.48, 0.025), [0, 1.02, 0.84]),
    ]),
    windows: mergeNormalized([
      part(new THREE.CylinderGeometry(0.11, 0.13, 0.62, 16), [0, 1.98, 0.38], [1, 1, 1], [-0.52, 0, 0]),
      part(smoothBox(0.32, 0.44, 0.06, 0.012), [0, 0.64, 1.0]),
      part(smoothBox(0.2, 0.36, 0.06, 0.012), [-0.58, 0.92, 0.59], [1, 1, 1], [0, -0.78, 0]),
      part(smoothBox(0.2, 0.36, 0.06, 0.012), [0.58, 0.92, 0.59], [1, 1, 1], [0, 0.78, 0]),
    ]),
  };
}

function buildSchoolBuilding(): BuildingBlueprint {
  return {
    wallColor: '#E8DAC6',
    roofColor: '#486280',
    accentColor: '#588157',
    walls: mergeNormalized([
      part(smoothBox(2.08, 0.18, 1.68, 0.03), [0, 0.09, 0]),
      ...steppedStaircase(0, 0.06, 0.64, 1.18, 3, 0.045, 0.09),
      part(smoothBox(1.88, 1.38, 1.24, 0.035), [0, 0.88, -0.04]),
      ...turnedColumn(-0.5, 0.22, 0.66, 1.08, 0.048),
      ...turnedColumn(-0.18, 0.22, 0.66, 1.08, 0.048),
      ...turnedColumn(0.18, 0.22, 0.66, 1.08, 0.048),
      ...turnedColumn(0.5, 0.22, 0.66, 1.08, 0.048),
      part(smoothBox(1.24, 0.12, 0.44, 0.02), [0, 1.36, 0.64]),
      part(smoothBox(0.52, 0.56, 0.52, 0.025), [0, 1.88, 0.14]),
    ]),
    roof: mergeNormalized([
      part(pitchedGableRoof(1.42, 0.68, 2.02, 0.065), [0, 1.56, -0.04], [1, 1, 1], [0, Math.PI / 2, 0]),
      part(pitchedGableRoof(1.22, 0.3, 0.52, 0.05), [0, 1.4, 0.64]),
      part(pitchedGableRoof(0.62, 0.36, 0.62, 0.045), [0, 2.14, 0.14]),
    ]),
    accent: mergeNormalized([
      part(new THREE.SphereGeometry(0.18, 12, 10), [-0.84, 0.28, 0.72]),
      part(new THREE.SphereGeometry(0.18, 12, 10), [0.84, 0.28, 0.72]),
    ]),
    windows: mergeNormalized([
      part(smoothBox(0.24, 0.62, 0.05, 0.01), [-0.62, 0.88, 0.59]),
      part(smoothBox(0.24, 0.62, 0.05, 0.01), [0, 0.88, 0.59]),
      part(smoothBox(0.24, 0.62, 0.05, 0.01), [0.62, 0.88, 0.59]),
      part(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 18), [0, 1.92, 0.42], [1, 1, 1], [Math.PI / 2, 0, 0]),
      part(smoothBox(0.05, 0.44, 0.42, 0.01), [0.95, 0.88, -0.04]),
      part(smoothBox(0.05, 0.44, 0.42, 0.01), [-0.95, 0.88, -0.04]),
    ]),
  };
}

function buildMonumentPavilion(): BuildingBlueprint {
  return {
    wallColor: '#E6DFD3',
    roofColor: '#CCA360',
    walls: mergeNormalized([
      part(smoothBox(1.68, 0.22, 1.68, 0.03), [0, 0.11, 0]),
      part(smoothBox(1.22, 0.22, 1.22, 0.025), [0, 0.33, 0]),
      ...turnedColumn(-0.4, 0.44, -0.4, 0.9, 0.044),
      ...turnedColumn(0.4, 0.44, -0.4, 0.9, 0.044),
      ...turnedColumn(-0.4, 0.44, 0.4, 0.9, 0.044),
      ...turnedColumn(0.4, 0.44, 0.4, 0.9, 0.044),
      part(new THREE.CylinderGeometry(0.22, 0.34, 1.68, 16), [0, 1.28, 0]),
    ]),
    roof: mergeNormalized([
      part(smoothBox(1.1, 0.14, 1.1, 0.025), [0, 1.38, 0]),
      part(new THREE.ConeGeometry(0.28, 0.42, 16), [0, 2.32, 0]),
    ]),
    windows: mergeNormalized([
      part(new THREE.SphereGeometry(0.22, 14, 12), [0, 2.6, 0]),
      part(new THREE.SphereGeometry(0.08, 10, 10), [-0.56, 0.34, 0.56]),
      part(new THREE.SphereGeometry(0.08, 10, 10), [0.56, 0.34, 0.56]),
    ]),
  };
}

function buildLakeSanctuary(): BuildingBlueprint {
  return {
    wallColor: '#768692',
    roofColor: '#EA9AB4',
    accentColor: '#4E7D54',
    walls: mergeNormalized([
      part(new THREE.CylinderGeometry(1.16, 1.26, 0.22, 24), [0, 0.11, 0]),
      ...steppedStaircase(0.42, 0.12, 0.24, 0.56, 3, 0.045, 0.12),
      part(smoothBox(0.48, 0.09, 0.92, 0.02), [0.42, 0.26, 0.48]),
      part(new THREE.CylinderGeometry(0.04, 0.04, 0.34, 10), [0.24, 0.36, 0.86]),
      part(new THREE.CylinderGeometry(0.04, 0.04, 0.34, 10), [0.6, 0.36, 0.86]),
      part(smoothBox(0.26, 0.1, 0.56, 0.03), [-0.28, 0.24, 0.35], [1, 1, 1], [0, 0.4, 0]),
      part(new THREE.CylinderGeometry(0.06, 0.12, 0.68, 10), [-0.58, 0.52, -0.44]),
    ]),
    roof: mergeNormalized([
      part(new THREE.SphereGeometry(0.46, 16, 12), [-0.56, 1.0, -0.42]),
      part(new THREE.SphereGeometry(0.34, 14, 10), [-0.24, 0.9, -0.58]),
      part(new THREE.SphereGeometry(0.32, 14, 10), [-0.74, 0.88, -0.22]),
    ]),
    windows: mergeNormalized([
      part(new THREE.CylinderGeometry(0.98, 0.98, 0.08, 24), [0, 0.2, 0]),
      part(new THREE.SphereGeometry(0.09, 12, 10), [0.24, 0.56, 0.86]),
    ]),
  };
}

// ============================================================================
// BANGLADESHI & CULTURAL ARCHITECTURES
// ============================================================================
function buildMosqueBlueprint(): BuildingBlueprint {
  // White marble neighborhood Masjid with onion domes, twin minarets, Mughal entrance arch & reflecting pool
  const onionDomeProfile = [
    new THREE.Vector2(0.005, 0.72),
    new THREE.Vector2(0.08, 0.56),
    new THREE.Vector2(0.36, 0.38),
    new THREE.Vector2(0.46, 0.16),
    new THREE.Vector2(0.4, 0.0),
  ];
  return {
    wallColor: '#F5F2EA',
    roofColor: '#E8DEC8',
    accentColor: '#3C7F6E',
    walls: mergeNormalized([
      // Marble courtyard terrace & ablution steps
      part(smoothBox(2.2, 0.18, 1.94, 0.03), [0, 0.09, 0]),
      ...steppedStaircase(0, 0.05, 0.78, 0.98, 3, 0.045, 0.1),
      // Main prayer hall + Mughal parapet
      part(smoothBox(1.56, 0.98, 1.18, 0.035), [0, 0.67, -0.18]),
      part(smoothBox(1.64, 0.09, 1.24, 0.02), [0, 1.2, -0.18]),
      // Twin front minarets with octagonal balcony rings
      part(new THREE.CylinderGeometry(0.11, 0.14, 1.72, 16), [-0.88, 1.04, 0.42]),
      part(new THREE.CylinderGeometry(0.11, 0.14, 1.72, 16), [0.88, 1.04, 0.42]),
      part(new THREE.TorusGeometry(0.15, 0.03, 10, 18), [-0.88, 1.54, 0.42], [1, 1, 1], [Math.PI / 2, 0, 0]),
      part(new THREE.TorusGeometry(0.15, 0.03, 10, 18), [0.88, 1.54, 0.42], [1, 1, 1], [Math.PI / 2, 0, 0]),
      // Entrance Mihrab-style horseshoe arch portal
      part(archMolding(0.34, 0.24, 0.14), [0, 0.66, 0.43]),
    ]),
    roof: mergeNormalized([
      // Central large Islamic onion dome + flanking side domes + minaret caps
      part(new THREE.LatheGeometry(onionDomeProfile, 24), [0, 1.24, -0.18]),
      part(new THREE.LatheGeometry(onionDomeProfile, 20), [-0.52, 1.22, -0.18], [0.52, 0.56, 0.52]),
      part(new THREE.LatheGeometry(onionDomeProfile, 20), [0.52, 1.22, -0.18], [0.52, 0.56, 0.52]),
      part(new THREE.LatheGeometry(onionDomeProfile, 16), [-0.88, 1.9, 0.42], [0.28, 0.34, 0.28]),
      part(new THREE.LatheGeometry(onionDomeProfile, 16), [0.88, 1.9, 0.42], [0.28, 0.34, 0.28]),
    ]),
    accent: mergeNormalized([
      // Courtyard emerald cypress planters & green courtyard reflecting basin edge
      part(smoothBox(0.84, 0.08, 0.46, 0.02), [0, 0.21, 0.64]),
      part(new THREE.SphereGeometry(0.15, 12, 10), [-0.74, 0.28, 0.78]),
      part(new THREE.SphereGeometry(0.15, 12, 10), [0.74, 0.28, 0.78]),
    ]),
    windows: mergeNormalized([
      part(archMolding(0.24, 0, 0.06), [0, 0.64, 0.42]),
      part(smoothBox(0.24, 0.42, 0.05, 0.01), [-0.48, 0.68, 0.42]),
      part(smoothBox(0.24, 0.42, 0.05, 0.01), [0.48, 0.68, 0.42]),
      part(new THREE.SphereGeometry(0.08, 12, 10), [0, 2.02, -0.18]),
      part(new THREE.SphereGeometry(0.06, 10, 10), [-0.88, 1.72, 0.42]),
      part(new THREE.SphereGeometry(0.06, 10, 10), [0.88, 1.72, 0.42]),
    ]),
  };
}

function buildHeritageCollegeBlueprint(): BuildingBlueprint {
  // Curzon-Hall inspired Dhaka red-brick heritage college with Mughal-Gothic arches & chhatri rooftop kiosks
  const chhatriProfile = [
    new THREE.Vector2(0.005, 0.36),
    new THREE.Vector2(0.16, 0.22),
    new THREE.Vector2(0.22, 0.08),
    new THREE.Vector2(0.2, 0.0),
  ];
  return {
    wallColor: '#B85143',
    roofColor: '#EDE6D8',
    accentColor: '#4E7B54',
    walls: mergeNormalized([
      part(smoothBox(2.3, 0.16, 1.82, 0.03), [0, 0.08, 0]),
      ...steppedStaircase(0, 0.04, 0.66, 0.94, 3, 0.045, 0.09),
      part(smoothBox(2.04, 1.18, 1.14, 0.035), [0, 0.75, -0.14]),
      part(smoothBox(0.84, 1.38, 0.68, 0.03), [0, 0.85, -0.02]),
      // White stone arcade veranda columns
      ...turnedColumn(-0.82, 0.16, 0.56, 0.72, 0.042),
      ...turnedColumn(-0.42, 0.16, 0.56, 0.72, 0.042),
      ...turnedColumn(0.42, 0.16, 0.56, 0.72, 0.042),
      ...turnedColumn(0.82, 0.16, 0.56, 0.72, 0.042),
      part(archMolding(0.28, 0.2, 0.08), [0, 0.96, 0.35]),
    ]),
    roof: mergeNormalized([
      part(smoothBox(2.12, 0.09, 1.2, 0.02), [0, 1.38, -0.14]),
      part(new THREE.LatheGeometry(chhatriProfile, 16), [-0.74, 1.44, -0.14]),
      part(new THREE.LatheGeometry(chhatriProfile, 16), [0.74, 1.44, -0.14]),
      part(new THREE.LatheGeometry(chhatriProfile, 20), [0, 1.56, -0.02], [1.4, 1.5, 1.4]),
      part(smoothBox(1.88, 0.08, 0.42, 0.02), [0, 0.92, 0.48]),
    ]),
    accent: mergeNormalized([
      part(smoothBox(0.56, 0.08, 0.26, 0.02), [-0.7, 0.2, 0.74]),
      part(smoothBox(0.56, 0.08, 0.26, 0.02), [0.7, 0.2, 0.74]),
    ]),
    windows: mergeNormalized([
      part(smoothBox(0.32, 0.48, 0.05, 0.01), [0, 0.64, 0.34]),
      part(smoothBox(0.24, 0.42, 0.05, 0.01), [-0.66, 0.96, 0.44]),
      part(smoothBox(0.24, 0.42, 0.05, 0.01), [0.66, 0.96, 0.44]),
      part(archMolding(0.14, 0, 0.05), [-0.66, 1.18, 0.44]),
      part(archMolding(0.14, 0, 0.05), [0.66, 1.18, 0.44]),
    ]),
  };
}

function buildUniversityHallBlueprint(): BuildingBlueprint {
  // Grand University Central Library / Arts Campus Hall with terracotta wings & emerald-copper cupola dome
  return {
    wallColor: '#DEC9AA',
    roofColor: '#4B746C',
    accentColor: '#A94F42',
    walls: mergeNormalized([
      part(smoothBox(2.38, 0.18, 1.88, 0.03), [0, 0.09, 0]),
      ...steppedStaircase(0, 0.06, 0.66, 1.08, 4, 0.045, 0.09),
      // Wide symmetric campus hall + recessed central drum
      part(smoothBox(2.14, 1.12, 1.12, 0.035), [0, 0.74, -0.14]),
      part(new THREE.CylinderGeometry(0.46, 0.5, 0.52, 20), [0, 1.56, -0.12]),
      ...turnedColumn(-0.44, 0.24, 0.58, 0.98, 0.042),
      ...turnedColumn(-0.15, 0.24, 0.58, 0.98, 0.042),
      ...turnedColumn(0.15, 0.24, 0.58, 0.98, 0.042),
      ...turnedColumn(0.44, 0.24, 0.58, 0.98, 0.042),
      part(smoothBox(1.06, 0.14, 0.42, 0.02), [0, 1.24, 0.52]),
    ]),
    roof: mergeNormalized([
      part(new THREE.SphereGeometry(0.46, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.54), [0, 1.8, -0.12]),
      part(pitchedGableRoof(1.16, 0.36, 2.22, 0.055), [0, 1.3, -0.14], [1, 1, 1], [0, Math.PI / 2, 0]),
      part(pitchedGableRoof(1.1, 0.28, 0.48, 0.045), [0, 1.32, 0.52]),
    ]),
    accent: mergeNormalized([
      part(smoothBox(0.28, 1.14, 1.15, 0.025), [-0.88, 0.74, -0.14]),
      part(smoothBox(0.28, 1.14, 1.15, 0.025), [0.88, 0.74, -0.14]),
    ]),
    windows: mergeNormalized([
      part(smoothBox(0.24, 0.52, 0.05, 0.01), [-0.66, 0.78, 0.43]),
      part(smoothBox(0.24, 0.52, 0.05, 0.01), [0.66, 0.78, 0.43]),
      part(smoothBox(0.3, 0.52, 0.05, 0.01), [0, 0.68, 0.43]),
      part(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 16), [0, 1.56, 0.36], [1, 1, 1], [Math.PI / 2, 0, 0]),
    ]),
  };
}

function buildPlaygroundMaidanBlueprint(): BuildingBlueprint {
  // Bangladeshi neighborhood playground & cricket maidan with wooden pavilion, swings, slide & stadium poles
  return {
    wallColor: '#EFE4CE',
    roofColor: '#4E8F56',
    accentColor: '#D6784B',
    walls: mergeNormalized([
      // Cushioned sand & turf maidan field
      part(smoothBox(2.16, 0.14, 1.94, 0.04), [0, 0.07, 0]),
      // Cricket center pitch strip
      part(smoothBox(0.32, 0.04, 1.12, 0.01), [0, 0.15, 0.1]),
      // Wooden park pavilion & swings frame
      ...turnedColumn(-0.74, 0.14, -0.68, 0.74, 0.036),
      ...turnedColumn(-0.18, 0.14, -0.68, 0.74, 0.036),
      ...turnedColumn(-0.74, 0.14, -0.22, 0.74, 0.036),
      ...turnedColumn(-0.18, 0.14, -0.22, 0.74, 0.036),
      // Swing set A-frame crossbar
      part(new THREE.CylinderGeometry(0.025, 0.03, 0.76, 8), [0.46, 0.52, -0.45]),
      part(new THREE.CylinderGeometry(0.025, 0.03, 0.76, 8), [0.94, 0.52, -0.45]),
      part(new THREE.CylinderGeometry(0.025, 0.025, 0.54, 8), [0.7, 0.88, -0.45], [1, 1, 1], [0, 0, Math.PI / 2]),
      // Park light stanchions
      part(new THREE.CylinderGeometry(0.03, 0.04, 1.18, 8), [-0.92, 0.72, 0.78]),
      part(new THREE.CylinderGeometry(0.03, 0.04, 1.18, 8), [0.92, 0.72, 0.78]),
    ]),
    roof: mergeNormalized([
      part(smoothBox(2.02, 0.05, 1.8, 0.03), [0, 0.15, 0]),
      part(pitchedGableRoof(0.72, 0.24, 0.64, 0.04), [-0.46, 0.88, -0.45]),
    ]),
    accent: mergeNormalized([
      // Curved children's slide & swing seats
      part(smoothBox(0.16, 0.05, 0.56, 0.02), [0.62, 0.34, 0.42], [1, 1, 1], [0.55, 0, 0]),
      part(smoothBox(0.14, 0.04, 0.12, 0.01), [0.6, 0.32, -0.45]),
      part(smoothBox(0.14, 0.04, 0.12, 0.01), [0.8, 0.32, -0.45]),
    ]),
    windows: mergeNormalized([
      part(new THREE.SphereGeometry(0.095, 10, 10), [-0.92, 1.32, 0.78]),
      part(new THREE.SphereGeometry(0.095, 10, 10), [0.92, 1.32, 0.78]),
    ]),
  };
}

function buildBanglaBazaarStallBlueprint(): BuildingBlueprint {
  // Warm Bangladeshi corner Bazaar & Evening Tea Stall (Tong) with curved colorful canopy & fairy lights
  return {
    wallColor: '#E5B470',
    roofColor: '#FFFFFF',
    accentColor: '#C94D46',
    useAwningStripe: true,
    walls: mergeNormalized([
      part(smoothBox(2.04, 0.14, 1.84, 0.03), [0, 0.07, 0]),
      part(smoothBox(1.42, 0.96, 1.18, 0.03), [0, 0.62, -0.14]),
      part(smoothBox(1.56, 0.14, 0.36, 0.02), [0, 0.46, 0.54]),
      ...turnedColumn(-0.68, 0.14, 0.74, 0.86, 0.032),
      ...turnedColumn(0.68, 0.14, 0.74, 0.86, 0.032),
      // Wooden tea-bench out front
      part(smoothBox(1.16, 0.08, 0.26, 0.015), [0, 0.32, 0.76]),
    ]),
    roof: mergeNormalized([
      part(barrelAwning(1.56, 0.44, 16), [0, 0.98, 0.48]),
      part(pitchedGableRoof(1.58, 0.34, 1.32, 0.055), [0, 1.12, -0.14]),
    ]),
    accent: mergeNormalized([
      part(smoothBox(0.32, 0.22, 0.24, 0.02), [-0.46, 0.62, 0.56]),
      part(new THREE.CylinderGeometry(0.09, 0.11, 0.2, 12), [0.36, 0.62, 0.56]),
    ]),
    windows: mergeNormalized([
      part(smoothBox(1.1, 0.44, 0.05, 0.01), [0, 0.76, 0.46]),
      part(new THREE.SphereGeometry(0.065, 8, 8), [-0.48, 1.02, 0.82]),
      part(new THREE.SphereGeometry(0.065, 8, 8), [0, 1.02, 0.82]),
      part(new THREE.SphereGeometry(0.065, 8, 8), [0.48, 1.02, 0.82]),
    ]),
  };
}

function buildShaheedMonumentBlueprint(): BuildingBlueprint {
  // Shaheed Minar inspired marble cultural monument with stepped white frame pillars & glowing red rising sun
  return {
    wallColor: '#F4F1EA',
    roofColor: '#D6413C',
    accentColor: '#568457',
    walls: mergeNormalized([
      // Stepped white marble memorial dais
      part(smoothBox(2.24, 0.16, 1.94, 0.03), [0, 0.08, 0]),
      part(smoothBox(1.78, 0.14, 1.48, 0.025), [0, 0.23, -0.04]),
      ...steppedStaircase(0, 0.04, 0.64, 1.16, 3, 0.045, 0.09),
      // Tall center angled twin arch frame
      part(smoothBox(0.11, 1.36, 0.11, 0.015), [-0.26, 0.96, -0.22]),
      part(smoothBox(0.11, 1.36, 0.11, 0.015), [0.26, 0.96, -0.22]),
      part(smoothBox(0.64, 0.11, 0.11, 0.015), [0, 1.62, -0.22]),
      part(smoothBox(0.09, 0.34, 0.11, 0.012), [-0.26, 1.74, -0.14], [1, 1, 1], [0.44, 0, 0]),
      part(smoothBox(0.09, 0.34, 0.11, 0.012), [0.26, 1.74, -0.14], [1, 1, 1], [0.44, 0, 0]),
      part(smoothBox(0.62, 0.09, 0.11, 0.012), [0, 1.88, -0.06]),
      // Symmetrical flanking shorter twin white frames
      part(smoothBox(0.38, 1.04, 0.09, 0.015), [-0.58, 0.8, -0.12]),
      part(smoothBox(0.38, 1.04, 0.09, 0.015), [0.58, 0.8, -0.12]),
      part(smoothBox(0.3, 0.76, 0.09, 0.015), [-0.88, 0.66, -0.02]),
      part(smoothBox(0.3, 0.76, 0.09, 0.015), [0.88, 0.66, -0.02]),
    ]),
    roof: mergeNormalized([
      // Iconic glowing crimson rising-sun medallion behind central pillars
      part(
        new THREE.CylinderGeometry(0.46, 0.46, 0.06, 24),
        [0, 0.96, -0.44],
        [1, 1, 1],
        [Math.PI / 2, 0, 0]
      ),
    ]),
    accent: mergeNormalized([
      // Floral wreath garland strip across marble plinth
      part(new THREE.SphereGeometry(0.12, 10, 10), [-0.46, 0.36, 0.48]),
      part(new THREE.SphereGeometry(0.12, 10, 10), [0.46, 0.36, 0.48]),
    ]),
    windows: mergeNormalized([
      part(new THREE.SphereGeometry(0.09, 10, 10), [-0.72, 0.4, 0.62]),
      part(new THREE.SphereGeometry(0.09, 10, 10), [0.72, 0.4, 0.62]),
    ]),
  };
}

function buildLamplightLandmark(): BuildingBlueprint {
  // Ornate Victorian bronze streetlamp sanctuary with turned bench terrace
  return {
    wallColor: '#363E48',
    roofColor: '#252B33',
    accentColor: '#6D8C5A',
    walls: mergeNormalized([
      part(smoothBox(1.56, 0.14, 1.56, 0.03), [0, 0.07, 0]),
      part(new THREE.CylinderGeometry(0.18, 0.24, 0.18, 16), [0, 0.23, 0]),
      part(new THREE.CylinderGeometry(0.055, 0.08, 1.54, 14), [0, 1.04, 0]),
      part(smoothBox(0.76, 0.05, 0.06, 0.01), [0, 1.52, 0]),
      part(smoothBox(0.68, 0.07, 0.24, 0.015), [0, 0.28, 0.46]),
    ]),
    roof: mergeNormalized([
      part(new THREE.ConeGeometry(0.22, 0.18, 8), [0, 2.08, 0]),
      part(new THREE.ConeGeometry(0.14, 0.14, 8), [-0.34, 1.78, 0]),
      part(new THREE.ConeGeometry(0.14, 0.14, 8), [0.34, 1.78, 0]),
    ]),
    accent: mergeNormalized([
      part(new THREE.SphereGeometry(0.16, 12, 10), [-0.52, 0.24, -0.48]),
      part(new THREE.SphereGeometry(0.16, 12, 10), [0.52, 0.24, -0.48]),
    ]),
    windows: mergeNormalized([
      part(new THREE.CylinderGeometry(0.16, 0.11, 0.3, 8), [0, 1.88, 0]),
      part(new THREE.CylinderGeometry(0.11, 0.08, 0.22, 8), [-0.34, 1.62, 0]),
      part(new THREE.CylinderGeometry(0.11, 0.08, 0.22, 8), [0.34, 1.62, 0]),
    ]),
  };
}

function buildFountainLandmark(): BuildingBlueprint {
  // Sculpted 3-tier travertine park fountain
  const bowlPts = [
    new THREE.Vector2(1.06, 0.0),
    new THREE.Vector2(1.12, 0.22),
    new THREE.Vector2(1.2, 0.28),
    new THREE.Vector2(1.1, 0.34),
    new THREE.Vector2(0.96, 0.22),
    new THREE.Vector2(0.02, 0.2),
  ];
  return {
    wallColor: '#AC8E72',
    roofColor: '#C4A586',
    accentColor: '#568D61',
    walls: mergeNormalized([
      part(new THREE.LatheGeometry(bowlPts, 36), [0, 0.06, 0]),
      part(new THREE.CylinderGeometry(0.16, 0.26, 0.62, 24), [0, 0.48, 0]),
      part(new THREE.CylinderGeometry(0.64, 0.24, 0.18, 28), [0, 0.84, 0]),
      part(new THREE.CylinderGeometry(0.1, 0.16, 0.44, 20), [0, 1.12, 0]),
    ]),
    roof: mergeNormalized([
      part(new THREE.CylinderGeometry(0.38, 0.14, 0.14, 28), [0, 1.38, 0]),
      part(new THREE.SphereGeometry(0.11, 18, 14), [0, 1.64, 0]),
    ]),
    windows: mergeNormalized([
      part(new THREE.CylinderGeometry(0.98, 0.98, 0.06, 32), [0, 0.26, 0]),
      part(new THREE.CylinderGeometry(0.32, 0.46, 0.42, 24), [0, 1.12, 0]),
      part(new THREE.CylinderGeometry(0.58, 0.72, 0.56, 28), [0, 0.56, 0]),
    ]),
  };
}

export function createVariantBuildingBlueprints(): Record<
  BuildingVariantKey,
  BuildingBlueprint
> {
  const houseCoastal = buildCoastalWhiteHouse();
  const houseAmber = buildAmberShutterHouse();
  const cornerShop = buildCornerShopStore();
  const stationExpress = buildExpressTerminalStation();
  const stationGrand = buildGrandBrickStation();

  return {
    house: houseCoastal,
    house_coastal: houseCoastal,
    house_amber: houseAmber,
    garden: buildGardenArbor(),
    lighthouse: buildLighthouseTower(),
    observatory: buildObservatoryDome(),
    cafe: cornerShop,
    lantern: buildLamplightLandmark(),
    fountain: buildFountainLandmark(),
    school: buildSchoolBuilding(),
    college: buildHeritageCollegeBlueprint(),
    university: buildUniversityHallBlueprint(),
    mosque: buildMosqueBlueprint(),
    playground: buildPlaygroundMaidanBlueprint(),
    bazaar: buildBanglaBazaarStallBlueprint(),
    shaheed_monument: buildShaheedMonumentBlueprint(),
    station: stationExpress,
    station_express: stationExpress,
    station_grand: stationGrand,
    monument: buildMonumentPavilion(),
    lake: buildLakeSanctuary(),
  };
}

export function createBuildingBlueprints(): Record<BuildingType, BuildingBlueprint> {
  const all = createVariantBuildingBlueprints();
  return {
    house: all.house,
    garden: all.garden,
    lighthouse: all.lighthouse,
    observatory: all.observatory,
    cafe: all.cafe,
    lantern: all.lantern,
    fountain: all.fountain,
    school: all.school,
    college: all.college,
    university: all.university,
    mosque: all.mosque,
    playground: all.playground,
    bazaar: all.bazaar,
    shaheed_monument: all.shaheed_monument,
    station: all.station,
    monument: all.monument,
    lake: all.lake,
  };
}

function disposeBlueprintRecord(record: Record<string, BuildingBlueprint>) {
  const seen = new Set<THREE.BufferGeometry>();
  Object.values(record).forEach((bp) => {
    for (const geo of [bp.walls, bp.roof, bp.windows, bp.accent]) {
      if (geo && !seen.has(geo)) {
        seen.add(geo);
        geo.dispose();
      }
    }
  });
}

let sharedVariantBpCache: ReturnType<typeof createVariantBuildingBlueprints> | null = null;
let sharedVariantBpRefs = 0;

/**
 * Ref-counted shared variant building geometry cache so multiple scene layers
 * (InstancedBuildings, DistrictIslands, PlacedElementsAndDragLayer) share one GPU copy.
 */
export function acquireSharedVariantBuildingBlueprints(): {
  blueprints: ReturnType<typeof createVariantBuildingBlueprints>;
  release: () => void;
} {
  if (!sharedVariantBpCache) {
    sharedVariantBpCache = createVariantBuildingBlueprints();
  }
  sharedVariantBpRefs += 1;
  let released = false;
  return {
    blueprints: sharedVariantBpCache,
    release: () => {
      if (released) return;
      released = true;
      sharedVariantBpRefs = Math.max(0, sharedVariantBpRefs - 1);
      if (sharedVariantBpRefs === 0 && sharedVariantBpCache) {
        disposeBlueprintRecord(sharedVariantBpCache);
        sharedVariantBpCache = null;
      }
    },
  };
}

export function acquireSharedBuildingBlueprints(): {
  blueprints: Record<BuildingType, BuildingBlueprint>;
  release: () => void;
} {
  const { blueprints: all, release } = acquireSharedVariantBuildingBlueprints();
  return {
    blueprints: {
      house: all.house,
      garden: all.garden,
      lighthouse: all.lighthouse,
      observatory: all.observatory,
      cafe: all.cafe,
      lantern: all.lantern,
      fountain: all.fountain,
      school: all.school,
      college: all.college,
      university: all.university,
      mosque: all.mosque,
      playground: all.playground,
      bazaar: all.bazaar,
      shaheed_monument: all.shaheed_monument,
      station: all.station,
      monument: all.monument,
      lake: all.lake,
    },
    release,
  };
}
