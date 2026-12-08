import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AI_DRIVERS, CARS } from '../data/cars';
import { CHARACTERS } from '../data/characters';
import {
  CameraMode,
  CarConfig,
  CharacterConfig,
  GamePhase,
  NetworkRacerSnapshot,
  RaceMode,
  RacerHUDInfo,
  RaceTelemetry,
  RoomStateSnapshot,
} from '../types/game';
import { buildSportsCar, CarMeshHandle } from './carBuilder';
import { buildRacerCharacter, CharacterMeshHandle } from './characterBuilder';
import { buildRaceTrack, RaceTrackData, TrackSample } from './trackBuilder';
import { soundEngine } from '../audio/soundEngine';

interface RacerState {
  id: string;
  name: string;
  isPlayer: boolean;
  isRemote: boolean;
  isAi: boolean;
  car: CarConfig;
  character: CharacterConfig;
  mesh: CarMeshHandle;
  t: number; // 0..1 spline position
  prevT: number;
  targetT: number;
  lap: number; // 1-based current lap
  totalProgress: number; // completedLaps + t
  lateral: number; // -roadHalfWidth .. +roadHalfWidth
  lateralVel: number;
  targetLateral: number;
  speed: number; // world units/sec
  targetSpeed: number;
  boostTimer: number;
  boostPower: number;
  slowTimer: number;
  aiSkill: number;
  aiLaneTimer: number;
  aiSurgeTimer: number;
  remoteSteerInput: number;
  remoteNitroActive: boolean;
  remoteStopped: boolean;
  wheelAngle: number;
  finished: boolean;
  finishTimeMs: number;
}

export interface LocalPlayerNetState {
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
}

export interface RaceEngineCallbacks {
  onTelemetry: (telemetry: RaceTelemetry) => void;
  onLapComplete: (newLap: number, totalLaps: number) => void;
  onRaceFinish: (finalTelemetry: RaceTelemetry) => void;
  onLocalStateEmit?: (state: LocalPlayerNetState) => void;
  onCameraModeChange?: (mode: CameraMode) => void;
  onContextLost: (lost: boolean) => void;
}

const _sample: TrackSample = {
  point: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  right: new THREE.Vector3(),
  up: new THREE.Vector3(),
};
const _sampleAhead: TrackSample = {
  point: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  right: new THREE.Vector3(),
  up: new THREE.Vector3(),
};
const _worldPos = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camLookDesired = new THREE.Vector3();
const _upTarget = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();

const BOOST_PAD_TS = [0.16, 0.38, 0.62, 0.84];

export class RaceEngine {
  private container: HTMLElement;
  private callbacks: RaceEngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private track: RaceTrackData;
  private envRT: THREE.WebGLRenderTarget;

  private showcaseGroup: THREE.Group;
  private showcaseCar: CarMeshHandle | null = null;
  private showcaseCharacter: CharacterMeshHandle | null = null;
  private showcaseAngle = 0;

  private racers: RacerState[] = [];
  private phase: GamePhase = 'menu';
  private raceMode: RaceMode = 'solo';
  private localClientId = 'player';
  private selectedCar: CarConfig = CARS[0];
  private selectedCharacter: CharacterConfig = CHARACTERS[0];
  private totalLaps = 3;
  private networkEmitAccumulator = 0;

  // Player controls & quiz state
  private keys = {
    left: false,
    right: false,
    up: false,
    down: false,
    nitro: false,
  };
  private touchControls = {
    left: false,
    right: false,
    nitro: false,
  };

  private nitroEnergy = 45; // Start with 45% nitro ready
  private isSuperNitroActive = false;
  private superNitroTimer = 0;
  private streak = 0;
  private bestStreak = 0;
  private questionsAnswered = 0;
  private questionsCorrect = 0;
  private topSpeedKmh = 0;
  private raceElapsedMs = 0;
  private boostPadCooldown = 0;

  // Speed particles
  private speedParticles: THREE.Points;
  private speedParticlePositions: Float32Array;
  private readonly particleCount = 160;

  // Loop & lifecycle
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private hudAccumulator = 0;
  private cameraPos = new THREE.Vector3(0, 8, -16);
  private cameraLook = new THREE.Vector3(0, 1, 10);
  private currentFov = 62;
  private cameraRoll = 0;
  private nitroShakeIntensity = 0;
  private shakeTime = 0;
  private cameraMode: CameraMode = 'chase';
  private introElapsed = 0;
  private countdownElapsed = 0;
  private finishOrbitAngle = 0;
  private showcaseOrbitYaw = 0.65;
  private showcaseOrbitPitch = 0.34;
  private showcaseZoom = 10.5;
  private raceOrbitYaw = 0;
  private raceOrbitPitch = 0;
  private raceZoomOffset = 0;
  private raceOrbitIdleTimer = 0;
  private isDraggingOrbit = false;
  private dragLastX = 0;
  private dragLastY = 0;
  private lastNitroSoundTime = 0;

