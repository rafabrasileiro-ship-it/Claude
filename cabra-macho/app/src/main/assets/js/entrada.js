/* Cabra Macho — controles: joystick flutuante e arrastar para olhar no celular; teclado e mouse no PC. */
'use strict';

const IN = {
  mx: 0, mz: 0, sprint: false, lookDX: 0, lookDY: 0, fire: false, firePress: false, aim: false, aimHeld: false, aimToggle: false,
  touch: false, lastTouch: 0, q: new Set(), keys: {}, joy: null, look: null, fireLook: null, mouseLocked: false, usedJoy: false,
};
function initInput() {
  const game = $('game'), joy = $('joy'), knob = $('joyK'), canvas = renderer.domElement;
  const onUi = el => el && el.closest && el.closest('button, #shop, #menu, #rot');
  const touchMode = () => { IN.touch = true; IN.lastTouch = performance.now(); document.body.classList.remove('desk'); };
  // ---- toque: metade esquerda anda, direita olha ----
  game.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    touchMode(); if (G.state !== 'play' || onUi(e.target)) return;
    if (e.clientX < innerWidth * .42 && !IN.joy) {
      IN.joy = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
      joy.style.left = e.clientX + 'px'; joy.style.top = e.clientY + 'px'; joy.classList.add('on');
      if (!IN.usedJoy) { IN.usedJoy = true; $('joyHint').hidden = true; }
    } else if (!IN.look) IN.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.preventDefault();
  }, { passive: false });
  window.addEventListener('pointermove', e => {
    if (IN.joy && e.pointerId === IN.joy.id) { IN.joy.x = e.clientX; IN.joy.y = e.clientY; }
    const L = IN.look && e.pointerId === IN.look.id ? IN.look : IN.fireLook && e.pointerId === IN.fireLook.id ? IN.fireLook : null;
    if (L) { IN.lookDX += e.clientX - L.x; IN.lookDY += e.clientY - L.y; L.x = e.clientX; L.y = e.clientY; }
  }, { passive: true });
  const release = e => {
    if (IN.joy && e.pointerId === IN.joy.id) { IN.joy = null; joy.classList.remove('on'); knob.style.transform = ''; }
    if (IN.look && e.pointerId === IN.look.id) IN.look = null;
    if (IN.fireLook && e.pointerId === IN.fireLook.id) { IN.fireLook = null; IN.fire = false; $('bFire').classList.remove('down'); }
  };
  window.addEventListener('pointerup', release); window.addEventListener('pointercancel', release);
  // ---- botões ----
  const btn = (id, down, up) => {
    const el = $(id);
    el.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation(); if (e.pointerType !== 'mouse') touchMode();
      el.classList.add('down'); AUD.init(); down(e);
    });
    const u = e => { el.classList.remove('down'); if (up) up(e); };
    el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u);
    el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') u(e); });
    el.addEventListener('contextmenu', e => e.preventDefault());
  };
  btn('bFire', e => { IN.fire = true; IN.firePress = true; IN.fireLook = { id: e.pointerId, x: e.clientX, y: e.clientY }; },
    e => { IN.fire = false; if (IN.fireLook && IN.fireLook.id === e.pointerId) IN.fireLook = null; });
  btn('bAim', () => { IN.aimToggle = !IN.aimToggle; });
  btn('bReload', () => IN.q.add('reload'));
  btn('bWeap', () => IN.q.add('weapon'));
  btn('bSf', () => IN.q.add('sf'));
  btn('bHorse', () => IN.q.add('horse'));
  btn('bHeal', () => IN.q.add('heal'));
  btn('bCtx', () => IN.q.add('ctx'));
  btn('bCamp', () => IN.q.add('camp'));
  btn('bRoll', () => IN.q.add('roll'));
  btn('bDuck', () => IN.q.add('duck'));
  btn('bTrack', () => IN.q.add('track'));
  btn('pauseB', () => IN.q.add('pause'));
  // ---- mouse ----
  game.addEventListener('mousedown', e => {
    if (G.state !== 'play' || onUi(e.target) || performance.now() - IN.lastTouch < 900) return;
    IN.touch = false; document.body.classList.add('desk'); AUD.init();
    if (!IN.mouseLocked) { if (canvas.requestPointerLock) canvas.requestPointerLock(); return; }
    if (e.button === 0) { IN.fire = true; IN.firePress = true; }
    if (e.button === 2) IN.aimHeld = true;
  });
  window.addEventListener('mouseup', e => { if (e.button === 0) IN.fire = false; if (e.button === 2) IN.aimHeld = false; });
  window.addEventListener('mousemove', e => { if (IN.mouseLocked) { IN.lookDX += e.movementX; IN.lookDY += e.movementY; } });
  document.addEventListener('pointerlockchange', () => {
    IN.mouseLocked = document.pointerLockElement === canvas;
    if (!IN.mouseLocked) { IN.fire = false; IN.aimHeld = false; if (G.state === 'play' && !IN.touch && !G.quietUnlock) IN.q.add('pause'); }
    G.quietUnlock = false;
  });
  game.addEventListener('contextmenu', e => e.preventDefault());
  // ---- teclado ----
  const moveKeys = { KeyW: 1, ArrowUp: 1, KeyS: 1, ArrowDown: 1, KeyA: 1, ArrowLeft: 1, KeyD: 1, ArrowRight: 1, Space: 1 };
  const acts = { KeyR: 'reload', KeyQ: 'sf', KeyE: 'horse', KeyF: 'ctx2', KeyH: 'heal', KeyV: 'track', KeyG: 'drink', KeyC: 'camp', KeyX: 'weapon', KeyJ: 'eat', KeyK: 'raiz', Space: 'roll', KeyZ: 'duck', ControlLeft: 'duck', Digit1: 'w:rifle', Digit2: 'w:revolver', Digit3: 'w:mauser', Digit4: 'w:shotgun', Digit5: 'w:peixeira', Escape: 'pause', KeyP: 'pause' };
  window.addEventListener('keydown', e => {
    if (moveKeys[e.code]) e.preventDefault();
    if (e.repeat) return;
    IN.keys[e.code] = true;
    if (IN.touch && performance.now() - IN.lastTouch > 900) { IN.touch = false; document.body.classList.add('desk'); }
    if (acts[e.code]) IN.q.add(acts[e.code]);
  });
  window.addEventListener('keyup', e => { IN.keys[e.code] = false; });
  window.addEventListener('blur', () => { IN.keys = {}; IN.fire = false; IN.aimHeld = false; });
}
// lê o estado bruto e transforma em comandos do quadro
function inputFrame() {
  let mx = 0, mz = 0, sprint = false;
  if (IN.joy) {
    const R = 52, dx = IN.joy.x - IN.joy.x0, dy = IN.joy.y - IN.joy.y0, L = Math.hypot(dx, dy) || 1e-6, k = Math.min(1, L / R);
    if (k > .12) { mx = dx / L * k; mz = -dy / L * k; }
    sprint = L > R * 1.12;                         // empurrou além da borda: corre
    const kl = Math.min(L, R); $('joyK').style.transform = `translate(${dx / L * kl}px,${dy / L * kl}px)`;
  } else {
    const K = IN.keys;
    mz = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0);
    mx = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0);
    const L = Math.hypot(mx, mz); if (L > 1) { mx /= L; mz /= L; }
    mx *= .9; mz *= .9;                              // teclado: trote; Shift corre
    sprint = !!(K.ShiftLeft || K.ShiftRight);
  }
  IN.mx = mx; IN.mz = mz; IN.sprint = sprint; IN.aim = IN.aimHeld || IN.aimToggle;
}
function inputEndFrame() { IN.lookDX = 0; IN.lookDY = 0; IN.q.clear(); IN.firePress = false; }
function inputReset() {
  IN.joy = null; IN.look = null; IN.fireLook = null; IN.fire = false; IN.aimHeld = false; IN.aimToggle = false; IN.keys = {};
  $('joy').classList.remove('on'); for (const b of document.querySelectorAll('.cb.down')) b.classList.remove('down');
}
