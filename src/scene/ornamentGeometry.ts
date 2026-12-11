import * as THREE from 'three';

/**
 * Generates a thick-walled, hollow spherical ornament with 12 smooth
 * beveled oval/circular openings arranged symmetrically like a dodecahedron,
 * plus subtle sculpted organic scroll relief—matching the sculptural glass
 * ornament aesthetic.
 */

const PHI = (1 + Math.sqrt(5)) / 2;

// 12 normalized face normals of a regular dodecahedron
const RAW_PORTALS: [number, number, number][] = [
  [0, 1, PHI],
  [0, -1, PHI],
  [0, 1, -PHI],
  [0, -1, -PHI],
  [1, PHI, 0],
  [-1, PHI, 0],
  [1, -PHI, 0],
  [-1, -PHI, 0],
  [PHI, 0, 1],
  [-PHI, 0, 1],
  [PHI, 0, -1],
  [-PHI, 0, -1],
];

interface PortalBasis {
  n: THREE.Vector3;
  t: THREE.Vector3;
  b: THREE.Vector3;
  aspectU: number;
  aspectV: number;
  radius: number;
}

function buildPortals(
  portalRadius: number,
  twistAngle: number,
  ovalStrength: number,
): PortalBasis[] {
  const upRefA = new THREE.Vector3(0, 1, 0);
  const upRefB = new THREE.Vector3(1, 0, 0);

  return RAW_PORTALS.map((raw, idx) => {
    const n = new THREE.Vector3(raw[0], raw[1], raw[2]).normalize();
    const ref = Math.abs(n.y) < 0.9 ? upRefA : upRefB;
    const t0 = new THREE.Vector3().crossVectors(ref, n).normalize();
    const b0 = new THREE.Vector3().crossVectors(n, t0).normalize();

    // Rotate tangent frame so ovals orient organically around the sphere
    const angle = twistAngle + idx * 0.52;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const t = new THREE.Vector3()
      .addScaledVector(t0, cosA)
      .addScaledVector(b0, sinA)
      .normalize();
    const b = new THREE.Vector3()
      .addScaledVector(t0, -sinA)
      .addScaledVector(b0, cosA)
      .normalize();

    const alternate = idx % 2 === 0 ? 1 : -1;
    const aspectU = 1 + alternate * ovalStrength * 0.5;
    const aspectV = 1 - alternate * ovalStrength * 0.5;

    return {
      n,
      t,
      b,
      aspectU,
      aspectV,
      radius: portalRadius,
    };
  });
}

function smoothMax(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
}

/**
 * Subtle organic 3D swirling displacement so the silhouette and surface
 * carry soft sculptural cloud-scroll relief.
 */
function swirlRelief(x: number, y: number, z: number): number {
  const w1 = Math.sin(x * 5.2 + Math.cos(y * 4.4 + z * 3.8) * 1.4);
  const w2 = Math.cos(y * 5.6 - Math.sin(z * 4.7 - x * 3.6) * 1.3);
  const w3 = Math.sin(z * 5.0 + Math.cos(x * 4.1 - y * 4.9) * 1.2);
  return (w1 * w2 + w3 * 0.65) * 0.011;
}

function evaluateOrnamentSDF(
  x: number,
  y: number,
  z: number,
  portals: PortalBasis[],
): number {
  const r = Math.sqrt(x * x + y * y + z * z);
  const relief = swirlRelief(x, y, z);

  // Thick milky-glass shell: outer radius 1.0 (+ subtle relief), inner 0.75
  const rOut = 1.0 + relief;
  const rIn = 0.75 + relief * 0.45;
  const dShell = Math.max(r - rOut, rIn - r);

  // Early out if far outside shell
  if (r < 0.52 || r > 1.22) {
    return dShell;
  }

  // Carve 12 smooth beveled oval portals
  let maxPortalD = -10.0;
  for (let i = 0; i < portals.length; i++) {
    const p = portals[i];
    const proj = x * p.n.x + y * p.n.y + z * p.n.z;
    if (proj <= 0.15) continue;

    const u = (x * p.t.x + y * p.t.y + z * p.t.z) / p.aspectU;
    const v = (x * p.b.x + y * p.b.y + z * p.b.z) / p.aspectV;
    const radialDist = Math.sqrt(u * u + v * v);
    const dPortal = p.radius - radialDist;
    if (dPortal > maxPortalD) {
      maxPortalD = dPortal;
    }
  }

  if (maxPortalD < -0.25) {
    return dShell;
  }

  // Smooth chamfer/fillet along every opening rim (k = 0.085)
  return smoothMax(dShell, maxPortalD, 0.085);
}

