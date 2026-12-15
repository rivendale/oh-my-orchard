/**
 * Oh! My Orchard! 2.0 — ElevenLabs Mastered Audio Bank (Zero-404 Manifest + Shuffled Bags)
 * Shares master glue compressor, ceiling limiter, and separate volume/ducking buses with audio.js.
 * Plays real ElevenLabs multi-take recordings whenever listed in ./assets/audio/manifest.json,
 * and returns false cleanly for any cue not yet installed so audio.js plays procedural Web Audio
 * with zero latency and zero console 404 errors.
 */

export class ShuffledBag {
  constructor(items) {
    this.items = [...items];
    this.bag = [];
    this.last = null;
  }

  next() {
    if (this.items.length === 0) return null;
    if (this.items.length === 1) return this.items[0];
    if (this.bag.length === 0) {
      this.bag = [...this.items];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
      if (this.bag[this.bag.length - 1] === this.last) {
        [this.bag[0], this.bag[this.bag.length - 1]] = [this.bag[this.bag.length - 1], this.bag[0]];
      }
    }
    this.last = this.bag.pop();
    return this.last;
  }
}

export class ElevenLabsAudioBank {
  constructor(ctx, { sfxBus, musicBus, voiceBus, baseUrl = './assets/audio' } = {}) {
    this.ctx = ctx;
    this.sfxBus = sfxBus;
    this.musicBus = musicBus;
    this.voiceBus = voiceBus || sfxBus;
    this.baseUrl = baseUrl;
    this.manifest = null;
    this.manifestReady = false;
    this.buffers = new Map();
    this.bags = new Map();
    this.voiceBags = new Map();
    this.voiceLoads = new Map();
    this.activeMusic = null;
    this.pendingSeason = null;
    this.lastVoiceAt = 0;
    this.voiceCooldownMs = 14_000;
    // Spoken chatter (rc15): one farmer line at a time, never over a reaction, and not every few seconds.
    this.chatterNextAt = 0;        // audio-clock time before which no chatter may start
    this.chatterCooldownSec = 12;
    this.chatterDecoding = 0;      // the token of the request that is decoding, 0 when none is
    this.chatterMaxWaitSec = 5;
    this.voiceBusyUntil = 0;
    this.chatterSrc = null;
  }

  async init() {
    if (this.manifestReady) return true;
    try {
      const res = await fetch(`${this.baseUrl}/manifest.json`);
      this.manifest = res.ok ? await res.json() : { sfx: {}, music: {}, voices: {} };
    } catch {
      this.manifest = { sfx: {}, music: {}, voices: {} };
    }
    this.manifestReady = true;
    for (const [cueId, files] of Object.entries(this.manifest.sfx || {})) {
      this._preloadBag(this.bags, cueId, files);
    }
    for (const [charId, files] of Object.entries(this.manifest.voices || {})) {
      this.voiceLoads.set(charId, this._preloadBag(this.voiceBags, charId, files));
    }
    for (const [cue, file] of Object.entries(this.manifest.reactions || {})) {
      this.voiceLoads.set(cue, this._preloadBag(this.voiceBags, cue, [file]));
    }
    return true;
  }

  async _decodeFile(relFile) {
    if (this.buffers.has(relFile)) return this.buffers.get(relFile);
    try {
      const res = await fetch(`${this.baseUrl}/${relFile}`);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const buf = await this.ctx.decodeAudioData(arr);
      this.buffers.set(relFile, buf);
      return buf;
    } catch {
      return null;
    }
  }

  async _preloadBag(targetMap, key, files) {
    const bufs = [];
    for (const f of files || []) {
      const b = await this._decodeFile(f);
      if (b) bufs.push(b);
    }
    if (bufs.length > 0) targetMap.set(key, new ShuffledBag(bufs));
  }

  hasMusicFor(seasonId) {
    return Boolean(this.manifest?.music?.[seasonId]);
  }

  playSfx(cueId, { gain = 0.92, pitchJitter = 0.025 } = {}) {
    const bag = this.bags.get(cueId);
    if (!bag || !this.ctx || !this.sfxBus) return false;
    const buf = bag.next();
    if (!buf) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 1 + (Math.random() * 2 - 1) * pitchJitter;
    const g = this.ctx.createGain();
    g.gain.value = gain * (0.92 + Math.random() * 0.14);
    src.connect(g);
    g.connect(this.sfxBus);
    src.start(this.ctx.currentTime);
    return true;
  }

