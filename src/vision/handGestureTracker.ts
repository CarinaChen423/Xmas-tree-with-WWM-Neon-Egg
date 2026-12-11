import {
  FilesetResolver,
  HandLandmarker,
  NormalizedLandmark,
} from '@mediapipe/tasks-vision';
import {
  GestureType,
  HandTrackingState,
  INITIAL_HAND_STATE,
} from '../types/christmas';

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

function dist2D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function getPalmCenter(lm: NormalizedLandmark[]): { x: number; y: number } {
  const indices = [0, 5, 9, 13, 17];
  let sx = 0;
  let sy = 0;
  for (const idx of indices) {
    sx += lm[idx].x;
    sy += lm[idx].y;
  }
  return { x: sx / indices.length, y: sy / indices.length };
}

export class HandGestureTracker {
  private landmarker: HandLandmarker | null = null;
  private stream: MediaStream | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private overlayCanvas: HTMLCanvasElement | null = null;
  private onState: (state: HandTrackingState) => void;

  private running = false;
  private rafId = 0;
  private lastVideoTime = -1;

  private state: HandTrackingState = { ...INITIAL_HAND_STATE };

  // Smoothing & debounce internals
  private smoothCenter = { x: 0, y: 0 };
  private prevSmoothCenter = { x: 0, y: 0 };
  private hasPrevCenter = false;
  private smoothPinch = { x: 0.5, y: 0.5 };
  private smoothSpread = 0;
  private prevSmoothSpread = 0;
  private hasPrevSpread = false;

  private wasPinching = false;
  private candidateGesture: GestureType = 'none';
  private candidateFrames = 0;
  private stableGesture: GestureType = 'none';

  constructor(onState: (state: HandTrackingState) => void) {
    this.onState = onState;
  }

  private emit(patch: Partial<HandTrackingState>) {
    this.state = { ...this.state, ...patch };
    this.onState(this.state);
  }

  public async start(
    videoEl: HTMLVideoElement,
    overlayCanvas: HTMLCanvasElement | null,
  ): Promise<void> {
    if (this.running) return;
    this.videoEl = videoEl;
    this.overlayCanvas = overlayCanvas;

    if (!navigator.mediaDevices?.getUserMedia) {
      this.emit({
        cameraStatus: 'error',
        errorMessage: 'Camera access is not supported in this browser.',
      });
      return;
    }

    this.emit({
      cameraStatus: 'requesting',
      errorMessage: null,
    });

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Camera permission was declined. Allow camera access to use hand gestures.'
          : err instanceof DOMException && err.name === 'NotFoundError'
            ? 'No webcam was detected on this device.'
            : 'Unable to open webcam. Check if another app is using the camera.';
      this.emit({
        cameraStatus: 'error',
        errorMessage: msg,
      });
      return;
    }

    videoEl.srcObject = this.stream;
    await new Promise<void>((resolve) => {
      if (videoEl.readyState >= 2) {
        resolve();
      } else {
        const onMeta = () => {
          videoEl.removeEventListener('loadeddata', onMeta);
          resolve();
        };
        videoEl.addEventListener('loadeddata', onMeta);
      }
    });

    try {
      await videoEl.play();
    } catch {
      // Autoplay might resolve silently if muted & playsInline
    }

    this.emit({
      cameraStatus: 'connected',
      modelStatus: this.landmarker ? 'ready' : 'loading',
    });

