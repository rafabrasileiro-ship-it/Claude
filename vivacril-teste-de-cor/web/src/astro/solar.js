// Posição do sol. Algoritmo NOAA (Meeus), precisão ~0,01° para datas atuais. Puro: sem DOM.
// Azimute em graus a partir do NORTE VERDADEIRO, sentido horário (N=0, L=90, S=180, O=270).

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const mod = (a, n) => ((a % n) + n) % n;

/** @param epochMs instante UTC; @param latDeg norte positivo; @param lonDeg leste positivo. */
export function sunPosition(epochMs, latDeg, lonDeg) {
  const jd = epochMs / 86_400_000 + 2440587.5;
  const t = (jd - 2451545.0) / 36525.0;
  const l0 = mod(280.46646 + t * (36000.76983 + t * 0.0003032), 360);
  const m = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const c = Math.sin(rad(m)) * (1.914602 - t * (0.004817 + 0.000014 * t))
    + Math.sin(rad(2 * m)) * (0.019993 - 0.000101 * t) + Math.sin(rad(3 * m)) * 0.000289;
  const trueLong = l0 + c;
  const omega = 125.04 - 1934.136 * t;
  const appLong = trueLong - 0.00569 - 0.00478 * Math.sin(rad(omega));
  const meanObliq = 23.0 + (26.0 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60.0) / 60.0;
  const obliq = meanObliq + 0.00256 * Math.cos(rad(omega));
  const decl = Math.asin(Math.sin(rad(obliq)) * Math.sin(rad(appLong)));
  const y = Math.pow(Math.tan(rad(obliq) / 2), 2);
  const eqTime = 4.0 * deg(
    y * Math.sin(2 * rad(l0)) - 2 * e * Math.sin(rad(m)) + 4 * e * y * Math.sin(rad(m)) * Math.cos(2 * rad(l0))
    - 0.5 * y * y * Math.sin(4 * rad(l0)) - 1.25 * e * e * Math.sin(2 * rad(m)));
  const minutesUtc = mod(epochMs, 86_400_000) / 60_000;
  const trueSolarTime = mod(minutesUtc + eqTime + 4.0 * lonDeg, 1440);
  const hourAngle = rad(trueSolarTime / 4.0 - 180.0);
  const lat = rad(latDeg);
  const cosZ = Math.min(1, Math.max(-1, Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(hourAngle)));
  const zenith = Math.acos(cosZ);
  const azimuthDeg = mod(deg(Math.atan2(Math.sin(hourAngle), Math.cos(hourAngle) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat))) + 180.0, 360);
  let elevationDeg = 90.0 - deg(zenith);
  elevationDeg += refraction(elevationDeg);
  return { azimuthDeg, elevationDeg, isUp: elevationDeg > 0 };
}

/** Refração atmosférica (graus), fórmula NOAA. */
function refraction(el) {
  if (el > 85.0) return 0;
  const te = Math.tan(rad(el));
  let sec;
  if (el > 5.0) sec = 58.1 / te - 0.07 / Math.pow(te, 3) + 0.000086 / Math.pow(te, 5);
  else if (el > -0.575) sec = 1735.0 + el * (-518.2 + el * (103.4 + el * (-12.79 + el * 0.711)));
  else sec = -20.772 / te;
  return sec / 3600.0;
}
