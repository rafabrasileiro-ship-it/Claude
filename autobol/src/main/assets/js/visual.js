// A cara de cada estádio: céu, chão, linhas, neblina, exposição, placar. Os números de jogo ficam em dados.js.

const ROMANOS = ['—', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];
const romano = n => ROMANOS[n] || String(n);

/** Placar eletrônico comum: nomes dos lados, gols grandes e tempo no meio. relogio diz onde e como o tempo aparece (y a partir do alto, em 204). */
function painel({ fundo, texto, azul, vermelho, fonte = "'Barlow Condensed'", brilho = 0 }) {
  return { relogio: { y: 110, corpo: 88, cor: texto, fonte, brilho }, desenha(g, w, h, d) {
    g.shadowBlur = 0; g.fillStyle = fundo; g.fillRect(0, 0, w, h); g.textBaseline = 'middle'; g.textAlign = 'center';
    const T = (t, x, y, tam, cor, peso = 800) => { g.font = `${peso} ${tam}px ${fonte}`; g.fillStyle = cor; g.shadowColor = cor; g.shadowBlur = brilho; g.fillText(t, x, y); };
    T(d.nomes[0], 170, h / 2 + 6, 92, azul); T(d.nomes[1], w - 170, h / 2 + 6, 92, vermelho);
    T(String(d.placar[0]), 382, h / 2 + 8, 176, texto); T(String(d.placar[1]), w - 382, h / 2 + 8, 176, texto);
  } };
}

