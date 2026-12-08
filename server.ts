import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const TRACK_APPROX_LENGTH = 1325;
const MAX_PLAYERS = 4;

const CAR_IDS = ['photon-gt', 'cryo-flux', 'bio-surge', 'quasar-v8'];
const CHARACTER_IDS = ['scientist-yarra', 'dr-nova', 'axel-volt', 'kira-atom'];
const AI_NAMES = ['Dr. Nova (AI)', 'Axel Volt (AI)', 'Kira Atom (AI)', 'Bot Gamma (AI)'];

interface RoomPlayer {
  clientId: string;
  name: string;
  carId: string;
  characterId: string;
  ready: boolean;
  isHost: boolean;
  connected: boolean;
  gridSlot: number;
  ws: WebSocket | null;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
  // Live race state
  t: number;
  lateral: number;
  speed: number;
  lap: number;
  totalProgress: number;
  steerInput: number;
  nitroActive: boolean;
  isStopped: boolean;
  finished: boolean;
  finishTimeMs: number;
  streak: number;
}

interface AiBotState {
  id: string;
  name: string;
  carId: string;
  characterId: string;
  t: number;
  prevT: number;
  lateral: number;
  targetLateral: number;
  speed: number;
  lap: number;
  totalProgress: number;
  steerInput: number;
  nitroActive: boolean;
  baseSkill: number;
  laneTimer: number;
  surgeTimer: number;
  boostTimer: number;
  finished: boolean;
  finishTimeMs: number;
}

interface GameRoom {
  code: string;
  hostClientId: string;
  phase: 'lobby' | 'countdown' | 'racing' | 'finished';
  totalLaps: number;
  fillWithAi: boolean;
  players: Map<string, RoomPlayer>;
  aiBots: AiBotState[];
  countdownTimers: Array<ReturnType<typeof setTimeout>>;
  tickInterval: ReturnType<typeof setInterval> | null;
  raceStartTime: number;
  lastTickTime: number;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
}

const rooms = new Map<string, GameRoom>();
const socketMeta = new Map<WebSocket, { clientId: string; roomCode: string | null }>();

const GRID_SLOTS = [
  { t: 0.004, lateral: -3.2 },
  { t: 0.008, lateral: 3.2 },
  { t: 0.011, lateral: -3.2 },
  { t: 0.001, lateral: 3.2 },
];

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function safeSend(ws: WebSocket | null, payload: unknown) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(payload));
}

function broadcastToRoom(room: GameRoom, payload: unknown) {
  const encoded = JSON.stringify(payload);
  for (const player of room.players.values()) {
    if (player.ws && player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(encoded);
    }
  }
}

function getPublicRooms() {
  const list: Array<{
    code: string;
    hostName: string;
    playerCount: number;
    maxPlayers: number;
    phase: GameRoom['phase'];
    totalLaps: number;
    fillWithAi: boolean;
  }> = [];

  for (const room of rooms.values()) {
    const activePlayers = Array.from(room.players.values()).filter((p) => p.connected);
    if (activePlayers.length === 0) continue;
    const host = room.players.get(room.hostClientId);
    list.push({
      code: room.code,
      hostName: host?.name ?? activePlayers[0].name,
      playerCount: room.players.size,
      maxPlayers: MAX_PLAYERS,
      phase: room.phase,
      totalLaps: room.totalLaps,
      fillWithAi: room.fillWithAi,
    });
  }
  return list;
}

function broadcastRoomsList() {
  const payload = JSON.stringify({
    type: 'rooms:updated',
    rooms: getPublicRooms(),
  });
  for (const ws of socketMeta.keys()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  }
}

function serializeRoom(room: GameRoom) {
  return {
    code: room.code,
    hostClientId: room.hostClientId,
    phase: room.phase,
    totalLaps: room.totalLaps,
    fillWithAi: room.fillWithAi,
    maxPlayers: MAX_PLAYERS,
    players: Array.from(room.players.values())
      .sort((a, b) => a.gridSlot - b.gridSlot)
      .map((p) => ({
        clientId: p.clientId,
        name: p.name,
        carId: p.carId,
        characterId: p.characterId,
        ready: p.ready,
        isHost: p.clientId === room.hostClientId,
        connected: p.connected,
        gridSlot: p.gridSlot,
      })),
  };
}

