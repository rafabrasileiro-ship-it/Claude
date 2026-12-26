// O espelho vivo: o lugar em volta do carro (chão, estrada, casas, árvores, mar e céu) fotografado num cubo pequeno, uma face de cada vez.
// Verniz, cromados e vidros dos carros espelham essa foto. Enquanto uma está sendo tirada, os carros usam a anterior.
import * as THREE from '../lib/three.module.min.js';
import { Pedacos, Visao } from './comum.js';

const LADO = 128, V3 = () => new THREE.Vector3();
const novo = () => new THREE.WebGLCubeRenderTarget(LADO, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
/** O mesmo material com alguns uniformes trocados. É outro objeto de propósito: cada um fica com o seu programa e nada é remontado entre a foto e a tela. */
const gemeo = (m, troca) => new THREE.ShaderMaterial({ uniforms: { ...m.uniforms, ...troca }, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, defines: { ...m.defines }, side: m.side, transparent: m.transparent, depthWrite: m.depthWrite, depthFunc: m.depthFunc, polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits });
const quieto = m => { m.frustumCulled = false; m.matrixAutoUpdate = false; return m; };

export class Espelho {
  /** u.uAmbV e u.uAmbP (foto e lugar dela) são os uniformes que os carros usam. */
  constructor({ terreno, pistas, cidades, verde, mar, abobada, chao, u }, r) {
    this.r = r; this.u = u; this.chao = chao; this.visao = new Visao(); this.usa = novo(); this.faz = novo(); this.cc = new THREE.CubeCamera(0.25, 4000, this.faz); this.cc.coordinateSystem = r.coordinateSystem; this.cc.updateCoordinateSystem(); this.face = 0; this.pausa = 0; this.ritmo = 1; this.velha = true; this.lugar = V3(); this.alvo = V3();
    const cena = this.cena = new THREE.Scene(), liso = { uRelevo: { value: 0 } }, mats = this.mats = []; cena.matrixWorldAutoUpdate = false; const m = (mat, troca = liso) => { const g = gemeo(mat, troca); mats.push(g); return g; };
    // as mesmas malhas do mundo com listas próprias do que desenhar: só o que está perto
    const T = this.terreno = Object.create(terreno), g = T.geo = new THREE.InstancedBufferGeometry(); T.max = 500; T.alcance = 55; T.nos = new Float32Array(T.max * 4); T.at = new THREE.InstancedBufferAttribute(T.nos, 4); T.at.setUsage(THREE.DynamicDrawUsage); T.uCam = { value: new THREE.Vector4() }; g.setAttribute('position', terreno.geo.attributes.position); g.setAttribute('no', T.at); g.setIndex(terreno.geo.index); g.instanceCount = 0;
    const mt = quieto(new THREE.Mesh(g, m(terreno.mat, { ...liso, uCamT: T.uCam }))); mt.renderOrder = 0.5; cena.add(mt);
    const P = this.pistas = Object.create(pistas); P.longe = 190; P.malha = new Pedacos(pistas.geo, m(pistas.mat, { ...liso, uLonge: { value: 190 } }), pistas.partes.length); cena.add(P.malha);
    const C = this.cidades = Object.create(cidades), mc = {}; C.perto = [420, 150, 0]; C.itens = []; for (const q of cidades.itens) { const tipo = q.m.name.slice(q.nome.length + 1); if (tipo === 'grade') continue; const o = new Pedacos(q.m.geometry, mc[tipo] ||= m(cidades.mats[tipo]), q.partes.length); o.matrix.copy(q.m.matrix); o.matrixWorld.copy(q.m.matrixWorld); o.renderOrder = q.m.renderOrder; C.itens.push({ ...q, m: o }); cena.add(o); }
    this.partes = verde.partes; const A = this.arvores = new Pedacos(verde.retratos.geometry, m(verde.retratos.material, { uPerto: { value: 0 }, uLimpa: { value: V3() }, uCamT: T.uCam }), verde.partes.length); A.renderOrder = 0.6; cena.add(A);
    const a = quieto(new THREE.Mesh(mar.children[0].geometry, m(mar.children[0].material))); a.renderOrder = 1; const c = quieto(new THREE.Mesh(abobada.geometry, m(abobada.material, { uDisco: { value: 0 } }))); c.renderOrder = 2; cena.add(a, c);
    u.uAmbV.value = this.usa.texture;
  }
  /** Fotografa a face i do cubo `onde` a partir de onde a câmera está. */
  foto(onde, i) {
    const { r, visao: v } = this, c = this.cc.children[i]; v.olha(c); this.terreno.escolhe(v, 1.5); this.pistas.escolhe(v); this.cidades.escolhe(v);
    const A = this.arvores; A.zera(); for (const p of this.partes) { const dx = Math.max(p.x0 - v.x, v.x - p.x1, 0), dz = Math.max(p.z0 - v.z, v.z - p.z1, 0); if (dx * dx + dz * dz < 90000 && v.caixa(p.x0, p.y0, p.z0, p.x1, p.y1, p.z1)) A.poe(p.ini, p.n); } A.pronto();
    onde.texture.generateMipmaps = i === 5; const antes = r.getRenderTarget(); r.setRenderTarget(onde, i); r.render(this.cena, c); r.setRenderTarget(antes); onde.texture.generateMipmaps = true;
  }
  poe(x, y, z) { this.cc.position.set(x, y, z); this.cc.updateMatrixWorld(); }
  /** O cubo inteiro de uma vez, em `onde` (para a luz geral dos carros, uma por hora do dia). */
  inteiro(onde, x, y, z) { this.poe(x, y, z); for (let i = 0; i < 6; i++) this.foto(onde, i); this.face = 0; }
  troca() { const q = this.usa; this.usa = this.faz; this.faz = q; this.u.uAmbV.value = this.usa.texture; this.u.uAmbP.value.copy(this.cc.position); this.velha = false; }
  /** A hora mudou ou o carro foi parar em outro lugar: a próxima foto sai inteira. */
  outra() { this.velha = true; }
  /** Um passo por quadro, com o carro em (x, y, z). */
  passo(x, y, z) {
    this.alvo.set(x, y + 1.15, z); const longe = this.alvo.distanceTo(this.u.uAmbP.value); if (this.velha || longe > 45) { this.inteiro(this.faz, x, this.alvo.y, z); this.troca(); return; }
    if (this.face === 0) { if (longe < 0.35) return; this.poe(x, this.alvo.y, z); } if (++this.pausa < this.ritmo) return; this.pausa = 0; this.foto(this.faz, this.face++); if (this.face === 6) { this.face = 0; this.troca(); }
  }
  descarta() { this.usa.dispose(); this.faz.dispose(); this.terreno.geo.dispose(); for (const m of this.mats) m.dispose(); }
}
