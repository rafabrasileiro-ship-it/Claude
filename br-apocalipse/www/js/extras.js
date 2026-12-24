'use strict';
/* Opções, recordes, backup do progresso e retomada de viagem */
const EXTRAS = (() => {
  const $ = (s) => document.querySelector(s);
  const volta = () => UI.kit.menu();
  const PREFIXO = 'BRAP1.';

  function proximaDificuldade() {
    const ids = Object.keys(DIFICULDADE), i = ids.indexOf(META.opts.dif || 'normal'); META.opts.dif = ids[(i + 1) % ids.length]; saveAll();
  }

  /* ---------- opções ---------- */
  function opcoes() {
    const { show, head, on, resTxt, nextRes, musSlider, bindMus } = UI.kit, o = META.opts, sim = (v) => v ? 'ligado' : 'desligado';
    const b = (k, nome, sub, ligado) => `<button data-x="${k}" class="${ligado ? 'on' : ''}">${nome}<small>${sub}</small></button>`;
    show(`${head('OPÇÕES', '<div class="btn" data-a="v">VOLTAR</div>')}<div class="opts2">
      ${b('dif', '🎚 Dificuldade', DIFICULDADE[o.dif || 'normal'].nome + ' · ' + DIFICULDADE[o.dif || 'normal'].sub, (o.dif || 'normal') !== 'normal')}
      ${b('volante', '🛞 Volante na tela', o.volante ? 'arraste o volante' : 'botões ◀ ▶', o.volante)}
      ${b('gyro', '📱 Giroscópio no volante', sim(o.gyro), o.gyro)}
      ${b('dicas', '💡 Dicas na estrada', sim(o.dicas !== false), o.dicas !== false)}
      ${b('fpp', '🔒 Travar em 1ª pessoa', sim(o.fpp), o.fpp)}
      ${b('vol', '🔊 Volume', Math.round(o.vol * 100) + '%', false)}
      ${b('res', '🖥 Resolução', resTxt(), false)}
      ${b('gfx', '🧊 Gráficos', RENDER.is3D ? '3D' : o.gfx === '2d' ? '2D clássico' : '2D (sem WebGL)', RENDER.is3D)}
      ${b('rever', '↺ Repetir as dicas', 'mostrar todas de novo', false)}
      </div>${musSlider(true)}
      <div class="menu" style="margin-top:2vh"><div class="btn" data-a="bk">💾 BACKUP DO PROGRESSO<small>guarde um código antes de reinstalar ou trocar de celular</small></div></div>
      <div class="note">A dificuldade vale a partir do próximo trecho. No co-op, vale a do Piloto.</div>`);
    bindMus();
    on('[data-a]', (el) => el.dataset.a === 'v' ? volta() : backup(opcoes));
    on('[data-x]', (el) => {
      const k = el.dataset.x;
      if (k === 'dif') proximaDificuldade();
      else if (k === 'vol') { o.vol = o.vol >= 1 ? 0 : Math.round((o.vol + 0.2) * 10) / 10; SFX.setVol(o.vol); }
      else if (k === 'res') nextRes();
      else if (k === 'gfx') { o.gfx = RENDER.is3D ? '2d' : '3d'; saveAll(); location.reload(); return; }
      else if (k === 'rever') { META.vistas = {}; o.dicas = true; }
      else if (k === 'dicas') o.dicas = o.dicas === false;
      else { o[k] = !o[k]; if (k === 'gyro' && o.gyro && typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) DeviceOrientationEvent.requestPermission().catch(() => {}); }
      saveAll(); const y = $('#ui').scrollTop; opcoes(); $('#ui').scrollTop = y;
    });
  }

  /* ---------- recordes ---------- */
  function recordes() {
    const { show, head, on } = UI.kit, r = META.rec || {}, n = (v) => (v || 0).toLocaleString('pt-BR');
    const linha = (ic, nome, v) => `<div class="item"><span>${ic} ${nome}</span><b>${v}</b></div>`;
    show(`${head('RECORDES DA ESTRADA', '<div class="btn" data-a="v">VOLTAR</div>')}<div class="list2">
      ${linha('🧟', 'Zumbis abatidos pelo grupo', n(r.zumbis))}${linha('🎯', 'Seus headshots', n(r.heads))}
      ${linha('🔥', 'Maior sequência de abates', r.combo ? 'x' + r.combo : '—')}${linha('🛣', 'Trechos concluídos', n(r.trechos))}
      ${linha('📏', 'Quilômetros de estrada vencidos', n(r.km) + ' km')}${linha('⚓', 'Campanhas até o navio', n(r.campanhas))}
      ${linha('📅', 'Chegada mais rápida', r.dias ? r.dias + ' dias' : '—')}${linha('👑', 'Rei da BR: melhor onda', META.arenaBest ? 'onda ' + META.arenaBest : '—')}
      </div>`);
    on('[data-a]', volta);
  }

  /* ---------- backup: o progresso vira um código de texto ---------- */
  const soma = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
  function codigo() {
    let s = null; try { s = JSON.parse(localStorage.getItem('brapoc_save')); } catch (e) {}
    const d = { v: 1, s, m: { ach: META.ach, zerou: META.zerou, arenaBest: META.arenaBest, rec: META.rec, nick: META.nick } };
    const bytes = new TextEncoder().encode(JSON.stringify(d)); let bin = ''; for (const c of bytes) bin += String.fromCharCode(c);
    const b64 = btoa(bin); return PREFIXO + b64 + '.' + soma(b64);
  }
  // o código vem de fora (colado pelo jogador): só entram campos conhecidos, com os valores dentro dos limites
  function lerCodigo(texto) {
    const t = String(texto || '').replace(/\s+/g, ''); if (!t.startsWith(PREFIXO) || t.length > 20000) return null;
    const p = t.lastIndexOf('.'), b64 = t.slice(PREFIXO.length, p); if (p <= PREFIXO.length || soma(b64) !== t.slice(p + 1)) return null;
    try { const bin = atob(b64), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); const d = JSON.parse(new TextDecoder().decode(bytes)); return d && d.v === 1 ? d : null; } catch (e) { return null; }
  }
  const num = (v, a, b, d) => Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d;
  function saveLimpo(x) {
    if (!x || typeof x !== 'object') return null;
    const s = newSave(CLASSES.some(c => c.id === x.cls) ? x.cls : 'trovao', ['normal', 'expresso', 'furia'].includes(x.mode) ? x.mode : 'normal');
    s.stage = num(x.stage, 0, 10, 0) | 0; s.veh = num(x.veh, 1, 5, 1) | 0;
    for (const k in s.up) s.up[k] = num(x.up && x.up[k], 0, k === 'capo' ? CAPO.length - 1 : UPGRADES[k] ? UPGRADES[k].niv.length : 1, 0) | 0;
    s.sucata = Math.round(num(x.sucata, 0, 99999, 0)); for (const k in s.ammo) s.ammo[k] = Math.round(num(x.ammo && x.ammo[k], 0, 999, s.ammo[k]));
    s.armorFrac = num(x.armorFrac, 0.1, 1, 1); s.sangue = num(x.sangue, 0, 1, 0); if (Object.prototype.hasOwnProperty.call(MELEE, x.melee)) s.melee = x.melee;
    s.tot = { kills: num(x.tot && x.tot.kills, 0, 1e7, 0) | 0, t: num(x.tot && x.tot.t, 0, 1e8, 0) };
    s.dias = num(x.dias, 0, 99, s.stage) | 0; s.adiado = num(x.adiado, 0, 9, 0) | 0; s.partiu = x.partiu === true;
    return s;
  }
  function aplicar(d) {
    const s = saveLimpo(d.s), m = d.m && typeof d.m === 'object' ? d.m : {};
    if (m.ach) for (const k in CONQUISTAS) if (m.ach[k]) META.ach[k] = 1;
    if (m.zerou === true) META.zerou = true;
    META.arenaBest = Math.max(META.arenaBest || 0, num(m.arenaBest, 0, 1e6, 0) | 0) || undefined;
    if (m.rec && typeof m.rec === 'object') { const r = META.rec || (META.rec = {}); for (const k of ['zumbis', 'heads', 'combo', 'trechos', 'km', 'campanhas']) r[k] = Math.max(r[k] || 0, num(m.rec[k], 0, 1e9, 0) | 0); const dd = num(m.rec.dias, 1, 99, 0) | 0; if (dd && (!r.dias || dd < r.dias)) r.dias = dd; }
    if (typeof m.nick === 'string' && m.nick.trim()) META.nick = m.nick.trim().slice(0, 16);
    if (s) { G.arena = false; S = s; }
    saveAll(); return s;
  }
  const nativo = () => typeof BRApp !== 'undefined' && BRApp.copy;
  function copiar(txt, campo) {
    campo.value = txt; campo.focus(); campo.select();
    if (nativo()) { BRApp.copy(txt); return true; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).catch(() => {});
    try { return document.execCommand('copy'); } catch (e) { return false; }
  }
  function backup(voltar) {
    const { show, head, on } = UI.kit, temSave = !!S;
    show(`${head('BACKUP DO PROGRESSO', '<div class="btn" data-a="v">VOLTAR</div>')}
      <div class="note" style="text-align:left;margin:0 0 1.2vh">O código guarda a sua jornada, conquistas e recordes. Copie e cole em um lugar seguro (WhatsApp, anotações). Depois de reinstalar o jogo ou trocar de celular, cole aqui e toque em RESTAURAR.</div>
      <textarea id="cod" spellcheck="false" placeholder="o código aparece aqui (ou cole o seu)"></textarea>
      <div class="opts2" style="margin-top:1.4vh">
        <button data-k="copiar">📋 Copiar meu código<small>${temSave ? 'jornada atual' : 'conquistas e recordes'}</small></button>
        <button data-k="colar">📥 Colar<small>da área de transferência</small></button>
        <button data-k="restaurar">✔ Restaurar<small>substitui a jornada atual</small></button>
      </div><div class="note" id="msg"></div>`);
    const cod = $('#cod'), msg = (t) => { $('#msg').textContent = t; };
    on('[data-a]', () => voltar());
    on('[data-k]', (el) => {
      const k = el.dataset.k;
      if (k === 'copiar') msg(copiar(codigo(), cod) ? 'Código copiado. Guarde em um lugar seguro.' : 'Toque e segure no código para copiar.');
      else if (k === 'colar') {
        if (nativo() && BRApp.paste) { cod.value = String(BRApp.paste() || ''); msg(cod.value ? 'Código colado.' : 'Não há texto copiado.'); }
        else if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(t => { cod.value = t; msg('Código colado.'); }).catch(() => msg('Toque e segure na caixa para colar.'));
        else msg('Toque e segure na caixa para colar.');
      } else {
        const d = lerCodigo(cod.value);
        if (!d) return msg('Código inválido ou incompleto. Copie o código inteiro.');
        const s = aplicar(d); msg(s ? 'Progresso restaurado!' : 'Conquistas e recordes restaurados (o código não tinha jornada salva).'); SFX.buy();
        if (s) setTimeout(volta, 900);
      }
    });
  }

  /* ---------- sem salvamento: retomar de uma cidade ---------- */
  function recuperar() {
    const { show, head, on } = UI.kit;
    show(`${head('RECUPERAR PROGRESSO', '<div class="btn" data-a="v">VOLTAR</div>')}<div class="m2">
      <div class="btn" data-a="cod">TENHO UM CÓDIGO DE BACKUP<small>cole o código que você guardou</small></div>
      <div class="btn" data-a="cid">RETOMAR DE UMA CIDADE<small>para quem reinstalou o jogo e perdeu o salvamento</small></div></div>`);
    on('[data-a]', (el) => el.dataset.a === 'v' ? volta() : el.dataset.a === 'cod' ? backup(recuperar) : cidades());
  }
  function cidades(zerou) {
    const { show, head, on, esc } = UI.kit;
    show(`${head('ATÉ ONDE VOCÊ CHEGOU?', '<div class="btn" data-a="v">VOLTAR</div>')}
      <div class="note" style="text-align:left;margin:0 0 1.2vh">Você recomeça na oficina da cidade escolhida, com veículo, peças e munição do nível dela.</div>
      <div class="opts2">${STAGES.slice(0, 9).map((st, i) => `<button data-c="${i + 1}">${esc(st.cidade)}<small>trecho ${i + 2} de 10 · próximo: ${esc(STAGES[i + 1].cidade)}</small></button>`).join('')}
      <button data-z="1" class="${zerou ? 'on' : ''}">🏁 Já zerei o jogo<small>${zerou ? 'modos extras serão liberados' : 'toque se já chegou a Fortaleza'}</small></button></div>`);
    on('[data-a]', recuperar);
    on('[data-z]', () => cidades(!zerou));
    on('[data-c]', (el) => escolheClasse(+el.dataset.c, zerou));
  }
  function escolheClasse(stage, zerou) {
    const { show, head, on, esc } = UI.kit;
    show(`${head('QUEM É VOCÊ?', '<div class="btn" data-a="v">VOLTAR</div>')}<div class="opts2">${CLASSES.map(c => `<button data-c="${c.id}">${esc(c.nome)}<small>${esc(c.sub)}</small></button>`).join('')}</div>`);
    on('[data-a]', () => cidades(zerou));
    on('[data-c]', (el) => { if (zerou) META.zerou = true; G.arena = false; S = retomada(stage, el.dataset.c); saveAll(); UI.kit.garage(); });
  }
  // equipamento de quem chegou até ali jogando: um degrau abaixo do melhor que a cidade oferece
  function retomada(stage, cls) {
    const s = newSave(cls, 'normal'); s.stage = stage; s.dias = stage;
    for (let n = 2; n <= 5; n++) if (VEHICLES[n].city <= stage - 1) s.veh = n;
    for (const k in UPGRADES) { let lv = 0; for (const nv of UPGRADES[k].niv) if (nv.city <= stage - 1 && (!nv.veh || nv.veh <= s.veh)) lv++; s.up[k] = lv; }
    for (let i = 1; i < CAPO.length; i++) if (CAPO[i].custo > 0 && CAPO[i].city <= stage - 1 && CAPO[i].veh <= s.veh) s.up.capo = i;
    s.sucata = 140 + stage * 90;
    s.ammo = { leve: 180, cartucho: stage >= 1 ? 40 : 0, fuzil: stage >= 4 ? 220 : 0, pesada: stage >= 6 ? 160 : 0 };
    return s;
  }

  return { opcoes, recordes, backup, recuperar, proximaDificuldade, codigo, lerCodigo, aplicar, retomada };
})();
