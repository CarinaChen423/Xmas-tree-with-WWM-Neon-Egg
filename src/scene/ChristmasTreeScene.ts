import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildChristmasTree, OrnamentActor, TreeAssembly } from './treeBuilder';
import { HandTrackingState, OrnamentInfo } from '../types/christmas';

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _ndc = new THREE.Vector2();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface ChristmasSceneCallbacks {
  onSelectOrnament?: (info: OrnamentInfo | null) => void;
  onExplodeChange?: (exploded: boolean) => void;
  onContextLost?: (lost: boolean) => void;
}

export class ChristmasTreeScene {
  private container: HTMLElement;
  private callbacks: ChristmasSceneCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private tree: TreeAssembly;
  private envRT: THREE.WebGLRenderTarget;

  // Ambient snow & sparkle particles
  private snowGeo: THREE.BufferGeometry;
  private snowMat: THREE.ShaderMaterial;
  private snowPositions: Float32Array;
  private snowVelocities: Float32Array;
  private snowCount = 820;

  // Distant starfield dome
  private bgStarGeo: THREE.BufferGeometry;
  private bgStarMat: THREE.ShaderMaterial;
  private backdropGeo: THREE.SphereGeometry;
  private backdropMat: THREE.ShaderMaterial;

  // Interaction & animation state
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private raycaster = new THREE.Raycaster();
  private explodeTarget = 0;
  private treeYawVel = 0.08;
  private zoomDistanceTarget = 10.4;
  private elevationTarget = 1.15;
  private treeScaleTarget = 1.0;

  private selectedOrnament: OrnamentActor | null = null;
  private isPinchGrabbing = false;
  private pinchStartHand = { x: 0, y: 0 };
  private grabOffset = new THREE.Vector3();
  private handWind = new THREE.Vector2();
  private lastGesture: HandTrackingState['activeGesture'] = 'none';
  private pointerDownPos = { x: 0, y: 0 };

  // Default home camera framing
  private readonly homeCamPos = new THREE.Vector3(0, 1.15, 10.4);
  private readonly homeTarget = new THREE.Vector3(0, 0.35, 0);
  private userOrbiting = false;
  private returningToTree = false;

  constructor(container: HTMLElement, callbacks: ChristmasSceneCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.78;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#090512');
    this.scene.fog = new THREE.FogExp2('#0c0618', 0.022);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 140);
    this.camera.position.copy(this.homeCamPos);

    // Subtle studio environment reflections (restrained so branches never wash out)
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.25;
    pmremGenerator.dispose();

    // Dreamy dark-purple twilight sky dome (atmospheric, never bright)
    this.backdropGeo = new THREE.SphereGeometry(58, 32, 24);
    this.backdropMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vWorldPos;
        uniform float uTime;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 zenith = vec3(0.028, 0.015, 0.06);
          vec3 mid = vec3(0.075, 0.038, 0.145);
          vec3 horizon = vec3(0.135, 0.06, 0.185);
          vec3 col = mix(horizon, mid, smoothstep(0.28, 0.62, h));
          col = mix(col, zenith, smoothstep(0.62, 0.96, h));

          // Subtle purple atmospheric mist ribbon
          float ribbon = sin(dir.x * 3.2 + dir.z * 2.4 + uTime * 0.08) * cos(dir.y * 4.0);
          col += vec3(0.09, 0.035, 0.12) * smoothstep(0.3, 0.95, ribbon) * 0.3;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const backdropMesh = new THREE.Mesh(this.backdropGeo, this.backdropMat);
    this.scene.add(backdropMesh);

    // Balanced 3-tier lighting hierarchy:
    // Soft lavender ambient + warm pastel key + pink rim light for branch separation
    const ambientLight = new THREE.AmbientLight('#8e6ec2', 0.14);
    this.scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight('#bfa2eb', '#180d2c', 0.45);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#f4d2e8', 0.95);
    keyLight.position.set(5.5, 8.5, 6.5);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 26;
    keyLight.shadow.camera.left = -5;
    keyLight.shadow.camera.right = 5;
    keyLight.shadow.camera.top = 6;
    keyLight.shadow.camera.bottom = -5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    // Subtle pink rim lighting around the tree silhouette
    const pinkRimLight = new THREE.DirectionalLight('#f48fb8', 0.68);
    pinkRimLight.position.set(-6.0, 4.2, -5.2);
    this.scene.add(pinkRimLight);

