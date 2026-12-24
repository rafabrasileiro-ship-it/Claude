// Garagem: o carro escolhido no centro do campo, girando devagar. Dá para girar com o dedo.
import * as THREE from './lib/three.module.min.js';
import { criaCarro } from './carro3d.js';
import { Decalques, Particulas, rgb } from './efeitos.js';

export class Vitrine {
  /** modelos: carros da partida (leves); detalhe(id): promessa com o modelo completo, que entra no lugar assim que chega. */
  constructor(E, modelos, cor, detalhe) {
    this.E = E; this.mod = modelos; this.detalhe = detalhe; this.cor = cor; this.grupo = new THREE.Group(); E.cena.add(this.grupo); this.dec = new Decalques(4); this.fx = new Particulas(80); this.grupo.add(this.dec.obj, this.fx.obj);
    this.a = 0.7; this.va = 0; this.y = 0; this.vy = 0; this.t = 0; this.po = rgb(E.vis.poeira); this.lum = {};
  }
  mostra(id) {
    if (this.id === id) return; this.id = id; this.poe(this.mod, id); this.y = 2.2; this.vy = 0; this.bateu = false;
    this.detalhe(id).then(m => { if (this.id === id && !this.fim) this.poe(m, id); }).catch(() => {});
  }
  poe(modelos, id) { this.tira(); this.carro = criaCarro(modelos, id, this.cor, { u: this.E.u }); this.grupo.add(this.carro.grupo); }
  tira() { if (this.carro) { this.grupo.remove(this.carro.grupo); this.carro.descarta(); this.carro = null; } }
  arrasta(dx) { this.va = dx * 0.6; this.a += dx * 0.01; }
  /** livre: { x, y } desloca o centro da imagem (fração da tela) para o carro ficar na parte sem painel. */
  quadro(dt, camera, livre) {
    this.t += dt; this.E.atualiza(dt); this.vy -= 24 * dt; this.y += this.vy * dt;
    if (this.y < 0) { this.y = 0; if (!this.bateu) for (let i = 0; i < 18; i++) { const a = i / 18 * 6.28, f = 3 + Math.random() * 3; this.fx.nova({ x: Math.cos(a) * 1.4, y: 0.2, z: Math.sin(a) * 2, vx: Math.cos(a) * f, vy: 0.8, vz: Math.sin(a) * f, cor: this.po, tipo: 0, de: 0.4, ate: 1.5, dura: 0.8, alfa: 0.4, arrasto: 3 }); } this.bateu = true; this.vy = this.vy < -2 ? -this.vy * 0.22 : 0; }
    this.va += (0.32 - this.va) * Math.min(1, dt * 1.6); this.a += this.va * dt * (this.va > 1 || this.va < -1 ? 0.4 : 1);
    const c = this.carro; if (c) { c.grupo.position.y = this.y; c.grupo.rotation.y = this.a; this.E.luzEm(0, 0, this.lum); c.luz(this.lum.sol, this.lum.luz); }
    this.dec.comeca(); this.dec.poe(0, 0, 0, this.a, 1.5, 2.8, [0, 0, 0], 0.75 * Math.max(0, 1 - this.y / 4)); this.dec.fecha(this.t); this.fx.atualiza(dt);
    const em = 1 - camera.em, d = 7.9 + 2.6 * em, k = camera.cam; camera.p2.set(Math.sin(0.5) * d, 2.5 + 0.7 * em, Math.cos(0.5) * d); camera.a2.set(0, 1.0, 0); camera.move(dt, 4, 4); camera.aplica(dt);
    const w = innerWidth, h = innerHeight; k.setViewOffset(w, h, livre.x * w, livre.y * h, w, h); this.E.foca(0, 0, 14);
  }
  descarta(camera) { this.fim = true; camera.cam.clearViewOffset(); this.E.cena.remove(this.grupo); this.tira(); for (const o of [this.dec, this.fx]) { o.obj.geometry.dispose(); o.obj.material.dispose(); } }
}