  constructor(container: HTMLElement, callbacks: RaceEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    // Software WebGL detection per Three.js skill directive
    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // WebGL context safety listeners
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.handleContextRestored
    );

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1222);
    this.scene.fog = new THREE.FogExp2(0x0b1222, 0.0022);

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.2, 1200);

    // Studio Environment Reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    // 3-Point Warm/Cool Lighting Rig
    const hemi = new THREE.HemisphereLight(0x38bdf8, 0x0f172a, 0.95);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.25);
    keyLight.position.set(140, 180, 90);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.near = 10;
      keyLight.shadow.camera.far = 550;
      const d = 190;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.95);
    rimLight.position.set(-120, 75, -140);
    this.scene.add(rimLight);

    // Starfield sky dome
    const starPositions = new Float32Array(700 * 3);
    for (let i = 0; i < 700; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      const r = 680;
      starPositions[i * 3] = 110 + r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi) + 20;
      starPositions[i * 3 + 2] = 20 + r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.computeBoundingSphere();
    const starMat = new THREE.PointsMaterial({
      color: 0xe2e8f0,
      size: 2.1,
      sizeAttenuation: true,
      fog: false,
    });
    this.scene.add(new THREE.Points(starGeo, starMat));

    // Build Race Track
    this.track = buildRaceTrack(this.renderer, this.isSoftwareGl);
    this.scene.add(this.track.group);

    // Speed particle stream
    this.speedParticlePositions = new Float32Array(this.particleCount * 3);
    for (let i = 0; i < this.particleCount; i++) {
      this.speedParticlePositions[i * 3] = (Math.random() - 0.5) * 26;
      this.speedParticlePositions[i * 3 + 1] = 0.4 + Math.random() * 5.5;
      this.speedParticlePositions[i * 3 + 2] = (Math.random() - 0.5) * 45;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.speedParticlePositions, 3)
    );
    const pMat = new THREE.PointsMaterial({
      color: 0x38bdf8,
      size: 0.24,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.speedParticles = new THREE.Points(pGeo, pMat);
    this.speedParticles.frustumCulled = false;
    this.scene.add(this.speedParticles);

    // Showcase Turntable Group (elevated beside the start straight for Menu / Car Select)
    this.showcaseGroup = new THREE.Group();
    this.showcaseGroup.position.set(-22, 0.2, 24);
    const podiumGeo = new THREE.CylinderGeometry(4.2, 4.7, 0.45, 36);
    const podiumMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.85,
      roughness: 0.22,
    });
    const podiumMesh = new THREE.Mesh(podiumGeo, podiumMat);
    podiumMesh.position.y = -0.225;
    podiumMesh.receiveShadow = true;
    this.showcaseGroup.add(podiumMesh);

    const ringGeo = new THREE.TorusGeometry(4.3, 0.09, 10, 48);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.8,
    });
    const podiumRing = new THREE.Mesh(ringGeo, ringMat);
    podiumRing.position.y = 0.02;
    this.showcaseGroup.add(podiumRing);
    this.scene.add(this.showcaseGroup);

    this.setShowcaseSelection(this.selectedCar, this.selectedCharacter);

    // Pre-compile shaders on real GPUs
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('wheel', this.handleWheel, {
      passive: true,
    });

    this.clock.start();
    this.startLoop();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = () => {
    this.callbacks.onContextLost(false);
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (
      this.phase === 'menu' ||
      this.phase === 'carSelect' ||
      this.phase === 'multiplayerLobby' ||
      this.phase === 'racing'
    ) {
      this.isDraggingOrbit = true;
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.isDraggingOrbit) return;
    const dx = e.clientX - this.dragLastX;
    const dy = e.clientY - this.dragLastY;
    this.dragLastX = e.clientX;
    this.dragLastY = e.clientY;

    if (this.phase === 'racing') {
      this.raceOrbitYaw = THREE.MathUtils.clamp(
        this.raceOrbitYaw - dx * 0.008,
        -Math.PI,
        Math.PI
      );
      this.raceOrbitPitch = THREE.MathUtils.clamp(
        this.raceOrbitPitch + dy * 0.005,
        -0.18,
        0.75
      );
      this.raceOrbitIdleTimer = 1.8;
    } else {
      this.showcaseOrbitYaw -= dx * 0.008;
      this.showcaseOrbitPitch = THREE.MathUtils.clamp(
        this.showcaseOrbitPitch + dy * 0.005,
        0.14,
        0.85
      );
    }
  };

  private handlePointerUp = () => {
    this.isDraggingOrbit = false;
  };

  private handleWheel = (e: WheelEvent) => {
    if (this.phase === 'racing') {
      this.raceZoomOffset = THREE.MathUtils.clamp(
        this.raceZoomOffset + e.deltaY * 0.008,
        -3.5,
        7.0
      );
    } else if (
      this.phase === 'menu' ||
      this.phase === 'carSelect' ||
      this.phase === 'multiplayerLobby'
    ) {
      this.showcaseZoom = THREE.MathUtils.clamp(
        this.showcaseZoom + e.deltaY * 0.008,
        6.8,
        15.0
      );
    }
  };

  private handleResize = () => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private isInputFocused(): boolean {
    const el = document.activeElement;
    return (
      el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement ||
      (el instanceof HTMLElement && el.isContentEditable)
    );
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    if (this.isInputFocused()) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = true;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') this.keys.up = true;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') this.keys.down = true;
    if (e.code === 'KeyC' && (this.phase === 'racing' || this.phase === 'countdown')) {
      this.cycleCameraMode();
    }
    if (e.code === 'Space') {
      if (this.phase === 'racing') {
        e.preventDefault();
      }
      this.keys.nitro = true;
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = false;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') this.keys.up = false;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') this.keys.down = false;
    if (e.code === 'Space') this.keys.nitro = false;
  };

  public cycleCameraMode(): CameraMode {
    const order: CameraMode[] = ['chase', 'action', 'hood', 'drone'];
    const next = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.cameraMode = next;
    this.raceOrbitYaw = 0;
    this.raceOrbitPitch = 0;
    this.raceZoomOffset = 0;
    this.callbacks.onCameraModeChange?.(next);
    return next;
  }

  public getCameraMode(): CameraMode {
    return this.cameraMode;
  }

  public setTouchControl(control: 'left' | 'right' | 'nitro', active: boolean) {
    this.touchControls[control] = active;
  }

  public setShowcaseSelection(car: CarConfig, character: CharacterConfig) {
    this.selectedCar = car;
    this.selectedCharacter = character;
    if (this.showcaseCar) {
      this.showcaseGroup.remove(this.showcaseCar.group);
      this.showcaseCar.dispose();
      this.showcaseCar = null;
    }
    this.showcaseCar = buildSportsCar(car, this.isSoftwareGl, character);
    this.showcaseCar.group.position.set(-0.65, 0, 0);
    this.showcaseGroup.add(this.showcaseCar.group);

    if (this.showcaseCharacter) {
      this.showcaseGroup.remove(this.showcaseCharacter.group);
      this.showcaseCharacter.dispose();
      this.showcaseCharacter = null;
    }
    this.showcaseCharacter = buildRacerCharacter(character, false, this.isSoftwareGl);
    this.showcaseCharacter.group.position.set(1.85, 0, 1.35);
    this.showcaseCharacter.group.rotation.y = 0.42;
    this.showcaseCharacter.group.scale.setScalar(1.08);
    this.showcaseGroup.add(this.showcaseCharacter.group);
  }

  public setPhase(phase: GamePhase) {
    this.phase = phase;
    if (phase === 'intro') {
      this.startIntro();
    } else if (phase === 'menu' || phase === 'carSelect' || phase === 'multiplayerLobby') {
      this.showcaseGroup.visible = true;
      this.clearRacers();
      soundEngine.updateEngine(0, false, false);
    } else {
      this.showcaseGroup.visible = false;
    }
  }

  public startIntro() {
    this.phase = 'intro';
    this.introElapsed = 0;
    this.showcaseOrbitYaw = 0.65;
    this.showcaseOrbitPitch = 0.34;
    this.showcaseZoom = 10.5;
    this.showcaseGroup.visible = true;
    this.speedParticles.visible = false;
    soundEngine.updateEngine(0, false, false);
    this.prepareIntroDemoRacers();

    const lead = this.racers[0];
    if (lead) {
      this.track.sampleAt((lead.t + 0.025) % 1, _sample);
      this.cameraPos
        .copy(_sample.point)
        .addScaledVector(_sample.up, 16)
        .addScaledVector(_sample.right, 10);
      this.track.sampleAt(lead.t, _sample);
      this.cameraLook.copy(_sample.point).addScaledVector(_sample.up, 1.5);
      this.camera.position.copy(this.cameraPos);
      this.camera.lookAt(this.cameraLook);
    }
  }

  private prepareIntroDemoRacers() {
    this.clearRacers();
    const demoSlots = [
      { t: 0.962, lateral: -3.0, speed: 74 },
      { t: 0.955, lateral: 2.8, speed: 75 },
      { t: 0.948, lateral: -2.2, speed: 73 },
      { t: 0.941, lateral: 3.4, speed: 76 },
    ];
    for (let i = 0; i < 4; i++) {
      const carCfg = CARS[i % CARS.length];
      const charCfg = CHARACTERS[i % CHARACTERS.length];
      const mesh = buildSportsCar(carCfg, this.isSoftwareGl, charCfg);
      this.scene.add(mesh.group);
      const slot = demoSlots[i];
      this.racers.push({
        id: `intro-${i}`,
        name: charCfg.name,
        isPlayer: i === 0,
        isRemote: false,
        isAi: true,
        car: carCfg,
        character: charCfg,
        mesh,
        t: slot.t,
        prevT: slot.t,
        targetT: slot.t,
        lap: 1,
        totalProgress: slot.t,
        lateral: slot.lateral,
        lateralVel: 0,
        targetLateral: slot.lateral,
        speed: slot.speed,
        targetSpeed: slot.speed,
        boostTimer: 10,
        boostPower: 18,
        slowTimer: 0,
        aiSkill: 1,
        aiLaneTimer: 1.5 + i * 0.4,
        aiSurgeTimer: 3,
        remoteSteerInput: 0,
        remoteNitroActive: false,
        remoteStopped: false,
        wheelAngle: 0,
        finished: false,
        finishTimeMs: 0,
      });
    }
  }

  public prepareRace(
    selectedCar: CarConfig,
    selectedCharacter: CharacterConfig,
    totalLaps: number
  ) {
    this.raceMode = 'solo';
    this.localClientId = 'player';
    this.selectedCar = selectedCar;
    this.selectedCharacter = selectedCharacter;
    this.totalLaps = totalLaps;
    this.clearRacers();

    this.nitroEnergy = 45;
    this.isSuperNitroActive = false;
    this.superNitroTimer = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.questionsAnswered = 0;
    this.questionsCorrect = 0;
    this.topSpeedKmh = 0;
    this.raceElapsedMs = 0;
    this.boostPadCooldown = 0;

    // Pick 3 opponent cars & remaining 3 characters
    const otherCars = CARS.filter((c) => c.id !== selectedCar.id);
    const otherCharacters = CHARACTERS.filter((ch) => ch.id !== selectedCharacter.id);
    const gridSlots = [
      { t: 0.004, lateral: -3.2 },
      { t: 0.008, lateral: 3.2 },
      { t: 0.011, lateral: -3.2 },
      { t: 0.001, lateral: 3.2 }, // Player starts slightly behind for thrilling overtakes!
    ];

    // Spawn 3 AI racers using remaining characters
    AI_DRIVERS.forEach((driver, idx) => {
      const carCfg = otherCars[idx % otherCars.length];
      const aiChar = otherCharacters[idx % otherCharacters.length];
      const mesh = buildSportsCar(carCfg, this.isSoftwareGl, aiChar);
      this.scene.add(mesh.group);
      const slot = gridSlots[idx];
      this.racers.push({
        id: `ai-${idx}`,
        name: aiChar.name,
        isPlayer: false,
        isRemote: false,
        isAi: true,
        car: carCfg,
        character: aiChar,
        mesh,
        t: slot.t,
        prevT: slot.t,
        targetT: slot.t,
        lap: 1,
        totalProgress: slot.t,
        lateral: slot.lateral,
        lateralVel: 0,
        targetLateral: slot.lateral,
        speed: 0,
        targetSpeed: 0,
        boostTimer: 0,
        boostPower: 0,
        slowTimer: 0,
        aiSkill: driver.baseSkill,
        aiLaneTimer: 1.5 + Math.random() * 2.5,
        aiSurgeTimer: 3 + Math.random() * 5,
        remoteSteerInput: 0,
        remoteNitroActive: false,
        remoteStopped: false,
        wheelAngle: 0,
        finished: false,
        finishTimeMs: 0,
      });
    });

    // Spawn Player racer with selected character + car
    const playerMesh = buildSportsCar(selectedCar, this.isSoftwareGl, selectedCharacter);
    this.scene.add(playerMesh.group);
    const pSlot = gridSlots[3];
    this.racers.push({
      id: 'player',
      name: `${selectedCharacter.name} (You)`,
      isPlayer: true,
      isRemote: false,
      isAi: false,
      car: selectedCar,
      character: selectedCharacter,
      mesh: playerMesh,
      t: pSlot.t,
      prevT: pSlot.t,
      targetT: pSlot.t,
      lap: 1,
      totalProgress: pSlot.t,
      lateral: pSlot.lateral,
      lateralVel: 0,
      targetLateral: pSlot.lateral,
      speed: 0,
      targetSpeed: 0,
      boostTimer: 0,
      boostPower: 0,
      slowTimer: 0,
      aiSkill: 1.0,
      aiLaneTimer: 0,
      aiSurgeTimer: 0,
      remoteSteerInput: 0,
      remoteNitroActive: false,
      remoteStopped: false,
      wheelAngle: 0,
      finished: false,
      finishTimeMs: 0,
    });

    this.snapCameraBehindPlayer();
    this.showcaseGroup.visible = false;
    this.phase = 'countdown';
    this.emitTelemetry();
  }

  public prepareMultiplayerRace(room: RoomStateSnapshot, localClientId: string) {
    this.raceMode = 'multiplayer';
    this.localClientId = localClientId;
    this.totalLaps = room.totalLaps;
    this.clearRacers();

    this.nitroEnergy = 45;
    this.isSuperNitroActive = false;
    this.superNitroTimer = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.questionsAnswered = 0;
    this.questionsCorrect = 0;
    this.topSpeedKmh = 0;
    this.raceElapsedMs = 0;
    this.boostPadCooldown = 0;
    this.networkEmitAccumulator = 0;

    const gridSlots = [
      { t: 0.004, lateral: -3.2 },
      { t: 0.008, lateral: 3.2 },
      { t: 0.011, lateral: -3.2 },
      { t: 0.001, lateral: 3.2 },
    ];

    room.players.forEach((p, idx) => {
      const carCfg = CARS.find((c) => c.id === p.carId) ?? CARS[0];
      const charCfg = CHARACTERS.find((ch) => ch.id === p.characterId) ?? CHARACTERS[0];
      const isLocal = p.clientId === localClientId;
      if (isLocal) {
        this.selectedCar = carCfg;
        this.selectedCharacter = charCfg;
      }
      const mesh = buildSportsCar(
        carCfg,
        this.isSoftwareGl,
        charCfg,
        isLocal ? undefined : p.name
      );
      this.scene.add(mesh.group);
      const slot = gridSlots[p.gridSlot % gridSlots.length] ?? gridSlots[idx % gridSlots.length];
      this.racers.push({
        id: p.clientId,
        name: isLocal ? `${p.name} (You)` : p.name,
        isPlayer: isLocal,
        isRemote: !isLocal,
        isAi: false,
        car: carCfg,
        character: charCfg,
        mesh,
        t: slot.t,
        prevT: slot.t,
        targetT: slot.t,
        lap: 1,
        totalProgress: slot.t,
        lateral: slot.lateral,
        lateralVel: 0,
        targetLateral: slot.lateral,
        speed: 0,
        targetSpeed: 0,
        boostTimer: 0,
        boostPower: 0,
        slowTimer: 0,
        aiSkill: 1.0,
        aiLaneTimer: 0,
        aiSurgeTimer: 0,
        remoteSteerInput: 0,
        remoteNitroActive: false,
        remoteStopped: false,
        wheelAngle: 0,
        finished: false,
        finishTimeMs: 0,
      });
    });

    this.snapCameraBehindPlayer();
    this.showcaseGroup.visible = false;
    this.phase = 'countdown';
    this.emitTelemetry();
  }

  public applyRemoteRaceState(elapsedMs: number, snapshots: NetworkRacerSnapshot[]) {
    if (this.raceMode !== 'multiplayer') return;
    this.raceElapsedMs = elapsedMs;

    for (const snap of snapshots) {
      if (snap.id === this.localClientId) continue;

      let racer = this.racers.find((r) => r.id === snap.id);
      if (!racer) {
        // Lazily spawn server AI bot or late-synced remote racer (idempotent)
        const carCfg = CARS.find((c) => c.id === snap.carId) ?? CARS[0];
        const charCfg =
          CHARACTERS.find((ch) => ch.id === snap.characterId) ?? CHARACTERS[0];
        const mesh = buildSportsCar(carCfg, this.isSoftwareGl, charCfg, snap.name);
        this.scene.add(mesh.group);
        racer = {
          id: snap.id,
          name: snap.name,
          isPlayer: false,
          isRemote: true,
          isAi: snap.isAi,
          car: carCfg,
          character: charCfg,
          mesh,
          t: snap.t,
          prevT: snap.t,
          targetT: snap.t,
          lap: snap.lap,
          totalProgress: snap.totalProgress,
          lateral: snap.lateral,
          lateralVel: 0,
          targetLateral: snap.lateral,
          speed: snap.speed,
          targetSpeed: snap.speed,
          boostTimer: 0,
          boostPower: 0,
          slowTimer: 0,
          aiSkill: 1.0,
          aiLaneTimer: 0,
          aiSurgeTimer: 0,
          remoteSteerInput: snap.steerInput,
          remoteNitroActive: snap.nitroActive,
          remoteStopped: snap.isStopped,
          wheelAngle: 0,
          finished: snap.finished,
          finishTimeMs: snap.finishTimeMs,
        };
        this.racers.push(racer);
      }

      racer.targetT = snap.t;
      racer.targetLateral = snap.lateral;
      racer.targetSpeed = snap.speed;
      racer.lap = snap.lap;
      racer.totalProgress = snap.totalProgress;
      racer.remoteSteerInput = snap.steerInput;
      racer.remoteNitroActive = snap.nitroActive;
      racer.remoteStopped = snap.isStopped;
      racer.finished = snap.finished;
      racer.finishTimeMs = snap.finishTimeMs;
    }
  }

  public applyAuthoritativeFinish(elapsedMs: number, standings: NetworkRacerSnapshot[]) {
    if (this.raceMode !== 'multiplayer') return;
    this.applyRemoteRaceState(elapsedMs, standings);
    this.phase = 'finished';
    soundEngine.updateEngine(0, false, false);
    const finalTelemetry = this.buildTelemetry();
    const won = finalTelemetry.position === 1;
    soundEngine.playVictory(won);
    this.callbacks.onRaceFinish(finalTelemetry);
  }

  private snapCameraBehindPlayer() {
    this.countdownElapsed = 0;
    this.finishOrbitAngle = 0;
    this.nitroShakeIntensity = 0;
    this.racers.forEach((r) => this.syncRacerTransform(r, 0, 0));
    const player = this.getPlayer();
    if (player) {
      this.track.sampleAt(player.t, _sample);
      _worldPos
        .copy(_sample.point)
        .addScaledVector(_sample.right, player.lateral);
      // Start countdown from an angled front-quarter hero view so it sweeps behind the car
      this.cameraPos
        .copy(_worldPos)
        .addScaledVector(_sample.tangent, 12.5)
        .addScaledVector(_sample.right, 9.5)
        .addScaledVector(_sample.up, 5.2);
      this.cameraLook
        .copy(_worldPos)
        .addScaledVector(_sample.up, 1.1);
      this.camera.position.copy(this.cameraPos);
      this.camera.lookAt(this.cameraLook);
    }
  }

  public startRacing() {
    this.phase = 'racing';
    soundEngine.startEngine();
    // Give all cars a crisp launch kick off the line
    this.racers.forEach((r) => {
      r.speed = r.isPlayer ? 24 : 22;
    });
  }

  public applyAnswerResult(correct: boolean): {
    activatedSuperNitro: boolean;
    streak: number;
  } {
    const player = this.getPlayer();
    if (!player || this.phase !== 'racing') {
      return { activatedSuperNitro: false, streak: this.streak };
    }

    this.questionsAnswered++;

    if (correct) {
      this.questionsCorrect++;
      this.streak++;
      if (this.streak > this.bestStreak) this.bestStreak = this.streak;

      this.nitroEnergy = Math.min(
        100,
        this.nitroEnergy +
          26 *
            player.car.physics.nitroCapacityMultiplier *
            player.character.perk.nitroGainMultiplier
      );

      if (this.streak >= 3) {
        // SUPER NITRO BOOST!
        this.isSuperNitroActive = true;
        this.superNitroTimer = 4.6;
        this.nitroEnergy = 100;
        player.boostTimer = 4.6;
        player.boostPower = 38;
        this.streak = 0; // Reset cycle after triggering Super Nitro!
        soundEngine.playNitro(true);
        return { activatedSuperNitro: true, streak: 3 };
      } else {
        // Regular speed boost
        player.boostTimer = Math.max(player.boostTimer, 2.4);
        player.boostPower = Math.max(player.boostPower, 22);
        soundEngine.playCorrect();
        return { activatedSuperNitro: false, streak: this.streak };
      }
    } else {
      // Wrong answer -> stop the car for 30 seconds
      this.streak = 0;
      this.isSuperNitroActive = false;
      this.superNitroTimer = 0;
      player.boostTimer = 0;
      player.slowTimer = 30.0;
      soundEngine.playWrong();
      return { activatedSuperNitro: false, streak: 0 };
    }
  }

  public triggerManualNitro(): boolean {
    if (this.phase !== 'racing') return false;
    if (this.nitroEnergy >= 12) {
      this.keys.nitro = true;
      window.setTimeout(() => {
        this.keys.nitro = false;
      }, 900);
      return true;
    }
    return false;
  }

  private getPlayer(): RacerState | undefined {
    return this.racers.find((r) => r.isPlayer);
  }

  private clearRacers() {
    this.racers.forEach((r) => {
      this.scene.remove(r.mesh.group);
      r.mesh.dispose();
    });
    this.racers = [];
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;

      const delta = Math.min(this.clock.getDelta(), 0.05);

      if (this.phase === 'intro') {
        this.updateIntro(delta);
      } else if (
        this.phase === 'menu' ||
        this.phase === 'carSelect' ||
        this.phase === 'multiplayerLobby'
      ) {
        this.updateShowcase(delta);
      } else {
        this.updateRace(delta);
      }

      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateShowcase(delta: number) {
    this.showcaseAngle += delta * 0.55;
    if (!this.isDraggingOrbit) {
      this.showcaseOrbitYaw += delta * 0.28;
    }

    if (this.showcaseCar) {
      this.showcaseCar.group.rotation.y = Math.sin(this.showcaseAngle * 0.35) * 0.25;
    }
    if (this.showcaseCharacter) {
      this.showcaseCharacter.headGroup.rotation.y =
        Math.sin(this.showcaseAngle * 2.1) * 0.22;
      if (this.showcaseCharacter.rightArmPivot) {
        this.showcaseCharacter.rightArmPivot.rotation.z =
          0.32 + Math.sin(this.showcaseAngle * 3.5) * 0.14;
      }
    }

    const baseZoom =
      this.phase === 'carSelect' || this.phase === 'multiplayerLobby'
        ? Math.min(this.showcaseZoom, 9.6)
        : this.showcaseZoom;
    const horizDist = Math.cos(this.showcaseOrbitPitch) * baseZoom;
    const vertHeight = 1.1 + Math.sin(this.showcaseOrbitPitch) * baseZoom;

    _camDesired.set(
      this.showcaseGroup.position.x + Math.cos(this.showcaseOrbitYaw) * horizDist,
      this.showcaseGroup.position.y + vertHeight,
      this.showcaseGroup.position.z + Math.sin(this.showcaseOrbitYaw) * horizDist
    );
    _camLookDesired.set(
      this.showcaseGroup.position.x +
        (this.phase === 'menu' || this.phase === 'carSelect' || this.phase === 'multiplayerLobby'
          ? 0.45
          : 0),
      this.showcaseGroup.position.y + 0.9,
      this.showcaseGroup.position.z
    );

    this.cameraPos.lerp(_camDesired, 1 - Math.exp(-6.5 * delta));
    this.cameraLook.lerp(_camLookDesired, 1 - Math.exp(-7.5 * delta));
    this.camera.position.copy(this.cameraPos);
    _upTarget.set(0, 1, 0);
    this.camera.up.copy(_upTarget);
    this.camera.lookAt(this.cameraLook);
  }

  private updateIntro(delta: number) {
    this.introElapsed += delta;
    this.showcaseAngle += delta * 0.75;

    // Animate showcase car & driver heroically on the podium
    if (this.showcaseCar) {
      this.showcaseCar.group.rotation.y = Math.sin(this.showcaseAngle * 0.4) * 0.28;
    }
    if (this.showcaseCharacter) {
      this.showcaseCharacter.headGroup.rotation.y =
        Math.sin(this.showcaseAngle * 2.2) * 0.25;
      if (this.showcaseCharacter.rightArmPivot) {
        this.showcaseCharacter.rightArmPivot.rotation.z =
          0.35 + Math.sin(this.showcaseAngle * 4.0) * 0.16;
      }
    }

    // Advance 4 demo cars down the neon track with nitro flames
    const maxLateral = this.track.roadHalfWidth - 2.0;
    for (let i = 0; i < this.racers.length; i++) {
      const r = this.racers[i];
      r.aiLaneTimer -= delta;
      if (r.aiLaneTimer <= 0) {
        r.aiLaneTimer = 1.2 + Math.random() * 1.4;
        r.targetLateral = (Math.random() * 2 - 1) * (maxLateral * 0.72);
      }
      const steerInput = THREE.MathUtils.clamp(
        (r.targetLateral - r.lateral) * 0.4,
        -1,
        1
      );
      r.lateral = THREE.MathUtils.damp(r.lateral, r.targetLateral, 2.6, delta);
      r.t = (r.t + (r.speed * delta) / this.track.totalLength) % 1;
      this.syncRacerTransform(r, steerInput, 1.55, delta);
    }

    const lead = this.racers[0];
    let targetFov = 65;

    if (this.introElapsed < 2.2 && lead) {
      // Act 1: Aerial tracking shot sweeping ahead of the 4-car pack under the start gantry
      const p = THREE.MathUtils.clamp(this.introElapsed / 2.2, 0, 1);
      this.track.sampleAt((lead.t + 0.022) % 1, _sampleAhead);
      this.track.sampleAt(lead.t, _sample);
      _camDesired
        .copy(_sampleAhead.point)
        .addScaledVector(_sampleAhead.right, THREE.MathUtils.lerp(11, -7, p))
        .addScaledVector(_sampleAhead.up, THREE.MathUtils.lerp(14, 5.5, p));
      _camLookDesired
        .copy(_sample.point)
        .addScaledVector(_sample.up, 1.2);
      targetFov = 68;
      this.cameraPos.lerp(_camDesired, 1 - Math.exp(-5.0 * delta));
      this.cameraLook.lerp(_camLookDesired, 1 - Math.exp(-7.5 * delta));
    } else if (this.introElapsed < 4.3 && lead) {
      // Act 2: Low-slung roadside pass alongside the charging cars, tilting toward showcase podium
      const p = THREE.MathUtils.clamp((this.introElapsed - 2.2) / 2.1, 0, 1);
      this.track.sampleAt(lead.t, _sample);
      _camDesired
        .copy(_sample.point)
        .addScaledVector(_sample.right, THREE.MathUtils.lerp(-9.5, -13.5, p))
        .addScaledVector(_sample.tangent, THREE.MathUtils.lerp(-5, 9, p))
        .addScaledVector(_sample.up, THREE.MathUtils.lerp(2.2, 4.8, p));
      _camLookDesired
        .copy(_sample.point)
        .lerp(this.showcaseGroup.position, p * 0.72)
        .addScaledVector(_sample.up, 1.1);
      targetFov = THREE.MathUtils.lerp(72, 64, p);
      this.cameraPos.lerp(_camDesired, 1 - Math.exp(-5.5 * delta));
      this.cameraLook.lerp(_camLookDesired, 1 - Math.exp(-6.5 * delta));
    } else {
      // Act 3: Sweeping hero reveal around Scientist Yarra & car, matching MainMenu camera
      const p = THREE.MathUtils.clamp((this.introElapsed - 4.3) / 1.9, 0, 1);
      const smoothP = p * p * (3 - 2 * p);
      const yaw = THREE.MathUtils.lerp(-1.1, this.showcaseOrbitYaw, smoothP);
      const pitch = THREE.MathUtils.lerp(0.18, this.showcaseOrbitPitch, smoothP);
      const zoom = THREE.MathUtils.lerp(7.8, this.showcaseZoom, smoothP);
      const horizDist = Math.cos(pitch) * zoom;
      const vertHeight = 1.1 + Math.sin(pitch) * zoom;

      _camDesired.set(
        this.showcaseGroup.position.x + Math.cos(yaw) * horizDist,
        this.showcaseGroup.position.y + vertHeight,
        this.showcaseGroup.position.z + Math.sin(yaw) * horizDist
      );
      _camLookDesired.set(
        this.showcaseGroup.position.x + 0.45,
        this.showcaseGroup.position.y + 0.9,
        this.showcaseGroup.position.z
      );
      targetFov = 62;
      this.cameraPos.lerp(_camDesired, 1 - Math.exp(-6.0 * delta));
      this.cameraLook.lerp(_camLookDesired, 1 - Math.exp(-7.0 * delta));
    }

    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 5, delta);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.copy(this.cameraPos);
    _upTarget.set(0, 1, 0);
    this.camera.up.copy(_upTarget);
    this.camera.lookAt(this.cameraLook);
  }

  private updateRace(delta: number) {
    const player = this.getPlayer();
    if (!player) return;

    if (this.phase === 'racing') {
      this.raceElapsedMs += delta * 1000;
    }

    if (this.boostPadCooldown > 0) {
      this.boostPadCooldown -= delta;
    }

    const wantNitro = this.keys.nitro || this.touchControls.nitro;
    const manualNitroActive =
      this.phase === 'racing' &&
      !player.finished &&
      player.slowTimer <= 0 &&
      wantNitro &&
      this.nitroEnergy > 1;

    if (manualNitroActive && !this.isSuperNitroActive) {
      this.nitroEnergy = Math.max(0, this.nitroEnergy - delta * 28);
      const now = performance.now();
      if (now - this.lastNitroSoundTime > 950) {
        this.lastNitroSoundTime = now;
        soundEngine.playNitro(false);
      }
    } else if (this.phase === 'racing' && !this.isSuperNitroActive) {
      // Passive subtle kinetic regeneration
      this.nitroEnergy = Math.min(100, this.nitroEnergy + delta * 2.2);
    }

    if (this.isSuperNitroActive) {
      this.superNitroTimer -= delta;
      if (this.superNitroTimer <= 0) {
        this.isSuperNitroActive = false;
        this.superNitroTimer = 0;
      }
    }

    const anyNitroOnPlayer =
      this.isSuperNitroActive || manualNitroActive || player.boostTimer > 0;

    // Update all racers
    const maxLateral = this.track.roadHalfWidth - 1.45;
    let localPlayerSteer = 0;

    for (let i = 0; i < this.racers.length; i++) {
      const r = this.racers[i];
      if (r.boostTimer > 0) r.boostTimer = Math.max(0, r.boostTimer - delta);
      if (r.slowTimer > 0) r.slowTimer = Math.max(0, r.slowTimer - delta);

      let steerInput = 0;

      if (this.phase === 'racing') {
        if (r.isRemote) {
          // Smoothly interpolate remote human players & server-authoritative AI bots
          let dt = r.targetT - r.t;
          if (dt > 0.5) dt -= 1;
          if (dt < -0.5) dt += 1;
          r.t = (((r.t + dt * Math.min(1, delta * 11)) % 1) + 1) % 1;
          r.lateral = THREE.MathUtils.damp(r.lateral, r.targetLateral, 11, delta);
          r.speed = THREE.MathUtils.damp(r.speed, r.targetSpeed, 9, delta);
          steerInput = r.remoteSteerInput;
        } else {
          if (r.isPlayer && !r.finished) {
            if (r.slowTimer > 0) {
              steerInput = 0;
              r.speed = THREE.MathUtils.damp(r.speed, 0, 10, delta);
              if (r.speed < 0.08) r.speed = 0;
            } else {
              const left = this.keys.left || this.touchControls.left;
              const right = this.keys.right || this.touchControls.right;
              if (left) steerInput -= 1;
              if (right) steerInput += 1;

              const baseMax =
                r.car.physics.maxBaseSpeed * r.character.perk.speedMultiplier;
              let targetSpeed = baseMax * 0.86;
              if (this.keys.up) targetSpeed = baseMax * 1.02;
              if (this.keys.down) targetSpeed = baseMax * 0.42;

              if (this.isSuperNitroActive) {
                targetSpeed = baseMax + 38;
              } else if (manualNitroActive) {
                targetSpeed = Math.max(targetSpeed, baseMax + 24);
              } else if (r.boostTimer > 0) {
                targetSpeed = Math.max(targetSpeed, baseMax + r.boostPower);
              }

              const accel =
                targetSpeed > r.speed
                  ? r.car.physics.accelRate *
                    r.character.perk.accelMultiplier *
                    (anyNitroOnPlayer ? 1.8 : 1.0)
                  : 32;
              r.speed = THREE.MathUtils.damp(r.speed, targetSpeed, accel * 0.14, delta);
            }

            localPlayerSteer = steerInput;

            // Check track chevron boost pads
            if (this.boostPadCooldown <= 0 && r.slowTimer <= 0) {
              for (let b = 0; b < BOOST_PAD_TS.length; b++) {
                const dt = Math.abs(r.t - BOOST_PAD_TS[b]);
                const padLateral = b % 2 === 0 ? -3.5 : 3.5;
                if (dt < 0.008 && Math.abs(r.lateral - padLateral) < 3.0) {
                  r.boostTimer = Math.max(r.boostTimer, 1.3);
                  r.boostPower = Math.max(r.boostPower, 18);
                  this.nitroEnergy = Math.min(100, this.nitroEnergy + 14);
                  this.boostPadCooldown = 1.5;
                  soundEngine.playBoostPad();
                  break;
                }
              }
            }
          } else if (!r.isPlayer) {
            // Solo mode local AI logic
            r.aiLaneTimer -= delta;
            if (r.aiLaneTimer <= 0) {
              r.aiLaneTimer = 1.4 + Math.random() * 2.8;
              r.targetLateral = (Math.random() * 2 - 1) * (maxLateral * 0.82);
            }
            const latDiff = r.targetLateral - r.lateral;
            steerInput = THREE.MathUtils.clamp(latDiff * 0.45, -1, 1);

            r.aiSurgeTimer -= delta;
            if (r.aiSurgeTimer <= 0) {
              r.aiSurgeTimer = 4.5 + Math.random() * 5.0;
              r.boostTimer = 1.4 + Math.random() * 1.1;
              r.boostPower = 12;
            }

            const progressGap = player.totalProgress - r.totalProgress;
            const rubberBand = THREE.MathUtils.clamp(progressGap * 18, -5.5, 7.5);
            let aiTarget =
              r.car.physics.maxBaseSpeed * r.aiSkill +
              rubberBand +
              (r.boostTimer > 0 ? r.boostPower : 0);
            if (r.finished) aiTarget *= 0.45;

            r.speed = THREE.MathUtils.damp(r.speed, aiTarget, 2.8, delta);
          } else {
            // Player after finish line coasts gracefully
            r.speed = THREE.MathUtils.damp(r.speed, 22, 1.8, delta);
          }

          // Lateral steering & clamping
          const steerSpeed =
            16.5 *
            r.car.physics.steerSensitivity *
            r.character.perk.handlingMultiplier;
          r.lateralVel = THREE.MathUtils.damp(
            r.lateralVel,
            steerInput * steerSpeed,
            10,
            delta
          );
          r.lateral += r.lateralVel * delta;
          if (r.lateral < -maxLateral) {
            if (r.isPlayer && r.lateralVel < -3.2) {
              soundEngine.playBump();
            }
            r.lateral = -maxLateral;
            r.lateralVel = Math.max(0, r.lateralVel);
          } else if (r.lateral > maxLateral) {
            if (r.isPlayer && r.lateralVel > 3.2) {
              soundEngine.playBump();
            }
            r.lateral = maxLateral;
            r.lateralVel = Math.min(0, r.lateralVel);
          }

          // Advance along spline
          r.prevT = r.t;
          const deltaT = (r.speed * delta) / this.track.totalLength;
          r.t = (r.t + deltaT) % 1;

          // Lap crossing detection
          if (r.prevT > 0.85 && r.t < 0.15) {
            r.lap++;
            if (r.isPlayer && r.lap <= this.totalLaps) {
              soundEngine.playLapComplete();
              this.callbacks.onLapComplete(r.lap, this.totalLaps);
            }
            if (r.lap > this.totalLaps && !r.finished) {
              r.finished = true;
              r.finishTimeMs = this.raceElapsedMs;
              if (r.isPlayer) {
                if (this.raceMode === 'solo') {
                  this.finalizeRace();
                } else {
                  // Immediately emit finish to server and show finish summary
                  this.callbacks.onLocalStateEmit?.({
                    t: r.t,
                    lateral: r.lateral,
                    speed: r.speed,
                    lap: r.lap,
                    totalProgress: r.totalProgress,
                    steerInput: localPlayerSteer,
                    nitroActive: anyNitroOnPlayer,
                    isStopped: false,
                    finished: true,
                    finishTimeMs: r.finishTimeMs,
                  });
                  const finalTelemetry = this.buildTelemetry();
                  soundEngine.playVictory(finalTelemetry.position === 1);
                  this.callbacks.onRaceFinish(finalTelemetry);
                }
              }
            }
          }
          r.totalProgress = (r.lap - 1) + r.t;
        }
      }

      const flameIntensity = r.isPlayer
        ? this.isSuperNitroActive
          ? 2.0
          : manualNitroActive || r.boostTimer > 0
            ? 1.25
            : 0
        : r.isRemote
          ? r.remoteNitroActive
            ? 1.15
            : 0
          : r.boostTimer > 0
            ? 0.9
            : 0;

      this.syncRacerTransform(r, steerInput, flameIntensity, delta);
    }

    // Soft Car-to-Car collision resolution (push only local-controlled cars)
    for (let i = 0; i < this.racers.length; i++) {
      for (let j = i + 1; j < this.racers.length; j++) {
        const a = this.racers[i];
        const b = this.racers[j];
        let dt = a.t - b.t;
        if (dt > 0.5) dt -= 1;
        if (dt < -0.5) dt += 1;
        const longitudinalDist = Math.abs(dt) * this.track.totalLength;
        const lateralDist = a.lateral - b.lateral;
        if (longitudinalDist < 4.4 && Math.abs(lateralDist) < 2.2) {
          const push = (2.2 - Math.abs(lateralDist)) * 0.5;
          const sign = lateralDist >= 0 ? 1 : -1;
          if (!a.isRemote) {
            a.lateral = THREE.MathUtils.clamp(a.lateral + sign * push, -maxLateral, maxLateral);
          }
          if (!b.isRemote) {
            b.lateral = THREE.MathUtils.clamp(b.lateral - sign * push, -maxLateral, maxLateral);
          }
        }
      }
    }

    // Engine audio & top speed tracking
    if (this.phase === 'racing') {
      const kmh = Math.round(player.speed * 4.35);
      if (kmh > this.topSpeedKmh) this.topSpeedKmh = kmh;
      soundEngine.updateEngine(
        player.speed / player.car.physics.maxBaseSpeed,
        anyNitroOnPlayer,
        true
      );
    } else {
      soundEngine.updateEngine(0, false, false);
    }

    // Dynamic Chase Camera + Speed Particles
    this.updateChaseCamera(player, anyNitroOnPlayer, delta);
    this.updateSpeedParticles(player, anyNitroOnPlayer, delta);

    // Emit local multiplayer telemetry at ~20Hz
    if (this.raceMode === 'multiplayer' && this.phase === 'racing') {
      this.networkEmitAccumulator += delta;
      if (this.networkEmitAccumulator >= 0.05) {
        this.networkEmitAccumulator = 0;
        this.callbacks.onLocalStateEmit?.({
          t: player.t,
          lateral: player.lateral,
          speed: player.speed,
          lap: player.lap,
          totalProgress: player.totalProgress,
          steerInput: localPlayerSteer,
          nitroActive: anyNitroOnPlayer,
          isStopped: player.slowTimer > 0,
          finished: player.finished,
          finishTimeMs: player.finishTimeMs,
        });
      }
    }

    // Emit HUD telemetry at ~20Hz
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= 0.05) {
      this.hudAccumulator = 0;
      this.emitTelemetry();
    }
  }

  private syncRacerTransform(
    r: RacerState,
    steerInput: number,
    flameIntensity: number,
    delta = 0
  ) {
    this.track.sampleAt(r.t, _sample);
    _worldPos
      .copy(_sample.point)
      .addScaledVector(_sample.right, r.lateral)
      .addScaledVector(_sample.up, 0.08);

    r.mesh.group.position.copy(_worldPos);

    // Orient car along track tangent & up normal (+Z forward in car local space)
    _lookTarget.copy(_worldPos).add(_sample.tangent);
    _mat4.lookAt(_lookTarget, _worldPos, _sample.up);
    _quat.setFromRotationMatrix(_mat4);
    r.mesh.group.quaternion.copy(_quat);

    // Visual body lean & steer yaw
    const targetYaw = -steerInput * 0.14;
    r.mesh.group.rotateY(targetYaw);
    r.mesh.group.rotateZ(steerInput * 0.045);

    // Wheel spin & front wheel steering
    r.wheelAngle += r.speed * delta * 2.4;
    for (let w = 0; w < r.mesh.wheels.length; w++) {
      r.mesh.wheels[w].rotation.x = r.wheelAngle;
    }
    for (let fw = 0; fw < r.mesh.frontWheelPivots.length; fw++) {
      r.mesh.frontWheelPivots[fw].rotation.y = THREE.MathUtils.damp(
        r.mesh.frontWheelPivots[fw].rotation.y,
        -steerInput * 0.35,
        14,
        delta || 0.016
      );
    }

    // Nitro exhaust flames
    for (let f = 0; f < r.mesh.nitroFlames.length; f++) {
      const flame = r.mesh.nitroFlames[f];
      if (flameIntensity > 0.05) {
        flame.visible = true;
        const flicker = 0.85 + Math.random() * 0.35;
        flame.scale.set(
          flameIntensity * 0.85,
          flameIntensity * 0.85,
          flameIntensity * flicker
        );
        const fMat = flame.material as THREE.MeshBasicMaterial;
        fMat.color.setHex(flameIntensity > 1.5 ? 0xfbbf24 : 0x38bdf8);
      } else {
        flame.visible = false;
      }
    }
  }

  private updateChaseCamera(
    player: RacerState,
    nitroOn: boolean,
    delta: number
  ) {
    this.track.sampleAt(player.t, _sample);
    this.track.sampleAt((player.t + 0.014) % 1, _sampleAhead);
    _worldPos
      .copy(_sample.point)
      .addScaledVector(_sample.right, player.lateral);

    if (this.phase === 'countdown') {
      // Dramatic sweeping grid fly-by during 3, 2, 1 countdown
      this.countdownElapsed += delta;
      const progress = THREE.MathUtils.clamp(this.countdownElapsed / 2.6, 0, 1);
      const angle = THREE.MathUtils.lerp(0.65, Math.PI, progress * progress * (3 - 2 * progress));
      const radius = THREE.MathUtils.lerp(13.5, 9.8, progress);
      const height = THREE.MathUtils.lerp(5.2, 3.9, progress);

      _camDesired
        .copy(_worldPos)
        .addScaledVector(_sample.tangent, Math.cos(angle) * radius)
        .addScaledVector(_sample.right, Math.sin(angle) * radius)
        .addScaledVector(_sample.up, height);

      _camLookDesired
        .copy(_worldPos)
        .addScaledVector(_sample.tangent, progress * 14)
        .addScaledVector(_sample.up, 1.2);

      this.cameraPos.lerp(_camDesired, 1 - Math.exp(-5.5 * delta));
      this.cameraLook.lerp(_camLookDesired, 1 - Math.exp(-7 * delta));
    } else if (this.phase === 'finished') {
      // Celebratory 360-degree victory orbit around the player's coasting car
      this.finishOrbitAngle += delta * 0.72;
      const radius = 10.5;
      _camDesired
        .copy(_worldPos)
        .addScaledVector(_sample.tangent, Math.cos(this.finishOrbitAngle) * radius)
        .addScaledVector(_sample.right, Math.sin(this.finishOrbitAngle) * radius)
        .addScaledVector(_sample.up, 3.8 + Math.sin(this.finishOrbitAngle * 2) * 0.45);

      _camLookDesired
        .copy(_worldPos)
        .addScaledVector(_sample.up, 1.0);

      this.cameraPos.lerp(_camDesired, 1 - Math.exp(-4.5 * delta));
      this.cameraLook.lerp(_camLookDesired, 1 - Math.exp(-6.5 * delta));
    } else {
      // Active racing camera modes
      if (!this.isDraggingOrbit) {
        if (this.raceOrbitIdleTimer > 0) {
          this.raceOrbitIdleTimer -= delta;
        } else {
          this.raceOrbitYaw = THREE.MathUtils.damp(this.raceOrbitYaw, 0, 4.5, delta);
          this.raceOrbitPitch = THREE.MathUtils.damp(this.raceOrbitPitch, 0, 4.5, delta);
        }
      }

      const steerInput =
        (this.keys.left || this.touchControls.left ? -1 : 0) +
        (this.keys.right || this.touchControls.right ? 1 : 0);

      if (Math.abs(this.raceOrbitYaw) > 0.02 || Math.abs(this.raceOrbitPitch) > 0.02) {
        const orbitRadius = Math.max(
          5.5,
          (this.cameraMode === 'drone' ? 15.8 : this.cameraMode === 'action' ? 7.2 : 9.8) +
            this.raceZoomOffset
        );
        const orbitYaw = Math.PI + this.raceOrbitYaw;
        const orbitHeight = Math.max(
          1.4,
          (this.cameraMode === 'drone' ? 8.8 : 3.6) + this.raceOrbitPitch * 7.5
        );
        _camDesired
          .copy(_worldPos)
          .addScaledVector(_sample.tangent, Math.cos(orbitYaw) * orbitRadius)
          .addScaledVector(_sample.right, Math.sin(orbitYaw) * orbitRadius)
          .addScaledVector(_sample.up, orbitHeight);

        _camLookDesired
          .copy(_worldPos)
          .addScaledVector(_sample.up, 1.1);

        this.cameraPos.lerp(_camDesired, 1 - Math.exp(-12 * delta));
        this.cameraLook.lerp(_camLookDesired, 1 - Math.exp(-12 * delta));
      } else if (this.cameraMode === 'hood') {
        _camDesired
          .copy(_worldPos)
          .addScaledVector(_sample.tangent, 1.15)
          .addScaledVector(_sample.up, 1.65);

        _camLookDesired
          .copy(_worldPos)
          .addScaledVector(_sampleAhead.tangent, 24)
          .addScaledVector(_sample.up, 1.35);

        this.cameraPos.lerp(_camDesired, 1 - Math.exp(-18 * delta));
        this.cameraLook.lerp(_camLookDesired, 1 - Math.exp(-16 * delta));
      } else if (this.cameraMode === 'action') {
        const distBack =
          (this.isSuperNitroActive ? 8.1 : nitroOn ? 7.6 : 6.9) + this.raceZoomOffset;
        const heightUp = 2.45;
        _camDesired
          .copy(_worldPos)
          .addScaledVector(_sample.tangent, -Math.max(4.5, distBack))
          .addScaledVector(_sample.right, -steerInput * 0.95)
          .addScaledVector(_sample.up, heightUp);

        _camLookDesired
          .copy(_worldPos)
          .addScaledVector(_sampleAhead.tangent, 18)
          .addScaledVector(_sample.up, 1.25);

        this.cameraPos.lerp(_camDesired, 1 - Math.exp(-10.5 * delta));
        this.cameraLook.lerp(_camLookDesired, 1 - Math.exp(-13 * delta));
      } else if (this.cameraMode === 'drone') {
        const distBack =
          (this.isSuperNitroActive ? 17.5 : 15.8) + this.raceZoomOffset;
        const heightUp = 9.4;
        _camDesired
          .copy(_worldPos)
          .addScaledVector(_sample.tangent, -Math.max(7.0, distBack))
          .addScaledVector(_sample.right, -steerInput * 1.4)
          .addScaledVector(_sample.up, heightUp);

        _camLookDesired
          .copy(_worldPos)
          .addScaledVector(_sampleAhead.tangent, 15)
          .addScaledVector(_sample.up, 0.9);

        this.cameraPos.lerp(_camDesired, 1 - Math.exp(-6.5 * delta));
        this.cameraLook.lerp(_camLookDesired, 1 - Math.exp(-9 * delta));
      } else {
        // Default 'chase' camera with corner anticipation & dynamic nitro pullback
        const distBack =
          (this.isSuperNitroActive ? 11.6 : nitroOn ? 10.8 : 9.6) + this.raceZoomOffset;
        const heightUp = 3.85;
        _camDesired
          .copy(_worldPos)
          .addScaledVector(_sample.tangent, -Math.max(5.0, distBack))
          .addScaledVector(_sample.right, -steerInput * 1.15)
          .addScaledVector(_sample.up, heightUp);

        _camLookDesired
          .copy(_worldPos)
          .addScaledVector(_sampleAhead.tangent, 17)
          .addScaledVector(_sample.up, 1.35);

        this.cameraPos.lerp(_camDesired, 1 - Math.exp(-8.5 * delta));
        this.cameraLook.lerp(_camLookDesired, 1 - Math.exp(-11.5 * delta));
      }
    }

    // Compute transient nitrodrive / impact camera shake without corrupting damped cameraPos/cameraLook
    const targetShake =
      this.phase === 'racing'
        ? player.slowTimer > 29.4
          ? 0.42
          : this.isSuperNitroActive
            ? 0.34
            : nitroOn
              ? 0.18
              : 0
        : 0;
    const shakeLambda = targetShake > this.nitroShakeIntensity ? 18 : 10;
    this.nitroShakeIntensity = THREE.MathUtils.damp(
      this.nitroShakeIntensity,
      targetShake,
      shakeLambda,
      delta
    );
    this.shakeTime += delta * (this.isSuperNitroActive ? 54 : 42);

    this.camera.position.copy(this.cameraPos);
    _camDesired.copy(this.cameraLook);

    let shakeRoll = 0;
    if (this.nitroShakeIntensity > 0.004) {
      const modeScale = this.cameraMode === 'hood' ? 0.55 : 1.0;
      const amp = this.nitroShakeIntensity * modeScale;
      const waveX =
        Math.sin(this.shakeTime * 1.13) * 0.55 + (Math.random() - 0.5) * 0.9;
      const waveY =
        Math.cos(this.shakeTime * 1.47) * 0.55 + (Math.random() - 0.5) * 0.9;

      this.camera.position.addScaledVector(_sample.right, waveX * amp);
      this.camera.position.addScaledVector(_sample.up, waveY * amp * 0.85);
      _camDesired.addScaledVector(_sample.right, waveX * amp * 0.45);
      _camDesired.addScaledVector(_sample.up, waveY * amp * 0.4);
      shakeRoll = waveX * amp * 0.032;
    }

    _upTarget.set(0, 1, 0);
    this.camera.up.copy(_upTarget);
    this.camera.lookAt(_camDesired);

    // Dynamic FOV widening with speed/nitro & camera preset
    const baseModeFov =
      this.cameraMode === 'hood' ? 68 : this.cameraMode === 'drone' ? 58 : 61;
    const targetFov =
      this.phase === 'finished'
        ? 58
        : this.isSuperNitroActive
          ? baseModeFov + 18
          : nitroOn
            ? baseModeFov + 11
            : baseModeFov + (player.speed / player.car.physics.maxBaseSpeed) * 6;
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 6.5, delta);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Dynamic camera roll when steering + high-frequency nitro tremor
    const steerRoll =
      this.phase === 'racing'
        ? (this.keys.left || this.touchControls.left ? -1 : 0) +
          (this.keys.right || this.touchControls.right ? 1 : 0)
        : 0;
    const rollAmt = this.cameraMode === 'hood' ? 0.045 : 0.036;
    this.cameraRoll = THREE.MathUtils.damp(this.cameraRoll, steerRoll * rollAmt, 6.5, delta);
    this.camera.rotateZ(this.cameraRoll + shakeRoll);
  }

  private updateSpeedParticles(
    player: RacerState,
    nitroOn: boolean,
    delta: number
  ) {
    const pMat = this.speedParticles.material as THREE.PointsMaterial;
    const speedRatio = player.speed / player.car.physics.maxBaseSpeed;
    const targetOpacity =
      this.phase === 'racing' && (nitroOn || speedRatio > 0.92)
        ? this.isSuperNitroActive
          ? 0.92
          : nitroOn
            ? 0.65
            : 0.25
        : 0;

    pMat.opacity = THREE.MathUtils.damp(pMat.opacity, targetOpacity, 8, delta);
    pMat.color.setHex(this.isSuperNitroActive ? 0xfbbf24 : 0x38bdf8);

    if (pMat.opacity <= 0.02) {
      this.speedParticles.visible = false;
      return;
    }
    this.speedParticles.visible = true;

    // Anchor particle volume around camera forward
    this.track.sampleAt(player.t, _sample);
    this.speedParticles.position.copy(this.camera.position);
    this.speedParticles.quaternion.copy(this.camera.quaternion);

    const posAttr = this.speedParticles.geometry.attributes
      .position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const streakVel = (this.isSuperNitroActive ? 75 : 46) * delta;

    for (let i = 0; i < this.particleCount; i++) {
      let z = arr[i * 3 + 2] + streakVel;
      if (z > 6) {
        z = -38 - Math.random() * 14;
        arr[i * 3] = (Math.random() - 0.5) * 22;
        arr[i * 3 + 1] = (Math.random() - 0.5) * 12;
      }
      arr[i * 3 + 2] = z;
    }
    posAttr.needsUpdate = true;
  }

  private buildTelemetry(): RaceTelemetry {
    const sorted = [...this.racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTimeMs - b.finishTimeMs;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });

    const standings: RacerHUDInfo[] = sorted.map((r, idx) => ({
      id: r.id,
      name: r.name,
      isPlayer: r.isPlayer,
      isAi: r.isAi,
      carName: r.car.name,
      primaryColor: r.car.primaryColor,
      suitColor: r.character.suitColor,
      lap: Math.min(r.lap, this.totalLaps),
      position: idx + 1,
      progress: r.totalProgress,
      finished: r.finished,
      finishTimeMs: r.finishTimeMs,
    }));

    const player = this.getPlayer();
    const playerStanding = standings.find((s) => s.isPlayer);
    const speedKmh = player ? Math.round(player.speed * 4.35) : 0;
    const normalizedSpeed = player
      ? player.speed / player.car.physics.maxBaseSpeed
      : 0;

    return {
      speedKmh,
      normalizedSpeed,
      lap: player ? Math.min(player.lap, this.totalLaps) : 1,
      totalLaps: this.totalLaps,
      position: playerStanding ? playerStanding.position : 1,
      totalRacers: this.racers.length,
      nitroEnergy: Math.round(this.nitroEnergy),
      isNitroActive:
        this.isSuperNitroActive ||
        Boolean(player && player.boostTimer > 0) ||
        ((this.keys.nitro || this.touchControls.nitro) && this.nitroEnergy > 1),
      isSuperNitroActive: this.isSuperNitroActive,
      superNitroRemainingSec: Math.max(0, this.superNitroTimer),
      stopPenaltyRemainingSec: player ? Math.max(0, player.slowTimer) : 0,
      streak: this.streak,
      bestStreak: this.bestStreak,
      questionsAnswered: this.questionsAnswered,
      questionsCorrect: this.questionsCorrect,
      topSpeedKmh: this.topSpeedKmh,
      elapsedMs: this.raceElapsedMs,
      standings,
    };
  }

  private emitTelemetry() {
    this.callbacks.onTelemetry(this.buildTelemetry());
  }

  private finalizeRace() {
    this.phase = 'finished';
    soundEngine.updateEngine(0, false, false);

    // Estimate finish times for AI racers still on track based on remaining distance
    const totalGoal = this.totalLaps;
    this.racers.forEach((r) => {
      if (!r.finished) {
        const remainingLaps = Math.max(0.01, totalGoal - r.totalProgress);
        const remainingDist = remainingLaps * this.track.totalLength;
        const estSpeed = Math.max(38, r.speed);
        r.finishTimeMs = this.raceElapsedMs + (remainingDist / estSpeed) * 1000;
        r.finished = true;
      }
    });

    const finalTelemetry = this.buildTelemetry();
    const won = finalTelemetry.position === 1;
    soundEngine.playVictory(won);
    this.callbacks.onRaceFinish(finalTelemetry);
  }

  public dispose() {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener(
      'pointerdown',
      this.handlePointerDown
    );
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('wheel', this.handleWheel);

    this.renderer.domElement.removeEventListener(
      'webglcontextlost',
      this.handleContextLost
    );
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.handleContextRestored
    );

    soundEngine.stopEngine();
    this.clearRacers();
    this.showcaseCar?.dispose();
    this.showcaseCharacter?.dispose();
    this.track.dispose();
    this.envRT.dispose();
    this.speedParticles.geometry.dispose();
    (this.speedParticles.material as THREE.Material).dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
