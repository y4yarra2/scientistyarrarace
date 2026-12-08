import { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { CarSelect } from './components/CarSelect';
import { IntroSequence } from './components/IntroSequence';
import { MainMenu } from './components/MainMenu';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import { RaceHUD } from './components/RaceHUD';
import { WinnerScreen } from './components/WinnerScreen';
import { CARS } from './data/cars';
import { CHARACTERS } from './data/characters';
import { shuffleQuestions } from './data/questions';
import { RaceEngine } from './game/RaceEngine';
import { multiplayerClient } from './network/multiplayerClient';
import {
  CameraMode,
  CarConfig,
  CharacterConfig,
  GamePhase,
  PublicRoomSummary,
  QuizFeedback,
  RaceMode,
  RaceTelemetry,
  RoomStateSnapshot,
  ScienceQuestion,
} from './types/game';

const INITIAL_TELEMETRY: RaceTelemetry = {
  speedKmh: 0,
  normalizedSpeed: 0,
  lap: 1,
  totalLaps: 3,
  position: 4,
  totalRacers: 4,
  nitroEnergy: 45,
  isNitroActive: false,
  isSuperNitroActive: false,
  superNitroRemainingSec: 0,
  stopPenaltyRemainingSec: 0,
  streak: 0,
  bestStreak: 0,
  questionsAnswered: 0,
  questionsCorrect: 0,
  topSpeedKmh: 0,
  elapsedMs: 0,
  standings: [],
};

function getInitialPlayerName(): string {
  if (typeof window === 'undefined') return 'Scientist Yarra';
  return sessionStorage.getItem('syr_player_name') || 'Scientist Yarra';
}

function hasRoomInviteInUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const code = new URLSearchParams(window.location.search).get('room')?.trim();
  return Boolean(code && code.length >= 4);
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RaceEngine | null>(null);

  const initialPhase: GamePhase = hasRoomInviteInUrl() ? 'multiplayerLobby' : 'intro';
  const [phase, setPhase] = useState<GamePhase>(initialPhase);
  const phaseRef = useRef<GamePhase>(initialPhase);
  const [raceMode, setRaceMode] = useState<RaceMode>('solo');
  const raceModeRef = useRef<RaceMode>('solo');

  const [selectedCar, setSelectedCar] = useState<CarConfig>(CARS[0]);
  const [selectedCharacter, setSelectedCharacter] = useState<CharacterConfig>(
    CHARACTERS[0]
  );
  const selectedCarRef = useRef<CarConfig>(CARS[0]);
  const selectedCharacterRef = useRef<CharacterConfig>(CHARACTERS[0]);

  const [totalLaps, setTotalLaps] = useState<number>(3);
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [musicMuted, setMusicMuted] = useState<boolean>(false);
  const [sfxMuted, setSfxMuted] = useState<boolean>(false);
  const [contextLost, setContextLost] = useState<boolean>(false);

  const [countdownText, setCountdownText] = useState<string>('3');
  const [telemetry, setTelemetry] = useState<RaceTelemetry>(INITIAL_TELEMETRY);
  const [finalTelemetry, setFinalTelemetry] = useState<RaceTelemetry | null>(null);

  // Multiplayer state
  const [mpConnected, setMpConnected] = useState<boolean>(false);
  const [playerName, setPlayerName] = useState<string>(getInitialPlayerName);
  const playerNameRef = useRef<string>(playerName);
  const [mpRoom, setMpRoom] = useState<RoomStateSnapshot | null>(null);
  const mpRoomRef = useRef<RoomStateSnapshot | null>(null);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [mpError, setMpError] = useState<string | null>(null);
  const [playerEventBanner, setPlayerEventBanner] = useState<string | null>(null);

  // Trivia question deck
  const [questionQueue, setQuestionQueue] = useState<ScienceQuestion[]>(() =>
    shuffleQuestions()
  );
  const [questionIndex, setQuestionIndex] = useState<number>(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [lastAnswerCorrect, setLastAnswerCorrect] = useState<boolean | null>(null);
  const [feedback, setFeedback] = useState<QuizFeedback | null>(null);
  const [lapToast, setLapToast] = useState<string | null>(null);

  const countdownTimersRef = useRef<number[]>([]);
  const nextQuestionTimerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const lapToastTimerRef = useRef<number | null>(null);
  const mpErrorTimerRef = useRef<number | null>(null);
  const playerEventTimerRef = useRef<number | null>(null);

  useEffect(() => {
    phaseRef.current = phase;
    soundEngine.setMusicIntensity(
      phase === 'intro' || phase === 'countdown' || phase === 'racing'
        ? 'race'
        : 'menu'
    );
  }, [phase]);

  useEffect(() => {
    raceModeRef.current = raceMode;
  }, [raceMode]);

  useEffect(() => {
    mpRoomRef.current = mpRoom;
  }, [mpRoom]);

  useEffect(() => {
    selectedCarRef.current = selectedCar;
  }, [selectedCar]);

  useEffect(() => {
    selectedCharacterRef.current = selectedCharacter;
  }, [selectedCharacter]);

  useEffect(() => {
    playerNameRef.current = playerName;
  }, [playerName]);

  const clearScheduledTimers = useCallback(() => {
    countdownTimersRef.current.forEach((id) => clearTimeout(id));
    countdownTimersRef.current = [];
    if (nextQuestionTimerRef.current !== null) {
      clearTimeout(nextQuestionTimerRef.current);
      nextQuestionTimerRef.current = null;
    }
    if (feedbackTimerRef.current !== null) {
      clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    if (lapToastTimerRef.current !== null) {
      clearTimeout(lapToastTimerRef.current);
      lapToastTimerRef.current = null;
    }
    if (playerEventTimerRef.current !== null) {
      clearTimeout(playerEventTimerRef.current);
      playerEventTimerRef.current = null;
    }
  }, []);

  // Initialize Three.js RaceEngine once on mount
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new RaceEngine(mount, {
      onTelemetry: (data) => {
        setTelemetry(data);
      },
      onLapComplete: (newLap, lapsTotal) => {
        const label =
          newLap === lapsTotal
            ? `FINAL LAP (${newLap}/${lapsTotal})`
            : `LAP ${newLap} / ${lapsTotal}`;
        setLapToast(label);
        if (lapToastTimerRef.current !== null) {
          clearTimeout(lapToastTimerRef.current);
        }
        lapToastTimerRef.current = window.setTimeout(() => {
          setLapToast(null);
        }, 2200);
      },
      onRaceFinish: (finalData) => {
        setFinalTelemetry(finalData);
        setPhase('finished');
      },
      onLocalStateEmit: (netState) => {
        const room = mpRoomRef.current;
        if (raceModeRef.current === 'multiplayer' && room) {
          multiplayerClient.send({
            type: 'race:input',
            roomCode: room.code,
            ...netState,
          });
        }
      },
      onCameraModeChange: (mode) => {
        setCameraMode(mode);
      },
      onContextLost: (lost) => {
        setContextLost(lost);
      },
    });

    engineRef.current = engine;
    if (phaseRef.current === 'intro') {
      engine.setPhase('intro');
    }

    return () => {
      clearScheduledTimers();
      if (mpErrorTimerRef.current !== null) {
        clearTimeout(mpErrorTimerRef.current);
      }
      soundEngine.stopMusic();
      engine.dispose();
      engineRef.current = null;
    };
  }, [clearScheduledTimers]);

  // Subscribe to Multiplayer WebSocket client & support ?room=CODE invite links
  useEffect(() => {
    const unsubStatus = multiplayerClient.subscribeStatus((connected) => {
      setMpConnected(connected);
    });

    const unsubMsgs = multiplayerClient.subscribe((msg) => {
      if (msg.type === 'rooms:updated') {
        setPublicRooms(msg.rooms);
        return;
      }

      if (msg.type === 'error') {
        setMpError(msg.message);
        if (mpErrorTimerRef.current !== null) {
          clearTimeout(mpErrorTimerRef.current);
        }
        mpErrorTimerRef.current = window.setTimeout(() => {
          setMpError(null);
        }, 4200);
        return;
      }

      if (msg.type === 'room:state') {
        setMpRoom(msg.room);
        setMpError(null);
        multiplayerClient.setActiveRoomCode(msg.room.code);

        if (msg.room.phase === 'lobby') {
          if (
            phaseRef.current === 'finished' ||
            phaseRef.current === 'racing' ||
            phaseRef.current === 'countdown'
          ) {
            clearScheduledTimers();
            soundEngine.stopEngine();
            setFinalTelemetry(null);
            setFeedback(null);
            setLapToast(null);
            setPlayerEventBanner(null);
            setPhase('multiplayerLobby');
            engineRef.current?.setPhase('multiplayerLobby');
            engineRef.current?.setShowcaseSelection(
              selectedCarRef.current,
              selectedCharacterRef.current
            );
          }
        } else if (
          msg.room.phase === 'countdown' &&
          phaseRef.current !== 'countdown' &&
          phaseRef.current !== 'racing'
        ) {
          clearScheduledTimers();
          soundEngine.unlock();
          soundEngine.startMusic();
          setRaceMode('multiplayer');
          setFinalTelemetry(null);
          setFeedback(null);
          setLapToast(null);
          setPlayerEventBanner(null);
          setSelectedOption(null);
          setLastAnswerCorrect(null);
          setQuestionQueue(shuffleQuestions());
          setQuestionIndex(0);
          setCountdownText('3');

          engineRef.current?.prepareMultiplayerRace(
            msg.room,
            multiplayerClient.clientId
          );
          setPhase('countdown');
        }
        return;
      }

      if (msg.type === 'race:countdown') {
        setCountdownText(msg.step);
        const isGo = msg.step === 'GO!';
        soundEngine.playCountdownBeep(isGo);
        if (isGo) {
          setPhase('racing');
          engineRef.current?.startRacing();
        } else {
          setPhase('countdown');
        }
        return;
      }

      if (msg.type === 'race:state') {
        engineRef.current?.applyRemoteRaceState(msg.elapsedMs, msg.racers);
        return;
      }

      if (msg.type === 'race:finished') {
        engineRef.current?.applyAuthoritativeFinish(msg.elapsedMs, msg.standings);
        return;
      }

      if (msg.type === 'race:playerEvent') {
        if (msg.clientId === multiplayerClient.clientId && msg.event !== 'finished') {
          return;
        }
        const text =
          msg.event === 'superNitro'
            ? `${msg.playerName} activated SUPER NITRO!`
            : msg.event === 'stopped'
              ? `${msg.playerName} missed a question · Stopped for 30s!`
              : `${msg.playerName} crossed the finish line!`;
        setPlayerEventBanner(text);
        soundEngine.playLobbyEvent();
        if (playerEventTimerRef.current !== null) {
          clearTimeout(playerEventTimerRef.current);
        }
        playerEventTimerRef.current = window.setTimeout(() => {
          setPlayerEventBanner(null);
        }, 2800);
      }
    });

    // Check URL query for ?room=XXXX invite link
    const params = new URLSearchParams(window.location.search);
    const inviteCode = params.get('room')?.trim().toUpperCase();
    if (inviteCode && inviteCode.length >= 4) {
      setRaceMode('multiplayer');
      setPhase('multiplayerLobby');
      engineRef.current?.setPhase('multiplayerLobby');
      multiplayerClient.connect();
      multiplayerClient.send({
        type: 'room:join',
        roomCode: inviteCode,
        playerName: playerNameRef.current,
        carId: selectedCarRef.current.id,
        characterId: selectedCharacterRef.current.id,
      });
    }

    return () => {
      unsubMsgs();
      unsubStatus();
    };
  }, [clearScheduledTimers]);

  const toggleMusicMute = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    setMusicMuted((prev) => {
      const next = !prev;
      soundEngine.setMusicMuted(next);
      return next;
    });
  }, []);

  const toggleSfxMute = useCallback(() => {
    soundEngine.unlock();
    setSfxMuted((prev) => {
      const next = !prev;
      soundEngine.setSfxMuted(next);
      if (!next) {
        soundEngine.playClick();
      }
      return next;
    });
  }, []);

  const handleIntroComplete = useCallback(() => {
    if (phaseRef.current !== 'intro') return;
    soundEngine.playClick();
    setPhase('menu');
    engineRef.current?.setPhase('menu');
  }, []);

  const handleReplayIntro = useCallback(() => {
    soundEngine.unlock();
    soundEngine.startMusic();
    soundEngine.playIntroStinger();
    setPhase('intro');
    engineRef.current?.setPhase('intro');
  }, []);

  const handleGoToCarSelect = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    soundEngine.startMusic();
    setRaceMode('solo');
    setPhase('carSelect');
    engineRef.current?.setPhase('carSelect');
  }, []);

  const handleGoToMultiplayer = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    soundEngine.startMusic();
    setRaceMode('multiplayer');
    setMpError(null);
    setPhase('multiplayerLobby');
    engineRef.current?.setPhase('multiplayerLobby');
    engineRef.current?.setShowcaseSelection(selectedCar, selectedCharacter);
    multiplayerClient.connect();
    multiplayerClient.send({ type: 'rooms:list' });
  }, [selectedCar, selectedCharacter]);

  const handleChangePlayerName = useCallback((name: string) => {
    const cleaned = name.slice(0, 20);
    setPlayerName(cleaned);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('syr_player_name', cleaned);
    }
    if (mpRoomRef.current && cleaned.trim()) {
      multiplayerClient.send({
        type: 'room:updateSelection',
        roomCode: mpRoomRef.current.code,
        playerName: cleaned.trim(),
      });
    }
  }, []);

  const handleSelectCar = useCallback(
    (car: CarConfig) => {
      soundEngine.playSelect();
      setSelectedCar(car);
      engineRef.current?.setShowcaseSelection(car, selectedCharacter);
      if (raceModeRef.current === 'multiplayer' && mpRoomRef.current) {
        multiplayerClient.send({
          type: 'room:updateSelection',
          roomCode: mpRoomRef.current.code,
          carId: car.id,
        });
      }
    },
    [selectedCharacter]
  );

  const handleSelectCharacter = useCallback(
    (character: CharacterConfig) => {
      soundEngine.playSelect();
      setSelectedCharacter(character);
      engineRef.current?.setShowcaseSelection(selectedCar, character);
      if (raceModeRef.current === 'multiplayer' && mpRoomRef.current) {
        multiplayerClient.send({
          type: 'room:updateSelection',
          roomCode: mpRoomRef.current.code,
          characterId: character.id,
        });
      }
    },
    [selectedCar]
  );

  const beginRaceSequence = useCallback(
    (car: CarConfig, character: CharacterConfig, laps: number) => {
      clearScheduledTimers();
      soundEngine.unlock();
      soundEngine.startMusic();

      setRaceMode('solo');
      setFinalTelemetry(null);
      setFeedback(null);
      setLapToast(null);
      setPlayerEventBanner(null);
      setSelectedOption(null);
      setLastAnswerCorrect(null);
      setQuestionQueue(shuffleQuestions());
      setQuestionIndex(0);

      engineRef.current?.prepareRace(car, character, laps);
      setPhase('countdown');
      setCountdownText('3');
      soundEngine.playCountdownBeep(false);

      const t1 = window.setTimeout(() => {
        setCountdownText('2');
        soundEngine.playCountdownBeep(false);
      }, 900);

      const t2 = window.setTimeout(() => {
        setCountdownText('1');
        soundEngine.playCountdownBeep(false);
      }, 1800);

      const t3 = window.setTimeout(() => {
        setCountdownText('GO!');
        soundEngine.playCountdownBeep(true);
        setPhase('racing');
        engineRef.current?.startRacing();
      }, 2700);

      countdownTimersRef.current = [t1, t2, t3];
    },
    [clearScheduledTimers]
  );

  const handleLeaveMultiplayerRoom = useCallback(() => {
    soundEngine.playClick();
    if (mpRoomRef.current) {
      multiplayerClient.send({
        type: 'room:leave',
        roomCode: mpRoomRef.current.code,
      });
    }
    multiplayerClient.setActiveRoomCode(null);
    setMpRoom(null);
    setMpError(null);
    setFinalTelemetry(null);
    setPlayerEventBanner(null);
    if (window.location.search.includes('room=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    if (phaseRef.current !== 'multiplayerLobby') {
      setPhase('multiplayerLobby');
      engineRef.current?.setPhase('multiplayerLobby');
      engineRef.current?.setShowcaseSelection(
        selectedCarRef.current,
        selectedCharacterRef.current
      );
    }
    multiplayerClient.send({ type: 'rooms:list' });
  }, []);

  const handleExitToMenu = useCallback(() => {
    clearScheduledTimers();
    soundEngine.playClick();
    soundEngine.stopEngine();
    if (mpRoomRef.current) {
      multiplayerClient.send({
        type: 'room:leave',
        roomCode: mpRoomRef.current.code,
      });
      multiplayerClient.setActiveRoomCode(null);
      setMpRoom(null);
    }
    setRaceMode('solo');
    setFinalTelemetry(null);
    setPlayerEventBanner(null);
    setPhase('menu');
    engineRef.current?.setPhase('menu');
  }, [clearScheduledTimers]);

  const currentQuestion = questionQueue[questionIndex] || questionQueue[0];

  const handleAnswer = useCallback(
    (optionIndex: number) => {
      if (phaseRef.current !== 'racing' || selectedOption !== null) return;
      if (!currentQuestion) return;

      const isCorrect = optionIndex === currentQuestion.correctIndex;
      setSelectedOption(optionIndex);
      setLastAnswerCorrect(isCorrect);

      const result = engineRef.current?.applyAnswerResult(isCorrect);
      if (raceModeRef.current === 'multiplayer' && mpRoomRef.current) {
        multiplayerClient.send({
          type: 'race:answer',
          roomCode: mpRoomRef.current.code,
          correct: isCorrect,
        });
      }

      const fbId = Date.now();

      if (isCorrect) {
        if (result?.activatedSuperNitro) {
          setFeedback({
            id: fbId,
            type: 'superNitro',
            title: 'SUPER NITRO OVERDRIVE!',
            detail: '3 correct in a row · Maximum warp speed engaged!',
          });
        } else {
          setFeedback({
            id: fbId,
            type: 'boost',
            title: `SPEED BOOST! (${result?.streak ?? 1}/3 Streak)`,
            detail: currentQuestion.fact,
          });
        }
      } else {
        setFeedback({
          id: fbId,
          type: 'slowdown',
          title: 'WRONG ANSWER · CAR STOPPED FOR 30s',
          detail: `Correct: ${currentQuestion.options[currentQuestion.correctIndex]}`,
        });
      }

      if (feedbackTimerRef.current !== null) {
        clearTimeout(feedbackTimerRef.current);
      }
      feedbackTimerRef.current = window.setTimeout(() => {
        setFeedback(null);
      }, 2300);

      if (nextQuestionTimerRef.current !== null) {
        clearTimeout(nextQuestionTimerRef.current);
      }
      nextQuestionTimerRef.current = window.setTimeout(() => {
        setSelectedOption(null);
        setLastAnswerCorrect(null);
        setQuestionIndex((prev) => {
          const next = prev + 1;
          if (next >= questionQueue.length) {
            setQuestionQueue(shuffleQuestions());
            return 0;
          }
          return next;
        });
      }, 850);
    },
    [currentQuestion, questionQueue.length, selectedOption]
  );

  // Keyboard 1-4 shortcuts for fast trivia answering while driving
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'racing') return;
      if (e.key === '1') handleAnswer(0);
      if (e.key === '2') handleAnswer(1);
      if (e.key === '3') handleAnswer(2);
      if (e.key === '4') handleAnswer(3);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleAnswer]);

  const handleTouchControl = useCallback(
    (control: 'left' | 'right' | 'nitro', active: boolean) => {
      engineRef.current?.setTouchControl(control, active);
    },
    []
  );

  const isRoomHost = mpRoom ? mpRoom.hostClientId === multiplayerClient.clientId : false;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950">
      {/* Isolated WebGL Canvas Container */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0 h-full w-full" />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-6 text-center">
          <div className="max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6">
            <h2 className="font-display text-xl font-bold text-white">
              3D Graphics Context Interrupted
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Your browser paused WebGL rendering. Reload or wait a moment for the
              graphics context to restore.
            </p>
          </div>
        </div>
      )}

      {phase === 'intro' && (
        <IntroSequence
          onComplete={handleIntroComplete}
          musicMuted={musicMuted}
          sfxMuted={sfxMuted}
          onToggleMusic={toggleMusicMute}
          onToggleSfx={toggleSfxMute}
        />
      )}

      {phase === 'menu' && (
        <MainMenu
          onPlaySolo={handleGoToCarSelect}
          onPlayMultiplayer={handleGoToMultiplayer}
          onReplayIntro={handleReplayIntro}
          musicMuted={musicMuted}
          sfxMuted={sfxMuted}
          onToggleMusic={toggleMusicMute}
          onToggleSfx={toggleSfxMute}
        />
      )}

      {phase === 'carSelect' && (
        <CarSelect
          selectedCar={selectedCar}
          selectedCharacter={selectedCharacter}
          onSelectCar={handleSelectCar}
          onSelectCharacter={handleSelectCharacter}
          totalLaps={totalLaps}
          onChangeLaps={(laps) => {
            soundEngine.playClick();
            setTotalLaps(laps);
          }}
          onStartRace={() =>
            beginRaceSequence(selectedCar, selectedCharacter, totalLaps)
          }
          onBack={() => {
            soundEngine.playClick();
            setPhase('menu');
            engineRef.current?.setPhase('menu');
          }}
          musicMuted={musicMuted}
          sfxMuted={sfxMuted}
          onToggleMusic={toggleMusicMute}
          onToggleSfx={toggleSfxMute}
        />
      )}

      {phase === 'multiplayerLobby' && (
        <MultiplayerLobby
          connected={mpConnected}
          localClientId={multiplayerClient.clientId}
          playerName={playerName}
          onChangePlayerName={handleChangePlayerName}
          selectedCar={selectedCar}
          selectedCharacter={selectedCharacter}
          onSelectCar={handleSelectCar}
          onSelectCharacter={handleSelectCharacter}
          room={mpRoom}
          publicRooms={publicRooms}
          errorMessage={mpError}
          onCreateRoom={(laps, fillWithAi) => {
            soundEngine.playClick();
            multiplayerClient.send({
              type: 'room:create',
              playerName: playerName.trim() || 'Scientist Yarra',
              carId: selectedCar.id,
              characterId: selectedCharacter.id,
              totalLaps: laps,
              fillWithAi,
            });
          }}
          onJoinRoom={(roomCode) => {
            soundEngine.playClick();
            multiplayerClient.send({
              type: 'room:join',
              roomCode,
              playerName: playerName.trim() || 'Scientist Yarra',
              carId: selectedCar.id,
              characterId: selectedCharacter.id,
            });
          }}
          onLeaveRoom={handleLeaveMultiplayerRoom}
          onToggleReady={() => {
            if (!mpRoom) return;
            soundEngine.playClick();
            const me = mpRoom.players.find(
              (p) => p.clientId === multiplayerClient.clientId
            );
            multiplayerClient.send({
              type: 'room:updateSelection',
              roomCode: mpRoom.code,
              ready: !me?.ready,
            });
          }}
          onUpdateRoomSettings={(laps, fillWithAi) => {
            if (!mpRoom) return;
            soundEngine.playClick();
            multiplayerClient.send({
              type: 'room:updateSelection',
              roomCode: mpRoom.code,
              totalLaps: laps,
              fillWithAi,
            });
          }}
          onStartRace={() => {
            if (!mpRoom) return;
            soundEngine.playClick();
            multiplayerClient.send({
              type: 'room:start',
              roomCode: mpRoom.code,
            });
          }}
          onRefreshRooms={() => {
            soundEngine.playClick();
            multiplayerClient.send({ type: 'rooms:list' });
          }}
          onBack={handleExitToMenu}
          musicMuted={musicMuted}
          sfxMuted={sfxMuted}
          onToggleMusic={toggleMusicMute}
          onToggleSfx={toggleSfxMute}
        />
      )}

      {(phase === 'countdown' || phase === 'racing') && (
        <RaceHUD
          phase={phase}
          raceMode={raceMode}
          playerName={playerName}
          selectedCharacter={selectedCharacter}
          countdownText={countdownText}
          telemetry={telemetry}
          question={currentQuestion}
          selectedOption={selectedOption}
          lastAnswerCorrect={lastAnswerCorrect}
          feedback={feedback}
          lapToast={lapToast}
          playerEventBanner={playerEventBanner}
          cameraMode={cameraMode}
          onCycleCamera={() => {
            soundEngine.playClick();
            const next = engineRef.current?.cycleCameraMode();
            if (next) setCameraMode(next);
          }}
          musicMuted={musicMuted}
          sfxMuted={sfxMuted}
          onToggleMusic={toggleMusicMute}
          onToggleSfx={toggleSfxMute}
          onAnswer={handleAnswer}
          onTouchControl={handleTouchControl}
          onExitToMenu={handleExitToMenu}
        />
      )}

      {phase === 'finished' && finalTelemetry && (
        <WinnerScreen
          telemetry={finalTelemetry}
          raceMode={raceMode}
          isRoomHost={isRoomHost}
          onRestart={() =>
            beginRaceSequence(selectedCar, selectedCharacter, totalLaps)
          }
          onChangeCar={() => {
            soundEngine.playClick();
            setFinalTelemetry(null);
            setPhase('carSelect');
            engineRef.current?.setPhase('carSelect');
          }}
          onMultiplayerRematch={() => {
            if (!mpRoom) return;
            soundEngine.playClick();
            multiplayerClient.send({
              type: 'room:rematch',
              roomCode: mpRoom.code,
            });
          }}
          onLeaveMultiplayer={handleLeaveMultiplayerRoom}
        />
      )}
    </div>
  );
}
