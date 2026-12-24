/* Desenhos em SVG: a mão (qual dedo está onde) e a roleta. */
window.Widgets = (function () {
  "use strict";
  var R = window.Rules;

  /* ---------- mão direita vista de cima (polegar à esquerda) ---------- */
  function handSVG() {
    return '<svg class="hand" viewBox="0 0 100 108" aria-hidden="true">' +
      '<rect class="fg f0" x="11" y="51" width="17" height="44" rx="8.5" transform="rotate(-40 19.5 85)"/>' +
      '<rect class="fg f1" x="27" y="14" width="14.5" height="58" rx="7.25"/>' +
      '<rect class="fg f2" x="43" y="4" width="14.5" height="68" rx="7.25"/>' +
      '<rect class="fg f3" x="59" y="12" width="14.5" height="60" rx="7.25"/>' +
      '<rect class="fg f4" x="75" y="28" width="13.5" height="46" rx="6.75"/>' +
      '<path class="palm" d="M27 66 Q27 56 37 56 L78 56 Q89 58 89 70 L86 90 Q81 106 58 106 Q39 106 30 92 L25 80 Z"/>' +
      "</svg>";
  }
  /* states[f] = {kind:"off"|"idle"|"placed"|"target", color} */
  function paintHand(svg, states) {
    for (var f = 0; f < 5; f++) {
      var el = svg.querySelector(".f" + f), s = states[f] || { kind: "off" };
      var cls = "fg f" + f + " " + s.kind;
      if (el.getAttribute("class") !== cls) el.setAttribute("class", cls);
      el.style.fill = s.color || "";
    }
  }

  /* ---------- roleta ---------- */
  var NS = "http://www.w3.org/2000/svg";
  function xy(a, r) {
    var t = (a * Math.PI) / 180;
    return (Math.sin(t) * r).toFixed(2) + " " + (-Math.cos(t) * r).toFixed(2);
  }
  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function createWheel(host) {
    var needle, wedges, nf = 0, angle = 0, raf = 0, timer = 0;

    function build(n) {
      nf = n; host.innerHTML = ""; wedges = [];
      var svg = el("svg", { viewBox: "-110 -110 220 220" }, host);
      el("circle", { r: 106, fill: "#171742" }, svg);
      el("circle", { r: 100, fill: "#fbfbff" }, svg);
      var group = 360 / n, w = group / 4;
      for (var f = 0; f < n; f++) {
        for (var c = 0; c < 4; c++) {
          var a0 = f * group + c * w, a1 = a0 + w;
          var path = el("path", {
            d: "M0 0 L" + xy(a0, 100) + " A100 100 0 0 1 " + xy(a1, 100) + " Z",
            fill: R.COLORS[c].c, "class": "wedge"
          }, svg);
          wedges.push(path);
          var mid = a0 + w / 2;
          el("circle", { cx: xy(mid, 82).split(" ")[0], cy: xy(mid, 82).split(" ")[1], r: Math.min(10, w * 0.6), fill: R.COLORS[c].c, stroke: "#fff", "stroke-width": 2 }, svg);
        }
        el("line", { x1: 0, y1: 0, x2: xy(f * group, 100).split(" ")[0], y2: xy(f * group, 100).split(" ")[1], stroke: "#171742", "stroke-width": 2.5 }, svg);
        var label = el("text", {
          transform: "rotate(" + (f * group + group / 2) + ") translate(0 -52)",
          "text-anchor": "middle", "class": "wlabel", "font-size": n >= 5 ? 9 : n === 4 ? 10.5 : 12
        }, svg);
        label.textContent = R.FINGERS[f];
      }
      needle = el("g", { "class": "needle" }, svg);
      el("path", { d: "M-7 6 L0 -90 L7 6 Z", fill: "#171742", stroke: "#fff", "stroke-width": 2 }, needle);
      el("circle", { r: 13, fill: "#171742", stroke: "#fff", "stroke-width": 3 }, needle);
      setAngle(angle);
    }
    function setAngle(a) { angle = a; if (needle) needle.setAttribute("transform", "rotate(" + a.toFixed(2) + ")"); }

    function stop() {
      cancelAnimationFrame(raf); clearTimeout(timer); raf = 0;
    }
    /* Gira até o setor (dedo f, cor c) em ms e chama done(). */
    function spin(f, c, ms, onTick, done) {
      stop();
      var group = 360 / nf, w = group / 4;
      var goal = f * group + c * w + w * (0.25 + Math.random() * 0.5);
      var from = angle % 360, delta = ((goal - from) % 360 + 360) % 360 + 720;
      var t0 = performance.now(), sector = -1, finished = false;
      wedges.forEach(function (p) { p.classList.remove("hit"); });
      host.classList.add("spinning");
      function finish() {
        if (finished) return;
        finished = true; stop();
        setAngle(from + delta);
        host.classList.remove("spinning");
        wedges[f * 4 + c].classList.add("hit");
        done();
      }
      function frame(now) {
        var k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
        setAngle(from + delta * e);
        var s = Math.floor((((from + delta * e) % 360) + 360) % 360 / w);
        if (s !== sector) { sector = s; if (onTick) onTick(); }
        if (k < 1) raf = requestAnimationFrame(frame); else finish();
      }
      raf = requestAnimationFrame(frame);
      timer = setTimeout(finish, ms + 250); // garante o fim mesmo se o quadro atrasar
    }

    return { build: build, spin: spin, stop: stop };
  }

  return { handSVG: handSVG, paintHand: paintHand, createWheel: createWheel };
})();
