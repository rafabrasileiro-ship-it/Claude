// Localização pelo navegador (aproximada basta: 100 km de erro ≈ 1° na posição do sol).

export class LocationProvider {
  constructor() {
    this.location = null;       // {lat, lon, accuracy, altitude, time}
    this.status = 'idle';       // idle | asking | ok | denied | unavailable
    this._watch = null;
  }

  start() {
    if (this._watch !== null) return;
    if (!navigator.geolocation) { this.status = 'unavailable'; return; }
    this.status = 'asking';
    this._watch = navigator.geolocation.watchPosition(
      (p) => {
        this.status = 'ok';
        this.location = { lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy, altitude: p.coords.altitude, time: p.timestamp };
      },
      (err) => { this.status = err && err.code === 1 ? 'denied' : 'unavailable'; },
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 30_000 },
    );
  }

  stop() {
    if (this._watch !== null && navigator.geolocation) navigator.geolocation.clearWatch(this._watch);
    this._watch = null;
  }
}
