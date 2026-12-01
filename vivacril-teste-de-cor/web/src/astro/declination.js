// Declinação magnética (World Magnetic Model 2025, NOAA/NCEI): diferença entre o norte magnético
// (o que a bússola do celular mede) e o norte verdadeiro (o que o sol usa). No Brasil: ~ -22°.
import { WMM_EPOCH, WMM_COEFFS } from './wmm2025.js';

const NMAX = 12;
const A = 6378.137;               // WGS84 semi-eixo maior (km)
const F = 1 / 298.257223563;
const E2 = F * (2 - F);
const RE = 6371.2;                // raio de referência geomagnético (km)
const rad = (d) => (d * Math.PI) / 180;

// tabelas indexadas por n(n+1)/2 + m
const G = new Float64Array(91), H = new Float64Array(91), GD = new Float64Array(91), HD = new Float64Array(91);
for (const [n, m, g, h, gd, hd] of WMM_COEFFS) {
  const i = (n * (n + 1)) / 2 + m;
  G[i] = g; H[i] = h; GD[i] = gd; HD[i] = hd;
}

function decimalYear(ms) {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const start = Date.UTC(y, 0, 1), end = Date.UTC(y + 1, 0, 1);
  return y + (ms - start) / (end - start);
}

/**
 * @param latDeg latitude geodésica (norte +); @param lonDeg longitude (leste +)
 * @param altKm altitude acima do elipsoide em km; @param epochMs instante
 * @returns declinação em graus (leste positivo)
 */
export function magneticDeclination(latDeg, lonDeg, altKm = 0, epochMs = Date.now()) {
  const t = decimalYear(epochMs) - WMM_EPOCH;
  const lat = rad(latDeg), lon = rad(lonDeg);

  // geodésico -> geocêntrico esférico
  const sinLat = Math.sin(lat), cosLat = Math.cos(lat);
  const rc = A / Math.sqrt(1 - E2 * sinLat * sinLat);
  const p = (rc + altKm) * cosLat;
  const z = (rc * (1 - E2) + altKm) * sinLat;
  const r = Math.sqrt(p * p + z * z);
  const latP = Math.asin(z / r);                  // latitude geocêntrica
  const sP = Math.sin(latP), cP = Math.cos(latP);

  // funções de Legendre de Schmidt semi-normalizadas e derivadas em relação à latitude
  const P = new Float64Array(91), dP = new Float64Array(91);
  P[0] = 1; dP[0] = 0;
  for (let n = 1; n <= NMAX; n++) {
    for (let m = 0; m <= n; m++) {
      const i = (n * (n + 1)) / 2 + m;
      if (n === m) {
        const j = ((n - 1) * n) / 2 + m - 1;
        const k = n === 1 ? 1 : Math.sqrt((2 * n - 1) / (2 * n));
        P[i] = k * cP * P[j];
        dP[i] = k * (-sP * P[j] + cP * dP[j]);
      } else {
        const j1 = ((n - 1) * n) / 2 + m;                       // (n-1, m)
        const j2 = n >= 2 ? ((n - 2) * (n - 1)) / 2 + m : -1;   // (n-2, m)
        const denom = Math.sqrt(n * n - m * m);
        const useJ2 = m <= n - 2;
        const k2 = useJ2 ? Math.sqrt((n - 1) * (n - 1) - m * m) : 0;
        P[i] = ((2 * n - 1) * sP * P[j1] - (useJ2 ? k2 * P[j2] : 0)) / denom;
        dP[i] = ((2 * n - 1) * (cP * P[j1] + sP * dP[j1]) - (useJ2 ? k2 * dP[j2] : 0)) / denom;
      }
    }
  }

  // componentes geocêntricas (norte X', leste Y', baixo Z') em nT
  let xp = 0, yp = 0, zp = 0;
  const ar = RE / r;
  let arn = ar * ar;                               // (a/r)^(n+2), começa em n=0 -> ^2
  for (let n = 1; n <= NMAX; n++) {
    arn *= ar;
    let sx = 0, sy = 0, sz = 0;
    for (let m = 0; m <= n; m++) {
      const i = (n * (n + 1)) / 2 + m;
      const g = G[i] + GD[i] * t, h = H[i] + HD[i] * t;
      const cm = Math.cos(m * lon), sm = Math.sin(m * lon);
      sx += (g * cm + h * sm) * dP[i];
      sy += m * (g * sm - h * cm) * P[i];
      sz += (g * cm + h * sm) * P[i];
    }
    xp -= arn * sx;
    yp += arn * sy;
    zp -= (n + 1) * arn * sz;
  }
  yp /= Math.max(cP, 1e-12);

  // geocêntrico -> geodésico
  const d = latP - lat;
  const X = xp * Math.cos(d) - zp * Math.sin(d);
  const Y = yp;
  return (Math.atan2(Y, X) * 180) / Math.PI;
}
