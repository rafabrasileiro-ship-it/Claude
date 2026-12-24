// Pipeline WebGL2 de uma passada: câmera + máscara + textura -> shader colorimétrico.
// Três camadas de tinta (parede, teto, piso), cada uma com cor, acabamento e média de luz próprias. O shader de vértice é o do app nativo.
import VERT from '../../../shared/res/raw/passthrough_vert.glsl?raw';
import FRAG from './paint.frag.glsl?raw';
import { cropFor, CompareMode } from '../core/geometry.js';
import { autoExposure } from '../core/color.js';

// Passada pequena que reduz o quadro da câmera para tons de cinza (entrada do rastreador de movimento): 4x4 amostras bilineares
// por pixel de saída, luma BT.601 do sRGB. Fica no canal R; a leitura (readPixels) já sai de cima para baixo.
const GRAY_VERT = `#version 300 es
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;
const GRAY_FRAG = `#version 300 es
precision mediump float;
uniform sampler2D uTex;
uniform vec2 uStep;
in vec2 vUv;
out vec4 o;
void main() {
  float s = 0.0;
  for (int j = 0; j < 4; j++) {
    for (int i = 0; i < 4; i++) {
      vec3 c = texture(uTex, vUv + (vec2(float(i), float(j)) - 1.5) * uStep).rgb;
      s += dot(c, vec3(0.299, 0.587, 0.114));
    }
  }
  o = vec4(s * 0.0625, 0.0, 0.0, 1.0);
}`;

const UNIFORMS = [
  'uCameraTex', 'uWallMaskTex', 'uSharesTex', 'uPat0', 'uPat1', 'uPat2', 'uCropScale', 'uCropOffset', 'uFrameAspect', 'uMaskTexel',
  'uRefine', 'uMulti', 'uSingle', 'uTarget', 'uLRV', 'uMean', 'uExposure', 'uFinish', 'uStrength', 'uScale',
  'uAmbientLightTint', 'uWhiteCardCorrection', 'uLocalLight', 'uPatternM', 'uCompareMode', 'uSplitX',
];
export const LAYERS = ['wall', 'ceiling', 'floor'];          // índice da camada no shader
const LOCAL_LIGHT = 0.6;
const SCRATCH = 7;                                            // unidade de textura para framebuffers auxiliares
const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];

export class WallRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', {
      alpha: false, antialias: false, depth: false, stencil: false,
      powerPreference: 'high-performance', preserveDrawingBuffer: false,
    });
    if (!this.gl) throw new Error('WebGL2 indisponível neste aparelho/navegador.');

    // estado desenhado
    const blank = { rgb: [1, 1, 1], lrv: 0.9, finishType: 0, patternStrength: 0, patternScale: 1, calibration: null };
    this.layers = LAYERS.map(() => ({ params: blank, mean: [0.3, 0.3, 0.3], pattern: null }));
    this.activeLayer = 0;                 // a superfície que a pessoa está colorindo
    this.single = 0;                      // camada usada quando só uma superfície está marcada
    this.multi = false;
    this.patternM = IDENTITY;             // prende a textura à cena
    this.zoom = { s: 1, x: 0.5, y: 0.5 }; // zoom da revisão: escala e centro (0..1 do recorte)
    this.daylight = null;                 // {tint, exposureScale} da luz natural (a calibração tem prioridade)
    this.compareMode = CompareMode.CURTAIN;
    this.splitX = 0.5;
    this.refine = true;
    this.frozen = false;                  // congelado: não aceita quadros novos
    this.dirty = true;

    this.frameW = 0; this.frameH = 0; this.hasFrame = false;
    this.maskSize = 512;
    this._camW = 0; this._camH = 0;
    this._pendingMask = null;
    this._pendingPatterns = new Set();
    this._pendingShares = null; this._lastShares = null;
    this._lastMask = null;
    this._gray = null;                    // recursos da leitura em tons de cinza (criados no primeiro uso)
    this._init();
  }

  _init() {
    const gl = this.gl;
    this.program = this._program(VERT, FRAG);
    this.loc = {};
    for (const n of UNIFORMS) this.loc[n] = gl.getUniformLocation(this.program, n);

    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.camTex = this._texture(0, gl.LINEAR, gl.CLAMP_TO_EDGE);
    this.maskTex = this._texture(1, gl.LINEAR, gl.CLAMP_TO_EDGE);
    this.patTex = LAYERS.map((_, k) => this._texture(2 + k, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT));
    this.sharesTex = this._texture(5, gl.LINEAR, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([0]));
    gl.activeTexture(gl.TEXTURE5);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, 1, 1, 0, gl.RG, gl.UNSIGNED_BYTE, new Uint8Array([0, 0]));
    for (let k = 0; k < 3; k++) this._setPatternNow(k, this.layers[k].pattern);
    this._camW = 0; this._camH = 0;
    this._gray = null;
  }

  _program(vs, fs) {
    const gl = this.gl;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader: ' + gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Link: ' + gl.getProgramInfoLog(p));
    return p;
  }

  _texture(unit, minFilter, wrap) {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, minFilter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return t;
  }

  // ---------------- entradas ----------------

  /** Define o tamanho do canvas em pixels de dispositivo. */
  resize(width, height) {
    const w = Math.max(1, Math.round(width)), h = Math.max(1, Math.round(height));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w; this.canvas.height = h;
      this.dirty = true;
    }
  }

  /** Envia um quadro (video, canvas, ImageBitmap ou ImageData) já "em pé" para a GPU. */
  uploadFrame(source, w, h) {
    if (this.frozen) return;
    this._uploadFrameNow(source, w, h);
  }

  _uploadFrameNow(source, w, h) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.camTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    if (w !== this._camW || h !== this._camH) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      this._camW = w; this._camH = h;
    } else {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
    }
    this.frameW = w; this.frameH = h; this.hasFrame = true; this.dirty = true;
  }

  /** Máscara da parede (R8, size x size, já "em pé"). */
  setMask(bytes, size = 512) {
    this._pendingMask = { bytes, size };
    this._lastMask = { bytes, size };
    this.dirty = true;
  }

  /** Frações de teto (R) e piso (G) por ponto, no mesmo quadro da máscara; null = só uma superfície (camada `single`). */
  setShares(bytes, size) {
    this.multi = !!bytes;
    if (bytes) this._pendingShares = this._lastShares = { bytes, size };
    this.dirty = true;
  }

  /** Tinta de uma camada (0 parede, 1 teto, 2 piso). */
  setLayer(k, params) { this.layers[k].params = params; this.dirty = true; }

  /** Cor média (linear) da superfície original de uma camada. */
  setMean(k, rgb) { this.layers[k].mean = rgb; this.dirty = true; }

  /** Textura de relevo (ImageBitmap/canvas) de uma camada, ou null para liso. */
  setPattern(k, bitmap) {
    if (this.layers[k].pattern === bitmap) return;
    this.layers[k].pattern = bitmap;
    this._pendingPatterns.add(k);
    this.dirty = true;
  }

  /** Parâmetros da camada ativa; atribuir vale para as três (autoteste e testes de tela). */
  get params() { return this.layers[this.activeLayer].params; }
  set params(p) { for (const l of this.layers) l.params = p; this.dirty = true; }
  get wallMean() { const [r, g, b] = this.layers[this.activeLayer].mean; return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
  set wallMean(v) { for (const l of this.layers) l.mean = [v, v, v]; this.dirty = true; }

  invalidate() { this.dirty = true; }

  _setPatternNow(k, bitmap) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE2 + k);
    gl.bindTexture(gl.TEXTURE_2D, this.patTex[k]);
    if (!bitmap) {
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([127]));
    } else {
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
  }

  _flush() {
    const gl = this.gl;
    if (this._pendingMask) {
      const { bytes, size } = this._pendingMask;
      this._pendingMask = null;
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.maskTex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, size, size, 0, gl.RED, gl.UNSIGNED_BYTE, bytes);
      this.maskSize = size;
    }
    if (this._pendingShares) {
      const { bytes, size } = this._pendingShares;
      this._pendingShares = null;
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(gl.TEXTURE_2D, this.sharesTex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, size, size, 0, gl.RG, gl.UNSIGNED_BYTE, bytes);
    }
    for (const k of this._pendingPatterns) this._setPatternNow(k, this.layers[k].pattern);
    this._pendingPatterns.clear();
  }

  // ---------------- leitura para o rastreador ----------------

  /**
   * Reduz o quadro atual da câmera (textura já enviada) para w x h tons de cinza, de cima para baixo.
   * @param out Uint8Array opcional (w*h) reaproveitado entre chamadas
   * @returns {Uint8Array|null} null se ainda não há quadro
   */
  readGray(w, h, out) {
    if (!this.hasFrame) return null;
    const gl = this.gl;
    let g = this._gray;
    if (!g || g.w !== w || g.h !== h) {
      if (g) { gl.deleteFramebuffer(g.fbo); gl.deleteTexture(g.tex); }
      const tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + SCRATCH);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteFramebuffer(fbo); gl.deleteTexture(tex);
        throw new Error('Framebuffer do rastreador incompleto.');
      }
      if (!this._grayProg) {
        this._grayProg = this._program(GRAY_VERT, GRAY_FRAG);
        this._grayLoc = { tex: gl.getUniformLocation(this._grayProg, 'uTex'), step: gl.getUniformLocation(this._grayProg, 'uStep') };
      }
      g = this._gray = { w, h, tex, fbo, buf: new Uint8Array(w * h * 4) };
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, g.fbo);
    gl.viewport(0, 0, w, h);
    gl.useProgram(this._grayProg);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.camTex);
    gl.uniform1i(this._grayLoc.tex, 0);
    gl.uniform2f(this._grayLoc.step, 1 / (4 * w), 1 / (4 * h));
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, g.buf);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const buf = g.buf, n = w * h, dst = out && out.length === n ? out : new Uint8Array(n);
    for (let i = 0, j = 0; i < n; i++, j += 4) dst[i] = buf[j];
    return dst;
  }

  // ---------------- desenho ----------------

  /** Recorte central do quadro na tela atual. */
  viewCrop() {
    const frameAspect = this.frameH ? this.frameW / this.frameH : 1;
    const [sx, sy, ox, oy] = cropFor(this.canvas.width / this.canvas.height, frameAspect), z = this.zoom;
    if (z.s === 1) return [sx, sy, ox, oy];
    const h = 0.5 / z.s;
    return [sx / z.s, sy / z.s, ox + (z.x - h) * sx, oy + (z.y - h) * sy];
  }

  /** Desenha na tela se algo mudou. Retorna true se desenhou. */
  render(force = false) {
    if (!force && !this.dirty) return false;
    this._flush();
    this.dirty = false;
    const gl = this.gl;
    if (!this.hasFrame) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return true;
    }
    this._draw(null, this.canvas.width, this.canvas.height, this.compareMode, this.viewCrop());
    return true;
  }

  /** Desenha no framebuffer [fbo] (null = tela). Tela e captura usam esta mesma função. */
  _draw(fbo, w, h, mode, crop) {
    const gl = this.gl, L = this.loc, ly = this.layers;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, w, h);
    gl.useProgram(this.program);
    [this.camTex, this.maskTex, ...this.patTex, this.sharesTex].forEach((t, u) => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); });
    gl.uniform1i(L.uCameraTex, 0); gl.uniform1i(L.uWallMaskTex, 1); gl.uniform1i(L.uSharesTex, 5);
    gl.uniform1i(L.uPat0, 2); gl.uniform1i(L.uPat1, 3); gl.uniform1i(L.uPat2, 4);
    gl.uniform2f(L.uCropScale, crop[0], crop[1]);
    gl.uniform2f(L.uCropOffset, crop[2], crop[3]);
    gl.uniform1f(L.uFrameAspect, this.frameW / this.frameH);
    gl.uniform2f(L.uMaskTexel, 1 / this.maskSize, 1 / this.maskSize);
    gl.uniform1i(L.uRefine, this.refine ? 1 : 0);
    gl.uniform1i(L.uMulti, this.multi ? 1 : 0);
    gl.uniform1i(L.uSingle, this.single);
    const cal = ly[0].params.calibration, dl = this.daylight;        // a calibração vale para o cômodo todo
    const tint = cal ? cal.ambientTint : dl ? dl.tint : [1, 1, 1];
    const corr = cal ? cal.whiteCorrection : [1, 1, 1];
    const luma = (m) => 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2];
    gl.uniform3fv(L.uTarget, ly.flatMap((l) => l.params.rgb));
    gl.uniform1fv(L.uLRV, ly.map((l) => l.params.lrv));
    gl.uniform3fv(L.uMean, ly.flatMap((l) => l.mean));
    gl.uniform1fv(L.uExposure, ly.map((l) => (cal ? cal.exposure : Math.min(1.3, Math.max(0.6, autoExposure(luma(l.mean)) * (dl ? dl.exposureScale : 1))))));
    gl.uniform1iv(L.uFinish, ly.map((l) => l.params.finishType));
    gl.uniform1fv(L.uStrength, ly.map((l) => l.params.patternStrength));
    gl.uniform1fv(L.uScale, ly.map((l) => l.params.patternScale));
    gl.uniform3f(L.uAmbientLightTint, tint[0], tint[1], tint[2]);
    gl.uniform3f(L.uWhiteCardCorrection, corr[0], corr[1], corr[2]);
    gl.uniform1f(L.uLocalLight, LOCAL_LIGHT);
    gl.uniformMatrix3fv(L.uPatternM, true, this.patternM);           // transpose: a matriz vem linha a linha
    gl.uniform1i(L.uCompareMode, mode);
    gl.uniform1f(L.uSplitX, this.splitX);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // ---------------- captura dupla sincronizada ----------------

  /**
   * Congela o quadro atual e devolve (original, pintada) renderizadas da MESMA textura e MESMA máscara,
   * no mesmo instante: zero drift entre as duas imagens.
   * @returns {{original: ImageData, painted: ImageData}|null}
   */
  captureDual() {
    this._flush();
    if (!this.hasFrame) return null;
    this.frozen = true;
    const original = this._renderToImageData(CompareMode.ORIGINAL);
    const painted = this._renderToImageData(CompareMode.PAINTED);
    this.dirty = true;
    return { original, painted };
  }

  /** Nova versão pintada do quadro congelado (troca de cor na revisão). */
  capturePainted() {
    this._flush();
    if (!this.hasFrame) return null;
    return this._renderToImageData(CompareMode.PAINTED);
  }

  /** Desenha o quadro congelado com outras tintas (comparação de cores), sem mexer nas atuais. @param layers [{params, pattern}] x3 */
  captureWith(layers, maxEdge) {
    const saved = this.layers.map((l) => [l.params, l.pattern]);
    try {
      layers.forEach((l, k) => { this.setLayer(k, l.params); this.setPattern(k, l.pattern); });
      this._flush();
      return this._renderToImageData(CompareMode.PAINTED, Math.min(1, maxEdge / Math.max(this.frameW, this.frameH)));
    } finally {
      saved.forEach(([p, b], k) => { this.setLayer(k, p); this.setPattern(k, b); });
    }
  }

  _renderToImageData(mode, scale = 1) {
    const gl = this.gl;
    const w = Math.round(this.frameW * scale), h = Math.round(this.frameH * scale);
    gl.activeTexture(gl.TEXTURE0 + SCRATCH);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fbo); gl.deleteTexture(tex);
      throw new Error('Framebuffer de captura incompleto.');
    }
    this._draw(fbo, w, h, mode, [1, 1, 0, 0]);
    const buf = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo); gl.deleteTexture(tex);
    // readPixels devolve de baixo para cima: inverte as linhas.
    const out = new Uint8ClampedArray(w * h * 4);
    const row = w * 4;
    for (let y = 0; y < h; y++) out.set(buf.subarray((h - 1 - y) * row, (h - y) * row), y * row);
    return new ImageData(out, w, h);
  }

  // ---------------- perda/restauração do contexto ----------------

  /** Recria recursos da GPU após webglcontextrestored (reenvia máscara, textura e o quadro congelado). */
  restore(frozenFrame) {
    this._grayProg = null;
    this._init();
    this._pendingMask = this._lastMask;
    this._pendingShares = this._lastShares;
    if (frozenFrame) this._uploadFrameNow(frozenFrame, frozenFrame.width, frozenFrame.height);
    else { this.hasFrame = false; }
    this.dirty = true;
  }
}
