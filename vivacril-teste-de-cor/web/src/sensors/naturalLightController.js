// Junta hora/data, localização e orientação do aparelho para obter a luz natural no momento.
import { sunPosition } from '../astro/solar.js';
import { magneticDeclination } from '../astro/declination.js';
import { daylight, compass } from '../astro/naturalLight.js';
import { OrientationSensor } from './orientation.js';
import { LocationProvider } from './location.js';

const pad = (n) => String(n).padStart(2, '0');

export class NaturalLightController {
  constructor() {
    this.orientation = new OrientationSensor();
    this.locationProvider = new LocationProvider();
    this.locationEnabled = false;     // a localização só é pedida quando o usuário abre a "Luz natural"
    this.apply = false;               // aplica a luz natural estimada na cor simulada
    this.simMinuteOfDay = null;       // minuto do dia (hora local) simulado; null = agora
  }

  /** Sensores de movimento sempre (estabilizam a máscara); a localização só depois de o usuário pedir a luz natural. */
  start() { this.orientation.start(); if (this.locationEnabled) this.locationProvider.start(); }

  /** Chamar dentro de um gesto do usuário: dispara o pedido de permissão de localização. */
  enableLocation() { this.locationEnabled = true; this.locationProvider.start(); }
  stop() { this.orientation.stop(); this.locationProvider.stop(); }

  snapshot(nowMs = Date.now()) {
    let t = new Date(nowMs);
    const sim = this.simMinuteOfDay;
    if (sim !== null) t.setHours(Math.floor(sim / 60), sim % 60, 0, 0);
    const loc = this.locationProvider.location;
    const ms = t.getTime();
    const sun = loc ? sunPosition(ms, loc.lat, loc.lon) : null;
    const decl = loc ? magneticDeclination(loc.lat, loc.lon, (loc.altitude ?? 0) / 1000, ms) : 0;
    const pose = this.orientation.pose(decl);
    return {
      time: t, simulated: sim !== null,
      location: loc, locationStatus: this.locationProvider.status,
      sun, pose, declination: decl,
      compassWeak: this.orientation.compassWeak,
      hasSensor: this.orientation.hasReading,
      daylight: sun ? daylight(sun, pose) : null,
    };
  }

  /** Linha curta para o HUD. */
  hudLine(s) {
    if (!s.sun) return '☀ Luz natural: aguardando localização…';
    let l = `☀ Sol ${Math.round(s.sun.azimuthDeg)}° ${compass(s.sun.azimuthDeg)} · elev ${Math.round(s.sun.elevationDeg)}°`;
    if (!s.sun.isUp) l += ' (abaixo do horizonte)';
    if (s.pose && s.pose.lookingAtWall) l += ` · parede ${compass(s.pose.wallFacingDeg)}`;
    if (s.daylight && s.daylight.incidenceDeg !== null) l += ` · incidência ${Math.round(s.daylight.incidenceDeg)}°`;
    if (s.daylight && s.daylight.cctKelvin) l += ` · ${s.daylight.cctKelvin} K`;
    return l;
  }

  /** Texto completo para o diálogo. */
  details(s) {
    const L = [];
    const d = s.time;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    L.push(`Data e hora: ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())} (${tz})${s.simulated ? ' — SIMULADO' : ''}`);
    if (!s.location) {
      L.push(s.locationStatus === 'denied'
        ? 'Localização: negada. Libere a localização nas configurações do aparelho.'
        : 'Localização: indisponível (aguardando GPS/rede, ou sem permissão).');
    } else {
      const acc = s.location.accuracy ? ` (±${Math.round(s.location.accuracy)} m)` : '';
      L.push(`Localização: ${s.location.lat.toFixed(3)}°, ${s.location.lon.toFixed(3)}°${acc}`);
      L.push(`Declinação magnética: ${s.declination.toFixed(1)}°`);
    }
    if (s.sun) {
      L.push(`Sol: azimute ${s.sun.azimuthDeg.toFixed(1)}° (${compass(s.sun.azimuthDeg)}), elevação ${s.sun.elevationDeg.toFixed(1)}°${s.sun.isUp ? '' : ' — abaixo do horizonte'}`);
    }
    const p = s.pose;
    if (!p) {
      L.push(s.hasSensor ? 'Orientação: sem leitura de bússola.' : 'Orientação: sem leitura dos sensores (permita "Movimento e orientação").');
    } else {
      L.push(`Câmera: aponta para ${Math.round(p.headingTrueDeg)}° (${compass(p.headingTrueDeg)}), inclinação ${Math.round(p.pitchDeg)}°`);
      L.push(p.lookingAtWall ? `Parede à frente: voltada para ${compass(p.wallFacingDeg)} (${Math.round(p.wallFacingDeg)}°)` : 'Aponte a câmera na horizontal para estimar a parede.');
    }
    const dl = s.daylight;
    if (dl) {
      if (dl.cctKelvin) L.push(`Temperatura de cor típica da luz natural: ${dl.cctKelvin} K`);
      if (dl.incidenceDeg !== null) L.push(`Sol bate direto na parede, a ${Math.round(dl.incidenceDeg)}° da normal.`);
      else if (s.sun && s.sun.isUp && p && p.lookingAtWall) L.push('Sol não bate direto nessa parede agora (só luz do céu).');
    }
    if (s.compassWeak) L.push('\n⚠ Bússola com baixa precisão: balance o celular desenhando um 8 no ar.');
    L.push('\nObs.: a posição do sol é calculada; quanto de luz chega à parede dentro de casa depende de janelas, nuvens e obstruções, que o app não mede.');
    return L.join('\n');
  }
}