function reassignGridSlots(room: GameRoom) {
  let idx = 0;
  for (const p of room.players.values()) {
    p.gridSlot = idx++;
  }
}

function clearRoomTimers(room: GameRoom) {
  for (const t of room.countdownTimers) {
    clearTimeout(t);
  }
  room.countdownTimers = [];
  if (room.tickInterval) {
    clearInterval(room.tickInterval);
    room.tickInterval = null;
  }
}

function buildSortedStandings(room: GameRoom, elapsedMs: number) {
  const allRacers = [
    ...Array.from(room.players.values()).map((p) => ({
      id: p.clientId,
      name: p.name,
      isAi: false,
      carId: p.carId,
      characterId: p.characterId,
      t: p.t,
      lateral: p.lateral,
      speed: p.speed,
      lap: Math.min(p.lap, room.totalLaps),
      totalProgress: p.totalProgress,
      steerInput: p.steerInput,
      nitroActive: p.nitroActive,
      isStopped: p.isStopped,
      finished: p.finished,
      finishTimeMs: p.finishTimeMs,
      position: 1,
    })),
    ...room.aiBots.map((ai) => ({
      id: ai.id,
      name: ai.name,
      isAi: true,
      carId: ai.carId,
      characterId: ai.characterId,
      t: ai.t,
      lateral: ai.lateral,
      speed: ai.speed,
      lap: Math.min(ai.lap, room.totalLaps),
      totalProgress: ai.totalProgress,
      steerInput: ai.steerInput,
      nitroActive: ai.nitroActive,
      isStopped: false,
      finished: ai.finished,
      finishTimeMs: ai.finishTimeMs,
      position: 1,
    })),
  ];

  allRacers.sort((a, b) => {
    if (a.finished && b.finished) return a.finishTimeMs - b.finishTimeMs;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });

  allRacers.forEach((r, idx) => {
    r.position = idx + 1;
  });

  return { elapsedMs, racers: allRacers };
}

function startServerRaceLoop(room: GameRoom) {
  room.phase = 'racing';
  room.raceStartTime = Date.now();
  room.lastTickTime = room.raceStartTime;

  broadcastToRoom(room, { type: 'race:countdown', step: 'GO!' });
  broadcastToRoom(room, { type: 'room:state', room: serializeRoom(room) });
  broadcastRoomsList();

  room.tickInterval = setInterval(() => {
    if (room.phase !== 'racing') return;

    const now = Date.now();
    const delta = Math.min((now - room.lastTickTime) / 1000, 0.1);
    room.lastTickTime = now;
    const elapsedMs = now - room.raceStartTime;

    // Average human progress for mild AI rubber-banding
    const humans = Array.from(room.players.values());
    const avgHumanProgress =
      humans.length > 0
        ? humans.reduce((acc, p) => acc + p.totalProgress, 0) / humans.length
        : 0;

    // Tick server-authoritative AI bots
    const maxLateral = 10.0;
    for (const ai of room.aiBots) {
      if (ai.boostTimer > 0) ai.boostTimer = Math.max(0, ai.boostTimer - delta);
      ai.laneTimer -= delta;
      if (ai.laneTimer <= 0) {
        ai.laneTimer = 1.6 + Math.random() * 2.6;
        ai.targetLateral = (Math.random() * 2 - 1) * (maxLateral * 0.8);
      }

      ai.surgeTimer -= delta;
      if (ai.surgeTimer <= 0) {
        ai.surgeTimer = 4.5 + Math.random() * 5.0;
        ai.boostTimer = 1.4 + Math.random() * 1.1;
      }

      const latDiff = ai.targetLateral - ai.lateral;
      ai.steerInput = Math.max(-1, Math.min(1, latDiff * 0.45));
      ai.lateral += ai.steerInput * 12 * delta;
      ai.lateral = Math.max(-maxLateral, Math.min(maxLateral, ai.lateral));

      const progressGap = avgHumanProgress - ai.totalProgress;
      const rubberBand = Math.max(-4.5, Math.min(6.5, progressGap * 16));
      let targetSpeed =
        55 * ai.baseSkill + rubberBand + (ai.boostTimer > 0 ? 11 : 0);
      if (ai.finished) targetSpeed *= 0.45;

      ai.speed += (targetSpeed - ai.speed) * Math.min(1, delta * 3.0);
      ai.nitroActive = ai.boostTimer > 0 && !ai.finished;

      ai.prevT = ai.t;
      const deltaT = (ai.speed * delta) / TRACK_APPROX_LENGTH;
      ai.t = (ai.t + deltaT) % 1;

      if (ai.prevT > 0.85 && ai.t < 0.15) {
        ai.lap++;
        if (ai.lap > room.totalLaps && !ai.finished) {
          ai.finished = true;
          ai.finishTimeMs = elapsedMs;
        }
      }
      ai.totalProgress = (ai.lap - 1) + ai.t;
    }

    const snapshot = buildSortedStandings(room, elapsedMs);
    broadcastToRoom(room, {
      type: 'race:state',
      elapsedMs: snapshot.elapsedMs,
      racers: snapshot.racers,
    });

    // Check if all connected human players have finished
    const connectedHumans = humans.filter((p) => p.connected);
    const allHumansFinished =
      connectedHumans.length > 0 && connectedHumans.every((p) => p.finished);

    if (allHumansFinished) {
      // Fill estimated finish times for any remaining AI bots
      for (const ai of room.aiBots) {
        if (!ai.finished) {
          const remainingLaps = Math.max(0.01, room.totalLaps - ai.totalProgress);
          const remainingDist = remainingLaps * TRACK_APPROX_LENGTH;
          ai.finishTimeMs = elapsedMs + (remainingDist / Math.max(38, ai.speed)) * 1000;
          ai.finished = true;
        }
      }
      const finalSnapshot = buildSortedStandings(room, elapsedMs);
      room.phase = 'finished';
      clearRoomTimers(room);
      broadcastToRoom(room, {
        type: 'race:finished',
        elapsedMs: finalSnapshot.elapsedMs,
        standings: finalSnapshot.racers,
      });
      broadcastToRoom(room, { type: 'room:state', room: serializeRoom(room) });
      broadcastRoomsList();
    }
  }, 50);
}

