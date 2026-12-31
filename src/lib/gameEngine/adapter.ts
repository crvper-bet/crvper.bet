import type {
  GameId,
  GameRendererAdapter,
  RendererEvent,
  RendererStatePayload
} from './types.ts';

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Particle3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  kind: 'spark' | 'coin' | 'ring';
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

function projectPoint(
  v: Vec3,
  width: number,
  height: number,
  fovDeg: number,
  camZ = 5.2,
  pitchRad = 0.42,
  yawRad = 0
): { x: number; y: number; depth: number; scale: number } {
  const cy = Math.cos(yawRad);
  const sy = Math.sin(yawRad);
  const x1 = v.x * cy - v.z * sy;
  const z1 = v.x * sy + v.z * cy;

  const cp = Math.cos(pitchRad);
  const sp = Math.sin(pitchRad);
  const y2 = v.y * cp - z1 * sp;
  const z2 = v.y * sp + z1 * cp + camZ;

  const safeZ = Math.max(0.35, z2);
  const f = (height * 0.5) / Math.tan((fovDeg * Math.PI) / 360);
  const scale = f / safeZ;
  return {
    x: width * 0.5 + x1 * scale,
    y: height * 0.5 - y2 * scale,
    depth: safeZ,
    scale
  };
}

/**
 * High-craft transparent 3D FX & volumetric geometry compositor.
 * Designed to layer seamlessly over each game's photorealistic 3D render plate
 * (public/assets/3d/<gameId>.png) with glossy metallic shading, additive glow,
 * shockwaves, coin bursts, spring FOV camera motion, and graceful headless support.
 */
export class Unified3DRenderer implements GameRendererAdapter {
  kind: 'webgl2' | 'canvas2d' = 'canvas2d';
  private canvas: HTMLCanvasElement | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private gameId: GameId = 'orbital-surge';
  private width = 360;
  private height = 260;
  private dpr = 1;
  private time = 0;
  private camYaw = 0;
  private camPitch = 0.42;
  private fovDeg = 45;
  private shakeTime = 0;
  private shakeMag = 0;
  private flashAlpha = 0;
  private flashColor = '#10b981';
  private particles: Particle3D[] = [];
  private waves: Shockwave[] = [];
  private orbTrail: { x: number; y: number }[] = [];
  private state: RendererStatePayload = {
    phase: 'IDLE',
    elapsedSec: 0,
    multiplier: 1,
    progress: 0,
    secondaryValue: 0,
    accentHex: '#38bdf8'
  };

