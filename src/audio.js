/**
 * Zero-asset Web Audio API retro arcade synthesizer for Star Vanguard (1981).
 *
 * Safe to instantiate before a user gesture and safe to import/construct in
 * headless/Node environments without Web Audio support.
 */

const MASTER_GAIN = 0.36;
const MIN_TEMPO = 80;
const MAX_TEMPO = 220;
const DEFAULT_TEMPO = 120;
const NOISE_DURATION_SEC = 1.5;

// Classic 4-note descending Space-Invaders-inspired bass ostinato (Hz).
// Tuned slightly above pure sub range so it punches cleanly on laptop speakers too.
const BEAT_FREQUENCIES = [98.0, 92.5, 87.31, 82.41]; // G2, F#2, F2, E2

function clampTempo(tempo) {
  const value = Number(tempo);
  if (!Number.isFinite(value)) return DEFAULT_TEMPO;
  return Math.max(MIN_TEMPO, Math.min(MAX_TEMPO, value));
}

function getAudioContextClass() {
  if (typeof window !== 'undefined') {
    return window.AudioContext || window.webkitAudioContext || null;
  }
  if (typeof globalThis !== 'undefined') {
    return globalThis.AudioContext || globalThis.webkitAudioContext || null;
  }
  return null;
}

export class RetroAudio {
  constructor() {
    this._ctx = null;
    this._masterGain = null;
    this._compressor = null;
    this._noiseBuffer = null;

    this._muted = false;
    this._beatTimer = null;
    this._beatTempo = DEFAULT_TEMPO;
    this._beatStep = 0;
  }

  /**
   * Lazily creates and/or resumes the AudioContext. Safe to call repeatedly
   * inside user gesture handlers. Catches all environment/browser errors.
   */
  unlock() {
    try {
      if (!this._ctx) {
        const AudioCtx = getAudioContextClass();
        if (!AudioCtx) return;

        const ctx = new AudioCtx();
        const masterGain = ctx.createGain();
        masterGain.gain.value = this._muted ? 0 : MASTER_GAIN;

        if (typeof ctx.createDynamicsCompressor === 'function') {
          const compressor = ctx.createDynamicsCompressor();
          compressor.threshold.value = -14;
          compressor.knee.value = 18;
          compressor.ratio.value = 8;
          compressor.attack.value = 0.003;
          compressor.release.value = 0.14;

          masterGain.connect(compressor);
          compressor.connect(ctx.destination);
          this._compressor = compressor;
        } else {
          masterGain.connect(ctx.destination);
        }

        this._ctx = ctx;
        this._masterGain = masterGain;
        this._noiseBuffer = this._createNoiseBuffer(ctx);
      }

      if (this._ctx.state === 'suspended' && typeof this._ctx.resume === 'function') {
        const resumePromise = this._ctx.resume();
        if (resumePromise && typeof resumePromise.catch === 'function') {
          resumePromise.catch(() => {});
        }
      }
    } catch {
      // Gracefully degrade to silent no-op if audio is blocked or unsupported.
    }
  }

  /**
   * Enables or disables audio output. Immediately halts the bass ostinato when muted.
   * @param {boolean} muted
   */
  setMuted(muted) {
    this._muted = Boolean(muted);

    if (this._muted) {
      this.stopBeat();
    }

    if (this._ctx && this._masterGain) {
      try {
        const now = this._ctx.currentTime;
        this._masterGain.gain.cancelScheduledValues(now);
        this._masterGain.gain.setValueAtTime(this._muted ? 0 : MASTER_GAIN, now);
      } catch {
        // Ignore AudioParam errors on torn-down contexts.
      }
    }
  }

  /**
   * @returns {boolean}
   */
  isMuted() {
    return this._muted;
  }

  /**
   * Toggles mute state and returns the new boolean value.
   * @returns {boolean}
   */
  toggleMute() {
    this.setMuted(!this._muted);
    return this._muted;
  }

  /**
   * Crisp punchy player laser sweep with slight pitch randomization.
   */
  playShoot() {
    const ctx = this._getPlayableContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const pitchJitter = 0.94 + Math.random() * 0.12;

      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gain = ctx.createGain();
      const harmonicGain = ctx.createGain();

      osc.type = 'square';
      osc.frequency.setValueAtTime(1120 * pitchJitter, now);
      osc.frequency.exponentialRampToValueAtTime(175 * pitchJitter, now + 0.095);

      harmonic.type = 'sawtooth';
      harmonic.frequency.setValueAtTime(560 * pitchJitter, now);
      harmonic.frequency.exponentialRampToValueAtTime(110 * pitchJitter, now + 0.085);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);

      harmonicGain.gain.setValueAtTime(0.07, now);
      harmonicGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