function startRoomCountdown(room: GameRoom) {
  clearRoomTimers(room);
  room.phase = 'countdown';

  // Reset all human player race state to grid slots
  let slotIdx = 0;
  const usedCharIds = new Set<string>();
  const usedCarIds = new Set<string>();

  for (const p of room.players.values()) {
    p.gridSlot = slotIdx;
    const slot = GRID_SLOTS[slotIdx % GRID_SLOTS.length];
    p.t = slot.t;
    p.lateral = slot.lateral;
    p.speed = 0;
    p.lap = 1;
    p.totalProgress = slot.t;
    p.steerInput = 0;
    p.nitroActive = false;
    p.isStopped = false;
    p.finished = false;
    p.finishTimeMs = 0;
    p.streak = 0;
    usedCharIds.add(p.characterId);
    usedCarIds.add(p.carId);
    slotIdx++;
  }

  // Build AI bots to fill up to 4 racers if fillWithAi is enabled
  room.aiBots = [];
  if (room.fillWithAi) {
    const availChars = CHARACTER_IDS.filter((id) => !usedCharIds.has(id));
    const availCars = CAR_IDS.filter((id) => !usedCarIds.has(id));
    let aiIdx = 0;
    while (room.players.size + room.aiBots.length < MAX_PLAYERS) {
      const slot = GRID_SLOTS[(room.players.size + aiIdx) % GRID_SLOTS.length];
      room.aiBots.push({
        id: `ai-${aiIdx}`,
        name: AI_NAMES[aiIdx % AI_NAMES.length],
        carId: availCars[aiIdx % Math.max(1, availCars.length)] ?? CAR_IDS[aiIdx % CAR_IDS.length],
        characterId:
          availChars[aiIdx % Math.max(1, availChars.length)] ??
          CHARACTER_IDS[aiIdx % CHARACTER_IDS.length],
        t: slot.t,
        prevT: slot.t,
        lateral: slot.lateral,
        targetLateral: slot.lateral,
        speed: 0,
        lap: 1,
        totalProgress: slot.t,
        steerInput: 0,
        nitroActive: false,
        baseSkill: 0.94 - aiIdx * 0.035,
        laneTimer: 1.5 + Math.random() * 2,
        surgeTimer: 3 + Math.random() * 4,
        boostTimer: 0,
        finished: false,
        finishTimeMs: 0,
      });
      aiIdx++;
    }
  }

  broadcastToRoom(room, { type: 'room:state', room: serializeRoom(room) });
  broadcastToRoom(room, { type: 'race:countdown', step: '3' });
  broadcastRoomsList();

  const t1 = setTimeout(() => {
    if (room.phase === 'countdown') {
      broadcastToRoom(room, { type: 'race:countdown', step: '2' });
    }
  }, 900);
  const t2 = setTimeout(() => {
    if (room.phase === 'countdown') {
      broadcastToRoom(room, { type: 'race:countdown', step: '1' });
    }
  }, 1800);
  const t3 = setTimeout(() => {
    if (room.phase === 'countdown') {
      startServerRaceLoop(room);
    }
  }, 2700);

  room.countdownTimers = [t1, t2, t3];
}

