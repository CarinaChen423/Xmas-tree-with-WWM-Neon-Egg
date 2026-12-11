import { ArrowLeft } from 'lucide-react';
import { OrnamentInfo } from '../types/christmas';

interface OrnamentCaptionProps {
  ornament: OrnamentInfo | null;
  onClose: () => void;
}

export function OrnamentCaption({ ornament, onClose }: OrnamentCaptionProps) {
  if (!ornament) return null;

  return (
    <div
      className="fixed bottom-24 left-5 z-20 max-w-xs rounded-2xl px-4 py-3 pointer-events-auto"
      style={{
        backgroundColor: 'rgba(18, 10, 34, 0.86)',
        border: '1px solid rgba(244, 194, 236, 0.22)',
      }}
    >
      <div className="text-[11px] font-medium text-[#f3b6e6]/85">
        {ornament.sizeLabel} · {ornament.paletteName}
      </div>
      <h2 className="font-display text-xl font-medium text-[#fdf6ff] mt-0.5">
        {ornament.name}
      </h2>
      <p className="text-xs text-[#dfd0f7]/75 mt-1 leading-relaxed">
        {ornament.detailNote}
      </p>
      <button
        type="button"
        onClick={onClose}
        className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#fdf4ff] bg-white/10 hover:bg-white/18 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f4b6e8]/70"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Return to Tree</span>
      </button>
    </div>
  );
}
