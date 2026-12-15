/**
 * Oh! My Orchard! — Mastered Procedural Web Audio Soundscape, 4-Season Music Score & Foley.
 * Architecture (per opengame-audio):
 * - Separate volume & duck gains for sfxBus, musicBus, and ambienceBus so toggles never fight ducking.
 * - One master chain: glue compressor (-15 dB, 4:1) -> ceiling limiter (-1.5 dB, 20:1) -> master gain.
 * - Four distinct cozy acoustic pastoral scores (Spring, Summer, Autumn, Winter) using warm filtered
 *   harp, wooden marimba, soft flute, celesta, and mellow cello timbres with zero harshness and zero
 *   external sample dependencies.
 */

import { ElevenLabsAudioBank } from './audio-elevenlabs-bank.js';

const SEASON_SCORES = {
  spring: {
    // "Morning Sprout Waltz" — 3/4 pastoral F major, 108 BPM (~555 ms/beat, 12-beat loop)
    stepMs: 278,
    padCut: 1650,
    melodyWave: 'triangle',
    arpWave: 'sine',
    // [bassHz, arpHz, melodyHz (or 0)]
    steps: [
      [174.61, 349.23, 523.25], [0, 440.0, 0], [0, 523.25, 659.25],
      [0, 440.0, 587.33], [0, 349.23, 0], [0, 440.0, 523.25],
      [196.0, 392.0, 587.33], [0, 493.88, 0], [0, 587.33, 698.46],
      [0, 493.88, 659.25], [0, 392.0, 0], [0, 493.88, 587.33],
      [220.0, 349.23, 698.46], [0, 440.0, 0], [0, 523.25, 659.25],
      [0, 440.0, 587.33], [0, 349.23, 523.25], [0, 440.0, 0],
      [130.81, 329.63, 440.0], [0, 392.0, 0], [0, 523.25, 587.33],
      [0, 392.0, 523.25], [0, 329.63, 0], [0, 392.0, 0],
    ],
  },
  summer: {
    // "Sunlit Meadow Breeze" — 4/4 breezy G major, 114 BPM
    stepMs: 263,
    padCut: 2100,
    melodyWave: 'sine',
    arpWave: 'triangle',
    steps: [
      [196.0, 392.0, 587.33], [0, 493.88, 0], [0, 587.33, 659.25], [0, 493.88, 783.99],
      [146.83, 369.99, 739.99], [0, 440.0, 0], [0, 587.33, 659.25], [0, 440.0, 587.33],
      [164.81, 392.0, 659.25], [0, 493.88, 0], [0, 659.25, 587.33], [0, 493.88, 493.88],
      [130.81, 329.63, 523.25], [0, 392.0, 587.33], [0, 523.25, 659.25], [0, 392.0, 0],
      [196.0, 392.0, 783.99], [0, 493.88, 0], [0, 587.33, 739.99], [0, 493.88, 659.25],
      [130.81, 329.63, 587.33], [0, 392.0, 0], [0, 523.25, 523.25], [0, 392.0, 493.88],
      [146.83, 369.99, 440.0], [0, 440.0, 493.88], [0, 587.33, 587.33], [0, 440.0, 0],
      [196.0, 392.0, 587.33], [0, 493.88, 0], [0, 392.0, 0], [0, 0, 0],
    ],
  },
  autumn: {
    // "Cider Harvest Folk" — 6/8 warm amber D major / B minor
    stepMs: 285,
    padCut: 1500,
    melodyWave: 'triangle',
    arpWave: 'sine',
    steps: [
      [146.83, 293.66, 587.33], [0, 369.99, 0], [0, 440.0, 659.25],
      [0, 587.33, 739.99], [0, 440.0, 659.25], [0, 369.99, 587.33],
      [123.47, 293.66, 493.88], [0, 369.99, 0], [0, 493.88, 587.33],
      [0, 493.88, 659.25], [0, 369.99, 587.33], [0, 293.66, 0],
      [196.0, 392.0, 587.33], [0, 493.88, 0], [0, 587.33, 659.25],
      [110.0, 329.63, 554.37], [0, 440.0, 587.33], [0, 329.63, 440.0],
      [146.83, 293.66, 440.0], [0, 369.99, 493.88], [0, 440.0, 587.33],
      [0, 369.99, 0], [0, 293.66, 0], [0, 0, 0],
    ],
  },
  winter: {
    // "Frostlight Lullaby" — 3/4 crystalline C major / A minor sparkle
    stepMs: 320,
    padCut: 1950,
    melodyWave: 'sine',
    arpWave: 'sine',
    steps: [
      [130.81, 261.63, 659.25], [0, 392.0, 0], [0, 523.25, 783.99],
      [0, 392.0, 659.25], [0, 329.63, 0], [0, 392.0, 587.33],
      [110.0, 261.63, 523.25], [0, 329.63, 0], [0, 440.0, 659.25],
      [0, 329.63, 587.33], [0, 261.63, 0], [0, 329.63, 523.25],
      [174.61, 349.23, 698.46], [0, 440.0, 0], [0, 523.25, 659.25],
      [196.0, 392.0, 587.33], [0, 493.88, 523.25], [0, 392.0, 0],
      [130.81, 329.63, 523.25], [0, 392.0, 0], [0, 523.25, 659.25],
      [0, 392.0, 523.25], [0, 261.63, 0], [0, 0, 0],
    ],
  },
};

