/**
 * 100% procedural Web Audio API sound & arcade synthwave music engine.
 * Zero external audio assets required.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private muted = false;
  private musicPlaying = false;
  private musicTimerId: number | null = null;
  private musicStep = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.7;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.22;
      this.musicGain.connect(this.masterGain);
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
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : 0.7,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public startEngine() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.engineOsc) return;

    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 220;
    this.engineFilter.Q.value = 2.5;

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
    this.engineGain.connect(this.masterGain);

    this.engineOsc.start();
    this.engineSubOsc.start();
  }

  public updateEngine(normalizedSpeed: number, isNitro: boolean, active: boolean) {
    if (!this.ctx || !this.engineOsc || !this.engineSubOsc || !this.engineFilter || !this.engineGain) {
      return;
    }
    const t = this.ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0.0001, t, 0.08);
      return;
    }
    const clamped = Math.max(0, Math.min(1.5, normalizedSpeed));
    const baseFreq = 52 + clamped * 115 + (isNitro ? 35 : 0);
    this.engineOsc.frequency.setTargetAtTime(baseFreq, t, 0.06);
    this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(
      240 + clamped * 900 + (isNitro ? 600 : 0),
      t,
      0.06
    );
    this.engineGain.gain.setTargetAtTime(
      0.065 + clamped * 0.055 + (isNitro ? 0.03 : 0),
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

  public startMusic() {
    const ctx = this.ensureContext();
    if (!ctx || this.musicPlaying) return;
    this.musicPlaying = true;
    this.musicStep = 0;

    // 132 BPM 16th notes (~113.6 ms per step)
    const stepMs = 115;
    const bassPattern = [
      55, 55, 110, 55, 55, 55, 110, 55,
      65.41, 65.41, 130.81, 65.41, 73.42, 73.42, 146.83, 73.42,
      49, 49, 98, 49, 49, 49, 98, 49,
      61.74, 61.74, 123.47, 61.74, 55, 65.41, 73.42, 82.41,
    ];
    const arpPattern = [
      440, 0, 523.25, 0, 659.25, 0, 523.25, 440,
      392, 0, 493.88, 0, 587.33, 0, 493.88, 392,
      349.23, 0, 440, 0, 523.25, 0, 440, 349.23,
      392, 440, 493.88, 0, 659.25, 0, 587.33, 0,
    ];

    const tick = () => {
      if (!this.musicPlaying || !this.ctx || !this.musicGain) return;
      if (this.ctx.state === 'running' && !this.muted) {
        const now = this.ctx.currentTime;
        const idx = this.musicStep % bassPattern.length;

        // Driving synth bass
        const bassFreq = bassPattern[idx];
        const bOsc = this.ctx.createOscillator();
        const bFilter = this.ctx.createBiquadFilter();
        const bGain = this.ctx.createGain();
        bOsc.type = 'sawtooth';
        bOsc.frequency.setValueAtTime(bassFreq, now);
        bFilter.type = 'lowpass';
        bFilter.frequency.setValueAtTime(580, now);
        bFilter.frequency.exponentialRampToValueAtTime(160, now + 0.09);
        bGain.gain.setValueAtTime(0.24, now);
        bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        bOsc.connect(bFilter);
        bFilter.connect(bGain);
        bGain.connect(this.musicGain);
        bOsc.start(now);
        bOsc.stop(now + 0.105);

        // Kick on quarter beats
        if (idx % 4 === 0) {
          const kOsc = this.ctx.createOscillator();
          const kGain = this.ctx.createGain();
          kOsc.type = 'sine';
          kOsc.frequency.setValueAtTime(140, now);
          kOsc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
          kGain.gain.setValueAtTime(0.36, now);
          kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
          kOsc.connect(kGain);
          kGain.connect(this.musicGain);
          kOsc.start(now);
          kOsc.stop(now + 0.12);
        }

        // Crisp hi-hat offbeats
        if (idx % 2 === 1) {
          const hOsc = this.ctx.createOscillator();
          const hGain = this.ctx.createGain();
          hOsc.type = 'square';
          hOsc.frequency.setValueAtTime(6200, now);
          hGain.gain.setValueAtTime(0.03, now);
          hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
          hOsc.connect(hGain);
          hGain.connect(this.musicGain);
          hOsc.start(now);
          hOsc.stop(now + 0.035);
        }

        // Melodic arcade lead arp
        const arpFreq = arpPattern[idx];
        if (arpFreq > 0) {
          const aOsc = this.ctx.createOscillator();
          const aGain = this.ctx.createGain();
          aOsc.type = 'triangle';
          aOsc.frequency.setValueAtTime(arpFreq, now);
          aGain.gain.setValueAtTime(0.11, now);
          aGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
          aOsc.connect(aGain);
          aGain.connect(this.musicGain);
          aOsc.start(now);
          aOsc.stop(now + 0.17);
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
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.05);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playCountdownBeep(isGo: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isGo ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    if (isGo) {
      osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.12);
    }
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.35 : 0.18));
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.38 : 0.2));
  }

  public playCorrect() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      gain.gain.setValueAtTime(0.2, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.24);
    });
  }

  public playWrong() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.linearRampToValueAtTime(120, now + 0.24);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playNitro(isSuper: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;

    // Rising turbine whoosh
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isSuper ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(isSuper ? 220 : 180, now);
    osc.frequency.exponentialRampToValueAtTime(isSuper ? 1200 : 720, now + 0.35);
    gain.gain.setValueAtTime(isSuper ? 0.25 : 0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isSuper ? 0.55 : 0.38));
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.6);

    if (isSuper) {
      const chord = [523.25, 659.25, 783.99, 1046.5];
      chord.forEach((f, idx) => {
        const cOsc = ctx.createOscillator();
        const cGain = ctx.createGain();
        cOsc.type = 'sine';
        cOsc.frequency.setValueAtTime(f, now + idx * 0.04);
        cGain.gain.setValueAtTime(0.14, now + idx * 0.04);
        cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        cOsc.connect(cGain);
        cGain.connect(this.masterGain!);
        cOsc.start(now + idx * 0.04);
        cOsc.stop(now + 0.58);
      });
    }
  }

  public playLapComplete() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    const notes = [587.33, 739.99, 880];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.07);
      gain.gain.setValueAtTime(0.2, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.25);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.27);
    });
  }

  public playVictory(won: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    const notes = won
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
      : [440, 493.88, 523.25, 587.33];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.09);
      gain.gain.setValueAtTime(0.22, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.45);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.48);
    });
  }
}

export const soundEngine = new SoundEngine();
