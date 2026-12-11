import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Expand,
  Focus,
  Hand,
  MoveHorizontal,
  RotateCcw,
} from 'lucide-react';
import { GestureType } from '../types/christmas';

interface GestureGuideDockProps {
  activeGesture: GestureType;
  isExploded: boolean;
  onExpand: () => void;
  onAssemble: () => void;
  onResetView: () => void;
}

export function GestureGuideDock({
  activeGesture,
  isExploded,
  onExpand,
  onAssemble,
  onResetView,
}: GestureGuideDockProps) {
  const [collapsed, setCollapsed] = useState(false);

  const items: Array<{
    id: GestureType | 'rotate';
    label: string;
    actionLabel: string;
    icon: React.ReactNode;
    active: boolean;
    onClick?: () => void;
  }> = [
    {
      id: 'open_palm',
      label: 'Open Palm',
      actionLabel: 'Expand',
      icon: <Hand className="w-4 h-4 shrink-0" />,
      active: activeGesture === 'open_palm' || (activeGesture === 'none' && isExploded),
      onClick: onExpand,
    },
    {
      id: 'closed_fist',
      label: 'Fist',
      actionLabel: 'Assemble',
      icon: (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-4 h-4 shrink-0"
          aria-hidden="true"
        >
          <path d="M7 11V8a1.5 1.5 0 0 1 3 0v2" />
          <path d="M10 10V7.5a1.5 1.5 0 0 1 3 0V10" />
          <path d="M13 10V8a1.5 1.5 0 0 1 3 0v3" />
          <path d="M16 11V9.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-2a5 5 0 0 1-5-5v-2.5a1.5 1.5 0 0 1 3 0" />
        </svg>
      ),
      active: activeGesture === 'closed_fist' || (activeGesture === 'none' && !isExploded),
      onClick: onAssemble,
    },
    {
      id: 'pinch',
      label: 'Pinch',
      actionLabel: 'Explore',
      icon: <Focus className="w-4 h-4 shrink-0" />,
      active: activeGesture === 'pinch',
    },
    {
      id: 'rotate',
      label: 'Move Hand',
      actionLabel: 'Rotate',
      icon: <MoveHorizontal className="w-4 h-4 shrink-0" />,
      active: false,
    },
    {
      id: 'two_hands',
      label: 'Two Hands',
      actionLabel: 'Zoom',
      icon: <Expand className="w-4 h-4 shrink-0" />,
      active: activeGesture === 'two_hands',
    },
  ];

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center pointer-events-none max-w-[94vw]">
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-medium text-[#e9d8ff]/80 hover:text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f4b6e8]/70"
        style={{
          backgroundColor: 'rgba(20, 12, 36, 0.78)',
          border: '1px solid rgba(236, 200, 255, 0.14)',
        }}
        aria-expanded={!collapsed}
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" />
            <span>Show Gesture Guide</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" />
            <span>Hide Guide</span>
          </>
        )}
      </button>

      {!collapsed && (
        <div
          className="pointer-events-auto flex flex-wrap sm:flex-nowrap items-center justify-center gap-1.5 sm:gap-2 px-3 py-2 rounded-2xl shadow-2xl"
          style={{
            backgroundColor: 'rgba(17, 10, 31, 0.84)',
            border: '1px solid rgba(244, 198, 238, 0.16)',
          }}
        >
          {items.map((item) => {
            const isInteractive = Boolean(item.onClick);
            const baseClass = `inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs transition-colors whitespace-nowrap shrink-0 ${
              item.active
                ? 'text-[#fff5fd] bg-[#c084fc]/22 border border-[#f5b6e8]/35'
                : 'text-[#e5d4ff]/80 border border-transparent'
            } ${
              isInteractive
                ? 'hover:bg-white/10 hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f4b6e8]/70'
                : ''
            }`;

            if (isInteractive) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className={baseClass}
                  title={`${item.label} — ${item.actionLabel}`}
                >
                  <span className="text-[#f7b5e6]">{item.icon}</span>
                  <span className="font-medium">{item.label}</span>
                  <span className="text-[#c9b2e8]/60" aria-hidden="true">
                    —
                  </span>
                  <span className="text-[#f3e8ff]/90">{item.actionLabel}</span>
                </button>
              );
            }

            return (
              <div key={item.id} className={baseClass}>
                <span className="text-[#bae6fd]">{item.icon}</span>
                <span className="font-medium">{item.label}</span>
                <span className="text-[#c9b2e8]/60" aria-hidden="true">
                  —
                </span>
                <span className="text-[#f3e8ff]/80">{item.actionLabel}</span>
              </div>
            );
          })}

          <div
            className="hidden sm:block w-px h-5 mx-0.5"
            style={{ backgroundColor: 'rgba(236, 200, 255, 0.14)' }}
            aria-hidden="true"
          />

          <button
            type="button"
            onClick={onResetView}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-[#e9d8ff]/85 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f4b6e8]/70"
            title="Reset camera view"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#d8b4fe]" />
            <span>Reset View</span>
          </button>
        </div>
      )}
    </div>
  );
}
