import { Music, Volume2, VolumeX } from 'lucide-react';

interface AudioControlsProps {
  musicMuted: boolean;
  sfxMuted: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
  compact?: boolean;
}

export function AudioControls({
  musicMuted,
  sfxMuted,
  onToggleMusic,
  onToggleSfx,
  compact = false,
}: AudioControlsProps) {
  const heightCls = compact ? 'h-10 px-2.5' : 'h-11 px-3.5';

  return (
    <div className="pointer-events-auto flex items-center gap-2">
      <button
        type="button"
        onClick={onToggleMusic}
        aria-label={musicMuted ? 'Enable music' : 'Mute music'}
        title={musicMuted ? 'Turn Music On' : 'Turn Music Off'}
        className={`flex ${heightCls} items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-500/60 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400`}
      >
        <Music
          className={`h-4 w-4 ${musicMuted ? 'text-slate-500 line-through' : 'text-amber-400'}`}
        />
        {!compact && (
          <span className="hidden sm:inline">
            {musicMuted ? 'Music Off' : 'Music On'}
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={onToggleSfx}
        aria-label={sfxMuted ? 'Enable sound effects' : 'Mute sound effects'}
        title={sfxMuted ? 'Turn SFX On' : 'Turn SFX Off'}
        className={`flex ${heightCls} items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-500/60 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400`}
      >
        {sfxMuted ? (
          <VolumeX className="h-4 w-4 text-slate-500" />
        ) : (
          <Volume2 className="h-4 w-4 text-cyan-400" />
        )}
        {!compact && (
          <span className="hidden sm:inline">{sfxMuted ? 'SFX Off' : 'SFX On'}</span>
        )}
      </button>
    </div>
  );
}
