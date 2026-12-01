// Luz natural: pose da câmera (sensores), ângulo de incidência do sol na parede e cor/intensidade estimadas.
import { srgbToLinear, lumaLinear } from '../core/color.js';

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const mod = (a, n) => ((a % n) + n) % n;

/**
 * Para onde a câmera traseira aponta, a partir de DeviceOrientation (W3C: alpha/beta/gamma em graus,
 * Z-X'-Y''). O vetor da câmera (eixo -Z do aparelho) no referencial Leste-Norte-Cima é
 *   f = ( -cosα·sinγ - sinα·sinβ·cosγ ,  -sinα·sinγ + cosα·sinβ·cosγ ,  -cosβ·cosγ ).
 * @param o {alpha,beta,gamma,absolute?:boolean,compassHeading?:number}
 *   absolute=true: alpha é relativo ao norte magnético (Android Chrome). Senão usa compassHeading (iOS webkitCompassHeading).
 * @param declinationDeg declinação magnética (norte magnético -> verdadeiro)
 * @returns {{headingTrueDeg:number, pitchDeg:number, wallFacingDeg:number, lookingAtWall:boolean}|null}
 */
export function cameraPose(o, declinationDeg = 0) {
  if (o == null || o.beta == null || o.gamma == null) return null;
  const a = rad(o.alpha ?? 0), b = rad(o.beta), g = rad(o.gamma);
  const fx = -Math.cos(a) * Math.sin(g) - Math.sin(a) * Math.sin(b) * Math.cos(g);
  const fy = -Math.sin(a) * Math.sin(g) + Math.cos(a) * Math.sin(b) * Math.cos(g);
  const fz = -Math.cos(b) * Math.cos(g);
  const pitchDeg = deg(Math.asin(Math.min(1, Math.max(-1, fz))));
  let headingMag;
  if (o.absolute && o.alpha != null) headingMag = deg(Math.atan2(fx, fy));
  else if (typeof o.compassHeading === 'number' && o.compassHeading >= 0) headingMag = o.compassHeading;
  else return null;
  const headingTrueDeg = mod(headingMag + declinationDeg, 360);
  return {
    headingTrueDeg,
    pitchDeg,
    // sentido horário a partir do norte para onde a PAREDE está voltada (a normal aponta para o usuário)
    wallFacingDeg: mod(headingTrueDeg + 180, 360),
    // só faz sentido tratar o que está à frente como parede vertical se a câmera estiver quase na horizontal
    lookingAtWall: Math.abs(pitchDeg) < 40,
  };
}

/** Cosseno do ângulo entre a normal da parede (vertical, voltada para wallFacingDeg) e o sol. */
export function cosIncidence(sun, wallFacingDeg) {
  const az = rad(sun.azimuthDeg), el = rad(sun.elevationDeg), nz = rad(wallFacingDeg);
  return Math.sin(az) * Math.cos(el) * Math.sin(nz) + Math.cos(az) * Math.cos(el) * Math.cos(nz);
}

/** Temperatura de cor típica da luz natural (K) pela elevação do sol: ~2000 K no horizonte -> 6500 K alto. */
export function cct(elevationDeg) {
  return elevationDeg <= 0 ? null : Math.round(2000 + 4500 * (1 - Math.exp(-elevationDeg / 12)));
}

/** Aproximação de Tanner Helland (RGB sRGB 0..1) entre 1500 e 8000 K. */
export function cctToRgb(kelvin) {
  const t = Math.min(8000, Math.max(1500, kelvin)) / 100;
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const c = (v) => Math.min(1, Math.max(0, v / 255));
  return [c(r), c(g), c(b)];
}

/**
 * Efeito estimado da luz natural na cor simulada. Heurística, não medição: a luz que chega à parede
 * dentro de casa depende de janelas, nuvens e obstruções.
 * @param strength 0..1: quanto da diferença de cor da luz aplicar (a câmera já neutraliza parte dela).
 * @returns {{tint:number[], exposureScale:number, cctKelvin:number|null, incidenceDeg:number|null}}
 */
export function daylight(sun, pose, strength = 0.5) {
  const k = cct(sun.elevationDeg);
  if (k === null) return { tint: [1, 1, 1], exposureScale: 0.75, cctKelvin: null, incidenceDeg: null };   // noite
  const ref = cctToRgb(6500), c = cctToRgb(k);
  const lin = [0, 1, 2].map((i) => srgbToLinear(c[i]) / srgbToLinear(ref[i]));
  const y = lumaLinear(lin[0], lin[1], lin[2]);
  const tint = lin.map((v) => 1 + (v / y - 1) * strength);
  let cosI = null;
  if (pose && pose.lookingAtWall) {
    const ci = cosIncidence(sun, pose.wallFacingDeg);
    cosI = ci > 0 ? ci : null;
  }
  const direct = (cosI ?? 0) * Math.min(1, sun.elevationDeg / 15);
  return {
    tint,
    exposureScale: 0.9 + 0.3 * direct,
    cctKelvin: k,
    incidenceDeg: cosI === null ? null : deg(Math.acos(Math.min(1, Math.max(-1, cosI)))),
  };
}

export function compass(d) {
  return ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'][Math.floor((mod(d, 360) + 22.5) / 45) % 8];
}
