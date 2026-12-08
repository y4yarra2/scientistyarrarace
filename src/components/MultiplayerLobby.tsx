import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  Flag,
  Link as LinkIcon,
  Plus,
  RefreshCw,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CARS } from '../data/cars';
import { CHARACTERS } from '../data/characters';
import {
  CarConfig,
  CharacterConfig,
  PublicRoomSummary,
  RoomStateSnapshot,
} from '../types/game';

interface MultiplayerLobbyProps {
  connected: boolean;
  localClientId: string;
  playerName: string;
  onChangePlayerName: (name: string) => void;
  selectedCar: CarConfig;
  selectedCharacter: CharacterConfig;
  onSelectCar: (car: CarConfig) => void;
  onSelectCharacter: (character: CharacterConfig) => void;
  room: RoomStateSnapshot | null;
  publicRooms: PublicRoomSummary[];
  errorMessage: string | null;
  onCreateRoom: (totalLaps: number, fillWithAi: boolean) => void;
  onJoinRoom: (roomCode: string) => void;
  onLeaveRoom: () => void;
  onToggleReady: () => void;
  onUpdateRoomSettings: (totalLaps: number, fillWithAi: boolean) => void;
  onStartRace: () => void;
  onRefreshRooms: () => void;
  onBack: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

export function MultiplayerLobby({
  connected,
  localClientId,
  playerName,
  onChangePlayerName,
  selectedCar,
  selectedCharacter,
  onSelectCar,
  onSelectCharacter,
  room,
  publicRooms,
  errorMessage,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onToggleReady,
  onUpdateRoomSettings,
  onStartRace,
  onRefreshRooms,
  onBack,
  muted,
  onToggleMute,
}: MultiplayerLobbyProps) {
  const [joinCode, setJoinCode] = useState('');
  const [createLaps, setCreateLaps] = useState(3);
  const [createFillAi, setCreateFillAi] = useState(true);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  const isHost = room ? room.hostClientId === localClientId : false;
  const localPlayer = room?.players.find((p) => p.clientId === localClientId);

  const handleCopyCode = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.code).catch(() => {});
    setCopiedType('code');
    window.setTimeout(() => setCopiedType(null), 1600);
  };

  const handleCopyInviteLink = () => {
    if (!room) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${room.code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedType('link');
    window.setTimeout(() => setCopiedType(null), 1600);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 md:p-7">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={room ? onLeaveRoom : onBack}
          className="pointer-events-auto inline-flex h-11 items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900/90 px-4 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-500/60 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{room ? 'Leave Room' : 'Back'}</span>
        </button>

        <div className="flex items-center gap-2.5">
          <div className="pointer-events-auto rounded-lg border border-slate-700/80 bg-slate-900/90 px-3.5 py-2 text-xs font-medium text-slate-300">
            {connected ? 'Live Server Connected' : 'Connecting to Server...'}
          </div>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="pointer-events-auto flex h-11 items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900/90 px-4 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-500/60 hover:text-white"
          >
            {muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-cyan-400" />}
            <span className="hidden sm:inline">{muted ? 'Muted' : 'Sound On'}</span>
          </button>
        </div>
      </div>

      {/* Main Left Lobby Panel (right side showcases live 3D character + car) */}
      <div className="my-auto w-full max-w-xl">
        <div className="pointer-events-auto max-h-[calc(100vh-120px)] overflow-y-auto rounded-2xl border border-slate-700/70 bg-slate-950/92 p-5 shadow-2xl md:p-6">
          {errorMessage && (
            <div className="mb-4 rounded-xl border border-red-500/70 bg-red-950/80 px-4 py-2.5 text-xs font-medium text-red-200">
              {errorMessage}
            </div>
          )}

          {!room ? (
            /* ROOM BROWSER & CREATE / JOIN */
            <div className="space-y-5">
              <div>
                <p className="text-[11px] font-semibold tracking-widest text-cyan-400 uppercase">
                  Online Multiplayer
                </p>
                <h2 className="font-display mt-0.5 text-2xl font-bold text-white">
                  Race With Friends
                </h2>
              </div>

              {/* Player Name */}
              <div>
                <label
                  htmlFor="racer-name-input"
                  className="mb-1.5 block text-xs font-medium text-slate-300"
                >
                  Your Racer Name
                </label>
                <input
                  id="racer-name-input"
                  type="text"
                  maxLength={20}
                  value={playerName}
                  onChange={(e) => onChangePlayerName(e.target.value)}
                  placeholder="Scientist Yarra"
                  className="h-11 w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 text-sm font-medium text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>

              {/* Join by Room Code */}
              <div className="border-t border-slate-800 pt-4">
                <label
                  htmlFor="room-code-input"
                  className="mb-1.5 block text-xs font-medium text-slate-300"
                >
                  Join With Room Code
                </label>
                <div className="flex gap-2">
                  <input
                    id="room-code-input"
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="Enter 4-letter code"
                    className="font-mono-tabular h-11 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3.5 text-sm font-bold tracking-widest text-white uppercase placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!connected || joinCode.trim().length < 3}
                    onClick={() => onJoinRoom(joinCode.trim().toUpperCase())}
                    className="font-display h-11 rounded-xl bg-cyan-500 px-5 text-sm font-bold text-slate-950 transition-colors hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    JOIN
                  </button>
                </div>
              </div>

              {/* Create New Room */}
              <div className="border-t border-slate-800 pt-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-wider text-amber-400 uppercase">
                    Host New Room
                  </span>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1">
                      {[2, 3].map((laps) => (
                        <button
                          key={laps}
                          type="button"
                          onClick={() => setCreateLaps(laps)}
                          className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                            createLaps === laps
                              ? 'bg-cyan-500 text-slate-950'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {laps} Laps
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setCreateFillAi((v) => !v)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                        createFillAi
                          ? 'border-emerald-500/60 bg-emerald-950/50 text-emerald-300'
                          : 'border-slate-700 bg-slate-900 text-slate-400'
                      }`}
                    >
                      {createFillAi ? 'AI Fill: On' : 'AI Fill: Off'}
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!connected}
                  onClick={() => onCreateRoom(createLaps, createFillAi)}
                  className="font-display flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 text-base font-bold text-slate-950 transition-transform hover:bg-amber-400 active:scale-[0.98] disabled:bg-slate-800 disabled:text-slate-500"
                >
                  <Plus className="h-5 w-5" />
                  <span>CREATE ROOM</span>
                </button>
              </div>

              {/* Open Rooms List */}
              <div className="border-t border-slate-800 pt-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                    Open Rooms ({publicRooms.length})
                  </span>
                  <button
                    type="button"
                    onClick={onRefreshRooms}
                    className="inline-flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-cyan-300"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Refresh</span>
                  </button>
                </div>

                {publicRooms.length === 0 ? (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-4 text-center text-xs text-slate-400">
                    No active rooms right now. Create one above and share the room code!
                  </div>
                ) : (
                  <div className="space-y-2">
                    {publicRooms.map((r) => (
                      <div
                        key={r.code}
                        className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/80 px-3.5 py-2.5"
                      >
                        <div>
                          <div className="flex items-center gap-2 text-sm font-bold text-white">
                            <span className="font-mono-tabular text-cyan-400">
                              {r.code}
                            </span>
                            <span className="text-slate-600">·</span>
                            <span>{r.hostName}</span>
                          </div>
                          <div className="text-xs text-slate-400">
                            {r.playerCount}/{r.maxPlayers} Racers · {r.totalLaps} Laps ·{' '}
                            {r.phase === 'lobby' ? 'Waiting' : 'In Race'}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={r.phase !== 'lobby' || r.playerCount >= r.maxPlayers}
                          onClick={() => onJoinRoom(r.code)}
                          className="font-display rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500"
                        >
                          {r.phase === 'lobby' ? 'JOIN' : 'RACING'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* INSIDE ROOM LOBBY */
            <div className="space-y-4">
              {/* Room Code Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
                <div>
                  <div className="text-[11px] font-semibold tracking-widest text-cyan-400 uppercase">
                    Multiplayer Room
                  </div>
                  <div className="mt-0.5 flex items-center gap-2.5">
                    <span className="font-mono-tabular text-2xl font-bold tracking-widest text-white">
                      {room.code}
                    </span>
                    <span className="text-xs text-slate-400">
                      {room.players.length}/{room.maxPlayers} Players · {room.totalLaps} Laps
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-200 hover:border-cyan-400"
                  >
                    {copiedType === 'code' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-cyan-400" />
                    )}
                    <span>{copiedType === 'code' ? 'Copied' : 'Code'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyInviteLink}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-200 hover:border-cyan-400"
                  >
                    {copiedType === 'link' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <LinkIcon className="h-3.5 w-3.5 text-amber-400" />
                    )}
                    <span>{copiedType === 'link' ? 'Copied Link' : 'Invite Link'}</span>
                  </button>
                </div>
              </div>

              {/* Connected Players Grid */}
              <div className="space-y-2">
                {room.players.map((p) => {
                  const charCfg = CHARACTERS.find((c) => c.id === p.characterId);
                  const carCfg = CARS.find((c) => c.id === p.carId);
                  const isMe = p.clientId === localClientId;
                  return (
                    <div
                      key={p.clientId}
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                        isMe
                          ? 'border-cyan-500/60 bg-cyan-950/35'
                          : 'border-slate-800 bg-slate-900/80'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
                          style={{ backgroundColor: charCfg?.suitColor ?? '#10b981' }}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 truncate text-sm font-bold text-white">
                            {p.isHost && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />}
                            <span className="truncate">{p.name}</span>
                            {isMe && <span className="text-xs font-normal text-cyan-300">(You)</span>}
                          </div>
                          <div className="truncate text-xs text-slate-400">
                            {charCfg?.name ?? 'Scientist'} · {carCfg?.name ?? 'Racer'}
                          </div>
                        </div>
                      </div>

                      <span
                        className={`text-xs font-semibold ${
                          !p.connected
                            ? 'text-slate-500'
                            : p.isHost
                              ? 'text-amber-400'
                              : p.ready
                                ? 'text-emerald-400'
                                : 'text-slate-400'
                        }`}
                      >
                        {!p.connected
                          ? 'Reconnecting'
                          : p.isHost
                            ? 'Host'
                            : p.ready
                              ? 'Ready'
                              : 'Selecting'}
                      </span>
                    </div>
                  );
                })}

                {room.fillWithAi &&
                  Array.from({
                    length: Math.max(0, room.maxPlayers - room.players.length),
                  }).map((_, idx) => (
                    <div
                      key={`ai-slot-${idx}`}
                      className="flex items-center justify-between rounded-xl border border-dashed border-slate-800 bg-slate-900/35 px-3.5 py-2 text-xs text-slate-500"
                    >
                      <span className="flex items-center gap-2">
                        <Users className="h-3.5 w-3.5" />
                        <span>AI Rival Slot (or share code for a friend)</span>
                      </span>
                      <span>Auto-fill</span>
                    </div>
                  ))}
              </div>

              {/* Character & Car Pickers for Local Player */}
              <div className="grid grid-cols-1 gap-3 border-t border-slate-800 pt-3.5 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 text-[11px] font-semibold tracking-wider text-amber-400 uppercase">
                    Character
                  </div>
                  <div className="space-y-1.5">
                    {CHARACTERS.map((char) => (
                      <button
                        key={char.id}
                        type="button"
                        onClick={() => onSelectCharacter(char)}
                        className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs ${
                          char.id === selectedCharacter.id
                            ? 'border-amber-400 bg-slate-800 text-white'
                            : 'border-slate-800 bg-slate-900/75 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate font-semibold">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: char.suitColor }}
                          />
                          <span className="truncate">{char.name}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-semibold tracking-wider text-cyan-400 uppercase">
                    Race Car
                  </div>
                  <div className="space-y-1.5">
                    {CARS.map((car) => (
                      <button
                        key={car.id}
                        type="button"
                        onClick={() => onSelectCar(car)}
                        className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs ${
                          car.id === selectedCar.id
                            ? 'border-cyan-400 bg-slate-800 text-white'
                            : 'border-slate-800 bg-slate-900/75 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate font-semibold">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-sm"
                            style={{ backgroundColor: car.primaryColor }}
                          />
                          <span className="truncate">{car.name}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Host Settings & Start / Ready Actions */}
              {isHost && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
                  <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1">
                    {[2, 3].map((laps) => (
                      <button
                        key={laps}
                        type="button"
                        onClick={() => onUpdateRoomSettings(laps, room.fillWithAi)}
                        className={`rounded-md px-3 py-1 text-xs font-semibold ${
                          room.totalLaps === laps
                            ? 'bg-cyan-500 text-slate-950'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {laps} Laps
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => onUpdateRoomSettings(room.totalLaps, !room.fillWithAi)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                      room.fillWithAi
                        ? 'border-emerald-500/60 bg-emerald-950/50 text-emerald-300'
                        : 'border-slate-700 bg-slate-900 text-slate-400'
                    }`}
                  >
                    {room.fillWithAi ? 'Fill Empty Slots with AI: On' : 'Humans Only: On'}
                  </button>
                </div>
              )}

              {isHost ? (
                <button
                  type="button"
                  onClick={onStartRace}
                  className="font-display flex h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-amber-500 px-6 text-base font-bold tracking-wide text-slate-950 transition-transform hover:bg-amber-400 active:scale-[0.98]"
                >
                  <Flag className="h-4 w-4 fill-slate-950" />
                  <span>START MULTIPLAYER RACE</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onToggleReady}
                  className={`font-display flex h-12 w-full items-center justify-center gap-2 rounded-xl px-6 text-base font-bold transition-colors ${
                    localPlayer?.ready
                      ? 'border border-emerald-400 bg-emerald-950/80 text-emerald-200'
                      : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                  }`}
                >
                  <span>
                    {localPlayer?.ready ? 'READY · WAITING FOR HOST' : 'READY UP'}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="text-xs text-slate-500">
        {room
          ? `Share room code ${room.code} with friends to race live on the same track`
          : 'Live WebSocket multiplayer · Share a room code or invite link'}
      </div>
    </div>
  );
}
