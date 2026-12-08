/**
 * Procedural Web Audio API sound effects & dual-mode arcade synthwave music engine.
 * Zero external audio assets required; protected by a master dynamics compressor.
 */

export type MusicIntensity = 'menu' | 'race';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private sfxMuted = false;
  private musicMuted = false;
  private musicIntensity: MusicIntensity = 'menu';
  private musicPlaying = false;
  private musicTimerId: number | null = null;
  private musicStep = 0;
  private lastBumpTime = 0;
  private unlockBound = false;

  constructor() {
    this.bindGlobalUnlock();
  }

  private bindGlobalUnlock() {
    if (typeof window === 'undefined' || this.unlockBound) return;
    this.unlockBound = true;

    const handleFirstGesture = () => {
      this.unlock();
      if (!this.musicPlaying) {
        this.startMusic();
      }
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
      window.removeEventListener('touchstart', handleFirstGesture);
    };

    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true });
    window.addEventListener('touchstart', handleFirstGesture, { passive: true });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 5;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicMuted ? 0 : 0.34;

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxMuted ? 0 : 0.78;

      this.musicGain.connect(this.compressor);
      this.sfxGain.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Shared 1.5s white noise buffer for snares, hi-hats, and whooshes
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * 1.5);
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock() {
    this.ensureContext();
  }

  public setMuted(muted: boolean) {
    this.sfxMuted = muted;
    this.musicMuted = muted;
    this.syncVolumes();
  }

  public setSfxMuted(muted: boolean) {
    this.sfxMuted = muted;
    this.syncVolumes();
  }

  public setMusicMuted(muted: boolean) {
    this.musicMuted = muted;
    if (!muted && !this.musicPlaying) {
      this.startMusic();
    }
    this.syncVolumes();
  }

  public isSfxMuted(): boolean {
    return this.sfxMuted;
  }

  public isMusicMuted(): boolean {
    return this.musicMuted;
  }

  public isMuted(): boolean {
    return this.sfxMuted && this.musicMuted;
  }

  private syncVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(this.sfxMuted ? 0 : 0.78, t, 0.04);
    }
    if (this.musicGain) {
      this.musicGain.gain.setTargetAtTime(
        this.musicMuted ? 0 : this.musicIntensity === 'race' ? 0.36 : 0.26,
        t,
        0.08
      );
    }
  }

  public setMusicIntensity(intensity: MusicIntensity) {
    if (this.musicIntensity === intensity) return;
    this.musicIntensity = intensity;
    this.syncVolumes();
    if (this.musicPlaying) {
      // Restart timer loop at the new tempo smoothly
      this.stopMusic();
      this.startMusic();
    }
  }

  public startEngine() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.engineOsc) return;

    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 240;
    this.engineFilter.Q.value = 2.8;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.001;

    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;

    this.engineSubOsc = ctx.createOscillator();
    this.engineSubOsc.type = 'triangle';
    this.engineSubOsc.frequency.value = 27.5;

    this.engineOsc.connect(this.engineFilter);
    this.engineSubOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxGain);

    this.engineOsc.start();
    this.engineSubOsc.start();
  }

  public updateEngine(normalizedSpeed: number, isNitro: boolean, active: boolean) {
    if (
      !this.ctx ||
      !this.engineOsc ||
      !this.engineSubOsc ||
      !this.engineFilter ||
      !this.engineGain
    ) {
      return;
    }
    const t = this.ctx.currentTime;
    if (!active || this.sfxMuted) {
      this.engineGain.gain.setTargetAtTime(0.0001, t, 0.08);
      return;
    }
    const clamped = Math.max(0, Math.min(1.5, normalizedSpeed));
    const baseFreq = 50 + clamped * 122 + (isNitro ? 38 : 0);
    this.engineOsc.frequency.setTargetAtTime(baseFreq, t, 0.06);
    this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(
      240 + clamped * 960 + (isNitro ? 680 : 0),
      t,
      0.06
    );
    this.engineGain.gain.setTargetAtTime(
      0.06 + clamped * 0.06 + (isNitro ? 0.032 : 0),
      t,
      0.06
    );
  }

  public stopEngine() {
    if (this.engineOsc) {
      try {
        this.engineOsc.stop();
        this.engineOsc.disconnect();
      } catch {}
      this.engineOsc = null;
    }
    if (this.engineSubOsc) {
      try {
        this.engineSubOsc.stop();
        this.engineSubOsc.disconnect();
      } catch {}
      this.engineSubOsc = null;
    }
    this.engineFilter?.disconnect();
    this.engineGain?.disconnect();
    this.engineFilter = null;
    this.engineGain = null;
  }

  private playNoiseHit(
    time: number,
    duration: number,
    filterType: BiquadFilterType,
    filterFreq: number,
    gainPeak: number,
    dest: AudioNode
  ) {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    src.start(time);
    src.stop(time + duration + 0.01);
  }

  public startMusic() {
    const ctx = this.ensureContext();
    if (!ctx || this.musicPlaying) return;
    this.musicPlaying = true;

    // 16th-note tempo: 118 BPM in menu (~127ms), 136 BPM in race (~110ms)
    const isRace = this.musicIntensity === 'race';
    const stepMs = isRace ? 110 : 127;

    // 64-step (4-bar) Am -> F -> C -> G progression
    const bassRoots = [
      // Bar 1 (Am)
      55.0, 55.0, 110.0, 55.0, 55.0, 55.0, 110.0, 55.0,
      55.0, 55.0, 110.0, 55.0, 55.0, 65.41, 110.0, 73.42,
      // Bar 2 (F)
      43.65, 43.65, 87.31, 43.65, 43.65, 43.65, 87.31, 43.65,
      43.65, 43.65, 87.31, 43.65, 43.65, 55.0, 87.31, 65.41,
      // Bar 3 (C)
      65.41, 65.41, 130.81, 65.41, 65.41, 65.41, 130.81, 65.41,
      65.41, 65.41, 130.81, 65.41, 65.41, 73.42, 130.81, 82.41,
      // Bar 4 (G -> Em turn)
      49.0, 49.0, 98.0, 49.0, 49.0, 49.0, 98.0, 49.0,
      61.74, 61.74, 123.47, 61.74, 55.0, 65.41, 73.42, 82.41,
    ];

    const chordPads: Record<number, number[]> = {
      0: [220.0, 261.63, 329.63, 493.88],   // Am9
      16: [174.61, 220.0, 261.63, 329.63],  // Fmaj7
      32: [261.63, 329.63, 392.0, 493.88],  // Cmaj7
      48: [196.0, 246.94, 293.66, 392.0],   // G6
    };

    const leadMelody = [
      // Bar 1
      440.0, 0, 523.25, 0, 659.25, 0, 587.33, 523.25,
      440.0, 0, 0, 392.0, 440.0, 0, 523.25, 0,
      // Bar 2
      349.23, 0, 440.0, 0, 523.25, 0, 493.88, 440.0,
      349.23, 0, 392.0, 0, 440.0, 0, 523.25, 0,
      // Bar 3
      523.25, 0, 659.25, 0, 783.99, 0, 659.25, 587.33,
      523.25, 0, 587.33, 0, 659.25, 0, 783.99, 0,
      // Bar 4
      587.33, 0, 659.25, 0, 783.99, 0, 880.0, 0,
      783.99, 0, 659.25, 587.33, 523.25, 0, 493.88, 0,
    ];

    const tick = () => {
      if (!this.musicPlaying || !this.ctx || !this.musicGain) return;
      if (this.ctx.state === 'running' && !this.musicMuted) {
        const now = this.ctx.currentTime;
        const idx = this.musicStep % 64;
        const raceMode = this.musicIntensity === 'race';

        // 1. Warm Polyphonic Chord Pad at start of each bar
        const padNotes = chordPads[idx];
        if (padNotes) {
          padNotes.forEach((freq) => {
            if (!this.ctx || !this.musicGain) return;
            const pOsc = this.ctx.createOscillator();
            const pFilter = this.ctx.createBiquadFilter();
            const pGain = this.ctx.createGain();
            pOsc.type = 'sawtooth';
            pOsc.frequency.setValueAtTime(freq, now);
            pFilter.type = 'lowpass';
            pFilter.frequency.setValueAtTime(raceMode ? 1200 : 880, now);
            pGain.gain.setValueAtTime(0.001, now);
            pGain.gain.linearRampToValueAtTime(raceMode ? 0.055 : 0.065, now + 0.14);
            pGain.gain.exponentialRampToValueAtTime(0.001, now + (stepMs * 15) / 1000);
            pOsc.connect(pFilter);
            pFilter.connect(pGain);
            pGain.connect(this.musicGain);
            pOsc.start(now);
            pOsc.stop(now + (stepMs * 15.5) / 1000);
          });
        }

        // 2. Driving Synthwave Bass (every step in race, 8th-notes in menu)
        if (raceMode || idx % 2 === 0) {
          const bassFreq = bassRoots[idx];
          const bOsc = this.ctx.createOscillator();
          const bFilter = this.ctx.createBiquadFilter();
          const bGain = this.ctx.createGain();
          bOsc.type = 'sawtooth';
          bOsc.frequency.setValueAtTime(bassFreq, now);
          bFilter.type = 'lowpass';
          bFilter.frequency.setValueAtTime(raceMode ? 760 : 480, now);
          bFilter.frequency.exponentialRampToValueAtTime(140, now + 0.095);
          bGain.gain.setValueAtTime(raceMode ? 0.24 : 0.17, now);
          bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.105);
          bOsc.connect(bFilter);
          bFilter.connect(bGain);
          bGain.connect(this.musicGain);
          bOsc.start(now);
          bOsc.stop(now + 0.11);
        }

        // 3. Punchy Kick on beats (0, 4, 8, 12)
        if (idx % 4 === 0) {
          const kOsc = this.ctx.createOscillator();
          const kGain = this.ctx.createGain();
          kOsc.type = 'sine';
          kOsc.frequency.setValueAtTime(150, now);
          kOsc.frequency.exponentialRampToValueAtTime(40, now + 0.095);
          kGain.gain.setValueAtTime(raceMode ? 0.42 : 0.28, now);
          kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
          kOsc.connect(kGain);
          kGain.connect(this.musicGain);
          kOsc.start(now);
          kOsc.stop(now + 0.13);
        }

        // 4. Crisp Snare on beats 2 & 4 (step 4 & 12 within each bar)
        if (idx % 8 === 4) {
          // Snare punch body
          const sOsc = this.ctx.createOscillator();
          const sGain = this.ctx.createGain();
          sOsc.type = 'triangle';
          sOsc.frequency.setValueAtTime(195, now);
          sOsc.frequency.exponentialRampToValueAtTime(95, now + 0.07);
          sGain.gain.setValueAtTime(raceMode ? 0.18 : 0.1, now);
          sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
          sOsc.connect(sGain);
          sGain.connect(this.musicGain);
          sOsc.start(now);
          sOsc.stop(now + 0.09);

          // Filtered noise snap
          this.playNoiseHit(
            now,
            0.11,
            'highpass',
            1600,
            raceMode ? 0.16 : 0.08,
            this.musicGain
          );
        }

        // 5. Filtered Hi-Hats on offbeats (plus crash on bar 1)
        if (idx === 0) {
          this.playNoiseHit(now, 0.35, 'highpass', 5200, 0.1, this.musicGain);
        } else if (idx % 2 === 1) {
          const isOpen = idx % 4 === 2;
          this.playNoiseHit(
            now,
            isOpen ? 0.07 : 0.032,
            'highpass',
            6800,
            raceMode ? 0.065 : 0.035,
            this.musicGain
          );
        }

        // 6. Heroic Lead Synth Melody
        const leadFreq = leadMelody[idx];
        if (leadFreq > 0) {
          const aOsc = this.ctx.createOscillator();
          const aSub = this.ctx.createOscillator();
          const aFilter = this.ctx.createBiquadFilter();
          const aGain = this.ctx.createGain();
          aOsc.type = raceMode ? 'sawtooth' : 'triangle';
          aSub.type = 'triangle';
          aOsc.frequency.setValueAtTime(leadFreq, now);
          aSub.frequency.setValueAtTime(leadFreq * 1.004, now); // subtle chorus width
          aFilter.type = 'lowpass';
          aFilter.frequency.setValueAtTime(raceMode ? 2800 : 1600, now);
          aGain.gain.setValueAtTime(raceMode ? 0.12 : 0.09, now);
          aGain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
          aOsc.connect(aFilter);
          aSub.connect(aFilter);
          aFilter.connect(aGain);
          aGain.connect(this.musicGain);
          aOsc.start(now);
          aSub.start(now);
          aOsc.stop(now + 0.22);
          aSub.stop(now + 0.22);
        }
      }
      this.musicStep++;
      this.musicTimerId = window.setTimeout(tick, stepMs);
    };

    tick();
  }

  public stopMusic() {
    this.musicPlaying = false;
    if (this.musicTimerId !== null) {
      clearTimeout(this.musicTimerId);
      this.musicTimerId = null;
    }
  }

  public playClick() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.sfxMuted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.045);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playSelect() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.sfxMuted) return;
    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.04);
      gain.gain.setValueAtTime(0.13, now + idx * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.04 + 0.11);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + idx * 0.04);
      osc.stop(now + idx * 0.04 + 0.12);
    });
  }

  public playLobbyEvent() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.sfxMuted) return;
    const now = ctx.currentTime;
    [659.25, 987.77].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.11, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.14);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.15);
    });
  }

  public playCountdownBeep(isGo: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.sfxMuted) return;
    const now = ctx.currentTime;
    const freqs = isGo ? [523.25, 659.25, 1046.5] : [440];
    freqs.forEach((f) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isGo ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      if (isGo) {
        osc.frequency.exponentialRampToValueAtTime(f * 1.12, now + 0.15);
      }
      gain.gain.setValueAtTime(isGo ? 0.16 : 0.26, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.42 : 0.2));
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now);
      osc.stop(now + (isGo ? 0.45 : 0.22));
    });
  }

  public playCorrect() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.sfxMuted) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.05);
      gain.gain.setValueAtTime(0.2, now + i * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.22);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + i * 0.05);
      osc.stop(now + i * 0.05 + 0.24);
    });
  }

  public playWrong() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.sfxMuted) return;
    const now = ctx.currentTime;

    // Two-tone buzzer + power-down engine stall sweep
    [0, 0.16].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const startFreq = idx === 0 ? 220 : 165;
      osc.frequency.setValueAtTime(startFreq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(75, now + offset + 0.18);
      gain.gain.setValueAtTime(0.2, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.2);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + offset);
      osc.stop(now + offset + 0.22);
    });
  }

  public playBoostPad() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.sfxMuted) return;
    const now = ctx.currentTime;

    // Electric chevron pad shimmer + whoosh
    this.playNoiseHit(now, 0.24, 'bandpass', 1800, 0.16, this.sfxGain);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.22);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  public playBump() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.sfxMuted) return;
    const perfNow = performance.now();
    if (perfNow - this.lastBumpTime < 280) return;
    this.lastBumpTime = perfNow;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.14);

    this.playNoiseHit(now, 0.09, 'bandpass', 950, 0.12, this.sfxGain);
  }

  public playNitro(isSuper: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.sfxMuted) return;
    const now = ctx.currentTime;

    // Jet noise exhaust blast
    this.playNoiseHit(
      now,
      isSuper ? 0.55 : 0.32,
      'bandpass',
      isSuper ? 2200 : 1400,
      isSuper ? 0.22 : 0.14,
      this.sfxGain
    );

    // Rising turbine whoosh
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isSuper ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(isSuper ? 220 : 180, now);
    osc.frequency.exponentialRampToValueAtTime(isSuper ? 1280 : 760, now + 0.36);
    gain.gain.setValueAtTime(isSuper ? 0.22 : 0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isSuper ? 0.58 : 0.38));
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.6);

    if (isSuper) {
      const chord = [523.25, 659.25, 783.99, 1046.5];
      chord.forEach((f, idx) => {
        const cOsc = ctx.createOscillator();
        const cGain = ctx.createGain();
        cOsc.type = 'sine';
        cOsc.frequency.setValueAtTime(f, now + idx * 0.04);
        cGain.gain.setValueAtTime(0.15, now + idx * 0.04);
        cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
        cOsc.connect(cGain);
        cGain.connect(this.sfxGain!);
        cOsc.start(now + idx * 0.04);
        cOsc.stop(now + 0.65);
      });
    }
  }

  public playLapComplete() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.sfxMuted) return;
    const now = ctx.currentTime;
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.065);
      gain.gain.setValueAtTime(0.2, now + idx * 0.065);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.25);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + idx * 0.065);
      osc.stop(now + idx * 0.065 + 0.27);
    });
  }

  public playIntroStinger() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.sfxMuted) return;
    const now = ctx.currentTime;

    // Cinematic sub swell + filtered jet pass
    this.playNoiseHit(now, 0.75, 'bandpass', 950, 0.14, this.sfxGain);

    // Ascending synthwave fanfare chord (Am -> C -> E -> A5)
    const notes = [220, 329.63, 440, 523.25, 659.25, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = idx < 2 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.065);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now + idx * 0.065);
      filter.frequency.exponentialRampToValueAtTime(3400, now + idx * 0.065 + 0.35);
      gain.gain.setValueAtTime(0.001, now + idx * 0.065);
      gain.gain.linearRampToValueAtTime(0.14, now + idx * 0.065 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.65);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + idx * 0.065);
      osc.stop(now + idx * 0.065 + 0.7);
    });
  }

  public playVictory(won: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.sfxMuted) return;
    const now = ctx.currentTime;
    const notes = won
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]
      : [440, 493.88, 523.25, 587.33];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.085);
      gain.gain.setValueAtTime(0.22, now + idx * 0.085);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.085 + 0.45);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + idx * 0.085);
      osc.stop(now + idx * 0.085 + 0.48);
    });
  }
}

export const soundEngine = new SoundEngine();
