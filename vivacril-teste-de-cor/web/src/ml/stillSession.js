// Leitura em alta definição de uma foto parada: roda o modelo em cada recorte e guarda a soma, para trocar as superfícies na hora.
import { VIEWS, STILL_SIZE, StillFusion, GuidedFilter, composeStill } from '../core/still.js';

export class StillSession {
  constructor(engine) { this.engine = engine; this.fusion = null; this.filter = null; }

  async read(views, enabled) {
    const fusion = new StillFusion();
    for (let i = 0; i < VIEWS.length; i++) fusion.add(await this.engine.run(views[i]), VIEWS[i]);
    this.fusion = fusion;
    this.filter = new GuidedFilter(views[0], STILL_SIZE);
    return this.compose(enabled);
  }

  compose(enabled) { return this.fusion ? composeStill(this.fusion, this.filter, enabled) : null; }
}