  playVoice(charId, { force = false, gain = 0.96 } = {}) {
    const bag = this.voiceBags.get(charId);
    if (!bag || !this.ctx || !this.voiceBus) return false;
    const nowMs = Date.now();
    if (!force && nowMs - this.lastVoiceAt < this.voiceCooldownMs) return false;
    const buf = bag.next();
    if (!buf) return false;
    this.lastVoiceAt = nowMs;
    // A reaction or a farmer's pick line always wins over chatter that is speaking or about to.
    this.stopChatter();
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g);
    g.connect(this.voiceBus);
    src.start(this.ctx.currentTime);
    // Voices may overlap each other, so the room is busy until the last one ends.
    this.voiceBusyUntil = Math.max(this.voiceBusyUntil, this.ctx.currentTime + (buf.duration || 0));
    return true;
  }

  /** Drops chatter that is decoding, scheduled or speaking: a reaction, a pick line or a new game takes over.
   *  After a line that was heard the 12 seconds keep running, so a restart never puts two lines close together.
   *  A line dropped before anyone heard it gives its 12 seconds back. */
  stopChatter() {
    this.chatterToken = (this.chatterToken || 0) + 1;
    this.chatterDecoding = 0;   // a stalled fetch must not keep the room silent
    if (this.chatterSrc && this.ctx && this.ctx.currentTime < this.chatterStartAt) this.chatterNextAt = this.chatterPrevNextAt;
    try { this.chatterSrc?.stop(); } catch { /* already ended */ }
    this.chatterSrc = null;
  }

  /** Plays one recorded chatter line (manifest.chatter). Clips decode on first use: 72 of them are not preloaded.
   *  Every time here is audio-clock time, the clock the clips play on, so a hidden tab cannot bunch two lines up. */
  async playChatter(cueId, { gain = 0.9 } = {}) {
    const file = this.manifest?.chatter && Object.hasOwn(this.manifest.chatter, cueId) ? this.manifest.chatter[cueId] : null;
    if (!file || !this.ctx || !this.voiceBus) return false;
    if (this.ctx.state && this.ctx.state !== 'running') return false;
    if (this.chatterDecoding || this.ctx.currentTime < this.chatterNextAt) return false;
    const token = this.chatterToken = (this.chatterToken || 0) + 1;
    this.chatterDecoding = token;
    let buf;
    // Only this request releases its own guard: an older decode settling late leaves a newer one's alone.
    try { buf = await this._decodeFile(file); } finally { if (this.chatterDecoding === token) this.chatterDecoding = 0; }
    if (!buf || token !== this.chatterToken) return false;
    if (this.ctx.state && this.ctx.state !== 'running') return false;
    const now = this.ctx.currentTime;
    if (now < this.chatterNextAt) return false;
    const wait = Math.max(0, this.voiceBusyUntil - now);
    if (wait > this.chatterMaxWaitSec) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g);
    g.connect(this.voiceBus);
    const at = now + wait + (wait ? 0.25 : 0);
    try { this.chatterSrc?.stop(); } catch { /* already ended */ }   // never two chatter clips at once
    src.start(at);
    this.chatterSrc = src;
    this.chatterStartsInSec = at - now;
    this.chatterDurationSec = buf.duration || 0;
    this.chatterStartAt = at;
    this.chatterPrevNextAt = this.chatterNextAt;
    this.chatterNextAt = at + this.chatterCooldownSec;
    return true;
  }

  async playSeasonLoop(seasonId, fadeSec = 1.1) {
    const file = this.manifest?.music?.[seasonId];
    if (!file || !this.ctx || !this.musicBus) return false;
    // A newer play or stop while this file decodes wins: never start a stale season's loop.
    const req = (this._musicReq = (this._musicReq || 0) + 1);
    this.pendingSeason = seasonId;
    const buf = await this._decodeFile(file);
    if (req !== this._musicReq) return false;
    this.pendingSeason = null;
    if (!buf) return false;
    const now = this.ctx.currentTime;
    this.stopSeasonLoop(fadeSec * 0.8);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.75, now + fadeSec);
    src.connect(g);
    g.connect(this.musicBus);
    src.start(now);
    this.activeMusic = { seasonId, src, gain: g };
    return true;
  }

  hasVoice(charId) {
    return this.voiceBags.has(charId);
  }

  cancelPendingLoop() {
    this._musicReq = (this._musicReq || 0) + 1;
    this.pendingSeason = null;
  }

  stopSeasonLoop(fadeSec = 0.4) {
    this.cancelPendingLoop();
    if (!this.activeMusic || !this.ctx) return;
    const prev = this.activeMusic;
    this.activeMusic = null;
    const now = this.ctx.currentTime;
    try {
      prev.gain.gain.cancelScheduledValues(now);
      prev.gain.gain.setValueAtTime(Math.max(0.0001, prev.gain.gain.value), now);
      prev.gain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      prev.src.stop(now + fadeSec + 0.05);
    } catch {
      // already stopped
    }
  }
}
