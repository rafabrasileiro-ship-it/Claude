#version 300 es
precision highp float;
precision highp int;

in vec2 vScreenUV;
out vec4 fragColor;

uniform sampler2D uCameraTex;        // frame RGBA da câmera (orientação do sensor)
uniform sampler2D uWallMaskTex;      // máscara da parede, canal R, já na orientação "em pé"
uniform sampler2D uFinishPatternTex; // textura tileável (relevo do acabamento)

uniform int   uRotation;             // 0,1,2,3 = 0/90/180/270° horário (rotationDegrees do frame)
uniform vec2  uCropScale;            // parte visível do frame "em pé" (center-crop na tela)
uniform vec2  uCropOffset;
uniform float uFrameAspect;          // largura/altura do frame em pé
uniform vec2  uMaskTexel;            // 1/tamanho da máscara
uniform int   uRefine;               // 1 = refina bordas da máscara guiado pela imagem

uniform vec3  uTargetColorSRGB;
uniform float uTargetLRV;            // 0.05..0.95
uniform float uWallMeanLuma;         // luminância linear média da parede detectada
uniform vec3  uAmbientLightTint;     // cor da luz do cômodo (luma 1.0)
uniform float uAmbientExposure;      // 0.6..1.3
uniform vec3  uWhiteCardCorrection;  // ganho de calibração (1,1,1 = sem calibração)

uniform int   uFinishType;           // 0 liso, 1 cimento, 2 pedra/mineral, 3 perolizado, 4 grafiato, 5 rústica
uniform float uPatternStrength;
uniform float uPatternScale;

uniform int   uCompareMode;          // 0 pintada, 1 cortina, 2 original, 3 lado a lado
uniform float uSplitX;               // posição da cortina (0..1, em coordenadas de tela)
uniform float uPaintOpacity;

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

// Coordenada "em pé" (0..1, y para baixo) -> coordenada de textura no buffer do sensor.
vec2 uprightToSrc(vec2 u) {
    if (uRotation == 1) return vec2(u.y, 1.0 - u.x);
    if (uRotation == 2) return vec2(1.0 - u.x, 1.0 - u.y);
    if (uRotation == 3) return vec2(1.0 - u.y, u.x);
    return u;
}
vec3 camAt(vec2 u) { return texture(uCameraTex, uprightToSrc(u)).rgb; }

// Upsampling da máscara guiado pela imagem (filtro bilateral conjunto 5x5):
// vizinhos de cor parecida com o pixel central pesam mais, então a borda da
// máscara "gruda" nas arestas reais (moldura de quadro, batente, tomada).
float wallMaskAt(vec2 uv, vec3 camCenter) {
    float m0 = texture(uWallMaskTex, uv).r;
    if (uRefine == 0) return m0;
    // Interior (máscara uniforme ao redor): nada a refinar. Só as bordas pagam as 25 amostras.
    vec2 r = uMaskTexel * 5.0;
    float a = texture(uWallMaskTex, uv + vec2(r.x, 0.0)).r;
    float b = texture(uWallMaskTex, uv - vec2(r.x, 0.0)).r;
    float c = texture(uWallMaskTex, uv + vec2(0.0, r.y)).r;
    float d = texture(uWallMaskTex, uv - vec2(0.0, r.y)).r;
    float lo = min(min(m0, a), min(b, min(c, d)));
    float hi = max(max(m0, a), max(b, max(c, d)));
    if (hi - lo < 0.03) return m0;
    float sum = 0.0, wsum = 0.0;
    for (int dy = -2; dy <= 2; dy++) {
        for (int dx = -2; dx <= 2; dx++) {
            vec2 o = uv + vec2(float(dx), float(dy)) * uMaskTexel * 2.0;
            vec3 cn = camAt(o);
            vec3 d = cn - camCenter;
            float wr = exp(-dot(d, d) / (2.0 * 0.07 * 0.07));
            float ws = exp(-float(dx * dx + dy * dy) / 6.0);
            float w = wr * ws;
            sum += texture(uWallMaskTex, o).r * w;
            wsum += w;
        }
    }
    return wsum > 1e-4 ? sum / wsum : m0;
}

