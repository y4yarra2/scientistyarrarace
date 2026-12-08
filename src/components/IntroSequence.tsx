import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { FastForward } from 'lucide-react';
import { AudioControls } from './AudioControls';

interface IntroSequenceProps {
  onComplete: () => void;
  musicMuted: boolean;
  sfxMuted: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

export function IntroSequence({
  onComplete,
  musicMuted,
  sfxMuted,
  onToggleMusic,
  onToggleSfx,
}: IntroSequenceProps) {
  const [beat, setBeat] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    const t1 = window.setTimeout(() => setBeat(1), 2150);
    const t2 = window.setTimeout(() => setBeat(2), 4250);
    const tEnd = window.setTimeout(() => onComplete(), 6350);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        e.preventDefault();
        onComplete();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(tEnd);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onComplete]);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Top Widescreen Letterbox Bar */}
      <motion.div
        initial={{ y: '-100%' }}
        animate={{ y: 0 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="flex h-14 items-center justify-between border-b border-slate-800/80 bg-slate-950 px-5 md:h-16 md:px-10"
      >
        <div className="flex items-center gap-3 text-xs font-medium tracking-wider text-slate-400">
          <span className="font-display font-bold text-cyan-400">
            BOTANICAL GRAND PRIX
          </span>
          <span aria-hidden="true" className="text-slate-700">
            /
          </span>
          <span className="hidden sm:inline">Neon Circuit Presentation</span>
        </div>

        <AudioControls
          musicMuted={musicMuted}
          sfxMuted={sfxMuted}
          onToggleMusic={onToggleMusic}
          onToggleSfx={onToggleSfx}
          compact
        />
      </motion.div>

      {/* Center / Lower-Third Staged Intro Typography (center 3D scene stays visible!) */}
      <div className="relative flex flex-1 flex-col justify-end px-6 pb-8 md:px-12 md:pb-12">
        {beat === 0 && (
          <motion.div
            key="beat-0"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-2xl"
          >
            <p className="text-xs font-semibold tracking-[0.22em] text-amber-400 uppercase md:text-sm">
              Botanical Speed Championship
            </p>
            <h2 className="font-display mt-2 text-3xl font-bold tracking-tight text-white drop-shadow-lg md:text-5xl">
              Where Plant Science Fuels Warp Speed
            </h2>
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.85, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
              className="mt-4 h-0.5 w-48 origin-left bg-gradient-to-r from-amber-400 via-cyan-400 to-transparent"
            />
          </motion.div>
        )}

        {beat === 1 && (
          <motion.div
            key="beat-1"
            initial={{ opacity: 0, x: -28 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-2xl"
          >
            <p className="text-xs font-semibold tracking-[0.22em] text-cyan-400 uppercase md:text-sm">
              4 Scientist Racers · 4 Custom Machines
            </p>
            <h2 className="font-display mt-2 text-3xl font-bold tracking-tight text-white drop-shadow-lg md:text-5xl">
              3 Correct Answers Unleash Super Nitro
            </h2>
            <p className="mt-2.5 text-sm text-slate-300 md:text-base">
              Roots · Stems · Leaves · Flowers · Seeds &amp; Fruits
            </p>
          </motion.div>
        )}

        {beat === 2 && (
          <motion.div
            key="beat-2"
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-3xl"
          >
            <p className="text-xs font-semibold tracking-[0.26em] text-amber-400 uppercase md:text-sm">
              Ready On The Grid
            </p>
            <h1 className="font-display mt-1.5 text-4xl leading-none font-bold tracking-tight text-white drop-shadow-2xl sm:text-5xl md:text-7xl">
              SCIENTIST YARRA RACE
            </h1>
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.7, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              className="mt-4 h-1 w-72 origin-left bg-gradient-to-r from-amber-400 via-cyan-400 to-emerald-400"
            />
            <p className="mt-3 text-sm font-medium text-slate-300 md:text-base">
              Solo Grand Prix · 4-Player Online Multiplayer
            </p>
          </motion.div>
        )}
      </div>

      {/* Bottom Widescreen Letterbox Bar */}
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="flex h-14 items-center justify-between border-t border-slate-800/80 bg-slate-950 px-5 md:h-16 md:px-10"
      >
        <div className="flex items-center gap-3">
          <div className="h-1.5 w-32 overflow-hidden rounded-full bg-slate-800 sm:w-44">
            <motion.div
              initial={{ width: '0%' }}
              animate={{ width: '100%' }}
              transition={{ duration: 6.2, ease: 'linear' }}
              className="h-full bg-gradient-to-r from-cyan-400 to-amber-400"
            />
          </div>
          <span className="hidden text-xs text-slate-400 sm:inline">
            Press Space or Enter to skip
          </span>
        </div>

        <button
          type="button"
          onClick={onComplete}
          className="pointer-events-auto inline-flex h-10 items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 text-xs font-semibold tracking-wide text-slate-200 transition-colors hover:border-cyan-400 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400 md:text-sm"
        >
          <span>Skip Intro</span>
          <FastForward className="h-4 w-4 text-cyan-400" />
        </button>
      </motion.div>
    </div>
  );
}