      osc.connect(gain);
      harmonic.connect(harmonicGain);
      harmonicGain.connect(gain);
      gain.connect(this._masterGain);

      this._autoDisconnect(osc, gain);
      osc.start(now);
      harmonic.start(now);
      osc.stop(now + 0.11);
      harmonic.stop(now + 0.095);
    } catch {
      // Safe no-op.
    }
  }

  /**
   * Short metallic blip/ricochet for armored hits or boss hull strikes.
   */
  playEnemyHit() {
    const ctx = this._getPlayableContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const jitter = 0.95 + Math.random() * 0.1;

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(1280 * jitter, now);
      osc1.frequency.exponentialRampToValueAtTime(620 * jitter, now + 0.06);

      osc2.type = 'square';
      osc2.frequency.setValueAtTime(1920 * jitter, now);
      osc2.frequency.exponentialRampToValueAtTime(840 * jitter, now + 0.05);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1500, now);
      filter.Q.value = 3.2;

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this._masterGain);

      this._autoDisconnect(osc1, gain);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.08);
      osc2.stop(now + 0.065);
    } catch {
      // Safe no-op.
    }
  }

  /**
   * Filtered white-noise burst + low sub thump.
   * @param {'small' | 'large' | 'player'} [size='small']
   */
  playExplosion(size = 'small') {
    const ctx = this._getPlayableContext();
    if (!ctx || !this._noiseBuffer) return;

    try {
      const now = ctx.currentTime;
      let duration = 0.18;
      let noiseLevel = 0.28;
      let filterStart = 1800;
      let filterEnd = 190;
      let subStart = 160;
      let subEnd = 42;
      let subLevel = 0.24;
      let subDuration = 0.16;

      if (size === 'large') {
        duration = 0.48;
        noiseLevel = 0.4;
        filterStart = 1400;
        filterEnd = 95;
        subStart = 135;
        subEnd = 28;
        subLevel = 0.34;
        subDuration = 0.4;
      } else if (size === 'player') {
        duration = 0.92;
        noiseLevel = 0.48;
        filterStart = 1650;
        filterEnd = 65;
        subStart = 180;
        subEnd = 22;
        subLevel = 0.42;
        subDuration = 0.78;
      }

      // Noise burst
      const noise = ctx.createBufferSource();
      noise.buffer = this._noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(filterStart, now);
      filter.frequency.exponentialRampToValueAtTime(filterEnd, now + duration);
      filter.Q.value = size === 'player' ? 1.8 : 1.0;

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.001, now);
      noiseGain.gain.linearRampToValueAtTime(noiseLevel, now + 0.008);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(this._masterGain);

      this._autoDisconnect(noise, noiseGain);
      noise.start(now);
      noise.stop(now + duration + 0.02);

      // Sub thump
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = size === 'player' ? 'sawtooth' : 'triangle';
      sub.frequency.setValueAtTime(subStart, now);
      sub.frequency.exponentialRampToValueAtTime(subEnd, now + subDuration);

      const subFilter = ctx.createBiquadFilter();
      subFilter.type = 'lowpass';
      subFilter.frequency.setValueAtTime(size === 'player' ? 420 : 280, now);
      subFilter.frequency.exponentialRampToValueAtTime(60, now + subDuration);

      subGain.gain.setValueAtTime(0.001, now);
      subGain.gain.linearRampToValueAtTime(subLevel, now + 0.006);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + subDuration);

      sub.connect(subFilter);
      subFilter.connect(subGain);
      subGain.connect(this._masterGain);

      this._autoDisconnect(sub, subGain);
      sub.start(now);
      sub.stop(now + subDuration + 0.02);

      // Extra crackling tail for player ship destruction
      if (size === 'player') {
        const crackle = ctx.createBufferSource();
        crackle.buffer = this._noiseBuffer;

        const crackleFilter = ctx.createBiquadFilter();
        crackleFilter.type = 'bandpass';
        crackleFilter.frequency.setValueAtTime(950, now + 0.14);
        crackleFilter.frequency.exponentialRampToValueAtTime(210, now + 0.85);
        crackleFilter.Q.value = 2.4;

        const crackleGain = ctx.createGain();
        crackleGain.gain.setValueAtTime(0.0001, now + 0.14);
        crackleGain.gain.linearRampToValueAtTime(0.24, now + 0.18);
        crackleGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.86);

        crackle.connect(crackleFilter);
        crackleFilter.connect(crackleGain);
        crackleGain.connect(this._masterGain);

        this._autoDisconnect(crackle, crackleGain);
        crackle.start(now + 0.14, 0.35);
        crackle.stop(now + 0.88);
      }
    } catch {
      // Safe no-op.
    }
  }

  /**
   * Classic descending alien swoop whistle with slight arcade vibrato.
   */
  playDive() {
    const ctx = this._getPlayableContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const duration = 0.44;
      const startFreq = 1320 * (0.95 + Math.random() * 0.1);

      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + duration);

      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(22, now);
      lfoGain.gain.setValueAtTime(42, now);
      lfoGain.gain.exponentialRampToValueAtTime(8, now + duration);

      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.025);
      gain.gain.setValueAtTime(0.14, now + duration * 0.6);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(this._masterGain);

      this._autoDisconnect(osc, gain);
      lfo.start(now);
      osc.start(now);
      lfo.stop(now + duration + 0.02);
      osc.stop(now + duration + 0.02);
    } catch {
      // Safe no-op.
    }
  }

  /**
   * Bright ascending 4-note chiptune arpeggio for power-up pickups.
   */
  playPowerUp() {
    const ctx = this._getPlayableContext();
    if (!ctx) return;

    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    notes.forEach((freq, i) => {
      this._scheduleTone(ctx, {
        freq,
        endFreq: freq * 1.015,
        startOffset: i * 0.06,
        duration: 0.11,
        type: 'square',
        gain: 0.13,
      });
      this._scheduleTone(ctx, {
        freq: freq * 2,
        startOffset: i * 0.06,
        duration: 0.075,
        type: 'triangle',
        gain: 0.06,
      });
    });
  }

  /**
   * Triumphant brief 4-note arcade fanfare for wave start.
   */
  playWaveStart() {
    const ctx = this._getPlayableContext();
    if (!ctx) return;

    const phrase = [
      { freq: 392.0, offset: 0.0, duration: 0.095 }, // G4
      { freq: 523.25, offset: 0.1, duration: 0.095 }, // C5
      { freq: 659.25, offset: 0.2, duration: 0.095 }, // E5
      { freq: 783.99, offset: 0.31, duration: 0.28 }, // G5
    ];

    for (const note of phrase) {
      this._scheduleTone(ctx, {
        freq: note.freq,
        startOffset: note.offset,
        duration: note.duration,
        type: 'square',
        gain: 0.14,
      });
      this._scheduleTone(ctx, {
        freq: note.freq * 0.5,
        startOffset: note.offset,
        duration: note.duration,
        type: 'triangle',
        gain: 0.11,
      });
    }
  }

  /**
   * Low ominous double klaxon pulse announcing a boss mothership.
   */
  playBossWarning() {
    const ctx = this._getPlayableContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const pulseOffsets = [0.0, 0.34];

      for (const offset of pulseOffsets) {
        const start = now + offset;
        const duration = 0.26;

        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(165, start);
        osc1.frequency.linearRampToValueAtTime(118, start + duration);

        osc2.type = 'square';
        osc2.frequency.setValueAtTime(171, start);
        osc2.frequency.linearRampToValueAtTime(123, start + duration);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(640, start);
        filter.frequency.exponentialRampToValueAtTime(240, start + duration);
        filter.Q.value = 3.0;

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.24, start + 0.025);
        gain.gain.setValueAtTime(0.22, start + duration * 0.65);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(gain);
        gain.connect(this._masterGain);

        this._autoDisconnect(osc1, gain);
        osc1.start(start);
        osc2.start(start);
        osc1.stop(start + duration + 0.02);
        osc2.stop(start + duration + 0.02);
      }
    } catch {
      // Safe no-op.
    }
  }

  /**
   * Classic descending 4-note arcade game over motif.
   */
  playGameOver() {
    const ctx = this._getPlayableContext();
    if (!ctx) return;

    const phrase = [
      { freq: 329.63, offset: 0.0, duration: 0.2 }, // E4
      { freq: 311.13, offset: 0.22, duration: 0.2 }, // Eb4
      { freq: 293.66, offset: 0.44, duration: 0.22 }, // D4
      { freq: 261.63, offset: 0.68, duration: 0.56, endFreq: 246.94 }, // C4 sag
    ];

    for (const note of phrase) {
      this._scheduleTone(ctx, {
        freq: note.freq,
        endFreq: note.endFreq,
        startOffset: note.offset,
        duration: note.duration,
        type: 'square',
        gain: 0.14,
      });
      this._scheduleTone(ctx, {
        freq: note.freq * 0.5,
        endFreq: note.endFreq ? note.endFreq * 0.5 : undefined,
        startOffset: note.offset,
        duration: note.duration,
        type: 'triangle',
        gain: 0.13,
      });
    }
  }

  /**
   * Sparkling upbeat 1-UP extra life chime.
   */
  playExtraLife() {
    const ctx = this._getPlayableContext();
    if (!ctx) return;

    const notes = [659.25, 783.99, 1046.5, 1318.51, 1046.5, 1567.98]; // E5 G5 C6 E6 C6 G6
    notes.forEach((freq, i) => {
      const duration = i === notes.length - 1 ? 0.28 : 0.095;
      this._scheduleTone(ctx, {
        freq,
        startOffset: i * 0.065,
        duration,
        type: 'triangle',
        gain: 0.19,
      });
      this._scheduleTone(ctx, {
        freq: freq * 2,
        startOffset: i * 0.065,
        duration: duration * 0.6,
        type: 'sine',
        gain: 0.07,
      });
    });
  }

  /**
   * Crisp subtle UI blip for menu buttons and controls.
   */
  playMenuTick() {
    const ctx = this._getPlayableContext();
    if (!ctx) return;

    this._scheduleTone(ctx, {
      freq: 860,
      endFreq: 1120,
      startOffset: 0,
      duration: 0.045,
      type: 'square',
      gain: 0.09,
    });
  }

  /**
   * Starts the classic 4-note Space-Invaders-style pulsing bass ostinato.
   * Safe when called repeatedly. Clamps tempo to 80-220 BPM and respects mute state.
   * @param {number} [tempo=120]
   */
  startBeat(tempo = DEFAULT_TEMPO) {
    const nextTempo = clampTempo(tempo);

    if (this._muted || !this._ctx) {
      this._beatTempo = nextTempo;
      this.stopBeat();
      return;
    }

    if (this._beatTimer !== null && this._beatTempo === nextTempo) {
      return;
    }

    this._beatTempo = nextTempo;
    this._beatStep = 0;
    this._restartBeatInterval();
  }

  /**
   * Stops the bass ostinato immediately. Safe when already stopped.
   */
  stopBeat() {
    if (this._beatTimer !== null) {
      clearInterval(this._beatTimer);
      this._beatTimer = null;
    }
  }

  /**
   * Updates the bass ostinato tempo (clamped to 80-220 BPM).
   * If the beat is currently running, seamlessly reschedules the interval.
   * @param {number} tempo
   */
  setBeatTempo(tempo) {
    const nextTempo = clampTempo(tempo);
    if (nextTempo === this._beatTempo) return;

    this._beatTempo = nextTempo;
    if (this._beatTimer !== null && !this._muted && this._ctx) {
      this._restartBeatInterval(false);
    }
  }

  /**
   * @private
   */
  _restartBeatInterval(playImmediately = true) {
    this.stopBeat();
    if (playImmediately) {
      this._playBeatStep();
    }
    const intervalMs = Math.round(60000 / this._beatTempo);
    this._beatTimer = setInterval(() => {
      this._playBeatStep();
    }, intervalMs);
  }

  /**
   * @private
   */
  _playBeatStep() {
    if (this._muted) {
      this.stopBeat();
      return;
    }

    const ctx = this._getPlayableContext();
    if (!ctx) return;

    try {
      const freq = BEAT_FREQUENCIES[this._beatStep % BEAT_FREQUENCIES.length];
      this._beatStep = (this._beatStep + 1) % BEAT_FREQUENCIES.length;

      const now = ctx.currentTime;
      const duration = Math.min(0.14, (60 / this._beatTempo) * 0.42);

      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + duration);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(360, now);
      filter.frequency.exponentialRampToValueAtTime(140, now + duration);
      filter.Q.value = 1.6;

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this._masterGain);

      this._autoDisconnect(osc, gain);
      osc.start(now);
      osc.stop(now + duration + 0.015);
    } catch {
      // Safe no-op.
    }
  }

  /**
   * @private
   */
  _scheduleTone(ctx, { freq, endFreq, startOffset = 0, duration = 0.1, type = 'square', gain = 0.12 }) {
    try {
      const start = Math.max(ctx.currentTime, ctx.currentTime + startOffset);
      const end = start + duration;

      const osc = ctx.createOscillator();
      const env = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (typeof endFreq === 'number' && endFreq > 0) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, end);
      }

      env.gain.setValueAtTime(0.001, start);
      env.gain.linearRampToValueAtTime(gain, start + Math.min(0.008, duration * 0.25));
      env.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(env);
      env.connect(this._masterGain);

      this._autoDisconnect(osc, env);
      osc.start(start);
      osc.stop(end + 0.015);
    } catch {
      // Safe no-op.
    }
  }

  /**
   * @private
   */
  _getPlayableContext() {
    if (this._muted || !this._ctx || !this._masterGain) return null;
    if (this._ctx.state !== 'running') return null;
    return this._ctx;
  }

  /**
   * @private
   */
  _createNoiseBuffer(ctx) {
    const sampleCount = Math.floor(ctx.sampleRate * NOISE_DURATION_SEC);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /**
   * @private
   */
  _autoDisconnect(sourceNode, tailNode) {
    sourceNode.onended = () => {
      try {
        tailNode.disconnect();
      } catch {
        // Ignore already-disconnected node.
      }
    };
  }
}
