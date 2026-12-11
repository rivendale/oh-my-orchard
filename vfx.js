/**
 * Oh! My Orchard! — Live Canvas 2D Weather & Harvest VFX Overlay.
 * Runs gently over the living 2.5D hillside so storms, lightning flashes,
 * embers, frost flurries, buzzing swarms, flying feathers, sunbeams, and
 * raining gold coins sweep directly over your planted fruit groves!
 */

export class WeatherVfx {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.mode = 'calm';
    this.particles = [];
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.rafId = null;
    this.lastTs = 0;
    this.flashAlpha = 0;
    this.boltPoints = null;
    this.nextLightning = 0;
    this.reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this._resize = this._resize.bind(this);
    this._tick = this._tick.bind(this);

    this._resize();
    if (window.ResizeObserver) {
      this.ro = new ResizeObserver(this._resize);
      this.ro.observe(canvas.parentElement || canvas);
    }
    window.addEventListener('resize', this._resize);
    this.setMode('calm');
    this.rafId = window.requestAnimationFrame(this._tick);
  }

  _resize() {
    const parent = this.canvas.parentElement;
    const rect = parent ? parent.getBoundingClientRect() : { width: 900, height: 500 };
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = Math.max(300, Math.floor(rect.width));
    this.height = Math.max(200, Math.floor(rect.height));
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  setMode(mode) {
    this.mode = mode || 'calm';
    this.particles = [];
    this.flashAlpha = 0;
    this.boltPoints = null;
    this.nextLightning = 0.25;

    const scale = this.reducedMotion ? 0.3 : 1;
    const countMap = {
      calm: 18,
      sunny: 42,
      riches: 48,
      fire: 72,
      flood: 120,
      lightning: 130,
      frost: 95,
      swarm: 46,
      goose: 38,
    };
    const count = Math.max(8, Math.round((countMap[this.mode] || 20) * scale));
    for (let i = 0; i < count; i++) {
      this.particles.push(this._spawnParticle(true));
    }
  }

  _spawnParticle(initial = false) {
    const w = this.width || 900;
    const h = this.height || 500;
    const m = this.mode;
    if (m === 'flood' || m === 'lightning') {
      return {
        x: Math.random() * (w + 180) - 60,
        y: initial ? Math.random() * h : -20 - Math.random() * 80,
        vx: -180 - Math.random() * 110,
        vy: 560 + Math.random() * 340,
        len: 14 + Math.random() * 18,
        alpha: 0.35 + Math.random() * 0.45,
      };
    }
    if (m === 'fire') {
      return {
        x: Math.random() * w,
        y: initial ? Math.random() * h : h + 10 + Math.random() * 40,
        vx: (Math.random() - 0.5) * 55,
        vy: -(85 + Math.random() * 155),
        r: 2 + Math.random() * 4.5,
        hue: 16 + Math.random() * 32,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.65 + Math.random() * 0.35,
      };
    }
    if (m === 'frost') {
      return {
        x: Math.random() * w,
        y: initial ? Math.random() * h : -12,
        vx: -25 + Math.random() * 50,
        vy: 42 + Math.random() * 78,
        r: 2 + Math.random() * 4.2,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.55 + Math.random() * 0.45,
      };
    }
    if (m === 'swarm') {
      return {
        cx: w * (0.15 + Math.random() * 0.7),
        cy: h * (0.2 + Math.random() * 0.65),
        rx: 45 + Math.random() * 115,
        ry: 22 + Math.random() * 55,
        speed: 1.8 + Math.random() * 2.6,
        phase: Math.random() * Math.PI * 2,
        r: 2.2 + Math.random() * 2.2,
      };
    }
    if (m === 'goose') {
      return {
        x: initial ? Math.random() * w : -30,
        y: Math.random() * h * 0.85,
        vx: 130 + Math.random() * 140,
        vy: -25 + Math.random() * 65,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 5,
        size: 8 + Math.random() * 9,
        phase: Math.random() * Math.PI * 2,
      };
    }
    if (m === 'riches') {
      return {
        x: Math.random() * w,
        y: initial ? Math.random() * h : -25 - Math.random() * 120,
        vx: (Math.random() - 0.5) * 38,
        vy: 120 + Math.random() * 140,
        spin: Math.random() * Math.PI * 2,
        vspin: 4 + Math.random() * 5,
        r: 6 + Math.random() * 5,
      };
    }
    // calm / sunny golden pollen motes
    return {
      x: Math.random() * w,
      y: Math.random() * h,
      vx: 10 + Math.random() * 22,
      vy: -8 - Math.random() * 16,
      r: m === 'sunny' ? 2.5 + Math.random() * 3.5 : 1.8 + Math.random() * 2.2,
      phase: Math.random() * Math.PI * 2,
      alpha: m === 'sunny' ? 0.5 + Math.random() * 0.45 : 0.25 + Math.random() * 0.35,
    };
  }

  _triggerLightning() {
    const w = this.width;
    const h = this.height;
    this.flashAlpha = 0.72;
    const pts = [];
    let x = w * (0.2 + Math.random() * 0.6);
    let y = 0;
    pts.push([x, y]);
    while (y < h * 0.78) {
      x += (Math.random() - 0.5) * 68;
      y += 24 + Math.random() * 34;
      pts.push([x, y]);
    }
    this.boltPoints = pts;
  }

  _tick(ts) {
    const dt = this.lastTs ? Math.min(0.05, (ts - this.lastTs) / 1000) : 0.016;
    this.lastTs = ts;
    const tSec = ts / 1000;
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    ctx.clearRect(0, 0, w, h);

    if (this.mode === 'sunny') {
      // Sweeping translucent golden sunbeams from top-left
      ctx.save();
      for (let i = 0; i < 4; i++) {
        const bx = w * (0.14 + i * 0.22) + Math.sin(tSec * 0.6 + i) * 28;
        const grad = ctx.createLinearGradient(bx, 0, bx + 110, h);
        grad.addColorStop(0, 'rgba(255, 240, 165, 0.22)');
        grad.addColorStop(1, 'rgba(255, 232, 130, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(bx - 35, 0);
        ctx.lineTo(bx + 45, 0);
        ctx.lineTo(bx + 210, h);
        ctx.lineTo(bx + 65, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    if (this.mode === 'lightning' && !this.reducedMotion) {
      this.nextLightning -= dt;
      if (this.nextLightning <= 0) {
        this._triggerLightning();
        this.nextLightning = 1.6 + Math.random() * 2.2;
      }
      if (this.flashAlpha > 0.01) {
        ctx.fillStyle = `rgba(235, 244, 255, ${this.flashAlpha * 0.42})`;
        ctx.fillRect(0, 0, w, h);
        if (this.boltPoints && this.flashAlpha > 0.24) {
          ctx.save();
          ctx.strokeStyle = `rgba(255, 252, 224, ${Math.min(1, this.flashAlpha * 1.4)})`;
          ctx.lineWidth = 3.5;
          ctx.shadowColor = '#9bd4ff';
          ctx.shadowBlur = 18;
          ctx.beginPath();
          this.boltPoints.forEach(([px, py], idx) => {
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.stroke();
          ctx.restore();
        }
        this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.4);
      }
    }

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (this.mode === 'flood' || this.mode === 'lightning') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y > h + 20 || p.x < -80) this.particles[i] = this._spawnParticle(false);
        ctx.strokeStyle = `rgba(195, 228, 255, ${p.alpha})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.vx * 0.025, p.y + p.len);
        ctx.stroke();
      } else if (this.mode === 'fire') {
        p.x += (p.vx + Math.sin(tSec * 4 + p.phase) * 28) * dt;
        p.y += p.vy * dt;
        if (p.y < -15) this.particles[i] = this._spawnParticle(false);
        ctx.fillStyle = `hsla(${p.hue}, 100%, 62%, ${p.alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.mode === 'frost') {
        p.x += (p.vx + Math.sin(tSec * 2 + p.phase) * 22) * dt;
        p.y += p.vy * dt;
        if (p.y > h + 15) this.particles[i] = this._spawnParticle(false);
        ctx.fillStyle = `rgba(235, 249, 255, ${p.alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.mode === 'swarm') {
        const a = tSec * p.speed + p.phase;
        const x = p.cx + Math.cos(a) * p.rx;
        const y = p.cy + Math.sin(a * 1.7) * p.ry;
        ctx.fillStyle = '#2d1c0c';
        ctx.beginPath();
        ctx.ellipse(x, y, p.r * 1.4, p.r, a, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffd54f';
        ctx.fillRect(x - 1, y - p.r * 0.7, 2, p.r * 1.4);
      } else if (this.mode === 'goose') {
        p.x += p.vx * dt;
        p.y += (p.vy + Math.sin(tSec * 5 + p.phase) * 42) * dt;
        p.rot += p.vrot * dt;
        if (p.x > w + 40 || p.y > h + 40) this.particles[i] = this._spawnParticle(false);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = 'rgba(255, 252, 245, 0.92)';
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (this.mode === 'riches') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.spin += p.vspin * dt;
        if (p.y > h + 30) this.particles[i] = this._spawnParticle(false);
        const rx = Math.max(1.5, Math.abs(Math.cos(p.spin)) * p.r);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = '#ffd047';
        ctx.strokeStyle = '#9b6200';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, p.r, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        // calm / sunny
        p.x += (p.vx + Math.sin(tSec + p.phase) * 8) * dt;
        p.y += p.vy * dt;
        if (p.x > w + 10) p.x = -10;
        if (p.y < -10) p.y = h + 10;
        const twinkle = 0.55 + 0.45 * Math.sin(tSec * 2.5 + p.phase);
        ctx.fillStyle = `rgba(255, 245, 185, ${p.alpha * twinkle})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    this.rafId = window.requestAnimationFrame(this._tick);
  }
}
