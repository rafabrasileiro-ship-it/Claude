/* Cabra Macho — jogos de bodega: truco mineiro, porrinha e tiro ao alvo. Abrem sobre o jogo (estado 'shop'). */
'use strict';
const Bodega = (() => {
  let box = null, root = null, onClose = null;
  const css = document.createElement('style');
  css.textContent = `#mg{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;background:rgba(10,5,3,.6);pointer-events:auto}
  #mgIn{width:min(560px,94vw);max-height:94vh;overflow:auto;background:#f1dcb2;color:#2a160e;border-radius:6px;padding:14px 16px;box-shadow:0 10px 40px rgba(0,0,0,.6),inset 0 0 0 3px #b88a52}
  #mgIn h3{margin:0 0 4px;font-size:24px;color:#7a1d12}#mgIn p{margin:4px 0;font-size:14px}
  .mgrow{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;margin:8px 0}
  .card{min-width:54px;padding:10px 6px;border:2px solid #2a160e;border-radius:6px;background:#fff8e4;font:bold 18px Georgia;text-align:center;color:#2a160e}
  .card.red{color:#a3271c}.card.back{background:#7a1d12;color:#7a1d12}.card:disabled{opacity:.5}
  #mgIn button.b{background:#2a160e;color:#f1dcb2;border:2px solid #2a160e;border-radius:6px;padding:8px 14px;font:bold 14px Georgia;cursor:pointer}
  #mgIn button.b.warn{background:#a3271c;border-color:#a3271c}#mgIn button.card{cursor:pointer}
  #mgLog{min-height:40px;font-style:italic;text-align:center}#mgC{display:block;width:100%;background:#4a6a8a;border:2px solid #2a160e;border-radius:6px;touch-action:none}`;
  document.head.append(css);
  function open(title, build, closeFn) {
    G.state = 'shop'; G.shopRoom = { type: 'MG' }; inputReset(); PL.aimOn = false; PL.lock = null;
    if (document.pointerLockElement) { G.quietUnlock = true; document.exitPointerLock(); }
    root = document.createElement('div'); root.id = 'mg'; root.innerHTML = `<div id="mgIn"><h3 class="western">${title}</h3><div id="mgBody"></div><div class="mgrow"><span id="mgM"></span><button class="b" id="mgX">Sair da mesa</button></div></div>`;
    $('game').append(root); box = root.querySelector('#mgBody'); onClose = closeFn || null;
    root.querySelector('#mgX').onclick = close; build(box); updM();
  }
  const updM = () => { const m = root && root.querySelector('#mgM'); if (m) m.textContent = `Seu dinheiro: Rs ${G.money}`; };
  function close() {
    if (onClose) onClose(); if (root) root.remove(); root = box = null; G.shopRoom = null; G.state = 'play'; TIME.last = performance.now(); IN.q.clear(); IN.firePress = false; lockMouse(); saveGame();
  }
  const el = (tag, cls, txt, fn) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; if (fn) e.onclick = fn; return e; };
  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

  /* ---------- TRUCO MINEIRO (manilhas fixas: zap 4♣, copas 7♥, espadilha A♠, ouros 7♦) ---------- */
  const SUITS = ['♣', '♥', '♠', '♦'], RANKS = ['4', '5', '6', '7', 'Q', 'J', 'K', 'A', '2', '3'];
  function strength(c) {
    if (c.r === '4' && c.s === '♣') return 14; if (c.r === '7' && c.s === '♥') return 13; if (c.r === 'A' && c.s === '♠') return 12; if (c.r === '7' && c.s === '♦') return 11;
    return { '3': 10, '2': 9, 'A': 8, 'K': 7, 'J': 6, 'Q': 5, '7': 4, '6': 3, '5': 2, '4': 1 }[c.r];
  }
  const cname = c => c.r + c.s, cred = c => c.s === '♥' || c.s === '♦';
  function truco(room) {
    const base = 20; let pg = 0, stake = 1, st;
    open('Truco na bodega', b => {
      const who = el('p', '', 'Contra Zé Gato. Tantos de Rs ' + base + '; o TRUCO sobe para Rs ' + base * 3 + ', depois Rs ' + base * 6 + '. Quem ganha duas das três rodadas leva a mão.');
      const aiRow = el('div', 'mgrow'), tbl = el('div', 'mgrow'), me = el('div', 'mgrow'), btn = el('div', 'mgrow'), log = el('p', '', ''); log.id = 'mgLog';
      b.append(who, aiRow, tbl, log, me, btn);
      let deck, ph, ah, played, myT, aiT, res, lead, canTruco, waitingCall;
      const deal = () => {
        deck = []; for (const s of SUITS) for (const r of RANKS) deck.push({ r, s }); deck.sort(() => Math.random() - .5);
        ph = deck.splice(0, 3); ah = deck.splice(0, 3); myT = aiT = null; res = []; stake = 1; lead = 'me'; canTruco = true; waitingCall = false; render(); log.textContent = 'Você é mão: jogue uma carta.';
      };
      const val = () => base * (stake === 1 ? 1 : stake === 3 ? 3 : 6) * (stake === 1 ? 1 : 1);
      const price = s => base * (s === 1 ? 1 : s === 3 ? 2 : 4);
      function render() {
        aiRow.textContent = ''; for (let i = 0; i < ah.length; i++) aiRow.append(el('div', 'card back', '??'));
        tbl.textContent = ''; if (aiT) tbl.append(el('div', 'card' + (cred(aiT) ? ' red' : ''), 'Zé: ' + cname(aiT))); if (myT) tbl.append(el('div', 'card' + (cred(myT) ? ' red' : ''), 'Você: ' + cname(myT)));
        me.textContent = ''; ph.forEach((c, i) => { const k = el('button', 'card' + (cred(c) ? ' red' : ''), cname(c), () => play(i)); k.disabled = waitingCall || lead === 'ai' && !aiT; me.append(k); });
        btn.textContent = ''; if (canTruco && stake < 6 && !waitingCall && ph.length) btn.append(el('button', 'b warn', stake === 1 ? 'TRUCO!' : 'SEIS!', () => callTruco()));
        res.length && (log.textContent = log.textContent); updM();
      }
      function aiPick(resp) { // responde (ou joga primeiro)
        ah.sort((x, y) => strength(x) - strength(y));
        if (resp) { const win = ah.find(c => strength(c) > strength(resp)); return ah.indexOf(win || ah[0]); }
        return ah.length > 1 ? 1 : 0;
      }
      const handScore = list => list.map(strength).sort((a, c) => c - a).slice(0, 2).reduce((a, c) => a + c, 0);
      function play(i) {
        if (waitingCall) return; myT = ph.splice(i, 1)[0];
        if (lead === 'me') { const k = aiPick(myT); aiT = ah.splice(k, 1)[0]; } render(); setTimeout(settle, 650);
      }
      function aiLead() { const k = aiPick(null); aiT = ah.splice(k, 1)[0]; render(); log.textContent = 'Zé Gato joga ' + cname(aiT) + '. Sua vez.'; // AI pode pedir truco
        if (stake === 1 && canTruco && handScore([aiT, ...ah]) >= 20 && Math.random() < .55) setTimeout(aiCall, 400); }
      function settle() {
        const a = strength(myT), c = strength(aiT); let w = a > c ? 'me' : a < c ? 'ai' : 'tie'; res.push(w);
        log.textContent = w === 'me' ? 'Você levou a rodada!' : w === 'ai' ? 'Zé Gato levou a rodada.' : 'Empate (embuchou).'; myT = aiT = null; if (w !== 'tie') lead = w;
        const mw = res.filter(x => x === 'me').length, aw = res.filter(x => x === 'ai').length; let end = null;
        if (mw >= 2) end = 'me'; else if (aw >= 2) end = 'ai';
        else if (res.length === 2 && res[0] === 'tie' && res[1] !== 'tie') end = res[1];
        else if (res.length === 2 && res[1] === 'tie' && res[0] !== 'tie') end = res[0];
        else if (res.length === 3) end = res[2] === 'tie' ? 'ai' : res[2];
        if (end) return finish(end, price(stake));
        render(); if (lead === 'ai') setTimeout(aiLead, 700);
      }
      function finish(w, v) {
        canTruco = false; ph = []; ah = []; render(); btn.textContent = '';
        if (w === 'me') { G.money += v; log.textContent = `Você ganhou a mão! +Rs ${v}`; AUD.coin(); addResp(1); } else { G.money -= Math.min(G.money, v); log.textContent = `Zé Gato ganhou a mão. -Rs ${v}`; }
        updM(); btn.append(el('button', 'b', G.money >= base ? 'Outra mão' : 'Sem dinheiro', () => { if (G.money >= base) deal(); })); if (G.money < base) btn.firstChild.disabled = true;
      }
      function callTruco() { waitingCall = true; render(); const s = stake === 1 ? 3 : 6, sc = handScore(ah.concat(aiT ? [aiT] : []));
        setTimeout(() => {
          if (sc >= (s === 3 ? 17 : 21) || Math.random() < .18) { stake = s; waitingCall = false; canTruco = s < 6 ? true : false; log.textContent = `Zé Gato: "Vem, cabra! Valendo Rs ${price(stake)}!"`; render(); }
          else { log.textContent = 'Zé Gato correu.'; finish('me', price(stake)); }
        }, 700); }
      function aiCall() { waitingCall = true; render(); btn.textContent = ''; const s = stake === 1 ? 3 : 6; log.textContent = `Zé Gato grita TRUCO! Vale Rs ${price(s)}.`;
        btn.append(el('button', 'b', 'Aceitar', () => { stake = s; waitingCall = false; log.textContent = 'Aceitou. Valendo Rs ' + price(stake) + '.'; render(); }), el('button', 'b warn', 'Correr', () => finish('ai', price(stake)))); }
      deal();
    });
  }

  /* ---------- PORRINHA ---------- */
  function porrinha(room) {
    const bet = 15;
    open('Porrinha', b => {
      const info = el('p', '', `Cada um esconde de 0 a 3 palitos na mão e chuta o total. Quem acertar leva Rs ${bet}.`), log = el('p', '', ''), row1 = el('div', 'mgrow'), row2 = el('div', 'mgrow'); log.id = 'mgLog';
      b.append(info, row1, row2, log);
      let hand = null;
      const stage1 = () => { row1.textContent = ''; row2.textContent = ''; hand = null; row1.append(el('span', '', 'Seus palitos: ')); for (let i = 0; i <= 3; i++) row1.append(el('button', 'card', String(i), () => { hand = i; stage2(); })); };
      const stage2 = () => { row2.textContent = ''; row2.append(el('span', '', 'Seu palpite do total: ')); for (let t = hand; t <= hand + 3; t++) row2.append(el('button', 'card', String(t), () => resolve(t))); };
      const resolve = guess => {
        const ah = R(0, 3), total = hand + ah; let ag; do { ag = R(ah, ah + 3); } while (ag === guess);
        let txt = `Zé Gato tinha ${ah}, total ${total}. Ele chutou ${ag}. `;
        if (guess === total) { G.money += bet; txt += `Você acertou! +Rs ${bet}`; AUD.coin(); } else if (ag === total) { G.money -= Math.min(bet, G.money); txt += `Ele acertou. -Rs ${bet}`; } else txt += 'Ninguém acertou. De novo!';
        log.textContent = txt; updM(); row1.textContent = row2.textContent = ''; row1.append(el('button', 'b', G.money >= bet ? 'Outra rodada' : 'Sem dinheiro', () => { if (G.money >= bet) stage1(); })); if (G.money < bet) row1.firstChild.disabled = true;
      };
      stage1();
    });
  }

  /* ---------- TIRO AO ALVO ---------- */
  function alvo(room) {
    let raf = 0, ctx, cv, shots = 10, hits = 0, t0 = 0, done = false; const cans = [];
    open('Tiro ao alvo', b => {
      const info = el('p', '', 'Dez tiros nas latas que cruzam a parede. Toque ou clique em cima de cada uma. 5 acertos paga Rs 15; 8 acertos paga Rs 40.'); const sc = el('p', '', ''); sc.id = 'mgLog';
      cv = el('canvas'); cv.id = 'mgC'; cv.width = 480; cv.height = 200; ctx = cv.getContext('2d'); b.append(info, cv, sc);
      const spawn = () => cans.push({ x: Math.random() < .5 ? -20 : 500, y: R(40, 160), v: (Math.random() < .5 ? 1 : -1) * R(70, 150), r: R(13, 20), hit: 0 });
      cans.length = 0; for (let i = 0; i < 3; i++) { spawn(); cans[i].x = R(40, 440); }
      cv.onpointerdown = e => {
        if (done || shots <= 0) return; const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 480, y = (e.clientY - r.top) / r.height * 200; shots--; AUD.shot('revolver', camera.position, true);
        let ok = false; for (const c of cans) if (!c.hit && Math.hypot(c.x - x, c.y - y) < c.r + 4) { c.hit = 1; ok = true; hits++; break; }
        ctx.fillStyle = ok ? '#ffd45e' : '#fff'; ctx.beginPath(); ctx.arc(x, y, 5, 0, 6.3); ctx.fill();
        if (shots <= 0) setTimeout(end, 500);
      };
      t0 = performance.now(); let last = t0;
      const loop = now => {
        raf = requestAnimationFrame(loop); const dt = Math.min(.05, (now - last) / 1000); last = now;
        ctx.fillStyle = '#8a6a4a'; ctx.fillRect(0, 0, 480, 200); ctx.fillStyle = '#6a4a2a'; for (let i = 0; i < 12; i++) ctx.fillRect(0, i * 17, 480, 2);
        for (const c of cans) { c.x += c.v * dt; if (c.hit) c.y += 220 * dt; if (c.x < -30 || c.x > 510 || c.y > 230) { if (!done) { cans.splice(cans.indexOf(c), 1); spawn(); } continue; }
          ctx.fillStyle = c.hit ? '#a3271c' : '#c9c9c9'; ctx.fillRect(c.x - c.r * .6, c.y - c.r, c.r * 1.2, c.r * 2); ctx.fillStyle = '#7a1d12'; ctx.fillRect(c.x - c.r * .6, c.y - c.r * .3, c.r * 1.2, c.r * .6); }
        sc.textContent = `Tiros: ${shots} · acertos: ${hits}`;
      };
      raf = requestAnimationFrame(loop);
    }, () => cancelAnimationFrame(raf));
    function end() {
      done = true; cancelAnimationFrame(raf); const prize = hits >= 8 ? 40 : hits >= 5 ? 15 : 0; G.money += prize; if (prize) { AUD.coin(); addResp(1); }
      const l = root && root.querySelector('#mgLog'); if (l) l.textContent = `Fim: ${hits}/10 acertos. ` + (prize ? `Prêmio: Rs ${prize}!` : 'Sem prêmio. O dono ri.'); updM();
    }
  }
  return { truco, porrinha, alvo };
})();
