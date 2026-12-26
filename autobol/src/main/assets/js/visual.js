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
    id: 'coliseu', exposicao: 0.72, ambiente: 0.95, detEscala: 0.25, emissao: 5, rede: '#efe6d2', torcida: 'romanos', goleiro: 'gladiador',
    ceu: { tipo: 'foto', gira: 0.30, ganho: 1.0, horizonte: '#c9a487' },
    nevoa: { cor: '#e0b48c', dens: 0.0030, max: 0.55 },
    poeira: '#d8b482', marca: '#5e4022', sujeira: ['#a38c6a', 0.52],
    chao: {
      a: '#8f6236', b: '#e3bf8a', linha: '#fbf3df', forca: 0.86, escala: 5.2, relevo: 2.3,
      // areia pisada: manchas úmidas e secas, sulcos do ancinho que pegam a luz de lado e pedrinhas
      glsl: `vec3 m1 = texture2D(uPiso, p * 0.027 + 0.31).rgb, m2 = texture2D(uPiso, p.yx * 0.0093 + 0.77).rgb; float mancha = (m1.b - 0.5) * 1.1 + (m2.b - 0.5) * 1.3, umida = smoothstep(0.02, 0.46, mancha);
        cor = mix(uCorA, uCorB, clamp(lum * 1.75 - 0.36, 0.0, 1.0)); cor *= mix(vec3(1.05, 1.03, 1.0), vec3(0.66, 0.60, 0.55), umida * 0.75) * (1.0 - mancha * 0.10);
        float curva = length(p * vec2(1.0, 0.72)) + (m1.r - 0.5) * 2.4 + (m2.g - 0.5) * 5.0, sulco = curva * 5.2, some = 1.0 - smoothstep(0.35, 1.4, fwidth(sulco)); some *= smoothstep(-0.30, 0.12, m1.g - 0.5 + mancha * 0.4);
        r += normalize(p + 0.001) * cos(sulco) * 0.085 * some; cor *= 1.0 + 0.055 * sin(sulco) * some;
        cor = mix(cor, vec3(0.33, 0.28, 0.22) * (0.7 + 0.9 * a.b), smoothstep(0.80, 0.90, a.b) * 0.55);
        li *= smoothstep(0.26, 0.50, a.b * 0.6 + b.b * 0.4 + 0.06) * (1.0 - 0.35 * smoothstep(0.1, 0.4, mancha)); cor = mix(cor, uLinha, li * uLinhaF); r *= 1.0 - li * 0.5;`,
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
    id: 'maracana', exposicao: 0.76, ambiente: 1.0, detEscala: 0.3, emissao: 3, rede: '#ffffff', torcida: 'brasil', goleiro: 'goleiro',
    ceu: { tipo: 'foto', gira: 0.10, ganho: 1.0, horizonte: '#a9c4d8' },
    nevoa: { cor: '#a3c0dc', dens: 0.0016, max: 0.6 },
    poeira: '#7fae55', marca: '#2f4a1c', sujeira: ['#4d4a26', 0.60],
    chao: {
      a: '#1c2f13', b: '#7b9c47', linha: '#f4f4ee', forca: 0.86, escala: 3.4, relevo: 1.5,
      // grama de verdade: as faixas do corte só mudam de tom porque a folha tomba para um lado, então dependem de onde se olha
      glsl: `float fx = smoothstep(0.46, 0.54, abs(fract(p.y / 11.1 + 0.25) - 0.5) * 2.0) * 2.0 - 1.0, fy = smoothstep(0.46, 0.54, abs(fract(p.x / 11.33 + 0.25) - 0.5) * 2.0) * 2.0 - 1.0; vec2 vh = normalize(v.xz + 0.0001);
        vec3 m1 = texture2D(uPiso, p * 0.031 + 0.17).rgb, m2 = texture2D(uPiso, p.yx * 0.0117 + 0.61).rgb; float mancha = (m1.b - 0.5) * 0.9 + (m2.b - 0.5) * 1.1, rente = 1.0 - max(0.0, -v.y);
        cor = mix(uCorA, uCorB, clamp(lum * 1.45 - 0.22, 0.0, 1.0)); cor *= mix(vec3(1.0), vec3(1.16, 1.0, 0.74), clamp(mancha * 1.6 + 0.25, 0.0, 1.0)) * (1.0 + mancha * 0.30);
        cor *= 1.0 + (0.22 * fx * vh.y * (abs(vh.y) * 0.5 + 0.5) + 0.05 * fy * vh.x) * (0.45 + 0.55 * rente) + 0.06 * fx;
        // pisado: na boca dos gols, na marca do pênalti e no meio
        float gol = length(vec2(p.x * 0.55, max(0.0, uCampo.y - 1.6 - abs(p.y)))), pisado = max(1.0 - smoothstep(0.5, 4.6, gol), max(0.55 * (1.0 - smoothstep(0.2, 1.5, length(vec2(p.x, abs(p.y) - (uCampo.y - 10.95))))), 0.45 * (1.0 - smoothstep(0.3, 2.6, length(p)))));
        pisado = clamp(pisado * 1.3 - 0.55 + (m1.b - 0.5) * 1.6 + (lum - 0.5) * 1.2, 0.0, 1.0) * step(0.001, pisado); cor = mix(cor, mix(vec3(0.085, 0.060, 0.034), vec3(0.21, 0.155, 0.092), lum), pisado * 0.72);
        cor = mix(cor, uLinha * (0.62 + 0.55 * lum), li * uLinhaF * smoothstep(0.10, 0.34, a.b + 0.08) * (1.0 - pisado * 0.45));`,
    },
    placar: { luz: 1.5, ...painel({ fundo: '#07140c', texto: '#ffe14a', azul: '#6fb1ff', vermelho: '#ff7466', brilho: 8 }) },
  },
  toquio: {
    id: 'toquio', exposicao: 1.0, ambiente: 1.25, detEscala: 0.35, emissao: 3.2, placasLuz: 1.7, rede: '#bfe9ff', torcida: 'toquio', goleiro: 'robo',
    ceu: { tipo: 'noite' },
    nevoa: { cor: '#2a1236', dens: 0.0042, max: 0.75 },
    poeira: '#8fa6c8', marca: '#05060a', sujeira: ['#2a2c31', 0.42],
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
    poeira: '#e8f4ff', marca: '#cfe6f5', sujeira: ['#cfdde8', 0.55],
    chao: {
      a: '#1c5877', b: '#d6eef8', linha: '#c8202f', forca: 0.8, escala: 9, relevo: 0.35, reflexo: 0.8,
      glsl: `li = 1.0 - smoothstep(0.30 - fwidth(ld), 0.30 + fwidth(ld), ld); float q = clamp(lum * 1.9 - 0.55, 0.0, 1.0); cor = mix(uCorA, uCorB, q * q * 0.75 + 0.10); float neve = smoothstep(0.52, 0.74, b.b * 0.7 + a.b * 0.35 + 0.02); cor = mix(cor, vec3(0.80, 0.90, 1.0), neve * 0.60);
        vec3 lc = abs(p.y) < 1.0 || length(p) < 10.0 ? vec3(0.80, 0.03, 0.06) : vec3(0.03, 0.12, 0.70); cor = mix(cor, lc, li * 0.9); gloss = 1.0 + neve * 3.0; bri = 1.2 * (1.0 - neve);`,
    },
    placar: { luz: 1.6, ...painel({ fundo: '#0b2236', texto: '#ffffff', azul: '#7cc4ff', vermelho: '#ff8a7a', brilho: 8 }) },
  },
  lua: {
    id: 'lua', exposicao: 0.64, ambiente: 0.9, detEscala: 0.22, emissao: 3, placasLuz: 0.5, rede: '#dfe8f2', torcida: 'lua', goleiro: 'astronauta',
    ceu: { tipo: 'lua' },
    nevoa: { cor: '#0a0b10', dens: 0.0010, max: 0.35 },
    poeira: '#b9b6ae', marca: '#3b3a38', sujeira: ['#77746d', 0.66],
    chao: {
      a: '#4f4e4d', b: '#b4b1aa', linha: '#ffd23a', forca: 0.85, escala: 9, relevo: 2.4,
      glsl: `li = 1.0 - smoothstep(0.24 - fwidth(ld), 0.24 + fwidth(ld), ld); cor = mix(uCorA, uCorB, clamp(lum * 1.15 - 0.08, 0.0, 1.0)); li *= smoothstep(0.16, 0.40, a.b * 0.55 + b.b * 0.45 + 0.05); cor = mix(cor, uLinha, li * 0.95);`,
    },
    placar: { luz: 1.8, ...painel({ fundo: '#0a0d12', texto: '#e9fff8', azul: '#7fb4ff', vermelho: '#ff8a6b', brilho: 10 }) },
  },
};
