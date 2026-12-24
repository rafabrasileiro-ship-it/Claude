#version 300 es
precision highp float;
precision highp int;
// Pintura do app multiplataforma (web/iOS/Android via Capacitor). Nasceu do shader do app nativo (shared/res/raw/wall_paint_frag.glsl,
// que continua igual) e acrescenta: uma tinta por superfície (0 parede, 1 teto, 2 piso), a variação quente/fria da luz do cômodo,
// a textura presa à parede (acompanha o movimento da câmera) e o relevo iluminado de lado.

in vec2 vScreenUV;
out vec4 fragColor;

uniform sampler2D uCameraTex;        // quadro da câmera ou foto, "em pé"
uniform sampler2D uWallMaskTex;      // R: quanto pintar
uniform sampler2D uSharesTex;        // R: fração de teto, G: fração de piso (o resto é parede)
uniform sampler2D uPat0;             // relevo do acabamento de cada superfície
uniform sampler2D uPat1;
uniform sampler2D uPat2;

uniform vec2  uCropScale;            // parte visível do quadro (recorte central + zoom)
uniform vec2  uCropOffset;
uniform float uFrameAspect;
uniform vec2  uMaskTexel;
uniform int   uRefine;               // 1 = ajusta a borda da máscara à imagem
uniform int   uMulti;                // 1 = mais de uma superfície em jogo (usa uSharesTex); 0 = só a camada uSingle
uniform int   uSingle;

uniform vec3  uTarget[3];            // cor da tinta (sRGB)
uniform float uLRV[3];
uniform vec3  uMean[3];              // cor média (linear) da superfície original: referência do sombreado e da luz
uniform float uExposure[3];
uniform int   uFinish[3];            // 0 liso, 1 cimento, 2 pedra, 3 perolizado, 4 grafiato, 5 rústica
uniform float uStrength[3];
uniform float uScale[3];

uniform vec3  uAmbientLightTint;
uniform vec3  uWhiteCardCorrection;
uniform float uLocalLight;           // 0..1: quanto da variação quente/fria da luz sobre a parede passa para a tinta
uniform mat3  uPatternM;             // coordenada do quadro -> coordenada presa à cena (rastreador de movimento)

uniform int   uCompareMode;          // 0 pintada, 1 cortina, 2 original, 3 lado a lado
uniform float uSplitX;

// ---------- conversões exatas sRGB <-> linear (IEC 61966-2-1) ----------
vec3 srgbToLinear(vec3 c) {
    vec3 low = c / 12.92;
    vec3 high = pow((c + 0.055) / 1.055, vec3(2.4));
    return mix(low, high, step(vec3(0.04045), c));
}
vec3 linearToSrgb(vec3 c) {
    c = clamp(c, 0.0, 1.0);
    vec3 low = c * 12.92;
    vec3 high = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
    return mix(low, high, step(vec3(0.0031308), c));
}
// ---------- linear <-> Oklab ----------
vec3 linearRgbToOklab(vec3 c) {
    float l = 0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b;
    float m = 0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b;
    float s = 0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b;
    float l_ = pow(max(l, 0.0), 1.0 / 3.0);
    float m_ = pow(max(m, 0.0), 1.0 / 3.0);
    float s_ = pow(max(s, 0.0), 1.0 / 3.0);
    return vec3(
        0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
        1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
        0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_);
}
vec3 oklabToLinearRgb(vec3 lab) {
    float l_ = lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z;
    float m_ = lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z;
    float s_ = lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z;
    float l = l_ * l_ * l_;
    float m = m_ * m_ * m_;
    float s = s_ * s_ * s_;
    return vec3(
        +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s);
}
float lumaLinear(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }


vec3 camAt(vec2 u) { return texture(uCameraTex, u).rgb; }
vec3 maskAt(vec2 u) { return vec3(texture(uWallMaskTex, u).r, uMulti == 1 ? texture(uSharesTex, u).rg : vec2(0.0)); }

// Máscara (x) e frações teto/piso (yz) ajustadas à imagem: filtro bilateral conjunto 5x5. Vizinhos de cor parecida com a do pixel
// pesam mais, então a borda "gruda" nas arestas reais (moldura, batente, encontro da parede com o teto).
vec3 refinedMask(vec2 uv, vec3 camCenter) {
    vec3 m0 = maskAt(uv);
    if (uRefine == 0) return m0;
    vec2 r = uMaskTexel * 5.0;
    vec3 a = maskAt(uv + vec2(r.x, 0.0)), b = maskAt(uv - vec2(r.x, 0.0));
    vec3 c = maskAt(uv + vec2(0.0, r.y)), d = maskAt(uv - vec2(0.0, r.y));
    vec3 span = max(max(m0, a), max(b, max(c, d))) - min(min(m0, a), min(b, min(c, d)));
    if (max(span.x, max(span.y, span.z)) < 0.03) return m0;      // miolo: nada a ajustar, só as bordas pagam as 25 amostras
    vec3 sum = vec3(0.0);
    float wsum = 0.0;
    for (int dy = -2; dy <= 2; dy++) {
        for (int dx = -2; dx <= 2; dx++) {
            vec2 o = uv + vec2(float(dx), float(dy)) * uMaskTexel * 2.0;
            vec3 e = camAt(o) - camCenter;
            float w = exp(-dot(e, e) / (2.0 * 0.07 * 0.07)) * exp(-float(dx * dx + dy * dy) / 6.0);
            sum += maskAt(o) * w;
            wsum += w;
        }
    }
    return wsum > 1e-4 ? sum / wsum : m0;
}

