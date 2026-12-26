// Pedaços de shader e ferramentas que todo o mundo aberto usa: luz pronta (sol, céu, lampiões), ar com a distância e o farol do carro.
import * as THREE from '../lib/three.module.min.js';

export const FIM = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

/** Luz e ar. Os mapas de luz guardam a raiz: R sol, G céu, B lampiões. */
export const AR = `
uniform vec3 uSolC, uCeuC, uLampC, uNevA, uNevB, uSolD, uFarD, uFarC; uniform float uNev; uniform vec4 uFarP;
vec3 comAr(vec3 c, vec3 p) { vec3 d = p - cameraPosition; float L = length(d); d /= max(L, 0.01); vec3 k = 1.0 - exp(-max(L - 15.0, 0.0) * uNev * vec3(0.72, 1.0, 1.45)); float s = max(dot(d, uSolD), 0.0); s *= s * s; return mix(c, mix(uNevA, uNevB, s), k); }
vec3 luzDe(vec3 m, float sombra) { m *= m; return m.r * sombra * uSolC + m.g * uCeuC + m.b * uLampC; }
vec3 farol(vec3 p, vec3 n) { vec3 d = p - uFarP.xyz; float L = length(d) + 0.01; d /= L; float c = dot(d, uFarD), f = smoothstep(0.80, 0.975, c) * smoothstep(0.35, 0.02, d.y); return uFarC * uFarP.w * f * (0.25 + 0.75 * clamp(-dot(d, n) * 4.0, 0.0, 1.0)) / (1.0 + L * L * 0.0035); }`;

/** Relevo das fotos: quanto o sol pega em cada pedrinha, comparando a altura do ponto com a de um ponto um pouco mais perto do sol. Só nos níveis caprichados. */
export const RELEVO = `
uniform float uRelevo;
vec2 rumoDoSol(vec3 p, vec3 n, vec2 uv) { vec3 px = dFdx(p), py = dFdy(p), l = uSolD - n * dot(uSolD, n), a = cross(py, n), b = cross(n, px); float d = dot(px, a); return (dFdx(uv) * dot(l, a) + dFdy(uv) * dot(l, b)) / (abs(d) < 1e-10 ? 1e-10 : d); }
float pegaSol(float alem, float aqui, float forca, float nl) { return clamp(1.0 - (alem - aqui) * forca / max(nl, 0.28), 0.12, 2.1); }
vec3 luzRel(vec3 m, float sol, float vao) { m *= m; return m.r * sol * uSolC + (m.g * uCeuC + m.b * uLampC) * vao; }`;

/** Folhas e grades: o alfa vira cobertura do ponto, sem mexer no alfa da tela (senão o fundo da página vaza nas bordas). */
export const RECORTE = { alphaToCoverage: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

const carregador = new THREE.TextureLoader();
/** Textura. reduz: divide o lado por 2 (aparelhos com pouca memória). */
export function textura(url, { repete = false, dados = false, aniso = 4, mips = true, reduz = false } = {}) {
  return new Promise((ok, erro) => carregador.load(url, t => {
    if (reduz) { const i = t.image, c = document.createElement('canvas'); c.width = i.width >> 1; c.height = i.height >> 1; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.globalCompositeOperation = 'copy'; g.drawImage(i, 0, 0, c.width, c.height); t.image = c; }
    t.colorSpace = dados ? THREE.NoColorSpace : THREE.SRGBColorSpace; if (repete) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.flipY = false; if (!mips) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } t.needsUpdate = true; ok(t);
  }, undefined, () => erro(new Error(url))));
}

export const imagem = url => new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => erro(new Error(url)); i.src = url; });
/** Pontos de uma imagem, já no tamanho pedido. */
export function pontos(img, w, h, sx = 0, sy = 0, sw = img.width, sh = img.height) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, sx, sy, sw, sh, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; }

/** Os seis planos do que a câmera enxerga, para descartar o que está fora. */
export class Visao {
  constructor() { this.f = new THREE.Frustum(); this.m = new THREE.Matrix4(); this.p = new Float64Array(24); this.x = this.y = this.z = 0; }
  olha(cam) { this.f.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); this.f.planes.forEach((q, i) => { this.p[i * 4] = q.normal.x; this.p[i * 4 + 1] = q.normal.y; this.p[i * 4 + 2] = q.normal.z; this.p[i * 4 + 3] = q.constant; }); const e = cam.matrixWorld.elements; this.x = e[12]; this.y = e[13]; this.z = e[14]; }
  esfera(x, y, z, r) { const p = this.p; for (let i = 0; i < 24; i += 4) if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] < -r) return false; return true; }
  caixa(x0, y0, z0, x1, y1, z1) { const p = this.p; for (let i = 0; i < 24; i += 4) { const a = p[i], b = p[i + 1], c = p[i + 2]; if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + p[i + 3] < 0) return false; } return true; }
  dist(x, y, z) { const a = x - this.x, b = y - this.y, c = z - this.z; return Math.sqrt(a * a + b * b + c * c); }
}

/** Malha grande desenhada em pedaços: numa chamada só vão todos os trechos da lista de índices que interessam agora. */
export class Pedacos extends THREE.Mesh {
  constructor(geo, mat, maximo) { super(geo, mat); this.isBatchedMesh = true; this.frustumCulled = false; this.matrixAutoUpdate = false; this._multiDrawStarts = new Int32Array(maximo); this._multiDrawCounts = new Int32Array(maximo); this._multiDrawCount = 0; this._multiDrawInstances = null; this._matricesTexture = this._indirectTexture = null; this._colorsTexture = null; this.bytes = geo.index.array.BYTES_PER_ELEMENT; this.fim = -1; }
  zera() { this._multiDrawCount = 0; this.fim = -1; }
  /** Acrescenta n índices a partir de ini; emenda no trecho anterior quando dá. */
  poe(ini, n) { const k = this._multiDrawCount; if (ini === this.fim && k) this._multiDrawCounts[k - 1] += n; else { this._multiDrawStarts[k] = ini * this.bytes; this._multiDrawCounts[k] = n; this._multiDrawCount++; } this.fim = ini + n; }
  pronto() { this.visible = this._multiDrawCount > 0; }
  // o three.js pergunta estas coisas às malhas em lote; aqui a geometria é uma só
  onBeforeRender() {} onBeforeShadow() {}
}