    const coolAccentRim = new THREE.DirectionalLight('#9ec5ff', 0.35);
    coolAccentRim.position.set(5.0, 3.0, -5.5);
    this.scene.add(coolAccentRim);

    const pinkFillLight = new THREE.PointLight('#e68bbe', 0.38, 13, 1.8);
    pinkFillLight.position.set(-3.6, -0.4, 4.2);
    this.scene.add(pinkFillLight);

    // Build Christmas Tree
    this.tree = buildChristmasTree(this.isSoftwareGl);
    this.scene.add(this.tree.root);

    // Build floating snow & iridescent glitter particles
    this.snowPositions = new Float32Array(this.snowCount * 3);
    this.snowVelocities = new Float32Array(this.snowCount * 3);
    const snowPhases = new Float32Array(this.snowCount);
    const snowSizes = new Float32Array(this.snowCount);
    const snowTints = new Float32Array(this.snowCount);

    for (let i = 0; i < this.snowCount; i++) {
      const r = 1.4 + Math.random() * 9.5;
      const a = Math.random() * Math.PI * 2;
      this.snowPositions[i * 3] = Math.cos(a) * r;
      this.snowPositions[i * 3 + 1] = -3.4 + Math.random() * 10.5;
      this.snowPositions[i * 3 + 2] = Math.sin(a) * r;

      this.snowVelocities[i * 3] = (Math.random() - 0.5) * 0.14;
      this.snowVelocities[i * 3 + 1] = -(0.14 + Math.random() * 0.24);
      this.snowVelocities[i * 3 + 2] = (Math.random() - 0.5) * 0.14;

      snowPhases[i] = Math.random() * Math.PI * 2;
      snowSizes[i] = 0.6 + Math.random() * 1.45;
      snowTints[i] = Math.random();
    }

