export type ScienceCategory =
  | 'Roots & Stems'
  | 'Leaves'
  | 'Flowers'
  | 'Seeds & Fruits'
  | 'Plant Tissues';

export interface ScienceQuestion {
  id: string;
  category: ScienceCategory;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  fact: string;
}

export interface CharacterConfig {
  id: string;
  name: string;
  role: string;
  specialty: string;
  suitColor: string;
  accentColor: string;
  helmetColor: string;
  visorColor: string;
  perkLabel: string;
  perk: {
    speedMultiplier: number;
    accelMultiplier: number;
    handlingMultiplier: number;
    nitroGainMultiplier: number;
  };
}

export interface CarConfig {
  id: string;
  name: string;
  tagline: string;
  primaryColor: string;
  accentColor: string;
  rimColor: string;
  /** Normalized 1..10 stats */
  stats: {
    topSpeed: number;
    acceleration: number;
    handling: number;
    nitro: number;
  };
  /** Derived physics parameters */
  physics: {
    maxBaseSpeed: number; // world units/sec
    accelRate: number;
    steerSensitivity: number;
    nitroCapacityMultiplier: number;
  };
}

export type GamePhase =
  | 'intro'
  | 'menu'
  | 'carSelect'
  | 'multiplayerLobby'
  | 'countdown'
  | 'racing'
  | 'finished';

export type RaceMode = 'solo' | 'multiplayer';

export type CameraMode = 'chase' | 'action' | 'hood' | 'drone';

export interface MultiplayerPlayerInfo {
  clientId: string;
  name: string;
  carId: string;
  characterId: string;
  ready: boolean;
  isHost: boolean;
  connected: boolean;
  gridSlot: number;
}

export interface RoomStateSnapshot {
  code: string;
  hostClientId: string;
  phase: 'lobby' | 'countdown' | 'racing' | 'finished';
  totalLaps: number;
  fillWithAi: boolean;
  maxPlayers: number;
  players: MultiplayerPlayerInfo[];
}

export interface PublicRoomSummary {
  code: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  phase: 'lobby' | 'countdown' | 'racing' | 'finished';
  totalLaps: number;
  fillWithAi: boolean;
}

export interface NetworkRacerSnapshot {
  id: string; // clientId for humans, 'ai-0' etc for AI
  name: string;
  isAi: boolean;
  carId: string;
  characterId: string;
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
  position: number;
}

export interface RacerHUDInfo {
  id: string;
  name: string;
  isPlayer: boolean;
  isAi?: boolean;
  carName: string;
  primaryColor: string;
  suitColor: string;
  lap: number;
  position: number;
  progress: number; // total laps + normalized spline t
  finished: boolean;
  finishTimeMs: number;
}

export interface RaceTelemetry {
  speedKmh: number;
  normalizedSpeed: number; // 0..1+
  lap: number;
  totalLaps: number;
  position: number;
  totalRacers: number;
  nitroEnergy: number; // 0..100
  isNitroActive: boolean;
  isSuperNitroActive: boolean;
  superNitroRemainingSec: number;
  stopPenaltyRemainingSec: number;
  streak: number; // 0..3
  bestStreak: number;
  questionsAnswered: number;
  questionsCorrect: number;
  topSpeedKmh: number;
  elapsedMs: number;
  standings: RacerHUDInfo[];
}

export interface QuizFeedback {
  id: number;
  type: 'boost' | 'superNitro' | 'slowdown' | 'nitroEmpty';
  title: string;
  detail: string;
}

