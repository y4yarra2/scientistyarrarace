import { Play, Users, Zap, HelpCircle, Trophy, Film } from 'lucide-react';
import { AudioControls } from './AudioControls';

interface MainMenuProps {
  onPlaySolo: () => void;
  onPlayMultiplayer: () => void;
  onReplayIntro: () => void;
  musicMuted: boolean;
  sfxMuted: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

export function MainMenu({
  onPlaySolo,
  onPlayMultiplayer,
  onReplayIntro,
  musicMuted,
  sfxMuted,
  onToggleMusic,
  onToggleSfx,
}: MainMenuProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-6 md:p-10">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="pointer-events-auto flex items-center gap-3 text-sm font-medium text-slate-300">
          <span className="font-display text-base font-bold tracking-wider text-cyan-400">
            SCIENTIST YARRA RACE
          </span>
          <span aria-hidden="true" className="text-slate-600">
            /
          </span>
          <span className="hidden text-slate-400 sm:inline">3D Arcade Trivia Racing</span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onReplayIntro}
            title="Watch Cinematic Intro"
            className="flex h-11 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-3.5 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-500/60 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400"
          >
            <Film className="h-4 w-4 text-amber-400" />
            <span className="hidden md:inline">Intro</span>
          </button>

          <AudioControls
            musicMuted={musicMuted}
            sfxMuted={sfxMuted}
            onToggleMusic={onToggleMusic}
            onToggleSfx={onToggleSfx}
          />
        </div>
      </div>

      {/* Main Left Hero Panel (leaves 3D showcase car clear on right/center) */}
      <div className="my-auto max-w-xl">
        <div className="pointer-events-auto rounded-2xl border border-slate-700/70 bg-slate-950/88 p-7 shadow-2xl md:p-9">
          <p className="mb-2 text-xs font-semibold tracking-widest text-amber-400 uppercase">
            Roots · Stems · Leaves · Flowers · Seeds & Fruits
          </p>
          <h1 className="font-display text-4xl leading-none font-bold tracking-tight text-white md:text-6xl">
            SCIENTIST YARRA RACE
          </h1>
          <p className="mt-4 max-w-md text-base leading-relaxed text-slate-300">
            Race online against friends or battle AI rivals. Answer parts-of-a-plant
            questions mid-race to fire speed boosts and unleash Super Nitro.
          </p>

          <div className="mt-6 grid grid-cols-1 gap-3 border-t border-slate-800 pt-5 text-sm text-slate-300 sm:grid-cols-3">
            <div className="flex items-start gap-2.5">
              <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
              <div>
                <div className="font-semibold text-white">Answer Fast</div>
                <div className="text-xs text-slate-400">Wrong = 30s stop</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Zap className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <div className="font-semibold text-white">3x Super Nitro</div>
                <div className="text-xs text-slate-400">3 right in a row</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Trophy className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <div>
                <div className="font-semibold text-white">Up to 4 Racers</div>
                <div className="text-xs text-slate-400">Solo or Online Rooms</div>
              </div>
            </div>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onPlaySolo}
              className="font-display inline-flex h-13 items-center gap-3 rounded-xl bg-amber-500 px-7 text-lg font-bold tracking-wide text-slate-950 transition-transform hover:bg-amber-400 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            >
              <Play className="h-5 w-5 fill-slate-950" />
              <span>SOLO RACE</span>
            </button>

            <button
              type="button"
              onClick={onPlayMultiplayer}
              className="font-display inline-flex h-13 items-center gap-2.5 rounded-xl border border-cyan-400/70 bg-cyan-500/15 px-6 text-lg font-bold tracking-wide text-cyan-300 transition-colors hover:bg-cyan-500/25 hover:text-white active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
            >
              <Users className="h-5 w-5" />
              <span>MULTIPLAYER</span>
            </button>
          </div>
        </div>
      </div>

      {/* Clean Footer */}
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>Steer: A/D or Arrow Keys · Nitro: Spacebar</span>
        <span>4 Racers · Closed Futuristic Circuit</span>
      </div>
    </div>
  );
}