  mount(canvas: HTMLCanvasElement | null, gameId: GameId): void {
    this.gameId = gameId;
    this.canvas = canvas;
    this.particles = [];
    this.waves = [];
    this.orbTrail = [];
    this.shakeTime = 0;
    this.flashAlpha = 0;
    if (!canvas) return;

    this.ctx2d = canvas.getContext('2d');
    // Detect WebGL2 availability for telemetry/capability reporting
    if (typeof document !== 'undefined') {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        this.kind = gl ? 'webgl2' : 'canvas2d';
      } catch {
        this.kind = 'canvas2d';
      }
    }
  }

  resize(width: number, height: number, dpr: number): void {
    this.width = Math.max(160, Math.floor(width));
    this.height = Math.max(180, Math.floor(height));
    this.dpr = Math.min(2, Math.max(1, dpr || 1));

    if (this.canvas) {
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
    }
  }

  setPhase(payload: RendererStatePayload): void {
    this.state = payload;
  }

  triggerEvent(event: RendererEvent): void {
    const cx = this.width * 0.5;
    const cy = this.height * 0.48;
    const isBust = event.type === 'bust';
    const isWin = event.type === 'cashout';
    const color = isBust
      ? '#f43f5e'
      : isWin
      ? '#10b981'
      : event.type === 'bumper_hit'
      ? '#eab308'
      : '#38bdf8';

    if (isBust) {
      this.shakeTime = 0.42;
      this.shakeMag = 7.5;
      this.flashAlpha = 0.34;
      this.flashColor = '#f43f5e';
      this.waves.push({
        x: cx,
        y: cy,
        radius: 12,
        maxRadius: Math.max(this.width, this.height) * 0.58,
        life: 0,
        maxLife: 0.55,
        color: '#f43f5e'
      });
    } else if (isWin) {
      this.flashAlpha = 0.28;
      this.flashColor = '#10b981';
      this.waves.push({
        x: cx,
        y: cy,
        radius: 14,
        maxRadius: Math.max(this.width, this.height) * 0.62,
        life: 0,
        maxLife: 0.65,
        color: '#34d399'
      });
    } else if (event.type === 'bumper_hit' || event.type === 'step_safe') {
      this.waves.push({
        x: cx,
        y: cy,
        radius: 10,
        maxRadius: 110,
        life: 0,
        maxLife: 0.42,
        color
      });
    }

    const count = isWin ? 34 : isBust ? 28 : 12;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (i % 3) * 0.14;
      const spd = (event.intensity ?? 1) * (1.1 + (i % 5) * 0.42);
      const isCoin = isWin && i % 3 === 0;
      this.particles.push({
        x: (Math.sin(i * 7.1) * 0.15),
        y: event.type === 'step_safe' ? 0.2 : 0,
        z: 0,
        vx: Math.cos(ang) * spd,
        vy: isCoin ? 1.8 + (i % 4) * 0.45 : 0.75 + (i % 3) * 0.55,
        vz: Math.sin(ang) * spd * 0.65,
        life: 0,
        maxLife: isCoin ? 1.05 + (i % 3) * 0.2 : 0.6 + (i % 3) * 0.18,
        color: isCoin ? '#fde047' : color,
        size: isCoin ? 5.2 : 3.2 + (i % 3),
        kind: isCoin ? 'coin' : 'spark'
      });
    }
    if (this.particles.length > 130) {
      this.particles = this.particles.slice(-130);
    }
  }

  stepFrame(dtSec: number): void {
    const dt = Math.min(0.05, Math.max(0.004, dtSec));
    this.time += dt;

    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 0.9);

    // Dynamic camera FOV spring (42° -> 58° during active climb/flight)
    const targetFov =
      this.state.phase === 'ACTIVE'
        ? Math.min(58, 42 + Math.log2(Math.max(1, this.state.multiplier)) * 4.5)
        : 45;
    this.fovDeg += (targetFov - this.fovDeg) * Math.min(1, dt * 5.5);

    const targetYaw =
      this.state.phase === 'ACTIVE'
        ? Math.sin(this.time * 0.85) * 0.2
        : Math.sin(this.time * 0.3) * 0.08;
    this.camYaw += (targetYaw - this.camYaw) * Math.min(1, dt * 4.5);

    // Update particles
    const alive: Particle3D[] = [];
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life < p.maxLife) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vy -= (p.kind === 'coin' ? 3.2 : 2.1) * dt;
        alive.push(p);
      }
    }
    this.particles = alive;

    // Update shockwaves
    const aliveWaves: Shockwave[] = [];
    for (let i = 0; i < this.waves.length; i++) {
      const sw = this.waves[i];
      sw.life += dt;
      if (sw.life < sw.maxLife) {
        const k = sw.life / sw.maxLife;
        sw.radius = sw.maxRadius * (1 - Math.pow(1 - k, 2.2));
        aliveWaves.push(sw);
      }
    }
    this.waves = aliveWaves;

    if (!this.ctx2d || !this.canvas) return;
    const ctx = this.ctx2d;
    const w = this.width;
    const h = this.height;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, w, h);

    if (this.shakeTime > 0) {
      const s = this.shakeMag * (this.shakeTime / 0.42);
      ctx.translate(
        Math.sin(this.time * 75) * s,
        Math.cos(this.time * 68) * s * 0.7
      );
    }

    // Subtle atmospheric vignette so 3D plate glows cleanly in center and UI stays razor-readable
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.46, w * 0.14, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vig.addColorStop(0, 'rgba(7, 11, 18, 0.08)');
    vig.addColorStop(1, 'rgba(7, 11, 18, 0.56)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Subtle ambient floating dust specks for cinematic depth
    ctx.fillStyle = 'rgba(125, 211, 252, 0.25)';
    for (let i = 0; i < 14; i++) {
      const dx = ((i * 97 + this.time * (8 + (i % 4) * 4)) % (w + 20)) - 10;
      const dy = ((i * 53 + Math.sin(this.time * 0.7 + i) * 14) % h + h) % h;
      ctx.beginPath();
      ctx.arc(dx, dy, 1 + (i % 2) * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Render live interactive volumetric 3D game layer
    this.renderGameFX(ctx, w, h);

    // Expanding shockwave rings
    for (let i = 0; i < this.waves.length; i++) {
      const sw = this.waves[i];
      const alpha = Math.max(0, 1 - sw.life / sw.maxLife) * 0.75;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 3 * (1 - sw.life / sw.maxLife) + 1;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Projected 3D sparks & coin shower
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const pr = projectPoint({ x: p.x, y: p.y, z: p.z }, w, h, this.fovDeg, 5.0, this.camPitch, this.camYaw);
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.kind === 'coin') {
        const spinW = Math.max(2, Math.abs(Math.cos(this.time * 12 + i)) * 6.5);
        const cg = ctx.createRadialGradient(pr.x - 1, pr.y - 1, 0.5, pr.x, pr.y, 7);
        cg.addColorStop(0, '#fef9c3');
        cg.addColorStop(0.55, '#eab308');
        cg.addColorStop(1, '#a16207');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.ellipse(pr.x, pr.y, spinW, 6.2, 0.25, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, Math.max(1.8, (p.size * pr.scale) / 92), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Brief dramatic win/bust full-stage flash
    if (this.flashAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    ctx.restore();
  }

  private renderGameFX(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const m = Math.max(1, this.state.multiplier);
    const active = this.state.phase === 'ACTIVE';
    const busted = this.state.phase === 'SETTLED' && this.state.secondaryValue < 0;
    const accent = busted ? '#f43f5e' : this.state.accentHex || '#38bdf8';

    switch (this.gameId) {
      case 'orbital-surge': {
        // Volumetric glowing exhaust ribbon + glossy titanium probe + pulsing helical rings
        const climb = active ? Math.min(0.92, Math.log2(m) / 6.5) : 0.14;
        const speed = active ? 2.8 + climb * 2.2 : 0.6;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let ring = 0; ring < 4; ring++) {
          const zProg = ((ring * 0.25 + this.time * (active ? 0.55 : 0.12)) % 1);
          const ry = h * (0.9 - zProg * 0.72);
          const rx = w * (0.38 - zProg * 0.18);
          ctx.strokeStyle = busted ? 'rgba(244,63,94,0.28)' : 'rgba(56,189,248,0.24)';
          ctx.lineWidth = 2.2 * (1 - zProg * 0.5);
          ctx.beginPath();
          ctx.ellipse(w * 0.5, ry, rx, rx * 0.22, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Helical plasma ribbon
        const pts = 34;
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = accent;
        ctx.shadowColor = accent;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        let tipX = w * 0.5;
        let tipY = h * 0.72;
        for (let i = 0; i <= pts; i++) {
          const t = (i / pts) * Math.max(0.28, climb + 0.12);
          const ang = t * Math.PI * 3.4 + this.time * speed;
          const pr = projectPoint(
            { x: Math.cos(ang) * 0.68, y: -0.95 + t * 1.9, z: Math.sin(ang) * 0.68 },
            w,
            h,
            this.fovDeg,
            5.0,
            0.32,
            this.camYaw
          );
          if (i === 0) ctx.moveTo(pr.x, pr.y);
          else ctx.lineTo(pr.x, pr.y);
          if (i === pts) {
            tipX = pr.x;
            tipY = pr.y;
          }
        }
        ctx.stroke();

        // Glossy specular probe head
        const pg = ctx.createRadialGradient(tipX - 3, tipY - 3, 1, tipX, tipY, 18);
        pg.addColorStop(0, '#ffffff');
        pg.addColorStop(0.4, busted ? '#fda4af' : '#7dd3fc');
        pg.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(tipX, tipY, active ? 18 : 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        break;
      }

      case 'helios-pendulum': {
        // Luminous counter-rotating gyroscopic arcs & glowing reactor bob
        const freq = active ? 2.6 + Math.min(3.4, Math.log2(m) * 0.75) : 1.05;
        const theta = Math.sin(this.time * freq) * 1.15;
        const pivot = projectPoint({ x: 0, y: 0.95, z: 0 }, w, h, this.fovDeg, 5.0, 0.25, this.camYaw);
        const bobA = projectPoint(
          { x: Math.sin(theta) * 1.38, y: 0.95 - Math.cos(theta) * 1.5, z: Math.cos(this.time * 1.3) * 0.35 },
          w,
          h,
          this.fovDeg,
          5.0,
          0.25,
          this.camYaw
        );
        const bobB = projectPoint(
          { x: -Math.sin(theta) * 1.38, y: 0.95 - Math.cos(theta) * 1.5, z: -Math.cos(this.time * 1.3) * 0.35 },
          w,
          h,
          this.fovDeg,
          5.0,
          0.25,
          this.camYaw
        );

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        [bobA, bobB].forEach((b, idx) => {
          const c = busted ? '#f43f5e' : idx === 0 ? '#818cf8' : '#10b981';
          ctx.shadowColor = c;
          ctx.shadowBlur = 18;
          ctx.strokeStyle = c;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(pivot.x, pivot.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();

          const bg = ctx.createRadialGradient(b.x - 3, b.y - 3, 1, b.x, b.y, 15);
          bg.addColorStop(0, '#ffffff');
          bg.addColorStop(0.5, c);
          bg.addColorStop(1, 'rgba(16,185,129,0)');
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.arc(b.x, b.y, 16, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
        break;
      }

      case 'roller-spin-777': {
        // Volumetric laser payline beams sweeping horizontally across the 3D cabinet
        const spinning = (this.state.gridStates || []).some((v) => v === 0);
        const winGlow = this.state.secondaryValue > 0;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const beamColor = busted ? '#f43f5e' : winGlow ? '#34d399' : '#38bdf8';
        const pulse = 0.4 + Math.sin(this.time * (spinning ? 14 : 3.2)) * 0.25;
        ctx.strokeStyle = beamColor;
        ctx.globalAlpha = spinning ? 0.65 : pulse;
        ctx.shadowColor = beamColor;
        ctx.shadowBlur = 16;
        ctx.lineWidth = winGlow ? 3.5 : 2;
        ctx.beginPath();
        ctx.moveTo(14, h * 0.46);
        ctx.lineTo(w - 14, h * 0.46);
        ctx.stroke();
        ctx.restore();
        break;
      }

      case 'hyperion-pillar': {
        // Glowing shock-ring bumpers + orbiting chrome pinball trail during active launch
        const bumpers: Vec3[] = [
          { x: -0.85, y: 0.42, z: 0 },
          { x: 0.85, y: 0.42, z: 0 },
          { x: -0.6, y: -0.15, z: 0.15 },
          { x: 0.6, y: -0.15, z: 0.15 }
        ];
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        bumpers.forEach((bp, idx) => {
          const pr = projectPoint(bp, w, h, 46, 5.0, 0.35, this.camYaw * 0.4);
          const lit = this.state.gridStates?.[idx] === 1;
          const col = lit ? '#34d399' : '#38bdf8';
          ctx.strokeStyle = col;
          ctx.shadowColor = col;
          ctx.shadowBlur = lit ? 22 : 10;
          ctx.lineWidth = lit ? 3.5 : 1.6;
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, lit ? 20 : 12, 0, Math.PI * 2);
          ctx.stroke();
        });

        if (active) {
          const bx = w * 0.5 + Math.cos(this.time * 9.5) * (w * 0.28);
          const by = h * 0.44 + Math.sin(this.time * 13.0) * (h * 0.2);
          this.orbTrail.push({ x: bx, y: by });
          if (this.orbTrail.length > 10) this.orbTrail.shift();
          for (let i = 0; i < this.orbTrail.length; i++) {
            const pt = this.orbTrail[i];
            ctx.globalAlpha = (i + 1) / this.orbTrail.length;
            ctx.fillStyle = '#7dd3fc';
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 4 + i * 0.4, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          this.orbTrail = [];
        }
        ctx.restore();
        break;
      }

      case 'chronos-vault':
      case 'tectonic-ridge':
      case 'prism-foundry': {
        // Horizontal laser scan bar sweeping over the 3D artwork to reinforce active focus
        const scanY = ((Math.sin(this.time * (active ? 2.4 : 0.75)) * 0.5 + 0.5) * 0.72 + 0.14) * h;
        const scanColor = busted ? '#f43f5e' : this.state.accentHex || '#10b981';
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const grad = ctx.createLinearGradient(0, scanY - 18, 0, scanY + 18);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(0.5, `${scanColor}66`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, scanY - 18, w, 36);
        ctx.restore();
        break;
      }

      case 'aether-astrolabe':
      case 'cipher-roulette': {
        // Luminous spinning orbital marker ring & target arc aligned cleanly behind center overlay
        const cx = w * 0.5;
        const cy = h * 0.48;
        const rad = Math.min(w, h) * 0.36;
        const spinA = active ? this.time * 5.8 : this.state.secondaryValue * ((Math.PI * 2) / 100);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = busted ? '#f43f5e' : '#38bdf8';
        ctx.shadowColor = busted ? '#f43f5e' : '#38bdf8';
        ctx.shadowBlur = 16;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rad, rad * 0.76, spinA * 0.15, 0, Math.PI * 2);
        ctx.stroke();

        // Highlighted target needle dot / orbiting ivory ball
        const mx = cx + Math.cos(spinA) * rad;
        const my = cy + Math.sin(spinA) * rad * 0.76;
        const mg = ctx.createRadialGradient(mx, my, 1, mx, my, 12);
        mg.addColorStop(0, '#ffffff');
        mg.addColorStop(0.5, busted ? '#f43f5e' : '#10b981');
        mg.addColorStop(1, 'rgba(16,185,129,0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(mx, my, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        break;
      }

      case 'titan-baccarat-3d': {
        // Golden natural shimmer arc across felt table rim on win/active deal
        if (this.state.secondaryValue > 0 || active) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = 'rgba(234, 179, 8, 0.55)';
          ctx.shadowColor = '#eab308';
          ctx.shadowBlur = 20;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(w * 0.5, h * 0.55, w * 0.42, h * 0.32, 0, Math.PI * 1.1, Math.PI * 1.9);
          ctx.stroke();
          ctx.restore();
        }
        break;
      }
    }
  }

  dispose(): void {
    this.particles = [];
    this.waves = [];
    this.orbTrail = [];
    this.ctx2d = null;
    this.canvas = null;
  }
}

export class HeadlessRendererStub implements GameRendererAdapter {
  readonly kind = 'headless' as const;
  mountedGame: GameId | null = null;
  events: RendererEvent[] = [];
  lastState: RendererStatePayload | null = null;

  mount(_canvas: HTMLCanvasElement | null, gameId: GameId): void {
    this.mountedGame = gameId;
  }

  resize(): void {}

  setPhase(payload: RendererStatePayload): void {
    this.lastState = payload;
  }

  stepFrame(): void {}

  triggerEvent(event: RendererEvent): void {
    this.events.push(event);
  }

  dispose(): void {
    this.mountedGame = null;
    this.events = [];
  }
}