vec3 applyVivacrilPaint(vec3 camSRGB, vec2 uv, float mask) {
    // 1. Câmera em linear (+ ganho opcional da folha branca)
    vec3 camLin = srgbToLinear(camSRGB) * uWhiteCardCorrection;
    float camY = lumaLinear(camLin);

    // 2. Mapa relativo de sombra e microtextura da parede original
    float safeMean = max(uWallMeanLuma, 0.10);
    float shadingFactor = clamp(camY / safeMean, 0.18, 1.65);

    // 3. Cor alvo em linear e Oklab
    vec3 targetLin = srgbToLinear(uTargetColorSRGB);
    vec3 targetLab = linearRgbToOklab(targetLin);

    // 4. Luminância física: LRV da tinta x luz do cômodo x sombra da parede
    float targetY = max(lumaLinear(targetLin), 0.01);
    float physY = clamp(uTargetLRV * uAmbientExposure * shadingFactor, 0.015, 0.98);
    float lRatio = pow(physY / targetY, 1.0 / 3.0);
    float chromaK = clamp(0.65 + 0.35 * shadingFactor, 0.55, 1.05);
    vec3 paintedLab = vec3(clamp(targetLab.x * lRatio, 0.08, 0.99),
                           targetLab.y * chromaK, targetLab.z * chromaK);
    vec3 paintedLin = max(oklabToLinearRgb(paintedLab), vec3(0.0));

    // 5. Acabamento (textura / brilho)
    if (uFinishType > 0) {
        vec2 puv = vec2(uv.x * uFrameAspect, uv.y) * uPatternScale;
        float pat = texture(uFinishPatternTex, puv).r - 0.5;
        if (uFinishType == 1) {
            paintedLin *= (1.0 + pat * uPatternStrength);
        } else if (uFinishType == 2) {
            paintedLin *= (1.0 + pat * (uPatternStrength * 1.35));
        } else if (uFinishType == 3) {
            float sheen = smoothstep(0.85, 1.45, shadingFactor) * 0.08;
            paintedLin += vec3(sheen) * uAmbientLightTint;
            paintedLin *= (1.0 + pat * (uPatternStrength * 0.5));
        } else {
            // 4 = grafiato (riscos) e 5 = rústica: relevo claro/escuro
            paintedLin *= (1.0 + pat * uPatternStrength * 1.6);
        }
    }

    // 6. Cor da luz do cômodo
    paintedLin *= uAmbientLightTint;

    // 7. Mistura pela máscara refinada
    vec3 finalLin = mix(srgbToLinear(camSRGB), paintedLin, mask * uPaintOpacity);
    return linearToSrgb(finalLin);
}

void main() {
    vec2 uv = uCropOffset + vScreenUV * uCropScale;   // coordenada no frame em pé

    if (uCompareMode == 3) {                          // lado a lado: mesmo trecho central
        bool right = vScreenUV.x >= 0.5;
        float sx = (right ? vScreenUV.x - 0.5 : vScreenUV.x) + 0.25;
        vec2 suv = uCropOffset + vec2(sx, vScreenUV.y) * uCropScale;
        vec3 cam = camAt(suv);
        if (!right) { fragColor = vec4(cam, 1.0); return; }
        fragColor = vec4(applyVivacrilPaint(cam, suv, wallMaskAt(suv, cam)), 1.0);
        return;
    }

    vec3 cam = camAt(uv);
    if (uCompareMode == 2 || (uCompareMode == 1 && vScreenUV.x < uSplitX)) {
        fragColor = vec4(cam, 1.0);
        return;
    }
    fragColor = vec4(applyVivacrilPaint(cam, uv, wallMaskAt(uv, cam)), 1.0);
}
