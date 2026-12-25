// Câmeras: jogo (de cima, sempre virada para o gol que o jogador ataca), atrás do carro, abertura, gol, replay e voo de apresentação.
import * as THREE from './lib/three.module.min.js';
import { limita, volta } from './sim.js';

const suave = t => t * t * (3 - 2 * t);
const V = () => new THREE.Vector3();

export class Camera {
  constructor() {
    this.cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.3, 900); this.pos = V(); this.alvo = V(); this.p2 = V(); this.a2 = V(); this.p0 = V(); this.a0 = V();
    this.modo = 'tv'; this.pronta = false; this.rumo = Math.PI; this.t = 0; this.mist = 1; this.fx = 0; this.fz = 0; this.em = 1; this.baixo = 0;
  }

  tela(w, h) { const a = w / h; this.asp = a; this.cam.aspect = a; this.em = limita((a - 0.55) / 0.9, 0, 1); this.fov = 50 + 16 * (1 - this.em); this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }

  /** Recomeça do zero (sem deslizar do lugar antigo). */
  corta() { this.pronta = false; if (this.vao) { this.vao = false; this.cam.clearViewOffset(); } }
  /** Passa do enquadramento atual para o do jogo em `s` segundos. */
  transita(s) { this.p0.copy(this.cam.position); this.a0.copy(this.alvo); this.mist = 0; this.dMist = s; }

  jogo(s, b, est, dt, parado) {
    const { W, L } = est, em = 1 - this.em;
    if (this.modo === 'atras') {
      const h = this.pronta ? this.rumo + volta(s.h - this.rumo) * (1 - Math.exp(-4.2 * dt)) : s.h; this.rumo = h;
      const d = 9.6 + 5 * em, y = 4.7 + 3 * em, sx = Math.sin(h), cz = Math.cos(h); let x = s.x - sx * d, z = s.z - cz * d;
      const mx = W - 1.2, mz = L - 1.2, fora = Math.max(0, Math.abs(x) - mx) + Math.max(0, Math.abs(z) - mz); x = limita(x, -mx, mx); z = limita(z, -mz, mz);
      this.p2.set(x, y + fora * 0.55, z); this.a2.set(s.x + sx * 7, 1.4, s.z + cz * 7); this.move(dt, 9, 12); return;
    }
    // adianta um pouco para onde o carro vai e puxa para o lado da bola
    const k = 1 - Math.exp(-3 * dt), vx = parado ? 0 : Math.sin(s.h) * s.vf, vz = parado ? 0 : Math.cos(s.h) * s.vf;
    this.fx += (limita(vx * 0.16, -4.5, 4.5) - this.fx) * k; this.fz += (limita(vz * 0.10, -3, 3) - this.fz) * k;
    const bx = limita((b.x - s.x) * 0.16, -5, 5), tras = suave(limita((b.z - s.z - 3) / 24, 0, 1)); this.baixo += (tras - this.baixo) * (1 - Math.exp(-2.6 * dt));
    const q = this.baixo, d = 16.5 + 8 * em + 5.5 * q, y = 7.6 + 6.5 * em + 6 * q, x = s.x * 0.94 + this.fx + bx; let z = s.z + this.fz + d; const sobra = Math.max(0, z - (L + 4.5)); z -= sobra;
    this.p2.set(limita(x, -W + 2, W - 2), y + sobra * 0.62, z); this.a2.set(x, 1.4, s.z + this.fz - 12.5 + 9 * q + sobra * 0.25 + 3 * em); this.move(dt, 7.5, 9);
  }

  /** Comemoração: aproxima e gira devagar em volta de quem marcou. */
  gol(s, est, dt, t) {
    const a = this.rumoGol + t * 0.35, r = 12 - Math.min(3, t * 1.5), x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r;
    this.p2.set(limita(x, -est.W + 1.5, est.W - 1.5), 3.8 + r * 0.12, limita(z, -est.L - 4, est.L + 4)); this.a2.set(s.x, 1.3 + s.y * 0.7, s.z); this.move(dt, 2.4, 5);
  }

  /** Replay: primeiro de lado, acompanhando; perto do fim, de dentro da rede. k = 0 a 1. */
  replay(b, est, lado, k, dt) {
    const dentro = k > 0.62; if (dentro !== this.dentro) { this.dentro = dentro; this.pronta = false; }
    if (dentro) { this.p2.set(-Math.sign(this.golX || 1) * 4.6, 3.4, lado * (est.L + 4.9)); this.a2.set(b.x, b.y * 0.7 + 0.4, b.z); this.move(dt, 4, 14); }
    else { const s = b.x > 0 ? -1 : 1; this.lr = this.lr || s; this.p2.set(limita(b.x + this.lr * 13, -est.W + 2, est.W - 2), 3.0 + b.y * 0.25, limita(b.z - lado * 7, -est.L + 3, est.L - 3)); this.a2.set(b.x, b.y * 0.8, b.z + lado * 2.5); this.move(dt, 5, 9); }
  }

  /** Voo de apresentação do estádio (menus). Em pé, o painel cobre a metade de baixo: o centro da imagem sobe para a parte livre e a câmera acompanha a bola. */
  voo(est, t, dt, b) {
    if (this.asp < 1) {
      const a = t * 0.05 + 0.5, d = 25; this.vao = true; this.cam.setViewOffset(1000 * this.asp, 1000, 0, 245, 1000 * this.asp, 1000);
      this.p2.set(limita(b.x + Math.sin(a) * d, 2 - est.W, est.W - 2), 9.2, limita(b.z + Math.cos(a) * d, 2 - est.L, est.L - 2)); this.a2.set(b.x, 1.6, b.z); this.move(dt, 1.1, 2.2); return;
    }
    const a = t * 0.05 + 0.5, x = Math.sin(a) * est.W * 0.72, z = Math.cos(a) * est.L * 0.70, y = 9 + 3.2 * Math.sin(t * 0.13);
    this.p2.set(x, y, z); this.a2.set(-x * 0.55, 6.2, -z * 0.75); this.move(dt, 3, 3);
  }

  move(dt, vp, va) {
    if (!this.pronta) { this.pronta = true; this.pos.copy(this.p2); this.alvo.copy(this.a2); } else { this.pos.lerp(this.p2, 1 - Math.exp(-vp * dt)); this.alvo.lerp(this.a2, 1 - Math.exp(-va * dt)); }
  }

  /** Aplica na câmera de verdade; tremor 0 a 1. zoom fecha o campo de visão (velocidade abre). */
  aplica(dt, tremor = 0, abre = 0) {
    this.t += dt; const c = this.cam; c.position.copy(this.pos); let a = this.alvo;
    if (this.mist < 1) { this.mist = Math.min(1, this.mist + dt / this.dMist); const k = suave(this.mist); c.position.lerpVectors(this.p0, this.pos, k); a = this.a2.lerpVectors(this.a0, this.alvo, k); }
    if (tremor > 0.01) { const f = tremor * tremor * 0.75, t = this.t * 38; c.position.x += Math.sin(t * 1.1) * f; c.position.y += Math.sin(t * 1.37 + 1) * f; c.position.z += Math.sin(t * 0.93 + 2) * f; }
    c.lookAt(a); const fov = this.fov + abre * 5; if (Math.abs(fov - c.fov) > 0.05) { c.fov += (fov - c.fov) * Math.min(1, dt * 5); c.updateProjectionMatrix(); }
  }
}