export class OrchardAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.ambienceVol = null;
    this.ambienceDuck = null;
    this.ambienceBus = null;
    this.musicVol = null;
    this.musicDuck = null;
    this.musicFilter = null;
    this.musicBus = null;
    this.noiseWhite = null;
    this.noisePink = null;
    this.noiseBrown = null;
    this.muted = false;
    this.ambienceEnabled = true;
    this.musicEnabled = true;
    this.currentSeason = 'spring';
    this.ambienceNodes = null;
    this.birdTimer = null;
    this.musicTimer = null;
    this.musicStep = 0;
    this.bank = null;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch {
        // Leave the context unset so a later gesture can try again.
        return;
      }

      // Master glue compressor -> ceiling limiter (-1.5 dBFS) -> master mute gain
      const glue = this.ctx.createDynamicsCompressor();
      glue.threshold.value = -15;
      glue.knee.value = 14;
      glue.ratio.value = 4;
      glue.attack.value = 0.006;
      glue.release.value = 0.18;

      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -1.5;
      limiter.knee.value = 2;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.001;
      limiter.release.value = 0.06;

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0.0001 : 0.9;

      // SFX bus
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 1.0;

      // Ambience bus: separate volume & duck gains
      this.ambienceBus = this.ctx.createGain();
      this.ambienceVol = this.ctx.createGain();
      this.ambienceVol.gain.value = this.ambienceEnabled ? 0.3 : 0.0001;
      this.ambienceDuck = this.ctx.createGain();
      this.ambienceDuck.gain.value = 1.0;
      this.ambienceBus.connect(this.ambienceVol).connect(this.ambienceDuck).connect(glue);

      // Music bus: warm low-pass filter + separate volume & duck gains
      this.musicBus = this.ctx.createGain();
      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = SEASON_SCORES[this.currentSeason]?.padCut || 1750;
      this.musicFilter.Q.value = 0.5;
      this.musicVol = this.ctx.createGain();
      this.musicVol.gain.value = this.musicEnabled ? 0.42 : 0.0001;
      this.musicDuck = this.ctx.createGain();
      this.musicDuck.gain.value = 1.0;
      this.musicBus.connect(this.musicFilter).connect(this.musicVol).connect(this.musicDuck).connect(glue);

      this.sfxBus.connect(glue);
      glue.connect(limiter);
      limiter.connect(this.master);
      this.master.connect(this.ctx.destination);

      this._buildNoiseBuffers();
      this.bank = new ElevenLabsAudioBank(this.ctx, { sfxBus: this.sfxBus, musicBus: this.musicBus });
      this.bankReady = this.bank.init();
      this.bankReady.then(() => this.syncSeasonMusic());
    }

    if (this.ctx.state !== 'running') {
      try {
        this.ctx.resume().catch(() => {});
      } catch {
        return;
      }
    }
    if (!this.muted && this.ambienceEnabled && !this.ambienceNodes) {
      this.startAmbience();
    }
    if (!this.muted && this.musicEnabled && !this.musicTimer) {
      this.startMusic();
    }
  }

  _buildNoiseBuffers() {
    const sr = this.ctx.sampleRate;
    const len = sr * 2;

    const wb = this.ctx.createBuffer(1, len, sr);
    const wd = wb.getChannelData(0);
    for (let i = 0; i < len; i++) wd[i] = Math.random() * 2 - 1;
    this.noiseWhite = wb;

    const pb = this.ctx.createBuffer(1, len, sr);
    const pd = pb.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = wd[i];
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      pd[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    this.noisePink = pb;

    const bb = this.ctx.createBuffer(1, len, sr);
    const bd = bb.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * wd[i]) / 1.02;
      bd[i] = Math.max(-1, Math.min(1, last * 3.4));
    }
    this.noiseBrown = bb;
  }

  setSeason(seasonId) {
    const id = Object.hasOwn(SEASON_SCORES, seasonId) ? seasonId : 'spring';
    if (id === this.currentSeason) return;
    this.currentSeason = id;
    this.musicStep = 0;
    if (this.ctx && this.musicFilter) {
      const now = this.ctx.currentTime;
      this.musicFilter.frequency.setTargetAtTime(SEASON_SCORES[id].padCut, now, 0.35);
    }
    this.syncSeasonMusic();
  }

  syncSeasonMusic() {
    const bank = this.bank;
    if (!bank?.manifestReady || !this.musicEnabled || this.muted) return;
    if (!bank.hasMusicFor(this.currentSeason)) {
      bank.stopSeasonLoop(0.6);
    } else if (bank.activeMusic?.seasonId === this.currentSeason) {
      bank.cancelPendingLoop();
    } else if (bank.pendingSeason !== this.currentSeason) {
      bank.playSeasonLoop(this.currentSeason);
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx && this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(this.muted ? 0.0001 : 0.9, now, 0.04);
    }
    if (!this.muted) {
      this.unlock();
      this.syncSeasonMusic();
    }
    return this.muted;
  }

  toggleAmbience() {
    this.ambienceEnabled = !this.ambienceEnabled;
    if (this.ctx && this.ambienceVol) {
      const now = this.ctx.currentTime;
      this.ambienceVol.gain.cancelScheduledValues(now);
      this.ambienceVol.gain.setTargetAtTime(this.ambienceEnabled ? 0.3 : 0.0001, now, 0.15);
    }
    if (this.ambienceEnabled && !this.muted) {
      this.unlock();
      this.startAmbience();
    }
    return this.ambienceEnabled;
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    if (this.ctx && this.musicVol) {
      const now = this.ctx.currentTime;
      this.musicVol.gain.cancelScheduledValues(now);
      this.musicVol.gain.setTargetAtTime(this.musicEnabled ? 0.42 : 0.0001, now, 0.2);
    }
    if (this.musicEnabled && !this.muted) {
      this.unlock();
      this.syncSeasonMusic();
    }
    return this.musicEnabled;
  }

  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    const tick = () => {
      const score = SEASON_SCORES[this.currentSeason] || SEASON_SCORES.spring;
      if (!this.muted && this.musicEnabled && this.ctx && this.ctx.state === 'running' && !document.hidden
          && this.bank?.manifestReady && !this.bank.pendingSeason && !this.bank.activeMusic) {
        const idx = this.musicStep % score.steps.length;
        const [bass, arp, mel] = score.steps[idx];
        const stepSec = score.stepMs / 1000;
        const humanize = 0.92 + Math.random() * 0.16;

        // Warm cello/wood bass foundation
        if (bass > 0) {
          this._tone(bass, stepSec * 4.4, {
            type: 'sine',
            gain: 0.13 * humanize,
            attack: 0.045,
            bus: this.musicBus,
          });
          this._tone(bass * 2, stepSec * 3.2, {
            type: 'triangle',
            gain: 0.032 * humanize,
            attack: 0.05,
            bus: this.musicBus,
          });
        }

        // Gentle plucked harp / acoustic chord arpeggio
        if (arp > 0) {
          this._tone(arp, stepSec * 2.1, {
            type: score.arpWave,
            gain: 0.068 * humanize,
            attack: 0.012,
            bus: this.musicBus,
          });
        }

        // Expressive storybook lead voice (marimba / flute / celesta shimmer)
        if (mel > 0) {
          this._tone(mel, stepSec * 2.4, {
            type: score.melodyWave,
            gain: 0.088 * humanize,
            attack: 0.02,
            bus: this.musicBus,
          });
          if (this.currentSeason === 'winter') {
            // Subtle music-box octave sparkle
            this._tone(mel * 2, stepSec * 1.3, {
              type: 'sine',
              gain: 0.026 * humanize,
              attack: 0.01,
              bus: this.musicBus,
            });
          }
        }
        this.musicStep = (this.musicStep + 1) % score.steps.length;
      }
      const nextScore = SEASON_SCORES[this.currentSeason] || SEASON_SCORES.spring;
      this.musicTimer = window.setTimeout(tick, nextScore.stepMs);
    };
    this.musicTimer = window.setTimeout(tick, 220);
  }

  startAmbience() {
    if (!this.ctx || this.ambienceNodes) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noisePink;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 0.7;

    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.14;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 110;
    lfo.connect(lfoGain).connect(filter.frequency);

    const g = this.ctx.createGain();
    g.gain.value = 0.14;

    src.connect(filter).connect(g).connect(this.ambienceBus);
    src.start();
    lfo.start();
    this.ambienceNodes = { src, lfo, g };

    const scheduleBird = () => {
      const wait = 4500 + Math.random() * 6500;
      this.birdTimer = window.setTimeout(() => {
        if (!this.muted && this.ambienceEnabled && this.ctx && this.ctx.state === 'running' && !document.hidden) {
          this._playBirdChirp(0.05);
        }
        scheduleBird();
      }, wait);
    };
    scheduleBird();
  }

  /**
   * Ducks ambience & music cleanly on their dedicated duck gains with a short 60ms lead so
   * the triggering SFX transient leads the mix and player volume sliders are never overwritten.
   */
  duckAmbience(level = 0.28, durationSec = 2.4) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const lead = 0.06;
    if (this.ambienceDuck) {
      this.ambienceDuck.gain.cancelScheduledValues(now);
      this.ambienceDuck.gain.setValueAtTime(this.ambienceDuck.gain.value, now);
      this.ambienceDuck.gain.setTargetAtTime(level, now + lead, 0.08);
      this.ambienceDuck.gain.setTargetAtTime(1.0, now + lead + durationSec, 0.45);
    }
    if (this.musicDuck) {
      this.musicDuck.gain.cancelScheduledValues(now);
      this.musicDuck.gain.setValueAtTime(this.musicDuck.gain.value, now);
      this.musicDuck.gain.setTargetAtTime(Math.max(0.32, level), now + lead, 0.09);
      this.musicDuck.gain.setTargetAtTime(1.0, now + lead + durationSec, 0.5);
    }
  }

  _tone(freq, dur, { type = 'sine', gain = 0.14, delay = 0, slideTo = null, attack = 0.012, bus = null } = {}) {
    if (this.muted || !this.ctx) return;
    const target = bus || this.sfxBus;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + Math.min(attack, dur * 0.4));
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g).connect(target);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  _noise(dur, { kind = 'white', filterType = 'bandpass', freq = 1000, freqEnd = null, q = 1.2, gain = 0.18, delay = 0, attack = 0.01 } = {}) {
    if (this.muted || !this.ctx) return;
    const buf = kind === 'brown' ? this.noiseBrown : kind === 'pink' ? this.noisePink : this.noiseWhite;
    if (!buf) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(30, freq), now);
    if (freqEnd) filter.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + dur);
    filter.Q.value = q;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + Math.min(attack, dur * 0.4));
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter).connect(g).connect(this.sfxBus);
    src.start(now, Math.random() * 0.9);
    src.stop(now + dur + 0.04);
  }

  _playBirdChirp(gain = 0.07, bus = null) {
    const target = bus || this.ambienceBus;
    const base = 1750 + Math.random() * 550;
    this._tone(base, 0.08, { type: 'sine', gain, slideTo: base * 1.28, bus: target });
    this._tone(base * 1.15, 0.11, { type: 'sine', gain: gain * 0.9, delay: 0.1, slideTo: base * 0.92, bus: target });
  }

  playClick() {
    this.unlock();
    if (this.bank?.playSfx('ui-wood-tap', { gain: 0.72 })) return;
    this._tone(540, 0.045, { type: 'triangle', gain: 0.12, slideTo: 360, attack: 0.004 });
  }

  playVoice(charId, { reaction = false, ...opts } = {}) {
    if (this.muted) return false;
    this.unlock();
    const bank = this.bank;
    if (!bank) return false;
    // A later selection supersedes a voice that is still decoding.
    const request = { reaction };
    this.voiceRequest = request;
    const play = () => {
      if (this.muted || request !== this.voiceRequest || !bank.hasVoice(charId)) return false;
      this.duckAmbience(0.32, 2.2);
      return bank.playVoice(charId, opts);
    };
    if (bank.hasVoice(charId)) return play();
    this.bankReady?.then(() => bank.voiceLoads.get(charId)).then(play).catch(() => {});
    return false;
  }

  /** One spoken Valley Chatter line. The bank decides whether it may speak now; this only handles mute and ducking. */
  async playChatter(cueId) {
    if (this.muted) return false;
    this.unlock();
    // The game's first greeting is posted while the manifest is still loading: wait for it, not skip the line.
    const epoch = this.chatterEpoch = (this.chatterEpoch || 0) + 1;
    await this.bankReady?.catch(() => {});
    if (this.muted || epoch !== this.chatterEpoch || !this.bank?.playChatter) return false;
    const bank = this.bank;
    const played = await bank.playChatter(cueId);
    if (!played) return false;
    // Duck the music when the line speaks, which may be a few seconds on if a reaction is talking.
    const src = bank.chatterSrc;
    // Duck for the line's own length (they run 1.5 to 4.2 s); 3.2 s when the bank does not say.
    const duckSec = bank.chatterDurationSec > 0 ? bank.chatterDurationSec + 0.3 : 3.2;
    const duck = () => { if (!this.muted && bank.chatterSrc === src) this.duckAmbience(0.32, duckSec); };
    const delayMs = (bank.chatterStartsInSec || 0) * 1000;
    if (delayMs > 50) setTimeout(duck, delayMs); else duck();
    return true;
  }

  /** A new game or a mode switch: nothing queued from the old one may speak. */
  stopChatter() {
    this.chatterEpoch = (this.chatterEpoch || 0) + 1;
    this.bank?.stopChatter?.();
  }

  playReaction(charId, verdict) {
    return this.playVoice(`${charId}-${verdict}`, { force: true, reaction: true });
  }

  cancelPendingReaction() {
    if (this.voiceRequest?.reaction) this.voiceRequest = null;
  }

  playPop() {
    this.unlock();
    if (this.bank?.playSfx('ui-pop', { gain: 0.8 })) return;
    this._tone(420, 0.07, { type: 'sine', gain: 0.13, slideTo: 720, attack: 0.005 });
    this._tone(740, 0.06, { type: 'triangle', gain: 0.08, delay: 0.045, slideTo: 880, attack: 0.004 });
  }

  playPlant() {
    this.unlock();
    if (this.bank?.playSfx('plant-sapling', { gain: 0.92 })) return;
    this._tone(155, 0.13, { type: 'triangle', gain: 0.24, slideTo: 72, attack: 0.005 });
    this._noise(0.14, { kind: 'pink', filterType: 'bandpass', freq: 1450, q: 0.9, gain: 0.14, delay: 0.02 });
    this._tone(523.25, 0.16, { type: 'triangle', gain: 0.14, delay: 0.07 });
    this._tone(659.25, 0.18, { type: 'triangle', gain: 0.13, delay: 0.13 });
    this._tone(783.99, 0.24, { type: 'sine', gain: 0.12, delay: 0.19 });
  }

  playShield() {
    this.unlock();
    if (this.bank?.playSfx('insurance-shield', { gain: 0.9 })) return;
    this._noise(0.28, { kind: 'white', filterType: 'bandpass', freq: 2400, freqEnd: 4600, q: 2.2, gain: 0.09 });
    this._tone(392.0, 0.35, { type: 'triangle', gain: 0.16 });
    this._tone(587.33, 0.4, { type: 'sine', gain: 0.15, delay: 0.08 });
    this._tone(783.99, 0.45, { type: 'sine', gain: 0.14, delay: 0.16 });
    this._tone(1174.66, 0.52, { type: 'sine', gain: 0.1, delay: 0.24 });
  }

  playWork() {
    this.unlock();
    if (this.bank?.playSfx('build-wood', { gain: 0.88 })) return;
    this._tone(210, 0.07, { type: 'triangle', gain: 0.2, slideTo: 120, attack: 0.004 });
    this._noise(0.05, { kind: 'white', filterType: 'bandpass', freq: 1800, q: 2, gain: 0.14 });
    this._tone(260, 0.08, { type: 'triangle', gain: 0.2, delay: 0.11, slideTo: 145, attack: 0.004 });
    this._noise(0.05, { kind: 'white', filterType: 'bandpass', freq: 2100, q: 2, gain: 0.14, delay: 0.11 });
    this._tone(587.33, 0.18, { type: 'sine', gain: 0.13, delay: 0.22 });
  }

  playTrade() {
    this.unlock();
    if (this.bank?.playSfx('trade-bell', { gain: 0.9 })) return;
    this._tone(1046.5, 0.26, { type: 'sine', gain: 0.15 });
    this._tone(2093.0, 0.2, { type: 'sine', gain: 0.08 });
    this._tone(659.25, 0.18, { type: 'triangle', gain: 0.14, delay: 0.12 });
    this._tone(783.99, 0.26, { type: 'triangle', gain: 0.15, delay: 0.2 });
  }

  playDiceRoll(durationMs = 1250) {
    this.unlock();
    this.duckAmbience(0.36, durationMs / 1000 + 0.6);
    if (this.bank?.playSfx('dice-roll', { gain: 0.95 })) return;
    const totalSec = durationMs / 1000;
    for (let i = 0; i < 3; i++) {
      const t = i * 0.055;
      this._noise(0.045, { kind: 'pink', filterType: 'bandpass', freq: 900 + i * 260, q: 2.2, gain: 0.18, delay: t, attack: 0.003 });
      this._tone(290 + i * 70, 0.035, { type: 'triangle', gain: 0.12, delay: t, slideTo: 180, attack: 0.003 });
    }
    const bounceTimes = [0.22, 0.34, 0.47, 0.61, 0.76, 0.91, 1.05];
    bounceTimes.forEach((frac, idx) => {
      const t = frac * (totalSec / 1.25);
      const energy = Math.max(0.35, 1 - idx * 0.09);
      const woodPitch = 360 + ((idx * 137) % 240);
      this._tone(woodPitch, 0.055, { type: 'triangle', gain: 0.22 * energy, delay: t, slideTo: woodPitch * 0.55, attack: 0.002 });
      this._tone(woodPitch * 2.1, 0.032, { type: 'sine', gain: 0.12 * energy, delay: t, attack: 0.002 });
      this._noise(0.04, { kind: 'white', filterType: 'bandpass', freq: 1850 + idx * 140, q: 3.1, gain: 0.2 * energy, delay: t, attack: 0.002 });
    });
    const landT = Math.max(0.1, totalSec - 0.08);
    this._tone(165, 0.13, { type: 'triangle', gain: 0.32, delay: landT, slideTo: 72, attack: 0.003 });
    this._tone(520, 0.06, { type: 'sine', gain: 0.18, delay: landT, attack: 0.002 });
    this._noise(0.07, { kind: 'brown', filterType: 'lowpass', freq: 650, q: 1.0, gain: 0.26, delay: landT, attack: 0.003 });
  }

  playDiceResult({ isHit = false, isBoom = false, isInsured = false } = {}) {
    this.unlock();
    if (isBoom) {
      this.playCoins();
      return;
    }
    const cue = isHit ? (isInsured ? 'dice-insured' : 'dice-hit') : 'dice-safe';
    if (this.bank?.playSfx(cue, { gain: 0.9, pitchJitter: 0.01 })) return;
    if (isHit && isInsured) {
      this._tone(587.33, 0.22, { type: 'triangle', gain: 0.18 });
      this._tone(880, 0.25, { type: 'sine', gain: 0.16, delay: 0.08 });
      this._tone(1174.66, 0.32, { type: 'sine', gain: 0.15, delay: 0.16 });
      return;
    }
    if (isHit) {
      this._tone(196, 0.28, { type: 'sawtooth', gain: 0.14, slideTo: 92 });
      this._tone(146.83, 0.35, { type: 'triangle', gain: 0.2, delay: 0.06, slideTo: 68 });
      return;
    }
    this._tone(523.25, 0.16, { type: 'sine', gain: 0.13 });
    this._tone(659.25, 0.22, { type: 'sine', gain: 0.13, delay: 0.08 });
  }

  playEventSound(eventId) {
    this.unlock();
    this.duckAmbience(0.2, 2.6);
    if (this.bank?.playSfx(`event-${eventId}`, { gain: 0.92, pitchJitter: 0.01 })) return;

    switch (eventId) {
      case 'fire': {
        this._noise(1.9, { kind: 'brown', filterType: 'lowpass', freq: 420, freqEnd: 240, q: 0.9, gain: 0.3, attack: 0.18 });
        this._noise(1.6, { kind: 'pink', filterType: 'bandpass', freq: 950, q: 1.1, gain: 0.14, delay: 0.08, attack: 0.12 });
        for (let i = 0; i < 12; i++) {
          const d = 0.08 + Math.random() * 1.5;
          this._noise(0.025, { kind: 'white', filterType: 'highpass', freq: 2800 + Math.random() * 2000, q: 2, gain: 0.18, delay: d, attack: 0.002 });
        }
        break;
      }
      case 'flood': {
        this._noise(2.1, { kind: 'pink', filterType: 'bandpass', freq: 1600, freqEnd: 980, q: 0.65, gain: 0.28, attack: 0.2 });
        this._noise(1.8, { kind: 'brown', filterType: 'lowpass', freq: 290, freqEnd: 150, q: 0.8, gain: 0.32, delay: 0.12, attack: 0.25 });
        break;
      }
      case 'lightning': {
        this._noise(0.11, { kind: 'white', filterType: 'highpass', freq: 2200, q: 1.0, gain: 0.36, attack: 0.002 });
        this._tone(115, 0.38, { type: 'sawtooth', gain: 0.16, slideTo: 36, attack: 0.004 });
        this._noise(2.1, { kind: 'brown', filterType: 'lowpass', freq: 340, freqEnd: 75, q: 0.8, gain: 0.42, delay: 0.04, attack: 0.02 });
        this._noise(1.5, { kind: 'pink', filterType: 'bandpass', freq: 1300, q: 0.7, gain: 0.16, delay: 0.18, attack: 0.2 });
        break;
      }
      case 'frost': {
        this._noise(1.9, { kind: 'pink', filterType: 'bandpass', freq: 620, freqEnd: 1450, q: 4.5, gain: 0.2, attack: 0.25 });
        const iceNotes = [1567.98, 1760.0, 2093.0, 2349.32, 2637.02, 3135.96];
        iceNotes.forEach((n, idx) => {
          this._tone(n, 0.42, { type: 'sine', gain: 0.09, delay: 0.1 + idx * 0.13, attack: 0.008 });
        });
        break;
      }
      case 'swarm': {
        [152, 164, 178].forEach((base, idx) => {
          this._tone(base, 1.35, { type: 'sawtooth', gain: 0.065, delay: idx * 0.08, slideTo: base * 1.25, attack: 0.12 });
        });
        this._noise(1.3, { kind: 'white', filterType: 'bandpass', freq: 2400, freqEnd: 3100, q: 3.5, gain: 0.1, delay: 0.05 });
        break;
      }
      case 'goose': {
        [0.05, 0.38, 0.72].forEach((d, idx) => {
          const pitch = idx === 1 ? 470 : 410;
          this._tone(pitch, 0.22, { type: 'sawtooth', gain: 0.15, delay: d, slideTo: pitch * 0.78, attack: 0.015 });
          this._tone(pitch * 1.5, 0.18, { type: 'square', gain: 0.06, delay: d, slideTo: pitch * 1.12, attack: 0.015 });
          this._noise(0.14, { kind: 'pink', filterType: 'bandpass', freq: 650, q: 1.4, gain: 0.16, delay: d + 0.12 });
        });
        break;
      }
      case 'sunny': {
        const harp = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
        harp.forEach((n, idx) => {
          this._tone(n, 0.55, { type: 'sine', gain: 0.11, delay: idx * 0.075 });
        });
        window.setTimeout(() => this._playBirdChirp(0.1, this.sfxBus), 420);
        break;
      }
      case 'riches': {
        for (let i = 0; i < 8; i++) {
          const f = 1480 + (i % 4) * 260;
          this._tone(f, 0.22, { type: 'sine', gain: 0.1, delay: i * 0.065, attack: 0.004 });
          this._tone(f * 1.5, 0.14, { type: 'triangle', gain: 0.05, delay: i * 0.065, attack: 0.004 });
        }
        this._tone(523.25, 0.45, { type: 'triangle', gain: 0.14, delay: 0.48 });
        this._tone(659.25, 0.45, { type: 'triangle', gain: 0.14, delay: 0.54 });
        this._tone(783.99, 0.55, { type: 'triangle', gain: 0.15, delay: 0.6 });
        break;
      }
      default:
        this.playCoins();
    }
  }

  playCoins() {
    this.unlock();
    if (this.bank?.playSfx('harvest-coins', { gain: 0.92 })) return;
    this._tone(880, 0.14, { type: 'sine', gain: 0.14 });
    this._tone(1174.66, 0.18, { type: 'sine', gain: 0.14, delay: 0.07 });
    this._tone(1318.51, 0.24, { type: 'sine', gain: 0.13, delay: 0.14 });
    this._tone(1760, 0.28, { type: 'sine', gain: 0.1, delay: 0.21 });
  }

  playWin() {
    this.unlock();
    this.duckAmbience(0.25, 2.2);
    if (this.bank?.playSfx('win-fanfare', { gain: 0.92, pitchJitter: 0 })) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((n, idx) => {
      this._tone(n, 0.45, { type: 'triangle', gain: 0.16, delay: idx * 0.095 });
    });
  }
}
