// Regente dos quadros: olha o tempo entre um quadro e outro e escolhe o nível da imagem (0 = mais nítida). A ordem das vontades é:
// 1) nunca menos de 60 quadros por segundo; 2) acompanhar telas mais rápidas (90, 120 Hz) enquanto a imagem continuar nítida; 3) só então, caprichar mais.
const TELAS = [60, 72, 75, 90, 100, 120, 144, 165, 240];
const JANELA = 0.8;                                         // segundos de cada medida

export class Ritmo {
  /** pesos: quanto cada nível custa para a placa de vídeo; melhor e pior: níveis permitidos; nitido: até onde vale perder nitidez só para passar de 60. */
  constructor({ pesos, nivel = 0, melhor = 0, pior = pesos.length - 1, nitido = 3 }) { this.pesos = pesos; this.hz = 60; this.semLuxo = false; this.faixa(melhor, pior, nivel); this.nitido = nitido; }

  faixa(melhor, pior, nivel) { this.melhor = melhor; this.pior = pior; this.nivel = Math.min(pior, Math.max(melhor, nivel)); this.teto = melhor; this.paz = 0; this.espera = 6; this.prova = null; this.luxo = null; this.zera(); }
  /** Esquece o que estava medindo (troca de tela, volta de uma pausa). */
  zera(calma = 1) { this.calma = calma; this.t = []; this.soma = 0; this.antes = []; }

  /** Quadros sem desenho nenhum (carregando): mostram a velocidade da tela do aparelho. */
  tela(dt) { if (dt < 0.003 || dt > 0.05) return; const l = this.vazios || (this.vazios = []); l.push(dt); if (l.length < 24) return; l.sort((a, b) => a - b); this.acha(1 / l[l.length >> 1]); l.length = 0; }
  acha(fps) { for (const h of TELAS) if (Math.abs(fps / h - 1) < 0.045 && h > this.hz) { this.hz = h; this.semLuxo = false; } }

  /**
   * Um quadro que levou dt segundos. livre = true quando ninguém está jogando (menu, abertura, comemoração, replay): só aí experimenta subir.
   * Devolve true quando o nível mudou.
   */
  quadro(dt, livre = false) {
    if (dt > 0.25) { this.zera(0.5); return false; } if (this.calma > 0) { this.calma -= dt; return false; }
    this.t.push(dt); this.soma += dt; if (this.soma < JANELA || this.t.length < 12) return false;
    // a janela fechou: média descontando os dois piores quadros (um soluço isolado não é culpa da imagem) e média crua das últimas quatro
    const t = this.t.sort((a, b) => a - b), n = t.length, corte = n > 24 ? 2 : 1, fps = (n - corte) / (this.soma - t[n - 1] - (corte > 1 ? t[n - 2] : 0)), cru = n / this.soma; this.acha(1 / t[n >> 1]);
    this.antes.push(cru); if (this.antes.length > 4) this.antes.shift(); this.t = []; this.soma = 0; const longo = this.antes.length > 3 ? this.antes.reduce((a, b) => a + b) / 4 : 60, tela = this.semLuxo ? 60 : this.hz;

    if (this.prova) {                                         // experimentando uma imagem melhor
      if (fps < tela * 0.97) { this.teto = this.prova.de; this.nivel = this.prova.de; this.prova = null; this.espera = Math.min(600, this.espera * 4); this.paz = 0; this.zera(); return true; }
      if (--this.prova.falta <= 0) { this.prova = null; this.paz = 0; } return false;
    }
    if (this.luxo) {                                          // baixou só para passar de 60: adiantou?
      if (this.luxo.falta-- > 0) return false; const antes = this.luxo; this.luxo = null;
      if (cru < antes.fps * 1.03 && cru < tela * 0.94) { this.semLuxo = true; this.nivel = antes.de; this.zera(); return true; }
    }
    if (fps < 56 || longo < 58.2) {                           // abaixo de 60: vai direto para o nível em que a conta dos pontos fecha
      this.paz = 0; if (this.nivel >= this.pior) return false; const de = this.nivel, cabe = this.pesos[de] * Math.min(fps, longo) / 62; do this.nivel++; while (this.nivel < this.pior && this.pesos[this.nivel] > cabe); this.teto = Math.min(this.pior, Math.max(this.teto, de + 1)); this.espera = Math.max(this.espera, 20); this.zera(); return true;
    }
    if (tela > 62 && cru < tela * 0.94 && this.nivel < Math.min(this.nitido, this.pior)) { if (this.antes.length < 2 || this.antes.at(-2) > tela * 0.94) return false; this.luxo = { de: this.nivel, fps: cru, falta: 1 }; this.nivel++; this.teto = Math.max(this.teto, this.nivel); this.zera(); return true; }
    // folga: depois de um bom tempo liso, tenta um nível melhor; se já falhou lá, espera bem mais
    this.paz = fps > tela * 0.985 ? this.paz + JANELA : 0;
    if (this.paz >= this.espera && livre && this.nivel > this.melhor) { if (this.nivel <= this.teto) { this.teto = this.nivel - 1; } this.prova = { de: this.nivel, falta: 3 }; this.nivel--; this.zera(); return true; }
    return false;
  }
}
