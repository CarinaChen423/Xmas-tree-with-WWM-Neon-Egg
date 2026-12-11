import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff } from 'lucide-react';
import { ChristmasTreeScene } from './scene/ChristmasTreeScene';
import { HandGestureTracker } from './vision/handGestureTracker';
import {
  GestureType,
  HandTrackingState,
  INITIAL_HAND_STATE,
  OrnamentInfo,
} from './types/christmas';
import { GestureGuideDock } from './components/GestureGuideDock';
import { OrnamentCaption } from './components/OrnamentCaption';

const GESTURE_LABELS: Record<GestureType, string> = {
  none: '',
  open_palm: 'Open Palm · Expand',
  closed_fist: 'Fist · Assemble',
  pinch: 'Pinch · Explore',
  two_hands: 'Two Hands · Zoom',
};

export default function App() {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const sceneRef = useRef<ChristmasTreeScene | null>(null);
  const trackerRef = useRef<HandGestureTracker | null>(null);

  const [handState, setHandState] = useState<HandTrackingState>(INITIAL_HAND_STATE);
  const [selectedOrnament, setSelectedOrnament] = useState<OrnamentInfo | null>(null);
  const [isExploded, setIsExploded] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  // Initialize Three.js scene once
  useEffect(() => {
    const container = viewportRef.current;
    if (!container) return;

    const scene = new ChristmasTreeScene(container, {
      onSelectOrnament: (info) => setSelectedOrnament(info),
      onExplodeChange: (exploded) => setIsExploded(exploded),
      onContextLost: (lost) => setContextLost(lost),
    });
    sceneRef.current = scene;

    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Initialize MediaPipe HandGestureTracker once and clean up on unmount
  useEffect(() => {
    const tracker = new HandGestureTracker((nextState) => {
      setHandState(nextState);
      sceneRef.current?.updateGestureState(nextState);
    });
    trackerRef.current = tracker;

    return () => {
      tracker.dispose();
      trackerRef.current = null;
    };
  }, []);

  // Escape key returns from ornament close-up
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        sceneRef.current?.selectOrnamentById(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleToggleCamera = useCallback(async () => {
    const tracker = trackerRef.current;
    if (!tracker) return;

    if (
      handState.cameraStatus === 'connected' ||
      handState.cameraStatus === 'requesting'
    ) {
      tracker.stop();
      return;
    }

    if (videoRef.current) {
      await tracker.start(videoRef.current, null);
    }
  }, [handState.cameraStatus]);

  const handleExpand = useCallback(() => {
    sceneRef.current?.selectOrnamentById(null);
    sceneRef.current?.setExploded(true);
  }, []);

  const handleAssemble = useCallback(() => {
    sceneRef.current?.selectOrnamentById(null);
    sceneRef.current?.setExploded(false);
  }, []);

  const handleResetView = useCallback(() => {
    sceneRef.current?.resetView();
  }, []);

  const handleCloseOrnament = useCallback(() => {
    sceneRef.current?.selectOrnamentById(null);
  }, []);

  const isCameraActive =
    handState.cameraStatus === 'connected' ||
    handState.cameraStatus === 'requesting';

  const statusText = (() => {
    if (handState.cameraStatus === 'requesting') return 'Connecting camera...';
    if (handState.cameraStatus === 'connected') {
      if (handState.modelStatus === 'loading') return 'Camera Connected · Loading hand model';
      if (handState.handDetected) {
        const gLabel = GESTURE_LABELS[handState.activeGesture];
        return gLabel ? `Hand Detected · ${gLabel}` : 'Hand Detected';
      }
      return 'Camera Connected · Show your hand to begin';
    }
    return 'Show your hand to begin';
  })();

  const cursorX = `${(handState.pinchPoint.x * 100).toFixed(2)}vw`;
  const cursorY = `${(handState.pinchPoint.y * 100).toFixed(2)}vh`;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b0714]">
      {/* Dedicated WebGL Canvas Container */}
      <div
        ref={viewportRef}
        className="fixed inset-0 z-0"
        aria-label="Interactive 3D dreamy pink and lavender Christmas tree"
      />

      {/* WebGL Context Lost Fallback */}
      {contextLost && (
        <div
          className="fixed inset-0 z-30 flex flex-col items-center justify-center p-6 text-center"
          style={{ backgroundColor: 'rgba(11, 7, 20, 0.94)' }}
        >
          <h2 className="font-display text-3xl text-[#fdf4ff]">
            3D Scene Paused
          </h2>
          <p className="text-sm text-[#dfd0f7]/80 mt-2 max-w-md">
            Graphics context was temporarily interrupted. Reload the page to restore the 3D installation.
          </p>
        </div>
      )}

      {/* Hand Aim Reticle (when hand is tracked) */}
      {handState.cameraStatus === 'connected' && handState.handDetected && (
        <div
          className="fixed top-0 left-0 z-10 pointer-events-none transition-opacity duration-150"
          style={{
            transform: `translate3d(calc(${cursorX} - 14px), calc(${cursorY} - 14px), 0)`,
          }}
          aria-hidden="true"
        >
          <div
            className="w-7 h-7 rounded-full transition-transform duration-150"
            style={{
              border: handState.isPinching
                ? '2px solid rgba(249, 168, 212, 0.95)'
                : '1.5px solid rgba(216, 180, 254, 0.55)',
              backgroundColor: handState.isPinching
                ? 'rgba(249, 168, 212, 0.2)'
                : 'rgba(216, 180, 254, 0.06)',
              transform: handState.isPinching ? 'scale(0.75)' : 'scale(1)',
            }}
          />
        </div>
      )}

      {/* Minimal Top Header */}
      <header className="fixed top-0 inset-x-0 z-20 flex flex-wrap items-start justify-between gap-4 px-5 sm:px-8 pt-5 pointer-events-none">
        <div className="pointer-events-auto max-w-xl">
          <h1
            className="font-display text-3xl sm:text-[2.5rem] leading-none font-medium tracking-tight text-[#fcf6ff]"
            style={{ textWrap: 'balance' }}
          >
            圣诞窍快乐🎄
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm font-normal tracking-wide text-[#e5d4ff]/75">
            Make a wish. Touch the magic.
            <p>C.C</p>
          </p>
        </div>

        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="flex items-center gap-4">
            <span className="hidden sm:inline text-xs font-medium text-[#e9d8ff]/80 whitespace-nowrap">
              {statusText}
            </span>
            <button
              type="button"
              onClick={handleToggleCamera}
              disabled={handState.cameraStatus === 'requesting'}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f4b6e8]/75"
              style={{
                backgroundColor: isCameraActive
                  ? 'rgba(244, 182, 232, 0.18)'
                  : 'rgba(24, 14, 44, 0.84)',
                border: isCameraActive
                  ? '1px solid rgba(244, 182, 232, 0.42)'
                  : '1px solid rgba(232, 200, 255, 0.22)',
                color: '#fdf6ff',
              }}
            >
              {isCameraActive ? (
                <>
                  <CameraOff className="w-3.5 h-3.5 text-[#f7b5e6]" />
                  <span>Disable Camera</span>
                </>
              ) : (
                <>
                  <Camera className="w-3.5 h-3.5 text-[#d8b4fe]" />
                  <span>Enable Camera</span>
                </>
              )}
            </button>
          </div>

          <span className="sm:hidden text-[11px] font-medium text-[#e9d8ff]/80">
            {statusText}
          </span>

          {handState.errorMessage && (
            <div
              role="alert"
              className="max-w-xs rounded-xl px-3.5 py-2 text-xs text-[#ffd6ea]"
              style={{
                backgroundColor: 'rgba(34, 12, 34, 0.9)',
                border: '1px solid rgba(244, 114, 182, 0.35)',
              }}
            >
              {handState.errorMessage}
            </div>
          )}
        </div>
      </header>

      {/* Ornament Inspection Caption (when Pinch or Click selects an ornament) */}
      <OrnamentCaption
        ornament={selectedOrnament}
        onClose={handleCloseOrnament}
      />

      {/* Bottom Gesture Guide & Quick Controls */}
      <GestureGuideDock
        activeGesture={handState.activeGesture}
        isExploded={isExploded}
        onExpand={handleExpand}
        onAssemble={handleAssemble}
        onResetView={handleResetView}
      />

      {/* Off-screen video element keeps MediaPipe hand tracking active without visible camera preview */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        aria-hidden="true"
        className="fixed pointer-events-none opacity-0"
        style={{
          left: '-9999px',
          top: '-9999px',
          width: '320px',
          height: '240px',
        }}
      />
    </div>
  );
}