function removePlayerFromRoom(room: GameRoom, clientId: string) {
  const player = room.players.get(clientId);
  if (!player) return;
  if (player.disconnectTimer) {
    clearTimeout(player.disconnectTimer);
    player.disconnectTimer = null;
  }
  room.players.delete(clientId);

  if (room.players.size === 0) {
    clearRoomTimers(room);
    rooms.delete(room.code);
    broadcastRoomsList();
    return;
  }

  // Promote a new connected host if needed
  if (room.hostClientId === clientId) {
    const nextHost =
      Array.from(room.players.values()).find((p) => p.connected) ||
      Array.from(room.players.values())[0];
    if (nextHost) {
      room.hostClientId = nextHost.clientId;
      nextHost.isHost = true;
    }
  }

  if (room.phase === 'lobby') {
    reassignGridSlots(room);
  }

  broadcastToRoom(room, { type: 'room:state', room: serializeRoom(room) });
  broadcastRoomsList();
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getPublicRooms() });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    socketMeta.set(ws, { clientId: '', roomCode: null });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }

      const type = String(msg.type || '');
      const clientId = String(msg.clientId || '');
      const meta = socketMeta.get(ws);
      if (meta && clientId) {
        meta.clientId = clientId;
      }

      if (type === 'rooms:list') {
        safeSend(ws, { type: 'rooms:updated', rooms: getPublicRooms() });
        return;
      }

      if (type === 'room:create') {
        if (!clientId) {
          safeSend(ws, { type: 'error', message: 'Missing client ID.' });
          return;
        }
        // Leave previous room if any
        if (meta?.roomCode && rooms.has(meta.roomCode)) {
          removePlayerFromRoom(rooms.get(meta.roomCode)!, clientId);
        }

        const code = generateRoomCode();
        const playerName =
          String(msg.playerName || 'Scientist Yarra').trim().slice(0, 20) ||
          'Scientist Yarra';
        const carId = CAR_IDS.includes(String(msg.carId))
          ? String(msg.carId)
          : CAR_IDS[0];
        const characterId = CHARACTER_IDS.includes(String(msg.characterId))
          ? String(msg.characterId)
          : CHARACTER_IDS[0];
        const totalLaps = Number(msg.totalLaps) === 2 ? 2 : 3;
        const fillWithAi = msg.fillWithAi !== false;

        const room: GameRoom = {
          code,
          hostClientId: clientId,
          phase: 'lobby',
          totalLaps,
          fillWithAi,
          players: new Map(),
          aiBots: [],
          countdownTimers: [],
          tickInterval: null,
          raceStartTime: 0,
          lastTickTime: 0,
          cleanupTimer: null,
        };

        room.players.set(clientId, {
          clientId,
          name: playerName,
          carId,
          characterId,
          ready: true,
          isHost: true,
          connected: true,
          gridSlot: 0,
          ws,
          disconnectTimer: null,
          t: GRID_SLOTS[0].t,
          lateral: GRID_SLOTS[0].lateral,
          speed: 0,
          lap: 1,
          totalProgress: GRID_SLOTS[0].t,
          steerInput: 0,
          nitroActive: false,
          isStopped: false,
          finished: false,
          finishTimeMs: 0,
          streak: 0,
        });

        rooms.set(code, room);
        if (meta) meta.roomCode = code;

        safeSend(ws, { type: 'room:state', room: serializeRoom(room) });
        broadcastRoomsList();
        return;
      }

      if (type === 'room:join') {
        const roomCode = String(msg.roomCode || '').trim().toUpperCase();
        const room = rooms.get(roomCode);
        if (!room) {
          safeSend(ws, {
            type: 'error',
            message: `Room "${roomCode}" not found.`,
          });
          return;
        }
        if (!clientId) return;

        // Idempotent reconnect if already in this room
        const existing = room.players.get(clientId);
        if (existing) {
          if (existing.disconnectTimer) {
            clearTimeout(existing.disconnectTimer);
            existing.disconnectTimer = null;
          }
          existing.ws = ws;
          existing.connected = true;
          if (meta) meta.roomCode = roomCode;
          safeSend(ws, { type: 'room:state', room: serializeRoom(room) });
          if (room.phase === 'racing') {
            const snap = buildSortedStandings(
              room,
              Date.now() - room.raceStartTime
            );
            safeSend(ws, {
              type: 'race:state',
              elapsedMs: snap.elapsedMs,
              racers: snap.racers,
            });
          }
          broadcastToRoom(room, { type: 'room:state', room: serializeRoom(room) });
          return;
        }

        if (room.players.size >= MAX_PLAYERS) {
          safeSend(ws, { type: 'error', message: 'Room is full (4/4 players).' });
          return;
        }
        if (room.phase !== 'lobby') {
          safeSend(ws, {
            type: 'error',
            message: 'Race already in progress in this room.',
          });
          return;
        }

        // Leave any previous room
        if (meta?.roomCode && meta.roomCode !== roomCode && rooms.has(meta.roomCode)) {
          removePlayerFromRoom(rooms.get(meta.roomCode)!, clientId);
        }

        const slotIdx = room.players.size;
        const slot = GRID_SLOTS[slotIdx % GRID_SLOTS.length];
        const playerName =
          String(msg.playerName || `Racer ${slotIdx + 1}`).trim().slice(0, 20) ||
          `Racer ${slotIdx + 1}`;
        const carId = CAR_IDS.includes(String(msg.carId))
          ? String(msg.carId)
          : CAR_IDS[slotIdx % CAR_IDS.length];
        const characterId = CHARACTER_IDS.includes(String(msg.characterId))
          ? String(msg.characterId)
          : CHARACTER_IDS[slotIdx % CHARACTER_IDS.length];

        room.players.set(clientId, {
          clientId,
          name: playerName,
          carId,
          characterId,
          ready: false,
          isHost: false,
          connected: true,
          gridSlot: slotIdx,
          ws,
          disconnectTimer: null,
          t: slot.t,
          lateral: slot.lateral,
          speed: 0,
          lap: 1,
          totalProgress: slot.t,
          steerInput: 0,
          nitroActive: false,
          isStopped: false,
          finished: false,
          finishTimeMs: 0,
          streak: 0,
        });

        if (meta) meta.roomCode = roomCode;
        broadcastToRoom(room, { type: 'room:state', room: serializeRoom(room) });
        broadcastRoomsList();
        return;
      }

      if (type === 'room:leave') {
        const roomCode = String(msg.roomCode || meta?.roomCode || '').toUpperCase();
        const room = rooms.get(roomCode);
        if (room && clientId) {
          removePlayerFromRoom(room, clientId);
        }
        if (meta) meta.roomCode = null;
        return;
      }

      if (type === 'room:updateSelection') {
        const roomCode = String(msg.roomCode || meta?.roomCode || '').toUpperCase();
        const room = rooms.get(roomCode);
        if (!room) return;
        const player = room.players.get(clientId);
        if (!player) return;

        if (typeof msg.playerName === 'string' && msg.playerName.trim()) {
          player.name = msg.playerName.trim().slice(0, 20);
        }
        if (typeof msg.carId === 'string' && CAR_IDS.includes(msg.carId)) {
          player.carId = msg.carId;
        }
        if (
          typeof msg.characterId === 'string' &&
          CHARACTER_IDS.includes(msg.characterId)
        ) {
          player.characterId = msg.characterId;
        }
        if (typeof msg.ready === 'boolean') {
          player.ready = msg.ready;
        }
        if (clientId === room.hostClientId) {
          if (msg.totalLaps === 2 || msg.totalLaps === 3) {
            room.totalLaps = msg.totalLaps;
          }
          if (typeof msg.fillWithAi === 'boolean') {
            room.fillWithAi = msg.fillWithAi;
          }
        }

        broadcastToRoom(room, { type: 'room:state', room: serializeRoom(room) });
        broadcastRoomsList();
        return;
      }

      if (type === 'room:start') {
        const roomCode = String(msg.roomCode || meta?.roomCode || '').toUpperCase();
        const room = rooms.get(roomCode);
        if (!room) return;
        if (room.hostClientId !== clientId) {
          safeSend(ws, {
            type: 'error',
            message: 'Only the room host can start the race.',
          });
          return;
        }
        if (room.phase !== 'lobby') return;
        startRoomCountdown(room);
        return;
      }

      if (type === 'room:rematch') {
        const roomCode = String(msg.roomCode || meta?.roomCode || '').toUpperCase();
        const room = rooms.get(roomCode);
        if (!room) return;
        if (room.hostClientId !== clientId) return;
        clearRoomTimers(room);
        room.phase = 'lobby';
        room.aiBots = [];
        for (const p of room.players.values()) {
          p.ready = p.clientId === room.hostClientId;
          p.finished = false;
          p.finishTimeMs = 0;
        }
        broadcastToRoom(room, { type: 'room:state', room: serializeRoom(room) });
        broadcastRoomsList();
        return;
      }

      if (type === 'race:input') {
        const roomCode = String(msg.roomCode || meta?.roomCode || '').toUpperCase();
        const room = rooms.get(roomCode);
        if (!room || room.phase !== 'racing') return;
        const player = room.players.get(clientId);
        if (!player) return;

        const nextT = Number(msg.t);
        const nextLateral = Number(msg.lateral);
        const nextSpeed = Number(msg.speed);
        const nextLap = Number(msg.lap);
        const nextProgress = Number(msg.totalProgress);

        if (Number.isFinite(nextT)) player.t = ((nextT % 1) + 1) % 1;
        if (Number.isFinite(nextLateral)) {
          player.lateral = Math.max(-11.5, Math.min(11.5, nextLateral));
        }
        if (Number.isFinite(nextSpeed)) {
          player.speed = Math.max(0, Math.min(140, nextSpeed));
        }
        if (Number.isFinite(nextLap)) {
          player.lap = Math.max(1, Math.min(room.totalLaps + 1, nextLap));
        }
        if (Number.isFinite(nextProgress)) {
          player.totalProgress = Math.max(0, nextProgress);
        }
        player.steerInput = Math.max(-1, Math.min(1, Number(msg.steerInput) || 0));
        player.nitroActive = Boolean(msg.nitroActive);
        player.isStopped = Boolean(msg.isStopped);

        if (Boolean(msg.finished) && !player.finished) {
          player.finished = true;
          player.finishTimeMs = Date.now() - room.raceStartTime;
          broadcastToRoom(room, {
            type: 'race:playerEvent',
            clientId: player.clientId,
            playerName: player.name,
            event: 'finished',
          });
        }
        return;
      }

      if (type === 'race:answer') {
        const roomCode = String(msg.roomCode || meta?.roomCode || '').toUpperCase();
        const room = rooms.get(roomCode);
        if (!room || room.phase !== 'racing') return;
        const player = room.players.get(clientId);
        if (!player) return;

        if (Boolean(msg.correct)) {
          player.streak++;
          if (player.streak >= 3) {
            player.streak = 0;
            broadcastToRoom(room, {
              type: 'race:playerEvent',
              clientId: player.clientId,
              playerName: player.name,
              event: 'superNitro',
            });
          }
        } else {
          player.streak = 0;
          broadcastToRoom(room, {
            type: 'race:playerEvent',
            clientId: player.clientId,
            playerName: player.name,
            event: 'stopped',
          });
        }
      }
    });

    ws.on('close', () => {
      const meta = socketMeta.get(ws);
      socketMeta.delete(ws);
      if (!meta || !meta.roomCode || !meta.clientId) return;

      const room = rooms.get(meta.roomCode);
      if (!room) return;
      const player = room.players.get(meta.clientId);
      if (!player) return;

      player.connected = false;
      player.ws = null;
      broadcastToRoom(room, { type: 'room:state', room: serializeRoom(room) });

      // Grace period for quick browser refresh/reconnect before removing
      player.disconnectTimer = setTimeout(() => {
        if (!player.connected) {
          removePlayerFromRoom(room, player.clientId);
        }
      }, 15000);
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Scientist Yarra Race server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