export const VISUAL = {
  coliseu: {
    id: 'coliseu', exposicao: 0.92, ambiente: 0.95, detEscala: 0.25, emissao: 5, rede: '#efe6d2', torcida: 'romanos', goleiro: 'gladiador',
    ceu: { tipo: 'foto', gira: 0.30, ganho: 1.0, horizonte: '#c9a487' },
    nevoa: { cor: '#e0b48c', dens: 0.0030, max: 0.55 },
    poeira: '#d8b482', marca: '#5e4022',
    chao: {
      a: '#a9753f', b: '#e8c48c', linha: '#fbf3df', forca: 0.9, escala: 7, relevo: 2.1,
      glsl: `float m = smoothstep(0.35, 0.65, b.b); cor = mix(uCorA, uCorB, clamp(lum * 1.7 - 0.32, 0.0, 1.0)) * (0.9 + 0.2 * m);
        li *= smoothstep(0.30, 0.52, a.b * 0.6 + b.b * 0.4 + 0.06); cor = mix(cor, uLinha, li * uLinhaF); r *= 1.0 - li * 0.5;`,
    },
    placar: { luz: 1.0, relogio: { y: 160, corpo: 58, cor: '#3b1d10', fonte: "'Cinzel'", contorno: 0.055 }, desenha(g, w, h, d) {
      const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#f1e6cf'); f.addColorStop(1, '#d8c6a0'); g.fillStyle = f; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#a27c45'; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16);
      g.textBaseline = 'middle'; g.textAlign = 'center'; g.lineJoin = 'round';
      const T = (t, x, y, tam, cor, larg) => { g.font = `700 ${tam}px 'Cinzel'`; g.fillStyle = g.strokeStyle = cor; g.lineWidth = tam * 0.055; g.strokeText(t, x, y, larg); g.fillText(t, x, y, larg); };
      T(d.nomes[0], 182, h / 2 + 4, 84, '#0f2f8f', 310); T(d.nomes[1], w - 182, h / 2 + 4, 84, '#96080f', 310);
      T(romano(d.placar[0]), w / 2 - 92, h / 2 - 20, 142, '#0f2f8f', 150); T(romano(d.placar[1]), w / 2 + 92, h / 2 - 20, 142, '#96080f', 150);
    } },
  },
  maracana: {
    id: 'maracana', exposicao: 0.95, ambiente: 1.0, detEscala: 0.3, emissao: 3, rede: '#ffffff', torcida: 'brasil', goleiro: 'goleiro',
    ceu: { tipo: 'foto', gira: 0.10, ganho: 1.0, horizonte: '#a9c4d8' },
    nevoa: { cor: '#a3c0dc', dens: 0.0016, max: 0.6 },
    poeira: '#7fae55', marca: '#2f4a1c',
    chao: {
      a: '#1a4a12', b: '#568f2b', linha: '#ffffff', forca: 0.92, escala: 5.5, relevo: 1.3,
      glsl: `float fx = smoothstep(0.47, 0.53, abs(fract(p.y / 11.1 + 0.25) - 0.5) * 2.0 ), fy = smoothstep(0.47, 0.53, abs(fract(p.x / 11.33 + 0.25) - 0.5) * 2.0);
        cor = mix(uCorA, uCorB, clamp(lum * 1.5 - 0.25, 0.0, 1.0)) * mix(0.80, 1.14, fx) * mix(0.95, 1.04, fy);
        cor = mix(cor, uLinha, li * uLinhaF * smoothstep(0.12, 0.3, a.b + 0.1));`,
    },
    placar: { luz: 1.5, ...painel({ fundo: '#07140c', texto: '#ffe14a', azul: '#6fb1ff', vermelho: '#ff7466', brilho: 8 }) },
  },
  toquio: {
    id: 'toquio', exposicao: 1.0, ambiente: 1.25, detEscala: 0.35, emissao: 3.2, placasLuz: 1.7, rede: '#bfe9ff', torcida: 'toquio', goleiro: 'robo',
    ceu: { tipo: 'noite' },
    nevoa: { cor: '#2a1236', dens: 0.0042, max: 0.75 },
    poeira: '#8fa6c8', marca: '#05060a',
    chao: {
      a: '#0b0d16', b: '#1c2030', linha: '#8ff2ff', forca: 1, escala: 6, relevo: 0.25, reflexo: 1.0,
      glsl: `cor = mix(uCorA, uCorB, lum); vec2 gr = abs(fract(p / 4.0) - 0.5) * 4.0; float q = min(gr.x, gr.y), wq = fwidth(p.x) + fwidth(p.y);
        vec3 tom = mix(vec3(0.08, 0.75, 1.0), vec3(1.0, 0.13, 0.45), smoothstep(6.0, -6.0, p.y));
        emi = tom * (0.10 * (1.0 - smoothstep(0.02, 0.03 + wq, q)) + 0.012 / (0.10 + q));
        float viva = 0.85 + 0.15 * sin(uT * 2.0 + p.y * 0.12); emi += mix(tom, vec3(1.0), 0.45) * li * 2.1 * viva + tom * exp(-ld * 1.9) * 0.34 * viva; gloss = 0.5; bri = 0.5;`,
    },
    placar: { luz: 2.2, ...painel({ fundo: '#05060c', texto: '#ffffff', azul: '#39d5ff', vermelho: '#ff4a86', brilho: 16 }) },
  },
  antartida: {
    id: 'antartida', exposicao: 1.12, ambiente: 1.15, detEscala: 0.3, emissao: 1.7, placasLuz: 0.18, rede: '#ffffff', torcida: 'pinguins', goleiro: 'pinguim',
    ceu: { tipo: 'aurora' },
    nevoa: { cor: '#4d6a92', dens: 0.0026, max: 0.62 },
    poeira: '#e8f4ff', marca: '#cfe6f5',
    chao: {
      a: '#1c5877', b: '#d6eef8', linha: '#c8202f', forca: 0.8, escala: 9, relevo: 0.35, reflexo: 0.8,
      glsl: `li = 1.0 - smoothstep(0.30 - fwidth(ld), 0.30 + fwidth(ld), ld); float q = clamp(lum * 1.9 - 0.55, 0.0, 1.0); cor = mix(uCorA, uCorB, q * q * 0.75 + 0.10); float neve = smoothstep(0.52, 0.74, b.b * 0.7 + a.b * 0.35 + 0.02); cor = mix(cor, vec3(0.80, 0.90, 1.0), neve * 0.60);
        vec3 lc = abs(p.y) < 1.0 || length(p) < 10.0 ? vec3(0.80, 0.03, 0.06) : vec3(0.03, 0.12, 0.70); cor = mix(cor, lc, li * 0.9); gloss = 1.0 + neve * 3.0; bri = 1.2 * (1.0 - neve);`,
    },
    placar: { luz: 1.6, ...painel({ fundo: '#0b2236', texto: '#ffffff', azul: '#7cc4ff', vermelho: '#ff8a7a', brilho: 8 }) },
  },
  lua: {
    id: 'lua', exposicao: 0.80, ambiente: 0.9, detEscala: 0.22, emissao: 3, placasLuz: 0.5, rede: '#dfe8f2', torcida: 'lua', goleiro: 'astronauta',
    ceu: { tipo: 'lua' },
    nevoa: { cor: '#0a0b10', dens: 0.0010, max: 0.35 },
    poeira: '#b9b6ae', marca: '#3b3a38',
    chao: {
      a: '#4f4e4d', b: '#b4b1aa', linha: '#ffd23a', forca: 0.85, escala: 9, relevo: 2.4,
      glsl: `li = 1.0 - smoothstep(0.24 - fwidth(ld), 0.24 + fwidth(ld), ld); cor = mix(uCorA, uCorB, clamp(lum * 1.15 - 0.08, 0.0, 1.0)); li *= smoothstep(0.16, 0.40, a.b * 0.55 + b.b * 0.45 + 0.05); cor = mix(cor, uLinha, li * 0.95);`,
    },
    placar: { luz: 1.8, ...painel({ fundo: '#0a0d12', texto: '#e9fff8', azul: '#7fb4ff', vermelho: '#ff8a6b', brilho: 10 }) },
  },
};
