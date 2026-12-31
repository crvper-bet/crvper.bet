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
}

const BG_VERTEX_SRC = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

// Procedural 4x4 Bayer ordered dithering shader — eliminates dark slate gradient banding
const BG_FRAGMENT_SRC = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform float u_time;
uniform float u_intensity;
uniform vec3 u_accent;
out vec4 outColor;

float bayer4x4(vec2 p) {
  int x = int(mod(p.x, 4.0));
  int y = int(mod(p.y, 4.0));
  int idx = y * 4 + x;
  float m[16] = float[16](
    0.0, 8.0, 2.0, 10.0,
    12.0, 4.0, 14.0, 6.0,
    3.0, 11.0, 1.0, 9.0,
    15.0, 7.0, 13.0, 5.0
  );
  return (m[idx] + 0.5) / 16.0 - 0.5;
}

void main() {
  vec3 baseVoid = vec3(0.027, 0.043, 0.071);   // #070b12
  vec3 baseStage = vec3(0.047, 0.071, 0.114);  // #0c121d
  float radial = clamp(1.0 - length((v_uv - vec2(0.5, 0.42)) * vec2(1.2, 1.4)), 0.0, 1.0);
  vec3 col = mix(baseVoid, baseStage, radial * 0.85);
  col += u_accent * (radial * 0.09 * (0.65 + 0.35 * u_intensity));

  // Perspective slate floor grid
  float horizon = 0.34;
  if (v_uv.y < horizon) {
    float depth = (horizon - v_uv.y) + 0.025;
    float gx = abs(fract((v_uv.x - 0.5) / depth * 0.8) - 0.5);
    float gz = abs(fract(0.32 / depth - u_time * 0.35) - 0.5);
    float line = smoothstep(0.035, 0.0, min(gx, gz)) * smoothstep(0.0, 0.25, depth);
    col += mix(vec3(0.22, 0.74, 0.97), u_accent, 0.35) * line * 0.16;
  }

  // 4x4 Bayer dither step scaled cleanly for 8-bit display
  col += bayer4x4(gl_FragCoord.xy) * (1.25 / 255.0);
  outColor = vec4(col, 1.0);
}`;

function hexToRgbNorm(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return [
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255
  ];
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
 * Dual-backend native 3D renderer:
 * - Renders genuine WebGL2 Bayer-dithered slate backdrop + perspective horizon floor when WebGL2 is present.
 * - Composites deterministic 3D projected scene meshes, lighting, and particles on overlay / 2D stage
 *   so hardware GPUs, mobile WebViews, and headless Chromium render identically with zero external libs.
 */
export class Unified3DRenderer implements GameRendererAdapter {
  kind: 'webgl2' | 'canvas2d' = 'canvas2d';
  private canvas: HTMLCanvasElement | null = null;
  private glCanvas: HTMLCanvasElement | null = null;
  private gl: WebGL2RenderingContext | null = null;
  private glProg: WebGLProgram | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private gameId: GameId = 'orbital-surge';
  private width = 360;
  private height = 240;
  private dpr = 1;
  private time = 0;
  private camYaw = 0;
  private camPitch = 0.45;
  private fovDeg = 46;
  private particles: Particle3D[] = [];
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
    if (!canvas) return;

    this.ctx2d = canvas.getContext('2d');

    if (typeof document !== 'undefined') {
      try {
        const off = document.createElement('canvas');
        const gl = off.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });
        if (gl) {
          this.glCanvas = off;
          this.gl = gl;
          this.initWebGLShader(gl);
          this.kind = 'webgl2';
        }
      } catch {
        this.kind = 'canvas2d';
      }
    }
  }

  private initWebGLShader(gl: WebGL2RenderingContext): void {
    const compile = (type: number, src: string): WebGLShader | null => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };
    const vs = compile(gl.VERTEX_SHADER, BG_VERTEX_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, BG_FRAGMENT_SRC);
    if (!vs || !fs) return;
    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return;
    }
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.glProg = prog;
  }

  resize(width: number, height: number, dpr: number): void {
    this.width = Math.max(160, Math.floor(width));
    this.height = Math.max(140, Math.floor(height));
    this.dpr = Math.min(2, Math.max(1, dpr || 1));

    if (this.canvas) {
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
    }
    if (this.glCanvas && this.gl) {
      this.glCanvas.width = Math.floor(this.width * this.dpr);
      this.glCanvas.height = Math.floor(this.height * this.dpr);
      this.gl.viewport(0, 0, this.glCanvas.width, this.glCanvas.height);
    }
  }

  setPhase(payload: RendererStatePayload): void {
    this.state = payload;
  }

  triggerEvent(event: RendererEvent): void {
    const color =
      event.type === 'bust'
        ? '#f43f5e'
        : event.type === 'cashout'
        ? '#10b981'
        : event.type === 'bumper_hit'
        ? '#eab308'
        : '#38bdf8';
    const count = event.type === 'bust' || event.type === 'cashout' ? 22 : 10;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count;
      const spd = (event.intensity ?? 1) * (0.9 + (i % 4) * 0.45);
      this.particles.push({
        x: 0,
        y: event.type === 'step_safe' ? 0.25 : 0,
        z: 0,
        vx: Math.cos(ang) * spd,
        vy: 0.7 + (i % 3) * 0.45,
        vz: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.55 + (i % 3) * 0.14,
        color,
        size: 3 + (i % 3)
      });
    }
    if (this.particles.length > 90) {
      this.particles = this.particles.slice(-90);
    }
  }

  stepFrame(dtSec: number): void {
    const dt = Math.min(0.05, Math.max(0.004, dtSec));
    this.time += dt;

    // Update spring camera & dynamic FOV (42° -> 58°)
    const targetFov =
      this.state.phase === 'ACTIVE'
        ? Math.min(58, 42 + Math.log2(Math.max(1, this.state.multiplier)) * 4.5)
        : 45;
    this.fovDeg += (targetFov - this.fovDeg) * Math.min(1, dt * 6);
    const targetYaw =
      this.state.phase === 'ACTIVE' ? Math.sin(this.time * 0.9) * 0.22 : Math.sin(this.time * 0.35) * 0.12;
    this.camYaw += (targetYaw - this.camYaw) * Math.min(1, dt * 5);

    // Update 3D particles
    const alive: Particle3D[] = [];
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life < p.maxLife) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vy -= 2.2 * dt;
        alive.push(p);
      }
    }
    this.particles = alive;

    if (!this.ctx2d || !this.canvas) return;
    const ctx = this.ctx2d;
    const w = this.width;
    const h = this.height;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Render Bayer-dithered WebGL2 backdrop if available, else crisp flat slate stage
    if (this.gl && this.glProg && this.glCanvas) {
      this.gl.useProgram(this.glProg);
      const tLoc = this.gl.getUniformLocation(this.glProg, 'u_time');
      const iLoc = this.gl.getUniformLocation(this.glProg, 'u_intensity');
      const aLoc = this.gl.getUniformLocation(this.glProg, 'u_accent');
      const [r, g, b] = hexToRgbNorm(this.state.accentHex || '#38bdf8');
      this.gl.uniform1f(tLoc, this.time);
      this.gl.uniform1f(iLoc, this.state.phase === 'ACTIVE' ? 1.0 : 0.35);
      this.gl.uniform3f(aLoc, r, g, b);
      this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4);
      ctx.drawImage(this.glCanvas, 0, 0, w, h);
    } else {
      ctx.fillStyle = '#0c121d';
      ctx.fillRect(0, 0, w, h);
      this.drawFallbackPerspectiveGrid(ctx, w, h);
    }

    // 2. Render game-specific 3D geometry
    this.renderGameScene(ctx, w, h);

    // 3. Render 3D projected particles
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const pr = projectPoint({ x: p.x, y: p.y, z: p.z }, w, h, this.fovDeg, 5.2, this.camPitch, this.camYaw);
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, Math.max(1.5, (p.size * pr.scale) / 95), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawFallbackPerspectiveGrid(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const pitch = this.camPitch;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.13)';
    ctx.lineWidth = 1;
    for (let gx = -3; gx <= 3; gx++) {
      const p0 = projectPoint({ x: gx * 0.85, y: -1.1, z: -2.2 }, w, h, this.fovDeg, 5.2, pitch, this.camYaw);
      const p1 = projectPoint({ x: gx * 0.85, y: -1.1, z: 2.2 }, w, h, this.fovDeg, 5.2, pitch, this.camYaw);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
    for (let gz = -2; gz <= 2; gz++) {
      const z = gz + ((this.time * 0.7) % 1);
      const p0 = projectPoint({ x: -2.6, y: -1.1, z }, w, h, this.fovDeg, 5.2, pitch, this.camYaw);
      const p1 = projectPoint({ x: 2.6, y: -1.1, z }, w, h, this.fovDeg, 5.2, pitch, this.camYaw);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
  }

  private renderGameScene(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const m = Math.max(1, this.state.multiplier);
    const active = this.state.phase === 'ACTIVE';
    const busted = this.state.phase === 'SETTLED' && this.state.secondaryValue < 0;
    const accent = busted ? '#f43f5e' : this.state.accentHex || '#38bdf8';

    switch (this.gameId) {
      case 'orbital-surge': {
        // Helical plasma rail & ascending titanium telemetry probe
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        const pts = 32;
        for (let i = 0; i <= pts; i++) {
          const t = i / pts;
          const ang = t * Math.PI * 3.2 + this.time * (active ? 1.8 : 0.45);
          const pr = projectPoint(
            { x: Math.cos(ang) * 0.75, y: -1.1 + t * 2.2, z: Math.sin(ang) * 0.75 },
            w,
            h,
            this.fovDeg,
            5.2,
            0.35,
            this.camYaw
          );
          if (i === 0) ctx.moveTo(pr.x, pr.y);
          else ctx.lineTo(pr.x, pr.y);
        }
        ctx.stroke();

        const climb = active ? Math.min(0.95, Math.log2(m) / 7) : 0.12;
        const probeAng = climb * Math.PI * 3.2 + this.time * 1.8;
        const probePos = projectPoint(
          { x: Math.cos(probeAng) * 0.5, y: -0.9 + climb * 1.85, z: Math.sin(probeAng) * 0.5 },
          w,
          h,
          this.fovDeg,
          5.2,
          0.35,
          this.camYaw
        );
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(probePos.x, probePos.y, Math.max(7, probePos.scale * 0.08), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ecfdf5';
        ctx.lineWidth = 2;
        ctx.stroke();
        break;
      }

      case 'helios-pendulum': {
        // Counter-swinging dual gyroscopic rings + reactor core
        const freq = active ? 2.4 + Math.min(3.5, Math.log2(m) * 0.8) : 0.9;
        const theta = Math.sin(this.time * freq) * 1.15;
        const pivot = projectPoint({ x: 0, y: 1.0, z: 0 }, w, h, this.fovDeg, 5.2, 0.3, this.camYaw);
        const bobA = projectPoint(
          { x: Math.sin(theta) * 1.35, y: 1.0 - Math.cos(theta) * 1.55, z: Math.cos(this.time) * 0.35 },
          w,
          h,
          this.fovDeg,
          5.2,
          0.3,
          this.camYaw
        );
        const bobB = projectPoint(
          { x: -Math.sin(theta) * 1.35, y: 1.0 - Math.cos(theta) * 1.55, z: -Math.cos(this.time) * 0.35 },
          w,
          h,
          this.fovDeg,
          5.2,
          0.3,
          this.camYaw
        );

        [bobA, bobB].forEach((b, idx) => {
          ctx.strokeStyle = idx === 0 ? '#818cf8' : '#38bdf8';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(pivot.x, pivot.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();

          ctx.fillStyle = busted ? '#f43f5e' : idx === 0 ? '#818cf8' : '#10b981';
          ctx.beginPath();
          ctx.arc(b.x, b.y, 11, 0, Math.PI * 2);
          ctx.fill();
        });
        break;
      }

      case 'roller-spin-777': {
        // 3 interlocking 3D cylindrical drum housings with chrome bevel bezels & volumetric payline rails
        const drumW = Math.min(72, w * 0.21);
        const drumH = h * 0.56;
        const startX = w * 0.5 - drumW * 1.65;
        const topY = h * 0.22;
        const states = this.state.gridStates || [1, 1, 1];
        for (let col = 0; col < 3; col++) {
          const x = startX + col * (drumW + drumW * 0.15);
          const spinning = states[col] === 0;
          const phaseOffset = spinning ? Math.sin(this.time * 18 + col * 1.4) * 5 : 0;
          ctx.fillStyle = spinning ? 'rgba(18, 27, 42, 0.92)' : 'rgba(25, 37, 56, 0.95)';
          ctx.strokeStyle = spinning ? '#38bdf8' : '#eab308';
          ctx.lineWidth = 2;
          ctx.fillRect(x, topY + phaseOffset, drumW, drumH);
          ctx.strokeRect(x, topY + phaseOffset, drumW, drumH);
          // Beveled curvature sheen lines across top & bottom drum curves
          ctx.strokeStyle = 'rgba(255,255,255,0.12)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x + 4, topY + drumH * 0.33);
          ctx.lineTo(x + drumW - 4, topY + drumH * 0.33);
          ctx.moveTo(x + 4, topY + drumH * 0.67);
          ctx.lineTo(x + drumW - 4, topY + drumH * 0.67);
          ctx.stroke();
        }
        // Center laser payline beam
        ctx.strokeStyle = busted ? 'rgba(244,63,94,0.45)' : 'rgba(16,185,129,0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(startX - 10, topY + drumH * 0.5);
        ctx.lineTo(startX + drumW * 3.35, topY + drumH * 0.5);
        ctx.stroke();
        break;
      }

      case 'hyperion-pillar': {
        // Vertical 3D slate-and-sky vault cabinet with central rotating pillar & 4 glowing bumper nodes
        const cx = w * 0.5;
        const cy = h * 0.44;
        const pillarH = Math.min(72, h * 0.34);
        const pillarSpin = this.time * (active ? 4.2 : 1.1);
        const pillarW = 14 + Math.abs(Math.cos(pillarSpin)) * 10;
        ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.fillRect(cx - pillarW / 2, cy - pillarH / 2, pillarW, pillarH);
        ctx.strokeRect(cx - pillarW / 2, cy - pillarH / 2, pillarW, pillarH);

        const bumpers: Vec3[] = [
          { x: -0.82, y: 0.45, z: 0 },
          { x: 0.82, y: 0.45, z: 0 },
          { x: -0.58, y: -0.1, z: 0.15 },
          { x: 0.58, y: -0.1, z: 0.15 }
        ];
        bumpers.forEach((bp, idx) => {
          const pr = projectPoint(bp, w, h, 48, 5.2, 0.45, this.camYaw * 0.5);
          const lit = this.state.gridStates?.[idx] === 1;
          ctx.fillStyle = lit ? '#10b981' : '#192538';
          ctx.strokeStyle = lit ? '#6ee7b7' : '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, lit ? 16 : 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
        break;
      }

      case 'chronos-vault':
      case 'tectonic-ridge':
      case 'prism-foundry': {
        // 3D beveled architectural slabs/tumblers reflecting current gridStates
        const states = this.state.gridStates || [];
        const cols = this.gameId === 'chronos-vault' ? 5 : this.gameId === 'prism-foundry' ? 4 : 4;
        const rows = this.gameId === 'chronos-vault' ? 5 : Math.max(1, Math.ceil(states.length / cols));
        for (let idx = 0; idx < states.length; idx++) {
          const r = Math.floor(idx / cols);
          const c = idx % cols;
          const x = (c - (cols - 1) / 2) * 0.42;
          const y = ((rows - 1) / 2 - r) * 0.34;
          const pr = projectPoint({ x, y, z: 0 }, w, h, 46, 5.4, 0.32, this.camYaw * 0.4);
          const st = states[idx]; // 0 idle, 1 safe, 2 hazard
          ctx.fillStyle = st === 1 ? '#10b981' : st === 2 ? '#f43f5e' : '#192538';
          ctx.strokeStyle = st === 1 ? '#6ee7b7' : st === 2 ? '#fda4af' : 'rgba(56,189,248,0.35)';
          ctx.lineWidth = 1.5;
          const sz = Math.max(10, Math.min(22, pr.scale * 0.14));
          ctx.fillRect(pr.x - sz / 2, pr.y - sz / 2, sz, sz);
          ctx.strokeRect(pr.x - sz / 2, pr.y - sz / 2, sz, sz);
        }
        break;
      }

      case 'aether-astrolabe':
      case 'cipher-roulette': {
        // Concentric 3D gyroscopic / rotor rings
        const cx = w * 0.5;
        const cy = h * 0.5;
        const rad = Math.min(w, h) * 0.34;
        const spinA = active ? this.time * 4.5 : this.state.secondaryValue * ((Math.PI * 2) / 100);

        [1.0, 0.78, 0.54].forEach((scale, idx) => {
          ctx.strokeStyle = idx === 0 ? 'rgba(56,189,248,0.45)' : idx === 1 ? 'rgba(129,140,248,0.5)' : '#eab308';
          ctx.lineWidth = idx === 2 ? 2.5 : 2;
          ctx.beginPath();
          ctx.ellipse(
            cx,
            cy,
            rad * scale,
            rad * scale * (0.72 + Math.sin(this.time * 0.8 + idx) * 0.08),
            spinA * (idx % 2 === 0 ? 0.25 : -0.3),
            0,
            Math.PI * 2
          );
          ctx.stroke();
        });

        // Azimuth / Ball Marker
        const markerX = cx + Math.cos(spinA) * rad * 0.82;
        const markerY = cy + Math.sin(spinA) * rad * 0.82 * 0.72;
        ctx.fillStyle = busted ? '#f43f5e' : '#10b981';
        ctx.beginPath();
        ctx.arc(markerX, markerY, 7, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'titan-baccarat-3d': {
        // 3D beveled glass card shoe positioned cleanly above the felt arc at top-right
        const shoeLeft = projectPoint({ x: 0.92, y: 0.92, z: -0.45 }, w, h, 46, 5.2, 0.5, 0);
        const shoeRight = projectPoint({ x: 1.42, y: 0.78, z: -0.35 }, w, h, 46, 5.2, 0.5, 0);
        const shoeW = Math.max(28, shoeRight.x - shoeLeft.x);
        ctx.fillStyle = 'rgba(25, 37, 56, 0.92)';
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
        ctx.lineWidth = 1.5;
        ctx.fillRect(shoeLeft.x, shoeLeft.y, shoeW, 20);
        ctx.strokeRect(shoeLeft.x, shoeLeft.y, shoeW, 20);
        ctx.fillStyle = 'rgba(16, 185, 129, 0.5)';
        ctx.fillRect(shoeLeft.x + 3, shoeLeft.y + 4, 6, 12);
        break;
      }
    }
  }

  dispose(): void {
    this.particles = [];
    this.ctx2d = null;
    this.gl = null;
    this.glCanvas = null;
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
