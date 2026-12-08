import { ArrowLeft, Flag, Volume2, VolumeX } from 'lucide-react';
import { CARS } from '../data/cars';
import { CHARACTERS } from '../data/characters';
import { CarConfig, CharacterConfig } from '../types/game';

interface CarSelectProps {
  selectedCar: CarConfig;
  selectedCharacter: CharacterConfig;
  onSelectCar: (car: CarConfig) => void;
  onSelectCharacter: (character: CharacterConfig) => void;
  totalLaps: number;
  onChangeLaps: (laps: number) => void;
  onStartRace: () => void;
  onBack: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

function HelmetBadge({ character }: { character: CharacterConfig }) {
  return (
    <svg viewBox="0 0 32 32" className="h-7 w-7 shrink-0" aria-hidden="true">
      <circle cx="16" cy="15" r="12" fill={character.helmetColor} />
      <path
        d="M8 14 C12 11, 22 11, 27 14 L26 19 C21 20, 12 20, 8 18 Z"
        fill={character.visorColor}
      />
      <rect x="14" y="2" width="4" height="6" rx="1.5" fill={character.accentColor} />
      <rect x="9" y="25" width="14" height="5" rx="2" fill={character.suitColor} />
    </svg>
  );
}

function StatBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono-tabular font-semibold text-slate-200">{value}/10</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${value * 10}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}

export function CarSelect({
  selectedCar,
  selectedCharacter,
  onSelectCar,
  onSelectCharacter,
  totalLaps,
  onChangeLaps,
  onStartRace,
  onBack,
  muted,
  onToggleMute,
}: CarSelectProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 md:p-7">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="pointer-events-auto inline-flex h-11 items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900/90 px-4 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-500/60 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back</span>
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="pointer-events-auto flex h-11 items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900/90 px-4 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-500/60 hover:text-white"
        >
          {muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-cyan-400" />}
          <span>{muted ? 'Muted' : 'Sound On'}</span>
        </button>
      </div>

      {/* Left Garage Panel (right side stays open for 3D character + car) */}
      <div className="my-auto w-full max-w-md">
        <div className="pointer-events-auto max-h-[calc(100vh-120px)] overflow-y-auto rounded-2xl border border-slate-700/70 bg-slate-950/92 p-5 shadow-2xl md:p-6">
          {/* 1. Character Selector */}
          <div>
            <div className="mb-2.5 flex items-baseline justify-between">
              <div>
                <p className="text-[11px] font-semibold tracking-widest text-amber-400 uppercase">
                  Driver Lineup
                </p>
                <h2 className="font-display text-xl font-bold text-white">
                  Choose Your Character
                </h2>
              </div>
              <span className="text-xs font-medium text-emerald-400">
                {selectedCharacter.perkLabel}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {CHARACTERS.map((char) => {
                const active = char.id === selectedCharacter.id;
                return (
                  <button
                    key={char.id}
                    type="button"
                    onClick={() => onSelectCharacter(char)}
                    className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                      active
                        ? 'border-amber-400 bg-slate-800/95 text-white'
                        : 'border-slate-800 bg-slate-900/75 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <HelmetBadge character={char} />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold">{char.name}</div>
                      <div className="truncate text-[11px] text-slate-400">{char.role}</div>
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-slate-400">
              {selectedCharacter.specialty}
            </p>
          </div>

          {/* 2. Car Selector */}
          <div className="mt-4 border-t border-slate-800 pt-4">
            <div className="mb-2.5 flex items-baseline justify-between">
              <div>
                <p className="text-[11px] font-semibold tracking-widest text-cyan-400 uppercase">
                  Garage Chassis
                </p>
                <h3 className="font-display text-xl font-bold text-white">
                  Choose Your Car
                </h3>
              </div>
              <span className="text-xs text-slate-400">{selectedCar.name}</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {CARS.map((car) => {
                const active = car.id === selectedCar.id;
                return (
                  <button
                    key={car.id}
                    type="button"
                    onClick={() => onSelectCar(car)}
                    className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                      active
                        ? 'border-cyan-400 bg-slate-800/95 text-white'
                        : 'border-slate-800 bg-slate-900/75 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <span
                      className="h-4 w-4 shrink-0 rounded-sm border border-white/25"
                      style={{ backgroundColor: car.primaryColor }}
                    />
                    <span className="truncate text-xs font-bold">{car.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
              <StatBar
                label="Top Speed"
                value={selectedCar.stats.topSpeed}
                color={selectedCar.primaryColor}
              />
              <StatBar
                label="Acceleration"
                value={selectedCar.stats.acceleration}
                color="#38BDF8"
              />
              <StatBar
                label="Handling"
                value={selectedCar.stats.handling}
                color="#10B981"
              />
              <StatBar
                label="Nitro Output"
                value={selectedCar.stats.nitro}
                color="#F59E0B"
              />
            </div>
          </div>

          {/* 3. Lap Selector */}
          <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3.5">
            <span className="text-sm font-medium text-slate-300">Race Distance</span>
            <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1">
              {[2, 3].map((laps) => (
                <button
                  key={laps}
                  type="button"
                  onClick={() => onChangeLaps(laps)}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    totalLaps === laps
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {laps} Laps
                </button>
              ))}
            </div>
          </div>

          {/* 4. Start Race CTA */}
          <button
            type="button"
            onClick={onStartRace}
            className="font-display mt-4 flex h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-amber-500 px-6 text-base font-bold tracking-wide text-slate-950 transition-transform hover:bg-amber-400 active:scale-[0.98]"
          >
            <Flag className="h-4 w-4 fill-slate-950" />
            <span>START RACE</span>
          </button>
        </div>
      </div>

      <div className="text-xs text-slate-500">
        Live 3D Podium · Unchosen scientists compete as your AI rivals
      </div>
    </div>
  );
}
