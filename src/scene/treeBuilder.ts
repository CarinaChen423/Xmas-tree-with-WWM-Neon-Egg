import * as THREE from 'three';
import { OrnamentInfo } from '../types/christmas';

const PNG_ORNAMENT_PATH = '/assets/aistudio/____1_______________217c28a2.png';
const PNG_ASPECT = 1230 / 1020;
// Measured alpha bounding box of the sphere inside the transparent PNG
const PNG_SPHERE_H_FRAC = 0.5343137;
const PNG_CENTER_X = 0.4906504;
const PNG_CENTER_Y = 0.4838235;

export interface OrnamentActor {
  info: OrnamentInfo;
  group: THREE.Group;
  billboardGroup: THREE.Group;
  ornamentMesh: THREE.Mesh;
  hitProxy: THREE.Mesh;
  material: THREE.ShaderMaterial;
  homePos: THREE.Vector3;
  explodePos: THREE.Vector3;
  currentPos: THREE.Vector3;
  velocity: THREE.Vector3;
  baseScale: number;
  phase: number;
  highlight: number;
  trailPositions: Float32Array;
  trailGeometry: THREE.BufferGeometry;
  trailMaterial: THREE.LineBasicMaterial;
  trailLine: THREE.Line;
  trailHistory: THREE.Vector3[];
}

export interface TreeAssembly {
  root: THREE.Group;
  foliageMesh: THREE.InstancedMesh;
  foliageHomePositions: Float32Array;
  foliageExplodePositions: Float32Array;
  foliageRotations: Float32Array;
  foliageScales: Float32Array;
  pearlGarlandMesh: THREE.InstancedMesh;
  pearlHomePositions: Float32Array;
  pearlExplodePositions: Float32Array;
  fairyLightsMesh: THREE.InstancedMesh;
  fairyHomePositions: Float32Array;
  fairyExplodePositions: Float32Array;
  fairyPhases: Float32Array;
  dropletsGroup: THREE.Group;
  miniStarsGroup: THREE.Group;
  starTopper: THREE.Group;
  ornaments: OrnamentActor[];
  hitProxies: THREE.Mesh[];
  update: (
    elapsed: number,
    dt: number,
    camera: THREE.Camera,
    explodeTarget: number,
    selectedOrnamentId: string | null,
    grabWorldOffset: THREE.Vector3 | null,
    isGrabbing: boolean,
  ) => void;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _invRootQuat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Creates a soft, fluffy layered pine-tuft cluster geometry (3 intersecting curved
 * feathered sprays) so tree branches look voluminous, dreamy, and velvety.
 */
function createFluffyFoliageClusterGeometry(): THREE.BufferGeometry {
  const planes: THREE.BufferGeometry[] = [];
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  const frondCount = 5;
  let vertOffset = 0;

  for (let f = 0; f < frondCount; f++) {
    const yaw = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.25;
    const tilt = 0.28 + (f % 3) * 0.14;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    // Build a soft curved diamond/teardrop spray with 6 vertices
    const segs = 4;
    const len = 0.34 + (f % 2) * 0.06;
    const maxW = 0.145;

    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const w = Math.sin(t * Math.PI) * maxW * (1 - t * 0.25);
      const z = t * len;
      const droop = -t * t * 0.08 + Math.sin(t * Math.PI) * tilt * 0.08;

      const lx0 = -w;
      const ly0 = droop + w * 0.25;
      const lx1 = w;
      const ly1 = droop - w * 0.15;

      // Rotate by yaw around Y
      const wx0 = lx0 * cosY - z * sinY;
      const wz0 = lx0 * sinY + z * cosY;
      const wx1 = lx1 * cosY - z * sinY;
      const wz1 = lx1 * sinY + z * cosY;

      positions.push(wx0, ly0, wz0, wx1, ly1, wz1);

      const nx = -sinY * 0.25;
      const ny = 0.94;
      const nz = cosY * 0.25;
      normals.push(nx, ny, nz, nx, ny, nz);
    }

    for (let s = 0; s < segs; s++) {
      const a = vertOffset + s * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
    vertOffset += (segs + 1) * 2;
  }

  // Add a central fluffy puff tuft at the core of the cluster
  const puffGeo = new THREE.IcosahedronGeometry(0.11, 1);
  const puffPos = puffGeo.attributes.position;
  const puffNorm = puffGeo.attributes.normal;
  for (let i = 0; i < puffPos.count; i++) {
    positions.push(
      puffPos.getX(i),
      puffPos.getY(i) * 0.72,
      puffPos.getZ(i),
    );
    normals.push(puffNorm.getX(i), puffNorm.getY(i), puffNorm.getZ(i));
  }
  const puffIdx = puffGeo.getIndex();
  if (puffIdx) {
    for (let i = 0; i < puffIdx.count; i++) {
      indices.push(vertOffset + puffIdx.getX(i));
    }
  } else {
    for (let i = 0; i < puffPos.count; i += 3) {
      indices.push(vertOffset + i, vertOffset + i + 1, vertOffset + i + 2);
    }
  }
  puffGeo.dispose();
  planes.forEach((p) => p.dispose());

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function createStarShape(pointsCount: number, outerR: number, innerR: number): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < pointsCount * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i / (pointsCount * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

const ORNAMENT_NAMES = [
  ['Nebula Pearl', 'Opaline Rose & Violet'],
  ['Moonlit Filigree', 'Lavender & Icy Blue'],
  ['Celestial Dew', 'Pearl White & Cyan'],
  ['Aurora Orb', 'Pastel Pink & Iridescent Silver'],
  ['Stardust Chalice', 'Soft Lilac & Rose'],
  ['Dreamweaver Sphere', 'Holographic Pearl & Sky'],
  ['Velvet Nebula', 'Lavender Mist & Blush'],
  ['Frost Blossom', 'Icy Cyan & Milky White'],
];

export function buildChristmasTree(isSoftwareGl: boolean): TreeAssembly {
  const rand = seededRandom(20261225);
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Grounded Crystal Pedestal & Trunk
  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.36, 5.2, 20);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#4c316e'),
    roughness: 0.78,
    metalness: 0.08,
    envMapIntensity: 0.2,
  });
  const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
  trunkMesh.position.y = -0.35;
  trunkMesh.castShadow = !isSoftwareGl;
  trunkMesh.receiveShadow = true;
  root.add(trunkMesh);
  disposables.push(trunkGeo, trunkMat);