function computeSDFNormal(
  x: number,
  y: number,
  z: number,
  portals: PortalBasis[],
): [number, number, number] {
  const eps = 0.0045;
  const nx =
    evaluateOrnamentSDF(x + eps, y, z, portals) -
    evaluateOrnamentSDF(x - eps, y, z, portals);
  const ny =
    evaluateOrnamentSDF(x, y + eps, z, portals) -
    evaluateOrnamentSDF(x, y - eps, z, portals);
  const nz =
    evaluateOrnamentSDF(x, y, z + eps, portals) -
    evaluateOrnamentSDF(x, y, z - eps, portals);
  const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
  return [nx / len, ny / len, nz / len];
}

// Kuhn 6-tetrahedra cube decomposition sharing diagonal (0,0,0)->(1,1,1)
const TETRAHEDRA: [number, number, number, number][] = [
  [0, 1, 3, 7],
  [0, 1, 5, 7],
  [0, 4, 5, 7],
  [0, 4, 6, 7],
  [0, 2, 6, 7],
  [0, 2, 3, 7],
];

const CORNER_OFFSETS: [number, number, number][] = [
  [0, 0, 0], // 0
  [1, 0, 0], // 1
  [0, 1, 0], // 2
  [1, 1, 0], // 3
  [0, 0, 1], // 4
  [1, 0, 1], // 5
  [0, 1, 1], // 6
  [1, 1, 1], // 7
];

export interface OrnamentGeometryOptions {
  resolution?: number;
  portalRadius?: number;
  twistAngle?: number;
  ovalStrength?: number;
}

