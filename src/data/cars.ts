import { CarConfig } from '../types/game';

export const CARS: CarConfig[] = [
  {
    id: 'photon-gt',
    name: 'Photon GT',
    tagline: 'Balanced aero interceptor with crisp cornering',
    primaryColor: '#EF4444',
    accentColor: '#F59E0B',
    rimColor: '#E2E8F0',
    stats: {
      topSpeed: 8,
      acceleration: 8,
      handling: 9,
      nitro: 8,
    },
    physics: {
      maxBaseSpeed: 56,
      accelRate: 24,
      steerSensitivity: 1.08,
      nitroCapacityMultiplier: 1.0,
    },
  },
  {
    id: 'cryo-flux',
    name: 'Cryo-Flux',
    tagline: 'High-velocity cobalt prototype built for straightaways',
    primaryColor: '#06B6D4',
    accentColor: '#38BDF8',
    rimColor: '#CBD5E1',
    stats: {
      topSpeed: 10,
      acceleration: 7,
      handling: 7,
      nitro: 9,
    },
    physics: {
      maxBaseSpeed: 60,
      accelRate: 21,
      steerSensitivity: 0.96,
      nitroCapacityMultiplier: 1.12,
    },
  },
  {
    id: 'bio-surge',
    name: 'Bio-Surge',
    tagline: 'Rapid-launch electric racer with ultra-responsive steering',
    primaryColor: '#10B981',
    accentColor: '#A3E635',
    rimColor: '#F1F5F9',
    stats: {
      topSpeed: 7,
      acceleration: 10,
      handling: 10,
      nitro: 8,
    },
    physics: {
      maxBaseSpeed: 54,
      accelRate: 28,
      steerSensitivity: 1.18,
      nitroCapacityMultiplier: 1.05,
    },
  },
  {
    id: 'quasar-v8',
    name: 'Quasar V8',
    tagline: 'Heavyweight solar-amber hypercar with massive nitro output',
    primaryColor: '#F59E0B',
    accentColor: '#FB923C',
    rimColor: '#FDE68A',
    stats: {
      topSpeed: 9,
      acceleration: 8,
      handling: 7,
      nitro: 10,
    },
    physics: {
      maxBaseSpeed: 58,
      accelRate: 23,
      steerSensitivity: 0.98,
      nitroCapacityMultiplier: 1.25,
    },
  },
];

export const AI_DRIVERS = [
  { name: 'Dr. Nova', baseSkill: 0.95 },
  { name: 'Axel Volt', baseSkill: 0.91 },
  { name: 'Kira Atom', baseSkill: 0.87 },
];
