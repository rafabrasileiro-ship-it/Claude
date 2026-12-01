// Orientação do aparelho pelos sensores do navegador: DeviceOrientation (fusão giroscópio + acelerômetro + bússola)
// e DeviceMotion (giroscópio cru, para medir o quanto o celular se move).
import { cameraPose } from '../astro/naturalLight.js';

export class OrientationSensor {
  constructor() {
    this.listening = false;
    this._last = null;          // {alpha,beta,gamma,absolute,compassHeading}
    this._gotAbsolute = false;
    this.compassAccuracyDeg = null;   // iOS: webkitCompassAccuracy (negativo = inválido)
    this.motionRadPerSec = 0;
    this._onAbs = (e) => {
      if (e.alpha == null) return;
      this._gotAbsolute = true;
      this._last = { alpha: e.alpha, beta: e.beta, gamma: e.gamma, absolute: true };
    };
    this._onRel = (e) => {
      if (this._gotAbsolute) return;
      const ch = typeof e.webkitCompassHeading === 'number' ? e.webkitCompassHeading : undefined;
      this.compassAccuracyDeg = typeof e.webkitCompassAccuracy === 'number' ? e.webkitCompassAccuracy : null;
      this._last = { alpha: e.alpha, beta: e.beta, gamma: e.gamma, absolute: !!e.absolute, compassHeading: ch };
    };
    this._onMotion = (e) => {
      const r = e.rotationRate;
      if (!r) return;
      const d2r = Math.PI / 180;                                   // rotationRate vem em graus/s
      const w = Math.hypot(r.alpha || 0, r.beta || 0, r.gamma || 0) * d2r;
      this.motionRadPerSec = 0.7 * this.motionRadPerSec + 0.3 * w;
    };
  }

  /** iOS 13+ exige permissão explícita, pedida num gesto do usuário. Retorna 'granted' | 'denied' | 'unsupported'. */
  async requestPermission() {
    if (typeof window.DeviceOrientationEvent === 'undefined') return 'unsupported';
    try {
      let state = 'granted';
      if (typeof DeviceOrientationEvent.requestPermission === 'function') state = await DeviceOrientationEvent.requestPermission();
      if (state === 'granted' && typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
        state = await DeviceMotionEvent.requestPermission();
      }
      return state === 'granted' ? 'granted' : 'denied';
    } catch (_) {
      return 'denied';
    }
  }

  start() {
    if (this.listening) return;
    this.listening = true;
    window.addEventListener('deviceorientationabsolute', this._onAbs, true);
    window.addEventListener('deviceorientation', this._onRel, true);
    window.addEventListener('devicemotion', this._onMotion, true);
  }

  stop() {
    if (!this.listening) return;
    this.listening = false;
    window.removeEventListener('deviceorientationabsolute', this._onAbs, true);
    window.removeEventListener('deviceorientation', this._onRel, true);
    window.removeEventListener('devicemotion', this._onMotion, true);
  }

  get hasReading() { return this._last !== null; }

  /** Bússola com precisão ruim (só o iOS informa a precisão). */
  get compassWeak() {
    const a = this.compassAccuracyDeg;
    return a !== null && (a < 0 || a > 25);
  }

  /** Para onde a câmera aponta, em norte VERDADEIRO. Null sem leitura ou sem rumo. */
  pose(declinationDeg) {
    return cameraPose(this._last, declinationDeg);
  }
}
