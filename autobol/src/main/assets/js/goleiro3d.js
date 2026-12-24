// Goleiros: bonecos de partes soltas (tronco, braços, pernas) mexidos por conta, sem esqueleto.
import * as THREE from './lib/three.module.min.js';
import { malhaDe } from './modelo.js';
import { materialCarro } from './carro3d.js';

const mix = (a, b, t) => a + (b - a) * t;
const suave = t => t * t * (3 - 2 * t);

export function criaGoleiro(modelos, nome, cor, opcoes) {
  const { pecas, extras } = modelos, info = extras[nome], mat = materialCarro(cor, opcoes);
  const grupo = new THREE.Group(), corpo = new THREE.Group();
  grupo.add(corpo);
  const peca = (n, pai) => { const m = malhaDe(pecas[nome + '_' + n], mat); m.castShadow = true; pai.add(m); return m; };
  peca('tronco', corpo);
  const junta = (n, x, y, espelha) => { const g = new THREE.Group(); g.position.set(x, y, 0); if (espelha) { const v = new THREE.Group(); v.scale.x = -1; g.add(v); peca(n, v); } else peca(n, g); corpo.add(g); return g; };
  const [ox, oy] = info.ombro, [qx, qy] = info.quadril;
  return {
    nome, grupo, corpo, mat, bD: junta('braco_d', -ox, oy), bE: junta('braco_e', ox, oy), pD: junta('perna', -qx, qy), pE: junta('perna', qx, qy),
    m: 0, queda: 0, passo: 0, festa: 0, triste: 0, qy,
  };
}

/**
 * e: { x, z, vx, mergulho, lado, tonto } já interpolado; frente = 1 se olha para +z, -1 se olha para -z.
 * humor: 1 comemora, -1 lamenta, 0 joga.
 */
export function animaGoleiro(g, e, t, dt, frente, humor = 0) {
  const lado = e.lado * frente, caiu = e.tonto > 0 ? 1 : 0;
  g.queda += (caiu - g.queda) * Math.min(1, dt * 9);
  g.festa += ((humor > 0 ? 1 : 0) - g.festa) * Math.min(1, dt * 6); g.triste += ((humor < 0 ? 1 : 0) - g.triste) * Math.min(1, dt * 3);
  g.passo += Math.abs(e.vx) * dt * 1.5;
  const m = suave(Math.min(1, e.mergulho)) * (1 - g.queda), v = Math.min(1, Math.abs(e.vx) / 6) * (1 - m), s = Math.sin(g.passo), q = Math.sin(t * 2.3);
  const pulo = Math.abs(Math.sin(t * 7)) * g.festa, livre = 1 - m, joelho = (0.30 - 0.22 * g.festa - 0.2 * g.triste) * livre * (1 - g.queda);
  g.grupo.position.set(e.x - e.lado * m * 0.6, pulo * 0.9 + m * 0.35 + g.queda * 0.35, e.z);
  g.grupo.rotation.y = frente > 0 ? 0 : Math.PI;
  g.corpo.rotation.set(-1.35 * g.queda + 0.10 * livre + 0.2 * g.triste, 0, -lado * m * 1.28 + s * 0.06 * v);
  g.corpo.position.set(0, -joelho * 0.55 + Math.abs(s) * 0.10 * v, 0);
  // braços: abertos na espera, esticados por cima da cabeça no mergulho
  const aberto = 0.75 + 0.10 * q, alto = 2.98, tonto = g.queda * 1.9;
  const a = i => { const cima = m * (lado === i ? alto : alto - 0.22) + g.festa * (2.5 + 0.25 * Math.sin(t * 14 + i)) * livre; return Math.max(aberto * livre * (1 - g.festa) * (1 - 0.75 * g.triste), 0) + cima + tonto * (1 - m); };
  g.bE.rotation.set(mix(-0.55, 0, Math.max(m, g.festa)) * (1 - g.queda), 0, a(1)); g.bD.rotation.set(mix(-0.55, 0, Math.max(m, g.festa)) * (1 - g.queda), 0, -a(-1));
  // pernas: passada lateral, joelho dobrado, uma recolhida no mergulho
  g.pE.rotation.set(-joelho * 0.9, 0, 0.16 * livre + 0.30 * s * v + m * (lado > 0 ? 0.10 : 0.55)); g.pD.rotation.set(-joelho * 0.9, 0, -0.16 * livre + 0.30 * s * v - m * (lado < 0 ? 0.10 : 0.55));
}
