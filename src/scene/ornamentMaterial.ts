import * as THREE from 'three';

export interface PearlescentMaterialOptions {
  isSoftwareGl: boolean;
  seed?: number;
  tintHex?: string;
}

export function createPearlescentOrnamentMaterial(
  options: PearlescentMaterialOptions,
): THREE.MeshPhysicalMaterial {
  const { isSoftwareGl, seed = 0, tintHex = '#f7efff' } = options;

  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(tintHex),
    roughness: 0.14,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
    iridescence: 1.0,
    iridescenceIOR: 1.42,
    iridescenceThicknessRange: [190, 560],
    sheen: 0.75,
    sheenColor: new THREE.Color('#f7c6eb'),
    sheenRoughness: 0.28,
    transmission: isSoftwareGl ? 0 : 0.72,
    thickness: 0.7,
    ior: 1.48,
    attenuationColor: new THREE.Color('#e6d2ff'),
    attenuationDistance: 1.65,
    transparent: true,
    opacity: isSoftwareGl ? 0.86 : 0.96,
    envMapIntensity: 1.45,
  });

  material.userData.seed = seed;
  material.userData.timeUniform = { value: 0 };
  material.userData.highlightUniform = { value: 0 };

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = material.userData.timeUniform;
    shader.uniforms.uSeed = { value: seed };
    shader.uniforms.uHighlight = material.userData.highlightUniform;

    shader.vertexShader =
      `
      varying vec3 vOrnObjPos;
      varying vec3 vOrnObjNorm;
      varying vec3 vOrnViewPos;
      ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vOrnObjPos = transformed;
        vOrnObjNorm = normal;
        vOrnViewPos = -(modelViewMatrix * vec4(transformed, 1.0)).xyz;
        `,
      );

    shader.fragmentShader =
      `
      varying vec3 vOrnObjPos;
      varying vec3 vOrnObjNorm;
      varying vec3 vOrnViewPos;
      uniform float uTime;
      uniform float uSeed;
      uniform float uHighlight;

      float ornHash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float ornNoise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(
            mix(ornHash(i + vec3(0,0,0)), ornHash(i + vec3(1,0,0)), f.x),
            mix(ornHash(i + vec3(0,1,0)), ornHash(i + vec3(1,1,0)), f.x),
            f.y
          ),
          mix(
            mix(ornHash(i + vec3(0,0,1)), ornHash(i + vec3(1,0,1)), f.x),
            mix(ornHash(i + vec3(0,1,1)), ornHash(i + vec3(1,1,1)), f.x),
            f.y
          ),
          f.z
        );
      }

      float ornFbm(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * ornNoise(p);
          p = p * 2.04 + vec3(1.7, 9.2, 4.3);
          a *= 0.5;
        }
        return v;
      }

      // Organic cloud-scroll swirl pattern matching carved pearlescent glass
      float ornScrollHeight(vec3 p, float seedVal) {
        vec3 q = p * 2.7 + vec3(seedVal * 1.37, seedVal * 0.83, -seedVal * 1.11);
        float warp1 = ornFbm(q);
        float warp2 = ornFbm(q + vec3(warp1 * 2.3 + 1.4, -warp1 * 1.9, warp1 * 1.5));
        // Spiral ridges like delicate embossed cloud scrolls
        float curl = sin((q.x + warp2 * 3.1) * 3.2) * cos((q.y - warp1 * 2.8) * 3.0);
        float ridge = smoothstep(-0.35, 0.75, curl) * 0.65 + warp2 * 0.35;
        return ridge;
      }

      vec3 ornPerturbNormal(vec3 surfPos, vec3 surfNorm, float heightVal, float bumpScale) {
        vec3 dPosX = dFdx(surfPos);
        vec3 dPosY = dFdy(surfPos);
        float dHx = dFdx(heightVal) * bumpScale;
        float dHy = dFdy(heightVal) * bumpScale;

        vec3 R1 = cross(dPosY, surfNorm);
        vec3 R2 = cross(surfNorm, dPosX);
        float det = dot(dPosX, R1);
        if (abs(det) < 1e-8) return surfNorm;
        vec3 grad = sign(det) * (dHx * R1 + dHy * R2);
        return normalize(abs(det) * surfNorm - grad);
      }
      ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
          #include <color_fragment>
          vec3 dirP = normalize(vOrnObjPos + 1e-5);
          float swirlH = ornScrollHeight(dirP, uSeed);
          float swirlB = ornFbm(dirP * 3.4 + vec3(swirlH * 1.8, uSeed * 0.7, 2.1));

          // Milky pearl base + pastel pink, lavender, icy cyan, pale blue swirls
          vec3 pearlWhite = vec3(0.98, 0.96, 1.0);
          vec3 babyPink = vec3(0.99, 0.74, 0.89);
          vec3 pastelLavender = vec3(0.81, 0.72, 0.99);
          vec3 icyCyan = vec3(0.68, 0.93, 0.99);
          vec3 paleBlue = vec3(0.75, 0.85, 1.0);

          float flow = fract(swirlB * 1.85 + swirlH * 0.65 + uSeed * 0.13);
          vec3 iridTint = mix(babyPink, pastelLavender, smoothstep(0.05, 0.38, flow));
          iridTint = mix(iridTint, icyCyan, smoothstep(0.36, 0.68, flow));
          iridTint = mix(iridTint, paleBlue, smoothstep(0.65, 0.92, flow));

          // Soft milky pearl blend with subtle ridge highlights
          vec3 swirlColor = mix(pearlWhite, iridTint, 0.52 + 0.22 * sin(swirlH * 6.283));
          swirlColor = mix(swirlColor * 0.93, swirlColor * 1.06, smoothstep(0.25, 0.8, swirlH));

          // Inner concave wall picks up richer violet-pink galaxy reflection
          float radialR = length(vOrnObjPos);
          float innerMask = 1.0 - smoothstep(0.75, 0.90, radialR);
          vec3 innerGalaxyTint = mix(vec3(0.62, 0.45, 0.94), vec3(0.95, 0.62, 0.85), swirlB);
          diffuseColor.rgb *= mix(swirlColor, innerGalaxyTint, innerMask * 0.58);
          `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
          #include <normal_fragment_maps>
          float carvedHeight = ornScrollHeight(normalize(vOrnObjPos + 1e-5), uSeed);
          float radialForBump = length(vOrnObjPos);
          float outerMask = smoothstep(0.78, 0.95, radialForBump);
          normal = ornPerturbNormal(-vOrnViewPos, normal, carvedHeight, 0.042 * outerMask + 0.015);
          `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
          #include <emissivemap_fragment>
          vec3 viewDirOrn = normalize(vOrnViewPos);
          float fresnelOrn = pow(1.0 - clamp(abs(dot(viewDirOrn, normal)), 0.0, 1.0), 2.4);
          float radialEm = length(vOrnObjPos);
          float innerWallEm = 1.0 - smoothstep(0.75, 0.89, radialEm);
          float swirlEm = ornScrollHeight(normalize(vOrnObjPos + 1e-5), uSeed);

          vec3 rimGlowColor = mix(vec3(0.96, 0.66, 0.88), vec3(0.65, 0.88, 1.0), swirlEm);
          vec3 innerGlowColor = mix(vec3(0.55, 0.34, 0.92), vec3(0.96, 0.54, 0.82), swirlEm);

          totalEmissiveRadiance += rimGlowColor * fresnelOrn * (0.28 + uHighlight * 0.55);
          totalEmissiveRadiance += innerGlowColor * innerWallEm * (0.24 + 0.14 * sin(uTime * 1.4 + uSeed));
          totalEmissiveRadiance += vec3(0.96, 0.78, 0.99) * uHighlight * 0.14;
          `,
        );
  };

  material.customProgramCacheKey = () =>
    `pearlescent-ornament-${isSoftwareGl ? 'sw' : 'hw'}-${seed.toFixed(2)}`;

  return material;
}