    this.snowGeo = new THREE.BufferGeometry();
    this.snowGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.snowPositions, 3),
    );
    this.snowGeo.setAttribute(
      'aPhase',
      new THREE.BufferAttribute(snowPhases, 1),
    );
    this.snowGeo.setAttribute(
      'aSize',
      new THREE.BufferAttribute(snowSizes, 1),
    );
    this.snowGeo.setAttribute(
      'aTint',
      new THREE.BufferAttribute(snowTints, 1),
    );

    this.snowMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.renderer.getPixelRatio() },
        uExplode: { value: 0 },
      },
      vertexShader: `
        attribute float aPhase;
        attribute float aSize;
        attribute float aTint;
        varying float vPhase;
        varying float vTint;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uExplode;
        void main() {
          vPhase = aPhase;
          vTint = aTint;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float pulse = 0.72 + 0.38 * sin(uTime * 2.2 + aPhase * 4.0);
          gl_PointSize = clamp(aSize * (1.0 + uExplode * 0.35) * pulse * 26.0 * uPixelRatio / max(1.0, -mv.z), 1.5, 18.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying float vPhase;
        varying float vTint;
        uniform float uTime;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c) * 2.0;
          if (d > 1.0) discard;
          float soft = pow(1.0 - d, 2.1);
          vec3 pink = vec3(0.95, 0.72, 0.88);
          vec3 lav = vec3(0.78, 0.68, 0.96);
          vec3 ice = vec3(0.72, 0.89, 0.98);
          vec3 col = mix(pink, lav, smoothstep(0.0, 0.5, vTint));
          col = mix(col, ice, smoothstep(0.5, 1.0, vTint));
          float twinkle = 0.75 + 0.25 * sin(uTime * 3.0 + vPhase * 6.0);
          gl_FragColor = vec4(col * 0.85, soft * 0.56 * twinkle);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const snowPoints = new THREE.Points(this.snowGeo, this.snowMat);
    snowPoints.frustumCulled = false;
    this.scene.add(snowPoints);

    // Distant cosmic starfield
    const bgCount = 540;
    const bgPos = new Float32Array(bgCount * 3);
    const bgPhase = new Float32Array(bgCount);
    for (let i = 0; i < bgCount; i++) {
      const r = 24 + Math.random() * 24;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      bgPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      bgPos[i * 3 + 1] = Math.abs(r * Math.cos(phi)) * 0.85 - 2;
      bgPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      bgPhase[i] = Math.random() * Math.PI * 2;
    }
    this.bgStarGeo = new THREE.BufferGeometry();
    this.bgStarGeo.setAttribute('position', new THREE.BufferAttribute(bgPos, 3));
    this.bgStarGeo.setAttribute('aPhase', new THREE.BufferAttribute(bgPhase, 1));
    this.bgStarMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.renderer.getPixelRatio() },
      },
      vertexShader: `
        attribute float aPhase;
        varying float vPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        void main() {
          vPhase = aPhase;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float tw = 0.6 + 0.5 * sin(uTime * 1.7 + aPhase * 8.0);
          gl_PointSize = clamp(2.8 * tw * uPixelRatio, 1.2, 5.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying float vPhase;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          if (d > 1.0) discard;
          float g = pow(1.0 - d, 2.0);
          vec3 col = mix(vec3(0.95, 0.84, 1.0), vec3(0.76, 0.91, 1.0), fract(vPhase));
          gl_FragColor = vec4(col, g * 0.85);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const bgStars = new THREE.Points(this.bgStarGeo, this.bgStarMat);
    this.scene.add(bgStars);

    // OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.9;
    this.controls.maxDistance = 17.0;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI * 0.62;
    this.controls.target.copy(this.homeTarget);
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.userOrbiting = true;
      this.returningToTree = false;
    });
    this.controls.addEventListener('end', () => {
      this.userOrbiting = false;
      if (!this.selectedOrnament) {
        this.zoomDistanceTarget = this.camera.position.distanceTo(this.controls.target);
        this.elevationTarget = this.camera.position.y;
      }
    });

    // Post-processing bloom on hardware GPUs (high threshold & low strength so only small highlights sparkle)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.16,
        0.32,
        0.98,
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.renderer.compile(this.scene, this.camera);
    }

    this.raycaster.layers.set(1);

    // Event bindings
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.startLoop();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost?.(true);
  };

  private handleContextRestored = () => {
    this.callbacks.onContextLost?.(false);
  };

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(width, height);
    }
    this.snowMat.uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
    this.bgStarMat.uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerUp = (e: PointerEvent) => {
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    // Only treat short tap/click as ornament selection
    if (dist > 6) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.tree.hitProxies, false);
    if (hits.length > 0) {
      const ornId = hits[0].object.userData.ornamentId as string;
      this.selectOrnamentById(ornId);
    } else if (this.selectedOrnament) {
      this.selectOrnamentById(null);
    }
  };

  public selectOrnamentById(id: string | null) {
    if (!id) {
      this.selectedOrnament = null;
      this.isPinchGrabbing = false;
      this.grabOffset.set(0, 0, 0);
      this.returningToTree = true;
      this.callbacks.onSelectOrnament?.(null);
      return;
    }

    const found = this.tree.ornaments.find((o) => o.info.id === id) ?? null;
    this.selectedOrnament = found;
    this.returningToTree = false;
    this.callbacks.onSelectOrnament?.(found ? found.info : null);
  }

  public setExploded(exploded: boolean) {
    const target = exploded ? 1 : 0;
    if (this.explodeTarget !== target) {
      this.explodeTarget = target;
      this.callbacks.onExplodeChange?.(exploded);
      if (exploded) {
        this.burstSnowParticles();
      }
    }
  }

  public resetView() {
    this.selectedOrnament = null;
    this.isPinchGrabbing = false;
    this.grabOffset.set(0, 0, 0);
    this.zoomDistanceTarget = 10.4;
    this.elevationTarget = 1.15;
    this.treeScaleTarget = 1.0;
    this.returningToTree = true;
    this.callbacks.onSelectOrnament?.(null);
  }

  private burstSnowParticles() {
    for (let i = 0; i < this.snowCount; i++) {
      const i3 = i * 3;
      const x = this.snowPositions[i3];
      const z = this.snowPositions[i3 + 2];
      const len = Math.hypot(x, z) || 1;
      this.snowVelocities[i3] += (x / len) * 0.85;
      this.snowVelocities[i3 + 1] += (Math.random() - 0.25) * 0.5;
      this.snowVelocities[i3 + 2] += (z / len) * 0.85;
    }
  }

  private pickOrnamentForPinch(pinchX: number, pinchY: number): OrnamentActor | null {
    _ndc.set(pinchX * 2 - 1, -(pinchY * 2 - 1));
    this.raycaster.setFromCamera(_ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.tree.hitProxies, false);
    if (hits.length > 0) {
      const ornId = hits[0].object.userData.ornamentId as string;
      return this.tree.ornaments.find((o) => o.info.id === ornId) ?? null;
    }

    // Fallback: pick nearest ornament to the pinch ray in screen space
    let best: OrnamentActor | null = null;
    let bestScore = Infinity;
    for (const orn of this.tree.ornaments) {
      orn.group.getWorldPosition(_vecA);
      _vecB.copy(_vecA).project(this.camera);
      if (_vecB.z > 1) continue;
      const screenDist = Math.hypot(_vecB.x - _ndc.x, _vecB.y - _ndc.y);
      const camDist = this.camera.position.distanceTo(_vecA);
      const score = screenDist + camDist * 0.035;
      if (score < bestScore) {
        bestScore = score;
        best = orn;
      }
    }
    return best;
  }

  public updateGestureState(state: HandTrackingState) {
    if (!state.handDetected) {
      this.handWind.multiplyScalar(0.9);
      if (this.isPinchGrabbing) {
        this.isPinchGrabbing = false;
        this.grabOffset.set(0, 0, 0);
      }
      this.lastGesture = 'none';
      return;
    }

    // Feed reactive particle wind from hand motion
    this.handWind.set(
      THREE.MathUtils.clamp(state.handDelta.dx * 16, -2.5, 2.5),
      THREE.MathUtils.clamp(state.handDelta.dy * 14, -2.0, 2.0),
    );

    const gesture = state.activeGesture;

    // Gesture A: Open Palm -> Expand tree & scatter ornaments
    if (gesture === 'open_palm') {
      if (this.lastGesture !== 'open_palm') {
        this.setExploded(true);
        if (this.selectedOrnament) {
          this.selectOrnamentById(null);
        }
      }
    }

    // Gesture B: Closed Fist -> Reassemble tree magnetically
    if (gesture === 'closed_fist') {
      if (this.lastGesture !== 'closed_fist') {
        this.setExploded(false);
        if (this.selectedOrnament) {
          this.selectOrnamentById(null);
        }
      }
    }

    // Gesture C: Pinch -> Grab & zoom in to inspect an ornament
    if (gesture === 'pinch') {
      if (!this.isPinchGrabbing) {
        this.isPinchGrabbing = true;
        this.pinchStartHand = { x: state.handCenter.x, y: state.handCenter.y };
        this.grabOffset.set(0, 0, 0);
        const targetOrn = this.pickOrnamentForPinch(
          state.pinchPoint.x,
          state.pinchPoint.y,
        );
        if (targetOrn) {
          this.selectOrnamentById(targetOrn.info.id);
        }
      } else if (this.selectedOrnament) {
        // Gently move/float the grabbed ornament with hand movement in camera-relative plane
        const dx = (state.handCenter.x - this.pinchStartHand.x) * 1.4;
        const dy = (state.handCenter.y - this.pinchStartHand.y) * 1.2;
        this.camera.getWorldDirection(_vecA);
        _vecB.crossVectors(_vecA, this.camera.up).normalize(); // camera right
        _vecC.copy(this.camera.up).normalize();

        // Transform world offset into tree local space
        const worldOffset = new THREE.Vector3()
          .addScaledVector(_vecB, dx)
          .addScaledVector(_vecC, dy);
        this.tree.root.worldToLocal(
          worldOffset.add(this.tree.root.position),
        );
        this.grabOffset.lerp(worldOffset, 0.25);
      }
    } else if (this.isPinchGrabbing) {
      this.isPinchGrabbing = false;
      this.grabOffset.set(0, 0, 0);
    }

    // Gesture F: Two Hands -> Spread apart to zoom in / enlarge, bring together to zoom out
    if (gesture === 'two_hands') {
      const zoomAdjust = -state.twoHandSpreadDelta * 14.0;
      this.zoomDistanceTarget = THREE.MathUtils.clamp(
        this.zoomDistanceTarget + zoomAdjust,
        3.2,
        15.5,
      );
      const scaleAdjust = state.twoHandSpreadDelta * 0.75;
      this.treeScaleTarget = THREE.MathUtils.clamp(
        this.treeScaleTarget + scaleAdjust,
        0.78,
        1.32,
      );
      if (this.selectedOrnament) {
        this.selectOrnamentById(null);
      }
    } else if (gesture !== 'pinch') {
      // Gesture D: Move Hand Left / Right -> Rotate entire Christmas tree smoothly
      const rotImpulse = state.handDelta.dx * 7.5;
      if (Math.abs(rotImpulse) > 0.01) {
        this.treeYawVel = THREE.MathUtils.lerp(
          this.treeYawVel,
          THREE.MathUtils.clamp(rotImpulse * 4.5, -2.6, 2.6),
          0.32,
        );
      }

      // Gesture E: Move Hand Up / Down -> Adjust camera elevation smoothly
      if (!this.selectedOrnament && !this.userOrbiting) {
        this.elevationTarget = THREE.MathUtils.clamp(
          this.elevationTarget - state.handDelta.dy * 4.2,
          -0.8,
          4.8,
        );
      }
    }

    this.lastGesture = gesture;
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;

      const dt = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.getElapsedTime();

      this.backdropMat.uniforms.uTime.value = elapsed;
      this.bgStarMat.uniforms.uTime.value = elapsed;
      this.snowMat.uniforms.uTime.value = elapsed;
      this.snowMat.uniforms.uExplode.value = THREE.MathUtils.damp(
        this.snowMat.uniforms.uExplode.value,
        this.explodeTarget,
        3.5,
        dt,
      );

      // Gentle ambient idle spin + hand rotation inertia
      const baseSpin = this.selectedOrnament ? 0.015 : 0.09;
      this.treeYawVel = THREE.MathUtils.damp(this.treeYawVel, baseSpin, 1.8, dt);
      this.tree.root.rotation.y += this.treeYawVel * dt;

      // Smooth tree scale from two-hand gesture
      const newScale = THREE.MathUtils.damp(
        this.tree.root.scale.x,
        this.treeScaleTarget,
        5.0,
        dt,
      );
      this.tree.root.scale.setScalar(newScale);

      // Update tree foliage, garlands, fairy lights, topper, and hero PNG ornaments
      this.tree.update(
        elapsed,
        dt,
        this.camera,
        this.explodeTarget,
        this.selectedOrnament?.info.id ?? null,
        this.grabOffset,
        this.isPinchGrabbing,
      );

      // Update snow particles with gentle swirl & hand wind reaction
      this.handWind.multiplyScalar(Math.exp(-3.0 * dt));
      for (let i = 0; i < this.snowCount; i++) {
        const i3 = i * 3;
        this.snowVelocities[i3] = THREE.MathUtils.damp(
          this.snowVelocities[i3],
          Math.sin(elapsed * 0.4 + i) * 0.1 + this.handWind.x * 0.45,
          2.5,
          dt,
        );
        this.snowVelocities[i3 + 1] = THREE.MathUtils.damp(
          this.snowVelocities[i3 + 1],
          -(0.16 + (i % 5) * 0.04) + this.handWind.y * 0.25,
          2.0,
          dt,
        );
        this.snowVelocities[i3 + 2] = THREE.MathUtils.damp(
          this.snowVelocities[i3 + 2],
          Math.cos(elapsed * 0.35 + i) * 0.1,
          2.5,
          dt,
        );

        this.snowPositions[i3] += this.snowVelocities[i3] * dt;
        this.snowPositions[i3 + 1] += this.snowVelocities[i3 + 1] * dt;
        this.snowPositions[i3 + 2] += this.snowVelocities[i3 + 2] * dt;

        if (this.snowPositions[i3 + 1] < -3.6) {
          this.snowPositions[i3 + 1] = 6.8;
          const r = 1.4 + ((i * 0.618033) % 1) * 9.0;
          const a = elapsed * 0.2 + i * 2.4;
          this.snowPositions[i3] = Math.cos(a) * r;
          this.snowPositions[i3 + 2] = Math.sin(a) * r;
        }
      }
      this.snowGeo.attributes.position.needsUpdate = true;

      // Camera choreography: zoom smoothly to selected ornament or return to tree
      if (this.selectedOrnament && !this.userOrbiting) {
        this.selectedOrnament.group.getWorldPosition(_vecA);
        this.controls.target.lerp(_vecA, 1 - Math.exp(-5.5 * dt));

        // Compute close-up camera vantage slightly offset outward from tree center
        _vecB.set(_vecA.x, 0, _vecA.z);
        if (_vecB.lengthSq() < 0.01) _vecB.set(0, 0, 1);
        _vecB.normalize();
        const inspectDist = Math.max(1.55, this.selectedOrnament.baseScale * 4.5);
        _vecC
          .copy(_vecA)
          .addScaledVector(_vecB, inspectDist)
          .add(new THREE.Vector3(0, 0.18, 0));

        this.camera.position.lerp(_vecC, 1 - Math.exp(-4.5 * dt));
      } else if (!this.userOrbiting) {
        if (this.returningToTree) {
          this.controls.target.lerp(this.homeTarget, 1 - Math.exp(-4.5 * dt));
          if (this.controls.target.distanceTo(this.homeTarget) < 0.03) {
            this.returningToTree = false;
          }
        }

        // Smoothly apply gesture zoom distance & vertical elevation while keeping current orbit azimuth
        _vecA.subVectors(this.camera.position, this.controls.target);
        const curDist = _vecA.length() || 10.4;
        const nextDist = THREE.MathUtils.damp(
          curDist,
          this.zoomDistanceTarget,
          4.5,
          dt,
        );
        const nextY = THREE.MathUtils.damp(
          this.camera.position.y,
          this.elevationTarget,
          4.2,
          dt,
        );

        _vecA.y = 0;
        if (_vecA.lengthSq() < 0.001) _vecA.set(0, 0, 1);
        _vecA.normalize();

        const dy = nextY - this.controls.target.y;
        const horizDist = Math.sqrt(Math.max(0.5, nextDist * nextDist - dy * dy));
        this.camera.position.set(
          this.controls.target.x + _vecA.x * horizDist,
          nextY,
          this.controls.target.z + _vecA.z * horizDist,
        );
      }

      this.controls.update();

      if (this.isSoftwareGl || !this.composer) {
        this.renderer.render(this.scene, this.camera);
        this.afterDraw(tick);
      } else {
        this.composer.render();
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = requestAnimationFrame(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.controls.dispose();
    this.tree.dispose();
    this.snowGeo.dispose();
    this.snowMat.dispose();
    this.bgStarGeo.dispose();
    this.bgStarMat.dispose();
    this.backdropGeo.dispose();
    this.backdropMat.dispose();
    this.envRT.dispose();
    this.composer?.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