float patAt(int k, vec2 p) {
    if (k == 0) return texture(uPat0, p).r;
    if (k == 1) return texture(uPat1, p).r;
    return texture(uPat2, p).r;
}

/** Tinta k (linear) sobre o pixel: LRV da tinta x luz do cômodo x sombra da superfície original. */
vec3 paintLayer(int k, vec3 camLin, float camY, vec2 uv) {
    vec3 mean = uMean[k] * uWhiteCardCorrection;
    float shading = clamp(camY / max(lumaLinear(mean), 0.10), 0.18, 1.65);
    vec3 targetLin = srgbToLinear(uTarget[k]);
    vec3 lab = linearRgbToOklab(targetLin);
    float physY = clamp(uLRV[k] * uExposure[k] * shading, 0.015, 0.98);
    float lRatio = pow(physY / max(lumaLinear(targetLin), 0.01), 1.0 / 3.0);
    float chromaK = clamp(0.65 + 0.35 * shading, 0.55, 1.05);
    vec3 p = max(oklabToLinearRgb(vec3(clamp(lab.x * lRatio, 0.08, 0.99), lab.yz * chromaK)), vec3(0.0));

    // A luminária deixa um pedaço da parede mais quente, a janela deixa outro mais frio. Só o eixo quente-frio (vermelho x azul) conta:
    // uma mancha verde ou rosa da parede antiga é tinta velha, não luz, e não deve aparecer na tinta nova.
    float warm = 0.5 * (log(max(camLin.r, 1e-3) / max(mean.r, 1e-3)) - log(max(camLin.b, 1e-3) / max(mean.b, 1e-3)));
    warm = clamp(warm, -0.35, 0.35) * uLocalLight * smoothstep(0.01, 0.06, camY);
    vec3 tint = vec3(exp(warm), 1.0, exp(-warm));
    float y0 = lumaLinear(p);
    p *= tint;
    p *= y0 / max(lumaLinear(p), 1e-4);                          // muda a temperatura, não a claridade

    int f = uFinish[k];
    if (f > 0) {
        vec2 puv = (uPatternM * vec3(uv, 1.0)).xy * vec2(uFrameAspect, 1.0) * uScale[k];
        float h0 = patAt(k, puv), pat = h0 - 0.5;
        float relief = h0 - patAt(k, puv + vec2(0.0045, 0.0060));    // diferença para o vizinho: o lado virado para a luz clareia
        float s = uStrength[k];
        if (f == 1) p *= 1.0 + pat * s;
        else if (f == 2) p *= 1.0 + (pat * 0.8 + relief * 0.9) * s;
        else if (f == 3) p = (p + vec3(smoothstep(0.85, 1.45, shading) * 0.08) * uAmbientLightTint) * (1.0 + (pat * 0.4 + relief * 0.5) * s);
        else p *= 1.0 + (pat * 0.9 + relief * 1.3) * s;
    }
    return p * uAmbientLightTint;
}

// Muito mais escuro que a superfície (menos de ~6% da luz média dela) quase nunca é sombra: é TV, luminária, tomada preta que o modelo
// confundiu. Não recebe tinta. Medido em 141 interiores do ADE20K: tira 6% da tinta errada e custa menos de 2% da parede certa.
// Em superfície que já é escura a comparação não diz nada, então a regra se desliga.
float notObject(int k, float camY) {
    float y = lumaLinear(uMean[k] * uWhiteCardCorrection);
    return mix(1.0, smoothstep(0.03, 0.08, camY / max(y, 1e-3)), smoothstep(0.08, 0.14, y));
}

vec3 painted(vec3 cam, vec2 uv) {
    vec3 m = refinedMask(uv, cam);
    if (m.x < 0.004) return cam;
    vec3 raw = srgbToLinear(cam), camLin = raw * uWhiteCardCorrection;
    float camY = lumaLinear(camLin);
    vec3 p;
    float keep;
    if (uMulti == 0) { p = paintLayer(uSingle, camLin, camY, uv); keep = notObject(uSingle, camY); }
    else {
        float c = smoothstep(0.38, 0.62, m.y), f = smoothstep(0.38, 0.62, m.z), w = max(0.0, 1.0 - c - f), t = w + c + f;
        p = vec3(0.0);
        if (w > 0.004) p += paintLayer(0, camLin, camY, uv) * w;
        if (c > 0.004) p += paintLayer(1, camLin, camY, uv) * c;
        if (f > 0.004) p += paintLayer(2, camLin, camY, uv) * f;
        p /= t;
        keep = notObject(c > f && c > w ? 1 : f > w ? 2 : 0, camY);
    }
    return linearToSrgb(mix(raw, p, m.x * keep));
}

void main() {
    if (uCompareMode == 3) {                          // lado a lado: mesmo trecho central
        bool right = vScreenUV.x >= 0.5;
        vec2 suv = uCropOffset + vec2((right ? vScreenUV.x - 0.5 : vScreenUV.x) + 0.25, vScreenUV.y) * uCropScale;
        vec3 cam = camAt(suv);
        fragColor = vec4(right ? painted(cam, suv) : cam, 1.0);
        return;
    }
    vec2 uv = uCropOffset + vScreenUV * uCropScale;
    vec3 cam = camAt(uv);
    bool original = uCompareMode == 2 || (uCompareMode == 1 && vScreenUV.x < uSplitX);
    fragColor = vec4(original ? cam : painted(cam, uv), 1.0);
}