    if (!this.landmarker) {
      try {
        const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
        try {
          this.landmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: MODEL_URL,
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numHands: 2,
            minHandDetectionConfidence: 0.55,
            minHandPresenceConfidence: 0.55,
            minTrackingConfidence: 0.55,
          });
        } catch {
          // Fallback to CPU delegate if GPU delegate fails
          this.landmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numHands: 2,
            minHandDetectionConfidence: 0.55,
            minHandPresenceConfidence: 0.55,
            minTrackingConfidence: 0.55,
          });
        }
        this.emit({ modelStatus: 'ready' });
      } catch {
        this.emit({
          modelStatus: 'error',
          errorMessage:
            'Hand tracking model failed to load. Check your internet connection.',
        });
        this.stop();
        return;
      }
    }

    this.running = true;
    this.lastVideoTime = -1;
    this.loop();
  }

  private loop = () => {
    if (!this.running || !this.videoEl || !this.landmarker) return;

    const video = this.videoEl;
    if (video.readyState >= 2 && video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = video.currentTime;
      const nowMs = performance.now();
      const result = this.landmarker.detectForVideo(video, nowMs);
      this.processResults(result.landmarks ?? []);
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private classifySingleHand(lm: NormalizedLandmark[]): {
    gesture: GestureType;
    isPinch: boolean;
    pinchScreen: { x: number; y: number };
  } {
    const wrist = lm[0];
    const palmSize = Math.max(dist2D(wrist, lm[9]), 0.04);

    // Finger extension checks
    const idxExt = dist2D(wrist, lm[8]) > dist2D(wrist, lm[6]) * 1.14;
    const midExt = dist2D(wrist, lm[12]) > dist2D(wrist, lm[10]) * 1.14;
    const rngExt = dist2D(wrist, lm[16]) > dist2D(wrist, lm[14]) * 1.14;
    const pnkExt = dist2D(wrist, lm[20]) > dist2D(wrist, lm[18]) * 1.14;
    const thmExt = dist2D(lm[4], lm[17]) > dist2D(lm[5], lm[17]) * 1.15;

    const extendedCount =
      Number(idxExt) + Number(midExt) + Number(rngExt) + Number(pnkExt);

    // Curled checks for closed fist
    const idxCurl = dist2D(wrist, lm[8]) < dist2D(wrist, lm[6]) * 1.04;
    const midCurl = dist2D(wrist, lm[12]) < dist2D(wrist, lm[10]) * 1.04;
    const rngCurl = dist2D(wrist, lm[16]) < dist2D(wrist, lm[14]) * 1.04;
    const pnkCurl = dist2D(wrist, lm[20]) < dist2D(wrist, lm[18]) * 1.04;
    const curledCount =
      Number(idxCurl) + Number(midCurl) + Number(rngCurl) + Number(pnkCurl);

    // Pinch distance between thumb tip (4) and index tip (8)
    const pinchDist = dist2D(lm[4], lm[8]) / palmSize;
    const pinchThreshold = this.wasPinching ? 0.45 : 0.34;
    const otherFingersNotFist = midExt || rngExt || !midCurl || !rngCurl;
    const isPinch = pinchDist < pinchThreshold && otherFingersNotFist;

    const pinchScreen = {
      x: 1 - (lm[4].x + lm[8].x) * 0.5, // mirrored horizontally
      y: (lm[4].y + lm[8].y) * 0.5,
    };

    if (isPinch) {
      return { gesture: 'pinch', isPinch: true, pinchScreen };
    }
    if (extendedCount === 4 && thmExt) {
      return { gesture: 'open_palm', isPinch: false, pinchScreen };
    }
    if (curledCount >= 3 && idxCurl && midCurl) {
      return { gesture: 'closed_fist', isPinch: false, pinchScreen };
    }
    return { gesture: 'none', isPinch: false, pinchScreen };
  }

  private processResults(hands: NormalizedLandmark[][]) {
    this.drawOverlay(hands);

    if (hands.length === 0) {
      this.hasPrevCenter = false;
      this.hasPrevSpread = false;
      this.wasPinching = false;
      this.candidateGesture = 'none';
      this.candidateFrames = 0;
      this.stableGesture = 'none';
      this.emit({
        handDetected: false,
        handCount: 0,
        activeGesture: 'none',
        handDelta: { dx: 0, dy: 0 },
        isPinching: false,
        twoHandSpreadDelta: 0,
      });
      return;
    }

    const primary = hands[0];
    const rawCenter = getPalmCenter(primary);
    // Mirror X so moving hand right moves +x
    const mirroredX = (1 - rawCenter.x) * 2 - 1;
    const mirroredY = (1 - rawCenter.y) * 2 - 1;

    const alphaPos = 0.28;
    if (!this.hasPrevCenter) {
      this.smoothCenter = { x: mirroredX, y: mirroredY };
      this.prevSmoothCenter = { ...this.smoothCenter };
      this.hasPrevCenter = true;
    } else {
      this.prevSmoothCenter = { ...this.smoothCenter };
      this.smoothCenter.x += (mirroredX - this.smoothCenter.x) * alphaPos;
      this.smoothCenter.y += (mirroredY - this.smoothCenter.y) * alphaPos;
    }

    let dx = this.smoothCenter.x - this.prevSmoothCenter.x;
    let dy = this.smoothCenter.y - this.prevSmoothCenter.y;
    if (Math.abs(dx) < 0.0025) dx = 0;
    if (Math.abs(dy) < 0.0025) dy = 0;

    let rawGesture: GestureType = 'none';
    let isPinchNow = false;
    let spreadDelta = 0;

    if (hands.length >= 2) {
      const c0 = getPalmCenter(hands[0]);
      const c1 = getPalmCenter(hands[1]);
      const spread = Math.hypot(c0.x - c1.x, c0.y - c1.y);
      if (!this.hasPrevSpread) {
        this.smoothSpread = spread;
        this.prevSmoothSpread = spread;
        this.hasPrevSpread = true;
      } else {
        this.prevSmoothSpread = this.smoothSpread;
        this.smoothSpread += (spread - this.smoothSpread) * 0.25;
      }
      spreadDelta = this.smoothSpread - this.prevSmoothSpread;
      if (Math.abs(spreadDelta) < 0.002) spreadDelta = 0;
      rawGesture = 'two_hands';
      this.wasPinching = false;
    } else {
      this.hasPrevSpread = false;
      const single = this.classifySingleHand(primary);
      rawGesture = single.gesture;
      isPinchNow = single.isPinch;
      this.wasPinching = isPinchNow;
      this.smoothPinch.x += (single.pinchScreen.x - this.smoothPinch.x) * 0.35;
      this.smoothPinch.y += (single.pinchScreen.y - this.smoothPinch.y) * 0.35;
    }

    // Debounce discrete gesture transitions (3 consistent frames)
    if (rawGesture === this.candidateGesture) {
      this.candidateFrames += 1;
    } else {
      this.candidateGesture = rawGesture;
      this.candidateFrames = 1;
    }

    if (this.candidateFrames >= 3) {
      this.stableGesture = this.candidateGesture;
    }

    this.emit({
      handDetected: true,
      handCount: hands.length,
      activeGesture: this.stableGesture,
      handCenter: { ...this.smoothCenter },
      handDelta: { dx, dy },
      pinchPoint: { ...this.smoothPinch },
      isPinching: this.stableGesture === 'pinch',
      twoHandSpread: this.smoothSpread,
      twoHandSpreadDelta: spreadDelta,
    });
  }

  private drawOverlay(hands: NormalizedLandmark[][]) {
    const canvas = this.overlayCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (hands.length === 0) return;

    for (const lm of hands) {
      ctx.strokeStyle = 'rgba(244, 182, 232, 0.72)';
      ctx.lineWidth = 1.6;
      for (const [a, b] of HAND_CONNECTIONS) {
        const pa = lm[a];
        const pb = lm[b];
        ctx.beginPath();
        ctx.moveTo((1 - pa.x) * w, pa.y * h);
        ctx.lineTo((1 - pb.x) * w, pb.y * h);
        ctx.stroke();
      }

      for (let i = 0; i < lm.length; i++) {
        const p = lm[i];
        const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
        ctx.fillStyle = isTip
          ? 'rgba(196, 235, 255, 0.95)'
          : 'rgba(249, 168, 212, 0.9)';
        ctx.beginPath();
        ctx.arc((1 - p.x) * w, p.y * h, isTip ? 3.0 : 2.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  public stop() {
    this.running = false;
    cancelAnimationFrame(this.rafId);

    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
    if (this.overlayCanvas) {
      const ctx = this.overlayCanvas.getContext('2d');
      ctx?.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
    }

    this.hasPrevCenter = false;
    this.hasPrevSpread = false;
    this.wasPinching = false;
    this.stableGesture = 'none';
    this.candidateGesture = 'none';
    this.candidateFrames = 0;

    this.emit({
      ...INITIAL_HAND_STATE,
      modelStatus: this.landmarker ? 'ready' : 'idle',
    });
  }

  public dispose() {
    this.stop();
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
  }
}
