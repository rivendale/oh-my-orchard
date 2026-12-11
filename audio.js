/**
 * Oh! My Orchard! — Mastered Procedural Web Audio Soundscape & Foley.
 * Features: DynamicsCompressor master bus, filtered noise foley (wooden dice
 * clatter, rain, thunder, crackling fire, howling frost, goose honks, bug buzz),
 * joyful pastoral harvest chords, and a gentle meadow ambience bed.
 */

export class OrchardAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.ambienceBus = null;
    this.noiseWhite = null;
    this.noisePink = null;
    this.noiseBrown = null;
    this.muted = false;
    this.ambienceEnabled = true;
    this.ambienceNodes = null;
    this.birdTimer = null;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.005;
      comp.release.value = 0.18;

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0.0001 : 0.92;

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 1.0;

      this.ambienceBus = this.ctx.createGain();
      this.ambienceBus.gain.value = this.ambienceEnabled ? 0.32 : 0.0001;

      this.sfxBus.connect(comp);
      this.ambienceBus.connect(comp);
      comp.connect(this.master);
      this.master.connect(this.ctx.destination);

      this._buildNoiseBuffers();
    }

    if (this.ctx.state !== 'running') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.muted && this.ambienceEnabled && !this.ambienceNodes) {
      this.startAmbience();
    }
  }

  _buildNoiseBuffers() {
    const sr = this.ctx.sampleRate;
    const len = sr * 2;

    // White noise
    const wb = this.ctx.createBuffer(1, len, sr);
    const wd = wb.getChannelData(0);
    for (let i = 0; i < len; i++) wd[i] = Math.random() * 2 - 1;
    this.noiseWhite = wb;

    // Pink noise (Paul Kellet filter)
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

    // Brown noise
    const bb = this.ctx.createBuffer(1, len, sr);
    const bd = bb.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * wd[i]) / 1.02;
      bd[i] = Math.max(-1, Math.min(1, last * 3.4));
    }
    this.noiseBrown = bb;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx && this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(this.muted ? 0.0001 : 0.92, now, 0.04);
    }
    if (!this.muted) this.unlock();
    return this.muted;
  }

  toggleAmbience() {
    this.ambienceEnabled = !this.ambienceEnabled;
    if (this.ctx && this.ambienceBus) {
      const now = this.ctx.currentTime;
      this.ambienceBus.gain.cancelScheduledValues(now);
      this.ambienceBus.gain.setTargetAtTime(this.ambienceEnabled ? 0.32 : 0.0001, now, 0.15);
    }
    if (this.ambienceEnabled && !this.muted) {
      this.unlock();
      this.startAmbience();
    }
    return this.ambienceEnabled;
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
        if (!this.muted && this.ambienceEnabled && this.ctx && this.ctx.state === 'running') {
          this._playBirdChirp(0.05);
        }
        scheduleBird();
      }, wait);
    };
    scheduleBird();
  }

  duckAmbience(level = 0.08, durationSec = 2.4) {
    if (!this.ctx || !this.ambienceBus || !this.ambienceEnabled) return;
    const now = this.ctx.currentTime;
    this.ambienceBus.gain.cancelScheduledValues(now);
    this.ambienceBus.gain.setTargetAtTime(level, now, 0.08);
    this.ambienceBus.gain.setTargetAtTime(0.32, now + durationSec, 0.45);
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
    this._tone(540, 0.045, { type: 'triangle', gain: 0.12, slideTo: 360, attack: 0.004 });
  }

  playPop() {
    this.unlock();
    this._tone(420, 0.07, { type: 'sine', gain: 0.13, slideTo: 720, attack: 0.005 });
    this._tone(740, 0.06, { type: 'triangle', gain: 0.08, delay: 0.045, slideTo: 880, attack: 0.004 });
  }

  playPlant() {
    this.unlock();
    // Earthy soil pat + leaf rustle + cheerful marimba triad
    this._tone(155, 0.13, { type: 'triangle', gain: 0.24, slideTo: 72, attack: 0.005 });
    this._noise(0.14, { kind: 'pink', filterType: 'bandpass', freq: 1450, q: 0.9, gain: 0.14, delay: 0.02 });
    this._tone(523.25, 0.16, { type: 'triangle', gain: 0.14, delay: 0.07 });
    this._tone(659.25, 0.18, { type: 'triangle', gain: 0.13, delay: 0.13 });
    this._tone(783.99, 0.24, { type: 'sine', gain: 0.12, delay: 0.19 });
  }

  playShield() {
    this.unlock();
    // Golden protective chime dome
    this._noise(0.28, { kind: 'white', filterType: 'bandpass', freq: 2400, freqEnd: 4600, q: 2.2, gain: 0.09 });
    this._tone(392.0, 0.35, { type: 'triangle', gain: 0.16 });
    this._tone(587.33, 0.4, { type: 'sine', gain: 0.15, delay: 0.08 });
    this._tone(783.99, 0.45, { type: 'sine', gain: 0.14, delay: 0.16 });
    this._tone(1174.66, 0.52, { type: 'sine', gain: 0.1, delay: 0.24 });
  }

  playWork() {
    this.unlock();
    // Double wooden crate/hammer tap + bright pickup chime
    this._tone(210, 0.07, { type: 'triangle', gain: 0.2, slideTo: 120, attack: 0.004 });
    this._noise(0.05, { kind: 'white', filterType: 'bandpass', freq: 1800, q: 2, gain: 0.14 });
    this._tone(260, 0.08, { type: 'triangle', gain: 0.2, delay: 0.11, slideTo: 145, attack: 0.004 });
    this._noise(0.05, { kind: 'white', filterType: 'bandpass', freq: 2100, q: 2, gain: 0.14, delay: 0.11 });
    this._tone(587.33, 0.18, { type: 'sine', gain: 0.13, delay: 0.22 });
  }

  playTrade() {
    this.unlock();
    // Rustic brass shop bell + handshake chime
    this._tone(1046.5, 0.26, { type: 'sine', gain: 0.15 });
    this._tone(2093.0, 0.2, { type: 'sine', gain: 0.08 });
    this._tone(659.25, 0.18, { type: 'triangle', gain: 0.14, delay: 0.12 });
    this._tone(783.99, 0.26, { type: 'triangle', gain: 0.15, delay: 0.2 });
  }

  /**
   * Pronounced wooden-cup dice shake + decelerating tabletop clacks + final landing thud!
   */
  playDiceRoll(durationMs = 1250) {
    this.unlock();
    const totalSec = durationMs / 1000;
    // Initial leather cup shake
    for (let i = 0; i < 3; i++) {
      const t = i * 0.055;
      this._noise(0.045, { kind: 'pink', filterType: 'bandpass', freq: 900 + i * 260, q: 2.2, gain: 0.18, delay: t, attack: 0.003 });
      this._tone(290 + i * 70, 0.035, { type: 'triangle', gain: 0.12, delay: t, slideTo: 180, attack: 0.003 });
    }
    // Decelerating wooden die bounces on the tray
    const bounceTimes = [0.22, 0.34, 0.47, 0.61, 0.76, 0.91, 1.05];
    bounceTimes.forEach((frac, idx) => {
      const t = frac * (totalSec / 1.25);
      const energy = Math.max(0.35, 1 - idx * 0.09);
      const woodPitch = 360 + ((idx * 137) % 240);
      this._tone(woodPitch, 0.055, { type: 'triangle', gain: 0.22 * energy, delay: t, slideTo: woodPitch * 0.55, attack: 0.002 });
      this._tone(woodPitch * 2.1, 0.032, { type: 'sine', gain: 0.12 * energy, delay: t, attack: 0.002 });
      this._noise(0.04, { kind: 'white', filterType: 'bandpass', freq: 1850 + idx * 140, q: 3.1, gain: 0.2 * energy, delay: t, attack: 0.002 });
    });
    // Final decisive landing thud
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
    if (isHit && isInsured) {
      // Shield deflect + insurance cash payout!
      this._tone(587.33, 0.22, { type: 'triangle', gain: 0.18 });
      this._tone(880, 0.25, { type: 'sine', gain: 0.16, delay: 0.08 });
      this._tone(1174.66, 0.32, { type: 'sine', gain: 0.15, delay: 0.16 });
      return;
    }
    if (isHit) {
      // Dramatic storm impact!
      this._tone(196, 0.28, { type: 'sawtooth', gain: 0.14, slideTo: 92 });
      this._tone(146.83, 0.35, { type: 'triangle', gain: 0.2, delay: 0.06, slideTo: 68 });
      return;
    }
    // Safe dodge relief chime
    this._tone(523.25, 0.16, { type: 'sine', gain: 0.13 });
    this._tone(659.25, 0.22, { type: 'sine', gain: 0.13, delay: 0.08 });
  }

  playEventSound(eventId) {
    this.unlock();
    this.duckAmbience(0.06, 2.6);

    switch (eventId) {
      case 'fire': {
        // Low roaring flame + crackling ember pops
        this._noise(1.9, { kind: 'brown', filterType: 'lowpass', freq: 420, freqEnd: 240, q: 0.9, gain: 0.3, attack: 0.18 });
        this._noise(1.6, { kind: 'pink', filterType: 'bandpass', freq: 950, q: 1.1, gain: 0.14, delay: 0.08, attack: 0.12 });
        for (let i = 0; i < 12; i++) {
          const d = 0.08 + Math.random() * 1.5;
          this._noise(0.025, { kind: 'white', filterType: 'highpass', freq: 2800 + Math.random() * 2000, q: 2, gain: 0.18, delay: d, attack: 0.002 });
        }
        break;
      }
      case 'flood': {
        // Heavy rain cloudburst + surging river + distant thunder
        this._noise(2.1, { kind: 'pink', filterType: 'bandpass', freq: 1600, freqEnd: 980, q: 0.65, gain: 0.28, attack: 0.2 });
        this._noise(1.8, { kind: 'brown', filterType: 'lowpass', freq: 290, freqEnd: 150, q: 0.8, gain: 0.32, delay: 0.12, attack: 0.25 });
        break;
      }
      case 'lightning': {
        // Sharp electric crackle + booming rolling thunderclap
        this._noise(0.11, { kind: 'white', filterType: 'highpass', freq: 2200, q: 1.0, gain: 0.36, attack: 0.002 });
        this._tone(115, 0.38, { type: 'sawtooth', gain: 0.16, slideTo: 36, attack: 0.004 });
        this._noise(2.1, { kind: 'brown', filterType: 'lowpass', freq: 340, freqEnd: 75, q: 0.8, gain: 0.42, delay: 0.04, attack: 0.02 });
        this._noise(1.5, { kind: 'pink', filterType: 'bandpass', freq: 1300, q: 0.7, gain: 0.16, delay: 0.18, attack: 0.2 });
        break;
      }
      case 'frost': {
        // Howling arctic breeze + crystalline ice bells
        this._noise(1.9, { kind: 'pink', filterType: 'bandpass', freq: 620, freqEnd: 1450, q: 4.5, gain: 0.2, attack: 0.25 });
        const iceNotes = [1567.98, 1760.0, 2093.0, 2349.32, 2637.02, 3135.96];
        iceNotes.forEach((n, idx) => {
          this._tone(n, 0.42, { type: 'sine', gain: 0.09, delay: 0.1 + idx * 0.13, attack: 0.008 });
        });
        break;
      }
      case 'swarm': {
        // Playful buzzing swarm swoop
        [152, 164, 178].forEach((base, idx) => {
          this._tone(base, 1.35, { type: 'sawtooth', gain: 0.065, delay: idx * 0.08, slideTo: base * 1.25, attack: 0.12 });
        });
        this._noise(1.3, { kind: 'white', filterType: 'bandpass', freq: 2400, freqEnd: 3100, q: 3.5, gain: 0.1, delay: 0.05 });
        break;
      }
      case 'goose': {
        // Comedic HONK-HONK-HONK + wing flaps!
        [0.05, 0.38, 0.72].forEach((d, idx) => {
          const pitch = idx === 1 ? 470 : 410;
          this._tone(pitch, 0.22, { type: 'sawtooth', gain: 0.15, delay: d, slideTo: pitch * 0.78, attack: 0.015 });
          this._tone(pitch * 1.5, 0.18, { type: 'square', gain: 0.06, delay: d, slideTo: pitch * 1.12, attack: 0.015 });
          this._noise(0.14, { kind: 'pink', filterType: 'bandpass', freq: 650, q: 1.4, gain: 0.16, delay: d + 0.12 });
        });
        break;
      }
      case 'sunny': {
        // Radiant harp arpeggio + joyful morning birds
        const harp = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
        harp.forEach((n, idx) => {
          this._tone(n, 0.55, { type: 'sine', gain: 0.11, delay: idx * 0.075 });
        });
        window.setTimeout(() => this._playBirdChirp(0.1, this.sfxBus), 420);
        break;
      }
      case 'riches': {
        // Cascading metallic coins + celebration triad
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
    this._tone(880, 0.14, { type: 'sine', gain: 0.14 });
    this._tone(1174.66, 0.18, { type: 'sine', gain: 0.14, delay: 0.07 });
    this._tone(1318.51, 0.24, { type: 'sine', gain: 0.13, delay: 0.14 });
    this._tone(1760, 0.28, { type: 'sine', gain: 0.1, delay: 0.21 });
  }

  playWin() {
    this.unlock();
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((n, idx) => {
      this._tone(n, 0.45, { type: 'triangle', gain: 0.16, delay: idx * 0.095 });
    });
  }
}
