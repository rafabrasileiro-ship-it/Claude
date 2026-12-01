import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sunPosition } from '../src/astro/solar.js';
import { magneticDeclination } from '../src/astro/declination.js';
import { cameraPose, cosIncidence, daylight, cct, cctToRgb, compass } from '../src/astro/naturalLight.js';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} esperado ${b}, veio ${a}`);

// Referências geradas com a biblioteca independente pysolar (azimute do norte, sentido horário).
const SOLAR = [
  [-23.55, -46.63, 1742482800000, 8.555, 66.122],    // São Paulo, equinócio, meio-dia local
  [-23.55, -46.63, 1766309400000, 109.568, 14.646],  // São Paulo, verão, manhã
  [-21.79, -48.18, 1750525200000, 328.877, 38.028],  // Araraquara, inverno, fim de tarde
  [51.5, -0.12, 1750503600000, 150.980, 59.490],     // Londres
  [-33.87, 151.21, 1736906400000, 4.705, 77.195],    // Sydney
  [69.65, 18.96, 1750543200000, 349.422, 3.658],     // Tromsø, sol da meia-noite
  [35.68, 139.69, 1756760400000, 86.262, 8.558],     // Tóquio
];

test('posição do sol bate com a referência independente (< 0,5°)', () => {
  for (const [lat, lon, t, az, el] of SOLAR) {
    const s = sunPosition(t, lat, lon);
    near(s.elevationDeg, el, 0.5, `elevação ${lat},${lon}`);
    let d = Math.abs(s.azimuthDeg - az); if (d > 180) d = 360 - d;
    assert.ok(d < 0.5, `azimute ${lat},${lon}: ${s.azimuthDeg} vs ${az}`);
  }
});

test('equador ao meio-dia: sol quase no zênite; à noite: abaixo do horizonte', () => {
  assert.ok(sunPosition(1742472000000, 0, 0).elevationDeg > 87);
  assert.equal(sunPosition(1750399200000, -23.55, -46.63).isUp, false);   // São Paulo, 03:00 local, junho
});

test('declinação magnética (WMM2025) bate com a referência pygeomag (< 0,05°)', () => {
  const refs = JSON.parse(fs.readFileSync(new URL('./declination_refs.json', import.meta.url)));
  assert.ok(refs.length >= 10);
  for (const [lat, lon, alt, ms, d] of refs) {
    near(magneticDeclination(lat, lon, alt, ms), d, 0.05, `decl ${lat},${lon} @${new Date(ms).toISOString().slice(0, 10)}`);
  }
});

test('declinação em São Paulo é cerca de -22° (oeste)', () => {
  const d = magneticDeclination(-23.55, -46.63, 0, Date.UTC(2026, 11, 1));
  assert.ok(d < -21 && d > -23, `veio ${d}`);
});

test('pose da câmera: celular em pé apontando para o norte (alpha absoluto)', () => {
  // W3C: em pé, câmera para o norte => alpha 0, beta 90, gamma 0
  const p = cameraPose({ alpha: 0, beta: 90, gamma: 0, absolute: true }, 0);
  near(p.headingTrueDeg, 0, 1e-6); near(p.pitchDeg, 0, 1e-6);
  near(p.wallFacingDeg, 180, 1e-6); assert.equal(p.lookingAtWall, true);
});

test('pose da câmera: alpha gira o rumo no sentido anti-horário (W3C) e a declinação soma', () => {
  // alpha = 90° => o aparelho girou 90° à esquerda: câmera aponta para o OESTE (270°)
  near(cameraPose({ alpha: 90, beta: 90, gamma: 0, absolute: true }, 0).headingTrueDeg, 270, 1e-6);
  // declinação -20° (Brasil): norte magnético fica 20° a oeste do verdadeiro
  near(cameraPose({ alpha: 0, beta: 90, gamma: 0, absolute: true }, -20).headingTrueDeg, 340, 1e-6);
});

test('pose da câmera: inclinação (celular deitado olha para baixo; inclinado para trás olha para cima)', () => {
  const flat = cameraPose({ alpha: 0, beta: 0, gamma: 0, absolute: true }, 0);
  near(flat.pitchDeg, -90, 1e-6); assert.equal(flat.lookingAtWall, false);
  const up = cameraPose({ alpha: 0, beta: 110, gamma: 0, absolute: true }, 0);
  near(up.pitchDeg, 20, 1e-6);
});

test('iOS: usa webkitCompassHeading quando alpha não é absoluto', () => {
  const p = cameraPose({ alpha: 123, beta: 90, gamma: 0, absolute: false, compassHeading: 200 }, -20);
  near(p.headingTrueDeg, 180, 1e-6);
  assert.equal(cameraPose({ alpha: 123, beta: 90, gamma: 0, absolute: false }, 0), null);   // sem bússola: sem rumo
  assert.equal(cameraPose({ alpha: 0, beta: null, gamma: 0 }, 0), null);
});

test('geometria da incidência do sol na parede', () => {
  const sunEast = { azimuthDeg: 90, elevationDeg: 0.0001 };
  near(cosIncidence(sunEast, 90), 1, 1e-3);          // parede voltada ao sol
  near(cosIncidence(sunEast, 0), 0, 1e-3);           // sol rasante
  near(cosIncidence(sunEast, 270), -1, 1e-3);        // sol atrás da parede
  near(cosIncidence({ azimuthDeg: 90, elevationDeg: 45 }, 90), Math.cos(Math.PI / 4), 1e-9);
});

test('luz natural: sol direto, parede à sombra e noite', () => {
  const sun = { azimuthDeg: 90, elevationDeg: 40 };
  const facing = daylight(sun, { wallFacingDeg: 90, lookingAtWall: true });
  near(facing.incidenceDeg, 40, 0.01);
  assert.ok(facing.exposureScale > 1);
  const shaded = daylight(sun, { wallFacingDeg: 270, lookingAtWall: true });
  assert.equal(shaded.incidenceDeg, null); near(shaded.exposureScale, 0.9, 1e-9);
  const night = daylight({ azimuthDeg: 10, elevationDeg: -20 }, null);
  assert.equal(night.cctKelvin, null); near(night.exposureScale, 0.75, 1e-9);
  night.tint.forEach((v) => near(v, 1, 1e-9));
});

test('temperatura de cor: quente com sol baixo, ~6500 K com sol alto', () => {
  assert.equal(cct(-1), null);
  assert.ok(cct(3) < 3500);
  assert.ok(cct(60) > 6000);
  const low = daylight({ azimuthDeg: 100, elevationDeg: 4 }, null);
  assert.ok(low.tint[0] > low.tint[2]);
  const noon = daylight({ azimuthDeg: 0, elevationDeg: 70 }, null);
  near(noon.tint[0], 1, 0.08); near(noon.tint[2], 1, 0.08);
  const [r, , b] = cctToRgb(2700); assert.ok(r > b);
});

test('rosa dos ventos', () => {
  assert.equal(compass(5), 'N'); assert.equal(compass(225), 'SO'); assert.equal(compass(358), 'N'); assert.equal(compass(90), 'L');
});
