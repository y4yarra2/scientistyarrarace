import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Flame,
  LogOut,
  Zap,
} from 'lucide-react';
import {
  CameraMode,
  CharacterConfig,
  GamePhase,
  QuizFeedback,
  RaceMode,
  RaceTelemetry,
  ScienceQuestion,
} from '../types/game';
import { AudioControls } from './AudioControls';

interface RaceHUDProps {
  phase: GamePhase;
  raceMode: RaceMode;
  playerName?: string;
  selectedCharacter: CharacterConfig;
  countdownText: string;
  telemetry: RaceTelemetry;
  question: ScienceQuestion;
  selectedOption: number | null;
  lastAnswerCorrect: boolean | null;
  feedback: QuizFeedback | null;
  lapToast: string | null;
  playerEventBanner?: string | null;
  cameraMode: CameraMode;
  onCycleCamera: () => void;
  musicMuted: boolean;
  sfxMuted: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
  onAnswer: (optionIndex: number) => void;
  onTouchControl: (control: 'left' | 'right' | 'nitro', active: boolean) => void;
  onExitToMenu: () => void;
}

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Chase',
  action: 'Close',
  hood: 'Hood',
  drone: 'Drone',
};

function formatTime(ms: number): string {
  const totalSec = Math.max(0, ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const hundredths = Math.floor((ms % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

function getOrdinal(n: number): string {
  if (n === 1) return '1ST';
  if (n === 2) return '2ND';
  if (n === 3) return '3RD';
  return `${n}TH`;
}

const OPTION_LABELS = ['1', '2', '3', '4'];

export function RaceHUD({
  phase,
  raceMode,
  playerName,
  selectedCharacter,
  countdownText,
  telemetry,
  question,
  selectedOption,
  lastAnswerCorrect,
  feedback,
  lapToast,
  playerEventBanner,
  cameraMode,
  onCycleCamera,
  musicMuted,
  sfxMuted,
  onToggleMusic,
  onToggleSfx,
  onAnswer,
  onTouchControl,
  onExitToMenu,
}: RaceHUDProps) {
  const speedPct = Math.min(1, telemetry.speedKmh / 360);
  const arcDash = 188.5; // approx circumference for r=30*pi
  const arcOffset = arcDash * (1 - speedPct * 0.78);
  const displayDriverName =
    raceMode === 'multiplayer' && playerName ? playerName : selectedCharacter.name;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 md:p-5">
      {/* TOP ROW: Position/Lap Left — Science Question Center — Controls Right */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        {/* Top-Left: Position, Lap, Timer (+ Multiplayer Live Standings) */}
        <div className="pointer-events-auto flex flex-col gap-2">
          <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-700/80 bg-slate-950/88 px-4 py-2.5 lg:justify-start">
            <div>
              <div className="text-[11px] font-medium text-slate-400">
                {displayDriverName}
              </div>
              <div className="font-display text-2xl leading-tight font-bold text-amber-400">
                {getOrdinal(telemetry.position)}
                <span className="ml-1 text-sm font-medium text-slate-400">
                  / {telemetry.totalRacers}
                </span>
              </div>
            </div>

          <div className="h-8 w-px bg-slate-800" />

          <div>
            <div className="text-[11px] font-medium text-slate-400">LAP</div>
            <div className="font-mono-tabular text-xl leading-tight font-bold text-white">
              {telemetry.lap}
              <span className="text-sm font-normal text-slate-400">
                /{telemetry.totalLaps}
              </span>
            </div>
          </div>

          <div className="h-8 w-px bg-slate-800" />

          <div>
            <div className="text-[11px] font-medium text-slate-400">TIME</div>
            <div className="font-mono-tabular text-base leading-tight font-semibold text-cyan-300">
              {formatTime(telemetry.elapsedMs)}
            </div>
          </div>

          {/* Mobile compact camera, audio & exit buttons */}
          <div className="flex items-center gap-1.5 lg:hidden">
            <button
              type="button"
              onClick={onCycleCamera}
              aria-label={`Camera: ${CAMERA_LABELS[cameraMode]}`}
              title={`Camera: ${CAMERA_LABELS[cameraMode]} (C)`}
              className="flex h-10 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs font-medium text-cyan-300"
            >
              <Camera className="h-4 w-4" />
              <span>{CAMERA_LABELS[cameraMode]}</span>
            </button>
            <AudioControls
              musicMuted={musicMuted}
              sfxMuted={sfxMuted}
              onToggleMusic={onToggleMusic}
              onToggleSfx={onToggleSfx}
              compact
            />
            <button
              type="button"
              onClick={onExitToMenu}
              aria-label="Exit race"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
          </div>

          {raceMode === 'multiplayer' && telemetry.standings.length > 0 && (
            <div className="hidden rounded-xl border border-slate-700/70 bg-slate-950/84 px-3 py-2 lg:block">
              <div className="mb-1 text-[10px] font-semibold tracking-wider text-cyan-400 uppercase">
                Live Grid
              </div>
              <div className="space-y-1">
                {telemetry.standings.map((racer) => (
                  <div
                    key={racer.id}
                    className={`flex items-center justify-between gap-3 text-xs ${
                      racer.isPlayer ? 'font-semibold text-white' : 'text-slate-300'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="font-mono-tabular w-4 text-[11px] font-bold text-amber-400">
                        {racer.position}.
                      </span>
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: racer.primaryColor }}
                      />
                      <span className="truncate">{racer.name}</span>
                    </div>
                    <span className="font-mono-tabular shrink-0 text-[11px] text-slate-400">
                      {racer.finished ? 'FIN' : `L${racer.lap}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Top-Center: Science Trivia Panel (never blocks player car in lower center!) */}
        {phase === 'racing' && (
          <div className="pointer-events-auto mx-auto w-full max-w-2xl rounded-xl border border-cyan-500/40 bg-slate-950/90 p-3.5 shadow-xl">
            <div className="mb-2 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-cyan-400">
                <span className="font-semibold">{question.category}</span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="text-slate-400">Answer for speed boost</span>
              </div>
              <div className="font-mono-tabular flex items-center gap-1.5 text-amber-400">
                <Flame className="h-3.5 w-3.5" />
                <span>
                  Streak {telemetry.streak}/3
                </span>
              </div>
            </div>

            <p className="text-sm leading-snug font-semibold text-white md:text-base">
              {question.question}
            </p>

            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {question.options.map((opt, idx) => {
                const isPicked = selectedOption === idx;
                const isCorrectOpt = idx === question.correctIndex;
                let btnStyle =
                  'border-slate-700/90 bg-slate-900/95 text-slate-100 hover:border-cyan-400 hover:bg-slate-800';

                if (selectedOption !== null) {
                  if (isCorrectOpt) {
                    btnStyle =
                      'border-emerald-400 bg-emerald-950/90 text-emerald-200';
                  } else if (isPicked && !lastAnswerCorrect) {
                    btnStyle = 'border-red-500 bg-red-950/90 text-red-200';
                  } else {
                    btnStyle = 'border-slate-800 bg-slate-900/60 text-slate-500';
                  }
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={selectedOption !== null}
                    onClick={() => onAnswer(idx)}
                    className={`flex min-h-[42px] items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors md:text-sm ${btnStyle}`}
                  >
                    <span className="font-mono-tabular flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-800 text-[11px] font-bold text-cyan-300">
                      {OPTION_LABELS[idx]}
                    </span>
                    <span className="truncate">{opt}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Top-Right: Desktop Camera, Audio & Exit */}
        <div className="pointer-events-auto hidden items-center gap-2 lg:flex">
          <button
            type="button"
            onClick={onCycleCamera}
            title="Switch Camera View (C)"
            className="flex h-11 items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-950/88 px-3.5 text-sm font-medium text-cyan-300 transition-colors hover:border-cyan-500/60 hover:text-white"
          >
            <Camera className="h-4 w-4" />
            <span>Cam: {CAMERA_LABELS[cameraMode]}</span>
          </button>
          <AudioControls
            musicMuted={musicMuted}
            sfxMuted={sfxMuted}
            onToggleMusic={onToggleMusic}
            onToggleSfx={onToggleSfx}
          />
          <button
            type="button"
            onClick={onExitToMenu}
            className="flex h-11 items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-950/88 px-3.5 text-sm font-medium text-slate-200 transition-colors hover:border-red-500/60 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            <span>Menu</span>
          </button>
        </div>
      </div>

      {/* CENTER OVERLAYS: Countdown & Non-blocking Feedback Toasts */}
      <div className="pointer-events-none flex flex-col items-center justify-center gap-3">
        {phase === 'countdown' && countdownText && (
          <div className="rounded-2xl border border-amber-400/50 bg-slate-950/90 px-12 py-6 text-center shadow-2xl">
            <div className="text-xs font-semibold tracking-widest text-cyan-400 uppercase">
              Get Ready
            </div>
            <div className="font-display mt-1 text-6xl font-bold tracking-wider text-amber-400 md:text-8xl">
              {countdownText}
            </div>
          </div>
        )}

        {phase === 'racing' && lapToast && (
          <div className="rounded-xl border border-cyan-400/60 bg-slate-950/92 px-6 py-2.5 text-center shadow-xl">
            <span className="font-display text-lg font-bold tracking-wide text-cyan-300">
              {lapToast}
            </span>
          </div>
        )}

        {phase === 'racing' && playerEventBanner && (
          <div className="rounded-xl border border-indigo-400/60 bg-slate-950/92 px-5 py-2 text-center shadow-lg">
            <span className="text-xs font-semibold tracking-wide text-indigo-200 md:text-sm">
              {playerEventBanner}
            </span>
          </div>
        )}

        {phase === 'racing' && telemetry.stopPenaltyRemainingSec > 0 && (
          <div className="rounded-xl border border-red-500 bg-red-950/95 px-6 py-2.5 text-center shadow-xl">
            <div className="font-display text-base font-bold tracking-wide text-red-200 md:text-lg">
              CAR STOPPED · RESUMING IN{' '}
              <span className="font-mono-tabular text-white">
                {telemetry.stopPenaltyRemainingSec.toFixed(1)}s
              </span>
            </div>
          </div>
        )}

        {phase === 'racing' && feedback && (
          <div
            className={`rounded-xl border px-5 py-2 text-center shadow-lg ${
              feedback.type === 'superNitro'
                ? 'border-amber-400 bg-amber-950/92 text-amber-200'
                : feedback.type === 'boost'
                  ? 'border-emerald-400 bg-emerald-950/92 text-emerald-200'
                  : 'border-red-500 bg-red-950/92 text-red-200'
            }`}
          >
            <div className="font-display text-sm font-bold tracking-wide md:text-base">
              {feedback.title}
            </div>
            <div className="text-xs opacity-90">{feedback.detail}</div>
          </div>
        )}
      </div>

      {/* BOTTOM ROW: Speedometer & Nitro Left — Touch Controls Right */}
      <div className="flex items-end justify-between gap-3">
        {/* Bottom-Left: Speedometer & Nitro Energy Bar */}
        <div className="pointer-events-auto flex items-center gap-4 rounded-xl border border-slate-700/80 bg-slate-950/88 p-3.5 shadow-xl">
          {/* Speed Gauge */}
          <div className="relative flex h-20 w-24 items-center justify-center">
            <svg viewBox="0 0 100 80" className="h-full w-full">
              <path
                d="M 15 68 A 38 38 0 1 1 85 68"
                fill="none"
                stroke="#1e293b"
                strokeWidth="8"
                strokeLinecap="round"
              />
              <path
                d="M 15 68 A 38 38 0 1 1 85 68"
                fill="none"
                stroke={
                  telemetry.isSuperNitroActive
                    ? '#f59e0b'
                    : telemetry.isNitroActive
                      ? '#38bdf8'
                      : '#10b981'
                }
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={arcDash}
                strokeDashoffset={arcOffset}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center pt-2">
              <span className="font-mono-tabular text-2xl leading-none font-bold text-white">
                {telemetry.speedKmh}
              </span>
              <span className="mt-0.5 text-[10px] font-medium text-slate-400">
                KM/H
              </span>
            </div>
          </div>

          {/* Nitro & Streak Bars */}
          <div className="w-40 space-y-2 sm:w-48">
            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1 font-semibold text-cyan-300">
                  <Zap className="h-3.5 w-3.5" />
                  <span>
                    {telemetry.isSuperNitroActive ? 'SUPER NITRO' : 'NITRO ENERGY'}
                  </span>
                </span>
                <span className="font-mono-tabular text-slate-300">
                  {telemetry.nitroEnergy}%
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all duration-100 ${
                    telemetry.isSuperNitroActive
                      ? 'bg-amber-400'
                      : 'bg-cyan-400'
                  }`}
                  style={{ width: `${telemetry.nitroEnergy}%` }}
                />
              </div>
            </div>

            {/* 3-Streak Super Nitro Segments */}
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                <span>Super Nitro Streak</span>
                <span className="font-mono-tabular text-amber-400">
                  {telemetry.isSuperNitroActive
                    ? `${telemetry.superNitroRemainingSec.toFixed(1)}s`
                    : `${telemetry.streak}/3`}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {[1, 2, 3].map((step) => {
                  const filled =
                    telemetry.isSuperNitroActive || telemetry.streak >= step;
                  return (
                    <div
                      key={step}
                      className={`h-1.5 rounded-full ${
                        filled ? 'bg-amber-400' : 'bg-slate-800'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom-Right: Responsive Touch & Click Controls + Keyboard Hint */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="mr-2 hidden text-right text-xs text-slate-400 md:block">
            <div>Steer: A / D or Arrow Keys · Cam: C</div>
            <div>Nitro: Spacebar · Quiz: 1–4</div>
          </div>

          <button
            type="button"
            aria-label="Steer Left"
            onPointerDown={() => onTouchControl('left', true)}
            onPointerUp={() => onTouchControl('left', false)}
            onPointerLeave={() => onTouchControl('left', false)}
            onPointerCancel={() => onTouchControl('left', false)}
            className="flex h-14 w-14 items-center justify-center rounded-xl border border-slate-700 bg-slate-950/90 text-white active:bg-cyan-600"
          >
            <ChevronLeft className="h-7 w-7" />
          </button>

          <button
            type="button"
            aria-label="Steer Right"
            onPointerDown={() => onTouchControl('right', true)}
            onPointerUp={() => onTouchControl('right', false)}
            onPointerLeave={() => onTouchControl('right', false)}
            onPointerCancel={() => onTouchControl('right', false)}
            className="flex h-14 w-14 items-center justify-center rounded-xl border border-slate-700 bg-slate-950/90 text-white active:bg-cyan-600"
          >
            <ChevronRight className="h-7 w-7" />
          </button>

          <button
            type="button"
            aria-label="Activate Nitro"
            onPointerDown={() => onTouchControl('nitro', true)}
            onPointerUp={() => onTouchControl('nitro', false)}
            onPointerLeave={() => onTouchControl('nitro', false)}
            onPointerCancel={() => onTouchControl('nitro', false)}
            disabled={telemetry.nitroEnergy < 5 && !telemetry.isSuperNitroActive}
            className="font-display flex h-14 items-center gap-1.5 rounded-xl border border-amber-400/70 bg-amber-500 px-4 text-sm font-bold text-slate-950 transition-colors active:bg-amber-400 disabled:border-slate-700 disabled:bg-slate-800 disabled:text-slate-500"
          >
            <Zap className="h-4 w-4 fill-current" />
            <span>NITRO</span>
          </button>
        </div>
      </div>
    </div>
  );
}