export function createHollowOrnamentGeometry(
  options: OrnamentGeometryOptions = {},
): THREE.BufferGeometry {
  const res = options.resolution ?? 38;
  const portalRadius = options.portalRadius ?? 0.345;
  const twistAngle = options.twistAngle ?? 0.25;
  const ovalStrength = options.ovalStrength ?? 0.16;

  const portals = buildPortals(portalRadius, twistAngle, ovalStrength);
  const nVertsPerAxis = res + 1;
  const sliceCount = nVertsPerAxis * nVertsPerAxis;
  const totalGridPoints = nVertsPerAxis * sliceCount;

  const minBound = -1.14;
  const maxBound = 1.14;
  const step = (maxBound - minBound) / res;

  // Evaluate SDF on grid
  const sdfGrid = new Float32Array(totalGridPoints);
  for (let iz = 0; iz <= res; iz++) {
    const z = minBound + iz * step;
    const zOff = iz * sliceCount;
    for (let iy = 0; iy <= res; iy++) {
      const y = minBound + iy * step;
      const yOff = zOff + iy * nVertsPerAxis;
      for (let ix = 0; ix <= res; ix++) {
        const x = minBound + ix * step;
        sdfGrid[yOff + ix] = evaluateOrnamentSDF(x, y, z, portals);
      }
    }
  }

  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const edgeVertexMap = new Map<number, number>();

  const cornerIds = new Int32Array(8);
  const cornerVals = new Float32Array(8);
  const cornerCoords = new Float32Array(24);

  const getEdgeVertex = (
    idA: number,
    idB: number,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    valA: number,
    valB: number,
  ): number => {
    const lo = idA < idB ? idA : idB;
    const hi = idA < idB ? idB : idA;
    const key = lo * totalGridPoints + hi;
    const existing = edgeVertexMap.get(key);
    if (existing !== undefined) return existing;

    const denom = valA - valB;
    const t = Math.abs(denom) > 1e-6 ? valA / denom : 0.5;
    const clampedT = t < 0 ? 0 : t > 1 ? 1 : t;

    const vx = ax + clampedT * (bx - ax);
    const vy = ay + clampedT * (by - ay);
    const vz = az + clampedT * (bz - az);
    const [nx, ny, nz] = computeSDFNormal(vx, vy, vz, portals);

    const vertIndex = positions.length / 3;
    positions.push(vx, vy, vz);
    normals.push(nx, ny, nz);
    edgeVertexMap.set(key, vertIndex);
    return vertIndex;
  };

  const emitTriangle = (i0: number, i1: number, i2: number) => {
    const p0x = positions[i0 * 3];
    const p0y = positions[i0 * 3 + 1];
    const p0z = positions[i0 * 3 + 2];

    const p1x = positions[i1 * 3];
    const p1y = positions[i1 * 3 + 1];
    const p1z = positions[i1 * 3 + 2];

    const p2x = positions[i2 * 3];
    const p2y = positions[i2 * 3 + 1];
    const p2z = positions[i2 * 3 + 2];

    // Cross product (p1 - p0) x (p2 - p0)
    const e1x = p1x - p0x;
    const e1y = p1y - p0y;
    const e1z = p1z - p0z;
    const e2x = p2x - p0x;
    const e2y = p2y - p0y;
    const e2z = p2z - p0z;

    const cx = e1y * e2z - e1z * e2y;
    const cy = e1z * e2x - e1x * e2z;
    const cz = e1x * e2y - e1y * e2x;

    // Average analytical SDF normal
    const anx = normals[i0 * 3] + normals[i1 * 3] + normals[i2 * 3];
    const any = normals[i0 * 3 + 1] + normals[i1 * 3 + 1] + normals[i2 * 3 + 1];
    const anz = normals[i0 * 3 + 2] + normals[i1 * 3 + 2] + normals[i2 * 3 + 2];

    if (cx * anx + cy * any + cz * anz < 0) {
      indices.push(i0, i2, i1);
    } else {
      indices.push(i0, i1, i2);
    }
  };

  const getCornerEdge = (localIdxA: number, localIdxB: number): number => {
    const oA = localIdxA * 3;
    const oB = localIdxB * 3;
    return getEdgeVertex(
      cornerIds[localIdxA],
      cornerIds[localIdxB],
      cornerCoords[oA],
      cornerCoords[oA + 1],
      cornerCoords[oA + 2],
      cornerCoords[oB],
      cornerCoords[oB + 1],
      cornerCoords[oB + 2],
      cornerVals[localIdxA],
      cornerVals[localIdxB],
    );
  };

  for (let iz = 0; iz < res; iz++) {
    const zBase = minBound + iz * step;
    for (let iy = 0; iy < res; iy++) {
      const yBase = minBound + iy * step;
      for (let ix = 0; ix < res; ix++) {
        const xBase = minBound + ix * step;

        let allPos = true;
        let allNeg = true;

        for (let c = 0; c < 8; c++) {
          const [dx, dy, dz] = CORNER_OFFSETS[c];
          const gIdx =
            (iz + dz) * sliceCount + (iy + dy) * nVertsPerAxis + (ix + dx);
          const val = sdfGrid[gIdx];
          cornerIds[c] = gIdx;
          cornerVals[c] = val;
          cornerCoords[c * 3] = xBase + dx * step;
          cornerCoords[c * 3 + 1] = yBase + dy * step;
          cornerCoords[c * 3 + 2] = zBase + dz * step;
          if (val < 0) allPos = false;
          else allNeg = false;
        }

        if (allPos || allNeg) continue;

        for (let t = 0; t < 6; t++) {
          const tet = TETRAHEDRA[t];
          const inside: number[] = [];
          const outside: number[] = [];
          for (let k = 0; k < 4; k++) {
            const cIdx = tet[k];
            if (cornerVals[cIdx] < 0) inside.push(cIdx);
            else outside.push(cIdx);
          }

          if (inside.length === 0 || inside.length === 4) continue;

          if (inside.length === 1) {
            const a = inside[0];
            const v0 = getCornerEdge(a, outside[0]);
            const v1 = getCornerEdge(a, outside[1]);
            const v2 = getCornerEdge(a, outside[2]);
            emitTriangle(v0, v1, v2);
          } else if (inside.length === 3) {
            const a = outside[0];
            const v0 = getCornerEdge(a, inside[0]);
            const v1 = getCornerEdge(a, inside[1]);
            const v2 = getCornerEdge(a, inside[2]);
            emitTriangle(v0, v1, v2);
          } else {
            // 2 inside, 2 outside -> quad split into 2 triangles
            const i0 = inside[0];
            const i1 = inside[1];
            const o0 = outside[0];
            const o1 = outside[1];

            const e00 = getCornerEdge(i0, o0);
            const e01 = getCornerEdge(i0, o1);
            const e11 = getCornerEdge(i1, o1);
            const e10 = getCornerEdge(i1, o0);

            emitTriangle(e00, e01, e11);
            emitTriangle(e00, e11, e10);
          }
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(normals, 3),
  );
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();

  return geometry;
}