export interface GalaxyCoreHandle {
  group: THREE.Group;
  update: (elapsed: number, highlight: number) => void;
  dispose: () => void;
}

const SHARED_CORE_SPHERE = new THREE.SphereGeometry(0.52, 28, 24);

export function createGalaxyCoreGroup(seed: number): GalaxyCoreHandle {
  const group = new THREE.Group();

  const nebulaUniforms = {
    uTime: { value: 0 },
    uSeed: { value: seed },
    uHighlight: { value: 0 },
  };

  const nebulaMat = new THREE.ShaderMaterial({
    uniforms: nebulaUniforms,
    vertexShader: `
      varying vec3 vPos;
      varying vec3 vNorm;
      varying vec3 vView;
      void main() {
        vPos = position;
        vNorm = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vView = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vPos;
      varying vec3 vNorm;
      varying vec3 vView;
      uniform float uTime;
      uniform float uSeed;
      uniform float uHighlight;

      float gHash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float gNoise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(gHash(i), gHash(i + vec3(1,0,0)), f.x),
              mix(gHash(i + vec3(0,1,0)), gHash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(gHash(i + vec3(0,0,1)), gHash(i + vec3(1,0,1)), f.x),
              mix(gHash(i + vec3(0,1,1)), gHash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }

      float gFbm(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * gNoise(p);
          p = p * 2.1 + vec3(2.3, 1.1, 3.7);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 p = normalize(vPos) * 2.6 + vec3(uTime * 0.14 + uSeed, -uTime * 0.1, uSeed * 0.6);
        float n1 = gFbm(p);
        float n2 = gFbm(p + vec3(n1 * 2.1, -n1 * 1.4, n1 * 1.7));

        vec3 deepViolet = vec3(0.24, 0.11, 0.48);
        vec3 rosePink = vec3(0.96, 0.52, 0.84);
        vec3 lavender = vec3(0.72, 0.56, 0.99);
        vec3 icyBlue = vec3(0.54, 0.88, 1.0);

        vec3 col = mix(deepViolet, lavender, smoothstep(0.25, 0.65, n1));
        col = mix(col, rosePink, smoothstep(0.45, 0.82, n2));
        col = mix(col, icyBlue, smoothstep(0.62, 0.92, n1 * n2 * 1.9));

        float viewDot = abs(dot(normalize(vView), normalize(vNorm)));
        float coreGlow = pow(viewDot, 0.75);
        float sparkle = pow(gNoise(normalize(vPos) * 18.0 + uTime * 0.45), 10.0) * 2.4;

        vec3 finalCol = col * (0.85 + 0.45 * coreGlow + uHighlight * 0.45) + vec3(0.95, 0.92, 1.0) * sparkle;
        float alpha = clamp(0.42 + 0.52 * coreGlow, 0.0, 0.94);
        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const nebulaMesh = new THREE.Mesh(SHARED_CORE_SPHERE, nebulaMat);
  nebulaMesh.renderOrder = 1;
  group.add(nebulaMesh);

  // Tiny twinkling stars inside the hollow cavity
  const starCount = 26;
  const starPos = new Float32Array(starCount * 3);
  const starPhases = new Float32Array(starCount);
  for (let i = 0; i < starCount; i++) {
    const theta = ((seed * 7.13 + i * 2.39996) % (Math.PI * 2));
    const cosPhi = 1 - 2 * ((i + 0.5) / starCount);
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
    const r = 0.22 + ((i * 0.618033) % 1) * 0.36;
    starPos[i * 3] = r * sinPhi * Math.cos(theta);
    starPos[i * 3 + 1] = r * cosPhi;
    starPos[i * 3 + 2] = r * sinPhi * Math.sin(theta);
    starPhases[i] = seed + i * 0.91;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));

  const starUniforms = {
    uTime: { value: 0 },
  };
  const starMat = new THREE.ShaderMaterial({
    uniforms: starUniforms,
    vertexShader: `
      attribute float aPhase;
      varying float vPhase;
      uniform float uTime;
      void main() {
        vPhase = aPhase;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float twinkle = 0.7 + 0.45 * sin(uTime * 2.8 + aPhase * 5.0);
        gl_PointSize = clamp((16.0 * twinkle) / max(0.4, -mv.z), 2.0, 9.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying float vPhase;
      uniform float uTime;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c) * 2.0;
        if (d > 1.0) discard;
        float glow = pow(1.0 - d, 2.2);
        vec3 starCol = mix(vec3(1.0, 0.85, 0.96), vec3(0.75, 0.93, 1.0), 0.5 + 0.5 * sin(vPhase));
        gl_FragColor = vec4(starCol * 1.4, glow);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const stars = new THREE.Points(starGeo, starMat);
  stars.renderOrder = 2;
  group.add(stars);

  return {
    group,
    update: (elapsed: number, highlight: number) => {
      nebulaUniforms.uTime.value = elapsed;
      nebulaUniforms.uHighlight.value = highlight;
      starUniforms.uTime.value = elapsed;
      group.rotation.y = elapsed * 0.25 + seed;
      group.rotation.x = Math.sin(elapsed * 0.18 + seed) * 0.2;
    },
    dispose: () => {
      nebulaMat.dispose();
      starGeo.dispose();
      starMat.dispose();
    },
  };
}
