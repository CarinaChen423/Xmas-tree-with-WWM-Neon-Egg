export type GestureType =
  | 'none'
  | 'open_palm'
  | 'closed_fist'
  | 'pinch'
  | 'two_hands';

export type CameraStatus = 'idle' | 'requesting' | 'connected' | 'error';

export type ModelStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface HandTrackingState {
  cameraStatus: CameraStatus;
  modelStatus: ModelStatus;
  errorMessage: string | null;
  handDetected: boolean;
  handCount: number;
  activeGesture: GestureType;
  /** Mirrored palm center in [-1, 1] where +x is right, +y is up */
  handCenter: { x: number; y: number };
  /** Smoothed frame delta for horizontal rotation and vertical elevation */
  handDelta: { dx: number; dy: number };
  /** Mirrored pinch cursor in normalized screen [0, 1] */
  pinchPoint: { x: number; y: number };
  isPinching: boolean;
  /** Normalized distance between two hands [0, 1] */
  twoHandSpread: number;
  /** Frame-to-frame change in two-hand spread */
  twoHandSpreadDelta: number;
}

export interface OrnamentInfo {
  id: string;
  name: string;
  paletteName: string;
  sizeLabel: string;
  detailNote: string;
}

export const INITIAL_HAND_STATE: HandTrackingState = {
  cameraStatus: 'idle',
  modelStatus: 'idle',
  errorMessage: null,
  handDetected: false,
  handCount: 0,
  activeGesture: 'none',
  handCenter: { x: 0, y: 0 },
  handDelta: { dx: 0, dy: 0 },
  pinchPoint: { x: 0.5, y: 0.5 },
  isPinching: false,
  twoHandSpread: 0,
  twoHandSpreadDelta: 0,
};
