import { RotateCcw, Car, Trophy, Medal, Users, LogOut } from 'lucide-react';
import { RaceMode, RaceTelemetry } from '../types/game';

interface WinnerScreenProps {
  telemetry: RaceTelemetry;
  raceMode?: RaceMode;
  isRoomHost?: boolean;
  onRestart: () => void;
  onChangeCar: () => void;
  onMultiplayerRematch?: () => void;
  onLeaveMultiplayer?: () => void;
}

function formatTime(ms: number): string {
  const totalSec = Math.max(0, ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const hundredths = Math.floor((ms % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

export function WinnerScreen({
  telemetry,
  raceMode = 'solo',
  isRoomHost = false,
  onRestart,
  onChangeCar,
  onMultiplayerRematch,
  onLeaveMultiplayer,
}: WinnerScreenProps) {
  const won = telemetry.position === 1;
  const accuracy =
    telemetry.questionsAnswered > 0
      ? Math.round((telemetry.questionsCorrect / telemetry.questionsAnswered) * 100)
      : 0;

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-slate-950/75 p-4 md:p-8">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-700/80 bg-slate-950/96 p-6 shadow-2xl md:p-8">
        <div className="flex flex-col items-start justify-between gap-4 border-b border-slate-800 pb-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-semibold tracking-widest text-cyan-400 uppercase">
              {raceMode === 'multiplayer' ? 'Multiplayer Grand Prix' : 'Race Complete'} ·{' '}
              {telemetry.totalLaps} Laps
            </p>
            <h2 className="font-display mt-1 text-3xl font-bold text-white md:text-4xl">
              {won ? 'VICTORY! 1ST PLACE' : `FINISHED IN ${telemetry.position}${telemetry.position === 2 ? 'ND' : telemetry.position === 3 ? 'RD' : 'TH'} PLACE`}
            </h2>
          </div>

          <div
            className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border ${
              won
                ? 'border-amber-400/50 bg-amber-500/15 text-amber-400'
                : 'border-cyan-400/40 bg-cyan-500/10 text-cyan-300'
            }`}
          >
            {won ? <Trophy className="h-7 w-7" /> : <Medal className="h-7 w-7" />}
          </div>
        </div>

        {/* Performance Summary Metrics */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
            <div className="text-xs text-slate-400">Race Time</div>
            <div className="font-mono-tabular mt-1 text-lg font-bold text-white">
              {formatTime(telemetry.elapsedMs)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
            <div className="text-xs text-slate-400">Trivia Accuracy</div>
            <div className="font-mono-tabular mt-1 text-lg font-bold text-emerald-400">
              {accuracy}%{' '}
              <span className="text-xs font-normal text-slate-400">
                ({telemetry.questionsCorrect}/{telemetry.questionsAnswered})
              </span>
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
            <div className="text-xs text-slate-400">Best Streak</div>
            <div className="font-mono-tabular mt-1 text-lg font-bold text-amber-400">
              {telemetry.bestStreak}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
            <div className="text-xs text-slate-400">Top Speed</div>
            <div className="font-mono-tabular mt-1 text-lg font-bold text-cyan-300">
              {telemetry.topSpeedKmh} km/h
            </div>
          </div>
        </div>

        {/* Final Standings Table */}
        <div className="mt-5">
          <h3 className="mb-2.5 text-xs font-semibold tracking-wider text-slate-400 uppercase">
            Final Standings
          </h3>
          <div className="divide-y divide-slate-800 overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70">
            {telemetry.standings.map((racer) => (
              <div
                key={racer.id}
                className={`flex items-center justify-between px-4 py-2.5 text-sm ${
                  racer.isPlayer ? 'bg-cyan-950/45 font-semibold text-white' : 'text-slate-300'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono-tabular w-6 text-xs font-bold text-amber-400">
                    #{racer.position}
                  </span>
                  <span
                    className="h-3 w-3 rounded-full border border-white/25"
                    style={{ backgroundColor: racer.suitColor }}
                  />
                  <span>{racer.name}</span>
                  {racer.isAi && (
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
                      AI
                    </span>
                  )}
                  <span className="text-xs text-slate-500">· {racer.carName}</span>
                </div>
                <span className="font-mono-tabular text-xs text-slate-300">
                  {racer.finished || racer.finishTimeMs > 0
                    ? formatTime(racer.finishTimeMs)
                    : `Lap ${racer.lap}/${telemetry.totalLaps}`}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Actions */}
        {raceMode === 'multiplayer' ? (
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {isRoomHost ? (
              <button
                type="button"
                onClick={onMultiplayerRematch}
                className="font-display inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 text-base font-bold text-slate-950 transition-transform hover:bg-amber-400 active:scale-[0.98]"
              >
                <Users className="h-4 w-4" />
                <span>BACK TO LOBBY (REMATCH)</span>
              </button>
            ) : (
              <div className="flex h-12 flex-1 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/90 px-4 text-sm font-medium text-cyan-300">
                Waiting for room host to start a rematch...
              </div>
            )}

            <button
              type="button"
              onClick={onLeaveMultiplayer}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-5 text-sm font-semibold text-slate-200 transition-colors hover:border-red-500/60 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
              <span>Leave Room</span>
            </button>
          </div>
        ) : (
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onRestart}
              className="font-display inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 text-base font-bold text-slate-950 transition-transform hover:bg-amber-400 active:scale-[0.98]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>RESTART RACE</span>
            </button>

            <button
              type="button"
              onClick={onChangeCar}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-5 text-sm font-semibold text-slate-200 transition-colors hover:border-cyan-500/60 hover:text-white"
            >
              <Car className="h-4 w-4" />
              <span>Change Driver & Car</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