  // Sculpted satin lavender plinth at base
  const plinthPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.15, 0.0),
    new THREE.Vector2(1.06, 0.14),
    new THREE.Vector2(0.76, 0.24),
    new THREE.Vector2(0.45, 0.38),
    new THREE.Vector2(0.32, 0.56),
    new THREE.Vector2(0.0, 0.56),
  ];
  const plinthGeo = new THREE.LatheGeometry(plinthPoints, 36);
  const plinthMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#9e82c8'),
    roughness: 0.38,
    metalness: 0.18,
    clearcoat: 0.55,
    iridescence: 0.45,
    iridescenceThicknessRange: [150, 380],
    envMapIntensity: 0.35,
  });
  const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
  plinthMesh.position.y = -3.15;
  plinthMesh.receiveShadow = true;
  root.add(plinthMesh);
  disposables.push(plinthGeo, plinthMat);

  // Subtle soft lavender contact pool under tree (no blown-out white glare)
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 256;
  glowCanvas.height = 256;
  const gCtx = glowCanvas.getContext('2d');
  if (gCtx) {
    const grad = gCtx.createRadialGradient(128, 128, 6, 128, 128, 128);
    grad.addColorStop(0, 'rgba(182, 130, 218, 0.20)');
    grad.addColorStop(0.42, 'rgba(130, 88, 184, 0.10)');
    grad.addColorStop(0.75, 'rgba(82, 54, 134, 0.03)');
    grad.addColorStop(1, 'rgba(11, 7, 20, 0.0)');
    gCtx.fillStyle = grad;
    gCtx.fillRect(0, 0, 256, 256);
  }
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  const floorGlowGeo = new THREE.PlaneGeometry(8.5, 8.5);
  const floorGlowMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const floorGlow = new THREE.Mesh(floorGlowGeo, floorGlowMat);
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.y = -3.16;
  root.add(floorGlow);
  disposables.push(glowTex, floorGlowGeo, floorGlowMat);

  // 2. Fluffy Pastel Pink & Lavender Foliage Tiers (InstancedMesh)
  const foliageGeo = createFluffyFoliageClusterGeometry();
  const foliageMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    roughness: 0.82,
    metalness: 0.02,
    envMapIntensity: 0.18,
    side: THREE.DoubleSide,
  });

  // Very subtle pink rim edge accent only (no self-illumination washout)
  foliageMat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      `
      varying vec3 vFolViewDir;
      ` +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
        #include <project_vertex>
        vFolViewDir = -mvPosition.xyz;
        `,
      );
    shader.fragmentShader =
      `
      varying vec3 vFolViewDir;
      ` +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        float folFresnel = pow(1.0 - clamp(abs(dot(normalize(vFolViewDir), normal)), 0.0, 1.0), 3.2);
        totalEmissiveRadiance += vec3(0.86, 0.54, 0.76) * folFresnel * 0.065;
        `,
      );
  };

  // Generate tiered boughs with scalloped drooping branches
  const foliageData: Array<{
    home: THREE.Vector3;
    explode: THREE.Vector3;
    rot: THREE.Euler;
    scale: THREE.Vector3;
    color: THREE.Color;
  }> = [];

  const tierCount = 9;
  const treeBaseY = -2.55;
  const treeTopY = 3.15;
  const treeHeight = treeTopY - treeBaseY;

  // Soft, rich pastel lavender-pink palette with dark violet inner depth for clear shadows
  const innerShadowViolet = new THREE.Color('#5a398a');
  const midLavender = new THREE.Color('#9f76dc');
  const orchidPink = new THREE.Color('#c987c2');
  const pastelPink = new THREE.Color('#e89bc6');
  const softLilac = new THREE.Color('#cfb0ee');

  for (let t = 0; t < tierCount; t++) {
    const tierNorm = t / (tierCount - 1); // 0 = bottom, 1 = top
    const tierY = treeBaseY + tierNorm * (treeHeight - 0.35);
    const maxTierRadius = 2.68 * Math.pow(1 - tierNorm * 0.86, 0.92) + 0.16;
    const armCount = Math.max(5, Math.round(14 - tierNorm * 8));

    for (let a = 0; a < armCount; a++) {
      const armAngle =
        (a / armCount) * Math.PI * 2 + t * 0.43 + (rand() - 0.5) * 0.18;
      const stepsAlongArm = Math.max(3, Math.round(8 - tierNorm * 5));

      for (let s = 0; s < stepsAlongArm; s++) {
        const radFrac = (s + 0.45) / stepsAlongArm;
        const r = radFrac * maxTierRadius;
        const droopY = -radFrac * radFrac * (0.44 * (1 - tierNorm * 0.5));
        const subTufts = s >= stepsAlongArm - 2 ? 3 : 2;

        for (let k = 0; k < subTufts; k++) {
          const jitterAngle = armAngle + (rand() - 0.5) * (0.28 + (1 - radFrac) * 0.25);
          const jitterR = r * (0.9 + rand() * 0.2);
          const x = Math.cos(jitterAngle) * jitterR;
          const z = Math.sin(jitterAngle) * jitterR;
          const y = tierY + droopY + (rand() - 0.5) * 0.18;

          const home = new THREE.Vector3(x, y, z);

          // Explode outward radially with upward cosmic lift
          const dir = new THREE.Vector3(x, y * 0.35 + 0.2, z).normalize();
          const explodeDist = 1.45 + rand() * 1.9;
          const explode = home.clone().addScaledVector(dir, explodeDist);

          const rot = new THREE.Euler(
            0.22 + radFrac * 0.28 + (rand() - 0.5) * 0.25,
            -jitterAngle + Math.PI / 2 + (rand() - 0.5) * 0.5,
            (rand() - 0.5) * 0.3,
          );

          const baseS = (1.15 - tierNorm * 0.36) * (0.78 + rand() * 0.45);
          const scale = new THREE.Vector3(
            baseS * (0.95 + rand() * 0.2),
            baseS * (0.85 + rand() * 0.25),
            baseS * (1.0 + rand() * 0.25),
          );

          const c = new THREE.Color();
          const mixRoll = rand();
          if (radFrac < 0.42) {
            c.copy(innerShadowViolet).lerp(midLavender, radFrac * 2.0);
          } else if (mixRoll < 0.45) {
            c.copy(midLavender).lerp(orchidPink, (radFrac - 0.35) * 1.1);
          } else if (mixRoll < 0.82) {
            c.copy(orchidPink).lerp(pastelPink, Math.max(0, radFrac - 0.42) * 1.2);
          } else {
            c.copy(softLilac).lerp(pastelPink, 0.45);
          }

          foliageData.push({ home, explode, rot, scale, color: c });
        }
      }
    }
  }

  // Crown apex soft tufts
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    const r = 0.08 + rand() * 0.24;
    const y = treeTopY - 0.25 + rand() * 0.45;
    const home = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
    const explode = home.clone().add(new THREE.Vector3(Math.cos(angle) * 0.9, 1.3, Math.sin(angle) * 0.9));
    const c = new THREE.Color().copy(orchidPink).lerp(pastelPink, 0.35 + rand() * 0.45);
    foliageData.push({
      home,
      explode,
      rot: new THREE.Euler(0.3, -angle, 0),
      scale: new THREE.Vector3(0.75, 0.75, 0.75),
      color: c,
    });
  }

  const foliageCount = foliageData.length;
  const foliageMesh = new THREE.InstancedMesh(foliageGeo, foliageMat, foliageCount);
  foliageMesh.castShadow = !isSoftwareGl;
  foliageMesh.receiveShadow = true;
  foliageMesh.frustumCulled = false;

  const foliageHomePositions = new Float32Array(foliageCount * 3);
  const foliageExplodePositions = new Float32Array(foliageCount * 3);
  const foliageRotations = new Float32Array(foliageCount * 3);
  const foliageScales = new Float32Array(foliageCount * 3);

  for (let i = 0; i < foliageCount; i++) {
    const f = foliageData[i];
    foliageHomePositions[i * 3] = f.home.x;
    foliageHomePositions[i * 3 + 1] = f.home.y;
    foliageHomePositions[i * 3 + 2] = f.home.z;

    foliageExplodePositions[i * 3] = f.explode.x;
    foliageExplodePositions[i * 3 + 1] = f.explode.y;
    foliageExplodePositions[i * 3 + 2] = f.explode.z;

    foliageRotations[i * 3] = f.rot.x;
    foliageRotations[i * 3 + 1] = f.rot.y;
    foliageRotations[i * 3 + 2] = f.rot.z;

    foliageScales[i * 3] = f.scale.x;
    foliageScales[i * 3 + 1] = f.scale.y;
    foliageScales[i * 3 + 2] = f.scale.z;

    _dummy.position.copy(f.home);
    _dummy.rotation.copy(f.rot);
    _dummy.scale.copy(f.scale);
    _dummy.updateMatrix();
    foliageMesh.setMatrixAt(i, _dummy.matrix);
    foliageMesh.setColorAt(i, f.color);
  }
  foliageMesh.instanceMatrix.needsUpdate = true;
  if (foliageMesh.instanceColor) foliageMesh.instanceColor.needsUpdate = true;
  foliageMesh.computeBoundingSphere();
  root.add(foliageMesh);
  disposables.push(foliageGeo, foliageMat);

  // 3. HERO TRANSPARENT PNG ORNAMENTS (Original Uploaded Asset as Main Visual Focus)
  const textureLoader = new THREE.TextureLoader();
  const ornamentTexture = textureLoader.load(PNG_ORNAMENT_PATH);
  ornamentTexture.colorSpace = THREE.SRGBColorSpace;
  ornamentTexture.minFilter = THREE.LinearMipmapLinearFilter;
  ornamentTexture.magFilter = THREE.LinearFilter;
  ornamentTexture.anisotropy = 8;
  disposables.push(ornamentTexture);

  // Calibrate plane geometry to exact PNG aspect ratio (1230/1020) and center on the visible sphere
  const planeHeight = 2.0 / PNG_SPHERE_H_FRAC;
  const planeWidth = planeHeight * PNG_ASPECT;
  const ornPlaneGeo = new THREE.PlaneGeometry(planeWidth, planeHeight);
  ornPlaneGeo.translate(
    -(PNG_CENTER_X - 0.5) * planeWidth,
    (PNG_CENTER_Y - 0.5) * planeHeight,
    0,
  );

  const capGeo = new THREE.CylinderGeometry(0.11, 0.145, 0.13, 16);
  const ringGeo = new THREE.TorusGeometry(0.078, 0.016, 10, 20);
  const capMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#dcd4ea'),
    metalness: 0.85,
    roughness: 0.28,
    envMapIntensity: 0.55,
  });
  const proxyGeo = new THREE.SphereGeometry(1.12, 12, 10);
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });

  disposables.push(ornPlaneGeo, capGeo, ringGeo, capMat, proxyGeo, proxyMat);

  const createPngOrnamentMaterial = (flipX: boolean): THREE.ShaderMaterial =>
    new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: ornamentTexture },
        uHighlight: { value: 0 },
        uFlipX: { value: flipX ? 1.0 : 0.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        uniform float uFlipX;
        void main() {
          vUv = vec2(uFlipX > 0.5 ? (1.0 - uv.x) : uv.x, uv.y);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uHighlight;
        varying vec2 vUv;
        void main() {
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.06) discard;
          // Preserve exact original pearlescent colors without white tinting;
          // gentle exposure compensation keeps ornaments bright & crisp against the tree
          vec3 col = tex.rgb * (1.16 + uHighlight * 0.16);
          gl_FragColor = vec4(col, tex.a);
        }
      `,
      transparent: true,
      depthTest: true,
      depthWrite: true,
      side: THREE.DoubleSide,
    });

  const ornaments: OrnamentActor[] = [];
  const hitProxies: THREE.Mesh[] = [];

  // Place 30 hero PNG ornaments prominently across the tree with natural spacing & varied sizes
  const ornamentTotal = 30;
  const goldenAngle = 2.39996323;

  for (let i = 0; i < ornamentTotal; i++) {
    const frac = i / (ornamentTotal - 1); // 0 bottom -> 1 top
    const y = -2.2 + frac * 4.82;
    const coneRadiusAtY = 2.58 * Math.pow(1 - ((y - treeBaseY) / treeHeight) * 0.86, 0.92);
    // Nest slightly proud of the branch tips so ornaments stand out clearly against foliage
    const orbitR = Math.max(0.52, coneRadiusAtY * (0.94 + (i % 3) * 0.07));
    const angle = i * goldenAngle + (rand() - 0.5) * 0.22;

    const homePos = new THREE.Vector3(
      Math.cos(angle) * orbitR,
      y,
      Math.sin(angle) * orbitR,
    );

    // Outward airy galaxy constellation target when Open Palm triggers
    const radialOut = new THREE.Vector3(
      Math.cos(angle),
      0.18 + (frac - 0.45) * 0.65,
      Math.sin(angle),
    ).normalize();
    const explodeDist = 2.3 + rand() * 2.1;
    const explodePos = homePos.clone().addScaledVector(radialOut, explodeDist);

    // Prominent varied ornament sizes for rich visual depth
    const baseScale =
      0.40 - frac * 0.16 + (i % 3 === 0 ? 0.06 : i % 3 === 1 ? 0.01 : -0.02);

    const ornGroup = new THREE.Group();
    ornGroup.position.copy(homePos);
    ornGroup.scale.setScalar(baseScale);

    const billboardGroup = new THREE.Group();
    ornGroup.add(billboardGroup);

    const ornMat = createPngOrnamentMaterial(i % 2 === 1);
    disposables.push(ornMat);

    const ornamentMesh = new THREE.Mesh(ornPlaneGeo, ornMat);
    ornamentMesh.renderOrder = 3;
    billboardGroup.add(ornamentMesh);

    // Delicate silver crown cap & hanging loop aligned to top pole of the sphere
    const capMesh = new THREE.Mesh(capGeo, capMat);
    capMesh.position.set(0, 1.01, -0.02);
    billboardGroup.add(capMesh);

    const loopMesh = new THREE.Mesh(ringGeo, capMat);
    loopMesh.position.set(0, 1.13, -0.02);
    billboardGroup.add(loopMesh);

    // Raycast hit proxy on layer 1
    const ornId = `ornament-${i}`;
    const hitProxy = new THREE.Mesh(proxyGeo, proxyMat);
    hitProxy.layers.set(1);
    hitProxy.userData.ornamentId = ornId;
    ornGroup.add(hitProxy);
    hitProxies.push(hitProxy);

    // Soft glowing motion trail (12 historical vertices)
    const trailLen = 12;
    const trailPositions = new Float32Array(trailLen * 3);
    const trailHistory: THREE.Vector3[] = [];
    for (let k = 0; k < trailLen; k++) {
      trailHistory.push(homePos.clone());
      trailPositions[k * 3] = homePos.x;
      trailPositions[k * 3 + 1] = homePos.y;
      trailPositions[k * 3 + 2] = homePos.z;
    }
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(trailPositions, 3),
    );
    const trailColor = i % 2 === 0 ? '#e69cd0' : '#b7a1ec';
    const trailMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(trailColor),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    trailLine.frustumCulled = false;
    root.add(trailLine);
    disposables.push(trailGeo, trailMat);

    root.add(ornGroup);

    const [name, paletteName] = ORNAMENT_NAMES[i % ORNAMENT_NAMES.length];
    const sizeLabel =
      baseScale > 0.38 ? 'Grand Sphere' : baseScale > 0.29 ? 'Classic Orb' : 'Petite Jewel';

    ornaments.push({
      info: {
        id: ornId,
        name: `${name} #${i + 1}`,
        paletteName,
        sizeLabel,
        detailNote: 'Sculptural hollow pearlescent ornament with oval portals',
      },
      group: ornGroup,
      billboardGroup,
      ornamentMesh,
      hitProxy,
      material: ornMat,
      homePos,
      explodePos,
      currentPos: homePos.clone(),
      velocity: new THREE.Vector3(),
      baseScale,
      phase: rand() * Math.PI * 2,
      highlight: 0,
      trailPositions,
      trailGeometry: trailGeo,
      trailMaterial: trailMat,
      trailLine,
      trailHistory,
    });
  }

  // 4. Delicate Pearl Chains (Spiraling Catenary Garlands)
  const pearlCount = 260;
  const pearlGeo = new THREE.SphereGeometry(0.032, 12, 10);
  const pearlMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dfc8ea'),
    roughness: 0.3,
    metalness: 0.08,
    clearcoat: 0.6,
    iridescence: 0.55,
    iridescenceThicknessRange: [150, 380],
    envMapIntensity: 0.32,
  });
  const pearlGarlandMesh = new THREE.InstancedMesh(pearlGeo, pearlMat, pearlCount);
  pearlGarlandMesh.frustumCulled = false;
  const pearlHomePositions = new Float32Array(pearlCount * 3);
  const pearlExplodePositions = new Float32Array(pearlCount * 3);

  for (let i = 0; i < pearlCount; i++) {
    const t = i / (pearlCount - 1);
    const turns = 4.6;
    const angle = t * Math.PI * 2 * turns;
    const yBase = treeBaseY + 0.35 + t * (treeHeight - 0.85);
    const sag = -Math.abs(Math.sin(angle * 3.0)) * 0.14;
    const y = yBase + sag;
    const rAtY =
      2.52 * Math.pow(1 - ((yBase - treeBaseY) / treeHeight) * 0.86, 0.92) + 0.08;

    const hx = Math.cos(angle) * rAtY;
    const hz = Math.sin(angle) * rAtY;
    pearlHomePositions[i * 3] = hx;
    pearlHomePositions[i * 3 + 1] = y;
    pearlHomePositions[i * 3 + 2] = hz;

    const exDir = new THREE.Vector3(hx, y * 0.3 + 0.25, hz).normalize();
    const exDist = 1.9 + (i % 7) * 0.18;
    pearlExplodePositions[i * 3] = hx + exDir.x * exDist;
    pearlExplodePositions[i * 3 + 1] = y + exDir.y * exDist;
    pearlExplodePositions[i * 3 + 2] = hz + exDir.z * exDist;

    _dummy.position.set(hx, y, hz);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.setScalar(0.85 + Math.sin(i * 0.7) * 0.22);
    _dummy.updateMatrix();
    pearlGarlandMesh.setMatrixAt(i, _dummy.matrix);
  }
  pearlGarlandMesh.instanceMatrix.needsUpdate = true;
  pearlGarlandMesh.computeBoundingSphere();
  root.add(pearlGarlandMesh);
  disposables.push(pearlGeo, pearlMat);

  // 5. Transparent Crystal Droplets
  const dropletsGroup = new THREE.Group();
  const dropletGeo = new THREE.OctahedronGeometry(0.085, 0);
  dropletGeo.scale(0.55, 1.95, 0.55);
  const dropletMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dff4ff'),
    roughness: 0.05,
    metalness: 0.0,
    clearcoat: 1.0,
    iridescence: 0.85,
    transmission: isSoftwareGl ? 0 : 0.88,
    thickness: 0.25,
    ior: 1.56,
    transparent: true,
    opacity: isSoftwareGl ? 0.55 : 0.95,
  });
  for (let i = 0; i < 22; i++) {
    const frac = i / 22;
    const y = -2.1 + frac * 4.4;
    const r =
      2.48 * Math.pow(1 - ((y - treeBaseY) / treeHeight) * 0.86, 0.92) + 0.1;
    const angle = i * 1.95 + 0.7;
    const drop = new THREE.Mesh(dropletGeo, dropletMat);
    drop.position.set(Math.cos(angle) * r, y - 0.15, Math.sin(angle) * r);
    drop.userData.homePos = drop.position.clone();
    drop.userData.explodePos = drop.position
      .clone()
      .add(new THREE.Vector3(Math.cos(angle) * 1.8, 0.4, Math.sin(angle) * 1.8));
    drop.userData.phase = rand() * Math.PI * 2;
    dropletsGroup.add(drop);
  }
  root.add(dropletsGroup);
  disposables.push(dropletGeo, dropletMat);

  // 6. Tiny Holographic Stars scattered on branches
  const miniStarsGroup = new THREE.Group();
  const miniStarShape = createStarShape(4, 0.085, 0.032);
  const miniStarGeo = new THREE.ExtrudeGeometry(miniStarShape, {
    depth: 0.02,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  miniStarGeo.center();
  const miniStarMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e9b6dc'),
    emissive: new THREE.Color('#b667cb'),
    emissiveIntensity: 0.2,
    roughness: 0.25,
    metalness: 0.5,
    iridescence: 0.7,
    iridescenceThicknessRange: [160, 440],
    envMapIntensity: 0.45,
  });
  for (let i = 0; i < 26; i++) {
    const frac = i / 26;
    const y = -2.2 + frac * 4.9;
    const r =
      2.42 * Math.pow(1 - ((y - treeBaseY) / treeHeight) * 0.86, 0.92) + 0.12;
    const angle = i * 2.75 + 1.1;
    const star = new THREE.Mesh(miniStarGeo, miniStarMat);
    star.position.set(Math.cos(angle) * r, y + 0.05, Math.sin(angle) * r);
    star.rotation.y = -angle;
    star.userData.homePos = star.position.clone();
    star.userData.explodePos = star.position
      .clone()
      .add(new THREE.Vector3(Math.cos(angle) * 2.2, 0.8, Math.sin(angle) * 2.2));
    star.userData.phase = rand() * Math.PI * 2;
    miniStarsGroup.add(star);
  }
  root.add(miniStarsGroup);
  disposables.push(miniStarGeo, miniStarMat);

  // 7. Soft Glowing Fairy Lights (controlled micro-sparkles)
  const fairyCount = 84;
  const fairyGeo = new THREE.SphereGeometry(0.025, 10, 8);
  const fairyMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffffff'),
    toneMapped: true,
  });
  const fairyLightsMesh = new THREE.InstancedMesh(fairyGeo, fairyMat, fairyCount);
  fairyLightsMesh.frustumCulled = false;
  const fairyHomePositions = new Float32Array(fairyCount * 3);
  const fairyExplodePositions = new Float32Array(fairyCount * 3);
  const fairyPhases = new Float32Array(fairyCount);

  const fairyPalette = [
    new THREE.Color('#f7a4cf').multiplyScalar(1.25),
    new THREE.Color('#c89ef5').multiplyScalar(1.2),
    new THREE.Color('#9cd8f5').multiplyScalar(1.2),
    new THREE.Color('#f6d2ea').multiplyScalar(1.25),
  ];

  for (let i = 0; i < fairyCount; i++) {
    const t = i / (fairyCount - 1);
    const angle = t * Math.PI * 2 * 7.5 + rand() * 0.35;
    const y = treeBaseY + 0.25 + t * (treeHeight - 0.55);
    const r =
      2.48 * Math.pow(1 - ((y - treeBaseY) / treeHeight) * 0.86, 0.92) * (0.85 + rand() * 0.18);

    const fx = Math.cos(angle) * r;
    const fz = Math.sin(angle) * r;
    fairyHomePositions[i * 3] = fx;
    fairyHomePositions[i * 3 + 1] = y;
    fairyHomePositions[i * 3 + 2] = fz;

    const fDir = new THREE.Vector3(fx, y * 0.4 + 0.2, fz).normalize();
    const fDist = 1.6 + rand() * 2.2;
    fairyExplodePositions[i * 3] = fx + fDir.x * fDist;
    fairyExplodePositions[i * 3 + 1] = y + fDir.y * fDist;
    fairyExplodePositions[i * 3 + 2] = fz + fDir.z * fDist;
    fairyPhases[i] = rand() * Math.PI * 2;

    _dummy.position.set(fx, y, fz);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    fairyLightsMesh.setMatrixAt(i, _dummy.matrix);
    fairyLightsMesh.setColorAt(i, fairyPalette[i % fairyPalette.length]);
  }
  fairyLightsMesh.instanceMatrix.needsUpdate = true;
  if (fairyLightsMesh.instanceColor) fairyLightsMesh.instanceColor.needsUpdate = true;
  fairyLightsMesh.computeBoundingSphere();
  root.add(fairyLightsMesh);
  disposables.push(fairyGeo, fairyMat);

  // 8. Glowing Holographic Star Topper (Balanced luminance, not blown out)
  const starTopper = new THREE.Group();
  starTopper.position.set(0, 3.62, 0);

  const topperShape = createStarShape(8, 0.46, 0.18);
  const topperGeo = new THREE.ExtrudeGeometry(topperShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 3,
  });
  topperGeo.center();
  const topperMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#f0c8eb'),
    emissive: new THREE.Color('#c86db0'),
    emissiveIntensity: 0.35,
    roughness: 0.18,
    metalness: 0.25,
    clearcoat: 0.8,
    iridescence: 0.85,
    iridescenceThicknessRange: [180, 500],
    envMapIntensity: 0.45,
  });
  const topperMain = new THREE.Mesh(topperGeo, topperMat);
  starTopper.add(topperMain);

  const topperCoreGeo = new THREE.OctahedronGeometry(0.15, 1);
  const topperCoreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#f5cbe9'),
    toneMapped: true,
  });
  const topperCore = new THREE.Mesh(topperCoreGeo, topperCoreMat);
  starTopper.add(topperCore);

  const haloRingGeo = new THREE.TorusGeometry(0.54, 0.011, 10, 48);
  const haloRingMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#c9b2ea'),
    transparent: true,
    opacity: 0.48,
  });
  const haloRingA = new THREE.Mesh(haloRingGeo, haloRingMat);
  haloRingA.rotation.x = Math.PI / 3;
  const haloRingB = new THREE.Mesh(haloRingGeo, haloRingMat);
  haloRingB.rotation.y = Math.PI / 3;
  haloRingB.scale.setScalar(0.82);
  starTopper.add(haloRingA, haloRingB);

  const topperLight = new THREE.PointLight('#e6a8dc', 0.85, 6.0, 1.8);
  starTopper.add(topperLight);

  root.add(starTopper);
  disposables.push(
    topperGeo,
    topperMat,
    topperCoreGeo,
    topperCoreMat,
    haloRingGeo,
    haloRingMat,
  );

  // Smoothed explosion state
  let currentExplode = 0;

  const update = (
    elapsed: number,
    dt: number,
    camera: THREE.Camera,
    explodeTarget: number,
    selectedOrnamentId: string | null,
    grabWorldOffset: THREE.Vector3 | null,
    isGrabbing: boolean,
  ) => {
    const safeDt = Math.min(dt, 0.05);
    currentExplode = THREE.MathUtils.damp(currentExplode, explodeTarget, 4.2, safeDt);

    // Animate foliage gently breathing & expanding on Open Palm
    for (let i = 0; i < foliageCount; i++) {
      const i3 = i * 3;
      const hx = foliageHomePositions[i3];
      const hy = foliageHomePositions[i3 + 1];
      const hz = foliageHomePositions[i3 + 2];

      const ex = foliageExplodePositions[i3];
      const ey = foliageExplodePositions[i3 + 1];
      const ez = foliageExplodePositions[i3 + 2];

      const sway = Math.sin(elapsed * 1.1 + i * 0.13) * (0.015 + currentExplode * 0.08);
      _vecA.set(
        THREE.MathUtils.lerp(hx, ex, currentExplode) + sway,
        THREE.MathUtils.lerp(hy, ey, currentExplode) + Math.cos(elapsed * 0.9 + i * 0.17) * 0.015,
        THREE.MathUtils.lerp(hz, ez, currentExplode),
      );
      _euler.set(
        foliageRotations[i3],
        foliageRotations[i3 + 1] + currentExplode * Math.sin(i) * 0.45,
        foliageRotations[i3 + 2],
      );
      _quat.setFromEuler(_euler);
      const scaleFade = 1 - currentExplode * 0.22;
      _scale.set(
        foliageScales[i3] * scaleFade,
        foliageScales[i3 + 1] * scaleFade,
        foliageScales[i3 + 2] * scaleFade,
      );
      _dummy.position.copy(_vecA);
      _dummy.quaternion.copy(_quat);
      _dummy.scale.copy(_scale);
      _dummy.updateMatrix();
      foliageMesh.setMatrixAt(i, _dummy.matrix);
    }
    foliageMesh.instanceMatrix.needsUpdate = true;

    // Animate pearl garlands
    for (let i = 0; i < pearlCount; i++) {
      const i3 = i * 3;
      const px = THREE.MathUtils.lerp(
        pearlHomePositions[i3],
        pearlExplodePositions[i3],
        currentExplode,
      );
      const py =
        THREE.MathUtils.lerp(
          pearlHomePositions[i3 + 1],
          pearlExplodePositions[i3 + 1],
          currentExplode,
        ) +
        Math.sin(elapsed * 1.4 + i * 0.2) * (0.01 + currentExplode * 0.08);
      const pz = THREE.MathUtils.lerp(
        pearlHomePositions[i3 + 2],
        pearlExplodePositions[i3 + 2],
        currentExplode,
      );
      _dummy.position.set(px, py, pz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(0.85 + Math.sin(i * 0.7) * 0.2);
      _dummy.updateMatrix();
      pearlGarlandMesh.setMatrixAt(i, _dummy.matrix);
    }
    pearlGarlandMesh.instanceMatrix.needsUpdate = true;

    // Animate fairy lights twinkling
    for (let i = 0; i < fairyCount; i++) {
      const i3 = i * 3;
      const fx = THREE.MathUtils.lerp(
        fairyHomePositions[i3],
        fairyExplodePositions[i3],
        currentExplode,
      );
      const fy =
        THREE.MathUtils.lerp(
          fairyHomePositions[i3 + 1],
          fairyExplodePositions[i3 + 1],
          currentExplode,
        ) +
        Math.sin(elapsed * 1.6 + fairyPhases[i]) * (0.015 + currentExplode * 0.1);
      const fz = THREE.MathUtils.lerp(
        fairyHomePositions[i3 + 2],
        fairyExplodePositions[i3 + 2],
        currentExplode,
      );
      const twinkle = 0.65 + 0.55 * Math.sin(elapsed * 3.1 + fairyPhases[i] * 2.0);
      _dummy.position.set(fx, fy, fz);
      _dummy.scale.setScalar(twinkle * (1 + currentExplode * 0.35));
      _dummy.updateMatrix();
      fairyLightsMesh.setMatrixAt(i, _dummy.matrix);
    }
    fairyLightsMesh.instanceMatrix.needsUpdate = true;

    // Animate droplets & mini stars
    dropletsGroup.children.forEach((child) => {
      const h = child.userData.homePos as THREE.Vector3;
      const e = child.userData.explodePos as THREE.Vector3;
      const ph = child.userData.phase as number;
      child.position.lerpVectors(h, e, currentExplode);
      child.position.y += Math.sin(elapsed * 1.5 + ph) * 0.03;
      child.rotation.y = elapsed * 0.4 + ph;
    });

    miniStarsGroup.children.forEach((child) => {
      const h = child.userData.homePos as THREE.Vector3;
      const e = child.userData.explodePos as THREE.Vector3;
      const ph = child.userData.phase as number;
      child.position.lerpVectors(h, e, currentExplode);
      child.position.y += Math.cos(elapsed * 1.7 + ph) * 0.04;
      child.rotation.z = Math.sin(elapsed * 1.2 + ph) * 0.25;
      child.rotation.y += safeDt * 0.8;
    });

    // Animate Star Topper (soft luminance)
    starTopper.position.y = 3.62 + currentExplode * 0.9 + Math.sin(elapsed * 1.5) * 0.04;
    topperMain.rotation.y = elapsed * 0.55;
    haloRingA.rotation.z = elapsed * 0.7;
    haloRingB.rotation.x = -elapsed * 0.55;
    topperLight.intensity = 0.8 + Math.sin(elapsed * 2.4) * 0.15;

    // Precompute inverse world quaternion of tree root for smooth camera-facing billboards
    root.getWorldQuaternion(_invRootQuat).invert();

    // Animate Hero PNG Ornaments with spring-damper physics + trails
    for (let i = 0; i < ornaments.length; i++) {
      const orn = ornaments[i];
      const isSelected = orn.info.id === selectedOrnamentId;

      // Target position from assembly/explosion state
      _vecA.lerpVectors(orn.homePos, orn.explodePos, currentExplode);

      // Gentle floating bob
      const floatAmp = 0.025 + currentExplode * 0.14;
      _vecA.y += Math.sin(elapsed * 1.35 + orn.phase) * floatAmp;
      _vecA.x += Math.cos(elapsed * 0.95 + orn.phase * 1.3) * (currentExplode * 0.08);

      // If user is pinching & dragging this selected ornament, pull toward grab offset
      if (isSelected && isGrabbing && grabWorldOffset) {
        _vecA.add(grabWorldOffset);
      }

      // Second-order spring physics (snappy magnetic reassembly on Fist, airy on Open Palm)
      const stiffness = explodeTarget < 0.5 ? 24.0 : 12.0;
      const damping = explodeTarget < 0.5 ? 7.8 : 4.6;
      _vecB.subVectors(_vecA, orn.currentPos);
      orn.velocity.addScaledVector(_vecB, stiffness * safeDt);
      orn.velocity.multiplyScalar(Math.exp(-damping * safeDt));
      orn.currentPos.addScaledVector(orn.velocity, safeDt);

      orn.group.position.copy(orn.currentPos);

      // Orient PNG ornament billboard cleanly toward camera with delicate suspended sway
      orn.billboardGroup.quaternion
        .copy(_invRootQuat)
        .multiply(camera.quaternion);
      orn.billboardGroup.rotateZ(Math.sin(elapsed * 1.05 + orn.phase) * 0.05);

      // Highlight & subtle scale boost when inspected
      orn.highlight = THREE.MathUtils.damp(
        orn.highlight,
        isSelected ? 1 : 0,
        7.5,
        safeDt,
      );
      const targetScale = orn.baseScale * (1 + orn.highlight * 0.28 + currentExplode * 0.12);
      orn.group.scale.setScalar(
        THREE.MathUtils.damp(orn.group.scale.x, targetScale, 8, safeDt),
      );

      // Update PNG ornament highlight uniform
      orn.material.uniforms.uHighlight.value = orn.highlight;

      // Update soft glowing motion trail
      const speed = orn.velocity.length();
      for (let t = orn.trailHistory.length - 1; t > 0; t--) {
        orn.trailHistory[t].lerp(orn.trailHistory[t - 1], 0.55);
      }
      orn.trailHistory[0].copy(orn.currentPos);

      for (let t = 0; t < orn.trailHistory.length; t++) {
        orn.trailPositions[t * 3] = orn.trailHistory[t].x;
        orn.trailPositions[t * 3 + 1] = orn.trailHistory[t].y;
        orn.trailPositions[t * 3 + 2] = orn.trailHistory[t].z;
      }
      orn.trailGeometry.attributes.position.needsUpdate = true;
      orn.trailMaterial.opacity = THREE.MathUtils.clamp(speed * 0.25, 0, 0.58);
    }
  };

  const dispose = () => {
    disposables.forEach((d) => d.dispose());
  };

  return {
    root,
    foliageMesh,
    foliageHomePositions,
    foliageExplodePositions,
    foliageRotations,
    foliageScales,
    pearlGarlandMesh,
    pearlHomePositions,
    pearlExplodePositions,
    fairyLightsMesh,
    fairyHomePositions,
    fairyExplodePositions,
    fairyPhases,
    dropletsGroup,
    miniStarsGroup,
    starTopper,
    ornaments,
    hitProxies,
    update,
    dispose,
  };
}
