// Câmera via getUserMedia. Os quadros do <video> já chegam "em pé" (o navegador aplica a rotação do sensor).

export class CameraError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

function describe(e) {
  switch (e && e.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return new CameraError('denied', 'A permissão da câmera foi negada. Libere o acesso à câmera nas configurações do aparelho e tente de novo.');
    case 'NotFoundError':
    case 'OverconstrainedError':
      return new CameraError('notfound', 'Nenhuma câmera traseira foi encontrada neste aparelho.');
    case 'NotReadableError':
    case 'AbortError':
      return new CameraError('busy', 'A câmera está sendo usada por outro aplicativo. Feche-o e tente de novo.');
    default:
      return new CameraError('error', 'Não foi possível abrir a câmera: ' + ((e && e.message) || e));
  }
}

export class CameraSource {
  constructor(video) {
    this.video = video;
    this.stream = null;
    this._newFrame = false;
    this._lastTime = -1;
    this._rvfc = typeof video.requestVideoFrameCallback === 'function';
    this._rvfcActive = false;
  }

  static supported() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia); }

  get ready() { return !!this.stream && this.video.readyState >= 2 && this.video.videoWidth > 0; }
  get width() { return this.video.videoWidth; }
  get height() { return this.video.videoHeight; }

  async start() {
    if (!CameraSource.supported()) {
      throw new CameraError('unsupported', 'Este navegador não permite acessar a câmera (é preciso HTTPS ou o app instalado).');
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 }, frameRate: { ideal: 30 } },
      });
    } catch (e) {
      if (e && e.name === 'OverconstrainedError') {
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true }); }
        catch (e2) { throw describe(e2); }
      } else throw describe(e);
    }
    this.stream = stream;
    const v = this.video;
    v.muted = true; v.playsInline = true; v.autoplay = true;
    v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
    v.srcObject = stream;
    try { await v.play(); } catch (e) { throw describe(e); }
    await new Promise((resolve, reject) => {
      if (v.readyState >= 2 && v.videoWidth > 0) return resolve();
      const t = setTimeout(() => reject(new CameraError('timeout', 'A câmera não enviou imagem.')), 10_000);
      const ok = () => { if (v.videoWidth > 0) { clearTimeout(t); v.removeEventListener('loadeddata', ok); resolve(); } };
      v.addEventListener('loadeddata', ok);
    });
    stream.getVideoTracks().forEach((t) => t.addEventListener('ended', () => { this.stream = null; }));
    this._startFrameCallbacks();
  }

  _startFrameCallbacks() {
    if (!this._rvfc || this._rvfcActive) return;
    this._rvfcActive = true;
    const cb = () => { this._newFrame = true; if (this._rvfcActive) this.video.requestVideoFrameCallback(cb); };
    this.video.requestVideoFrameCallback(cb);
  }

  /** true se chegou um quadro novo desde a última chamada. */
  consumeNewFrame() {
    if (!this.ready || this.video.paused) return false;
    if (this._rvfc) { const n = this._newFrame; this._newFrame = false; return n; }
    const t = this.video.currentTime;
    if (t !== this._lastTime) { this._lastTime = t; return true; }
    return false;
  }

  pause() { try { this.video.pause(); } catch (_) { /* ok */ } }
  async resume() { try { await this.video.play(); } catch (_) { /* ok */ } }

  stop() {
    this._rvfcActive = false;
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }
}

/** Miniatura 512x512 (achatada) do quadro, na orientação em pé: entrada do modelo e do estimador de luz. */
export class ThumbMaker {
  constructor(size = 512) {
    this.size = size;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = size;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
  }

  /** @returns {Uint8ClampedArray} RGBA size*size*4 (cópia nova a cada chamada) */
  capture(source) {
    this.ctx.drawImage(source, 0, 0, this.size, this.size);
    return this.ctx.getImageData(0, 0, this.size, this.size).data;
  }

  /** Um pedaço do quadro esticado para size x size, espelhado ou não (leituras da foto em alta definição, still.js). */
  captureView(source, w, h, view) {
    const S = this.size, c = this.ctx;
    c.save();
    if (view.flip) { c.translate(S, 0); c.scale(-1, 1); }
    c.drawImage(source, view.x * w, view.y * h, view.w * w, view.h * h, 0, 0, S, S);
    c.restore();
    return c.getImageData(0, 0, S, S).data;
  }
}

/** Média LINEAR RGB de uma janela (raio em px do quadro) em torno de (nx,ny) 0..1: calibração com folha branca. */
export function sampleLinear(source, srcW, srcH, nx, ny, radius, srgbToLinearTable) {
  const r = radius;
  const c = document.createElement('canvas');
  c.width = c.height = 2 * r + 1;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const cx = Math.round(nx * srcW), cy = Math.round(ny * srcH);
  ctx.drawImage(source, cx - r, cy - r, 2 * r + 1, 2 * r + 1, 0, 0, 2 * r + 1, 2 * r + 1);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  let R = 0, G = 0, B = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) {
    R += srgbToLinearTable[d[i]]; G += srgbToLinearTable[d[i + 1]]; B += srgbToLinearTable[d[i + 2]]; n++;
  }
  return n ? [R / n, G / n, B / n] : null;
}
