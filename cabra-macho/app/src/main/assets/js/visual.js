/* Cabra Macho — núcleo visual: neblina com espalhamento do sol, texturas procedurais geradas na GPU
   (cor + relevo + normais) e pós-processamento HDR (oclusão, brilho, raios de sol, gradação de cor, FXAA). */
'use strict';

/* ---------- neblina em espaço linear, antes do mapeamento de tons, tingida pelo sol ---------- */
(() => {
  for (const k in THREE.ShaderLib) {
    const s = THREE.ShaderLib[k]; if (!s.fragmentShader) continue;
    s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', '').replace('#include <tonemapping_fragment>', '#include <fog_fragment>\n#include <tonemapping_fragment>');
  }
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
    float fogK = 1. - exp(-2.2 * pow(max(fogDepth - fogNear, 0.) / fogFar, 1.35)); vec3 fogC = fogColor;
    #if defined(PHONG) && NUM_DIR_LIGHTS > 0
      fogC += directionalLights[0].color * pow(max(dot(normalize(-vViewPosition), directionalLights[0].direction), 0.), 6.) * .13;
    #endif
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogC, fogK);
  #endif`;
})();

/* ---------- renderizador ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.domElement.className = 'gl';
$('game').prepend(renderer.domElement);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const VIS = { time: { value: 0 }, wet: { value: 0 }, wind: { value: 1 }, lite: matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent) };

/* ---------- passe de tela cheia ---------- */
const FSQ = (() => {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const m = new THREE.Mesh(g, null); m.frustumCulled = false; const sc = new THREE.Scene(); sc.add(m); const cam = new THREE.Camera();
  return { draw(mat, target) { m.material = mat; const a = renderer.shadowMap.autoUpdate, n = renderer.shadowMap.needsUpdate; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false; renderer.setRenderTarget(target); renderer.render(sc, cam); renderer.shadowMap.autoUpdate = a; renderer.shadowMap.needsUpdate = n; } };
})();
const FSV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
function fsMat(frag, uniforms, defines) { return new THREE.ShaderMaterial({ vertexShader: FSV, fragmentShader: 'varying vec2 vUv;\n' + frag, uniforms, defines: defines || {}, depthTest: false, depthWrite: false, toneMapped: false }); }

/* ---------- texturas procedurais (todas repetem sem emenda) ---------- */
const NOISE_GLSL = `
float h1(vec2 p, float per){ p = mod(p, per); vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h2(vec2 p, float per){ return vec2(h1(p, per), h1(p + 71.7, per)); }
float vn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h1(i,per), h1(i+vec2(1,0),per), f.x), mix(h1(i+vec2(0,1),per), h1(i+vec2(1,1),per), f.x), f.y); }
float fb(vec2 p, float per, int o){ float s=0., a=.5, n=0.; for(int i=0;i<8;i++){ if(i>=o) break; s+=a*vn(p,per); n+=a; a*=.5; p=p*2.+vec2(17.,9.); per*=2.; } return s/n; }
float rid(vec2 p, float per, int o){ float s=0., a=.5, n=0.; for(int i=0;i<8;i++){ if(i>=o) break; s+=a*(1.-abs(2.*vn(p,per)-1.)); n+=a; a*=.5; p=p*2.+vec2(5.,13.); per*=2.; } return s/n; }
// voronoi: x = distância ao centro, y = distância à borda, z = id
vec3 vor(vec2 p, float per){ vec2 n=floor(p), f=fract(p); float d1=9., d2=9., id=0.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j), o=h2(n+g,per)*.8+.1, r=g+o-f; float d=length(r); if(d<d1){ d2=d1; d1=d; id=h1(n+g+3.3,per); } else if(d<d2) d2=d; }
  return vec3(d1, d2-d1, id); }`;
const TEXGEN = { // corpo GLSL: recebe uv em [0,1), devolve vec4(cor sRGB, altura)
  sand: `float lo = fb(uv*6., 6., 5), gr = vn(uv*256., 256.)*.5 + vn(uv*128., 128.)*.5; vec2 w = uv + (vec2(fb(uv*8.,8.,3), fb(uv*8.+4.,8.,3))-.5)*.05;
    vec3 a = vor(w*22., 22.), b = vor(w*48.+7., 48.); float pa = smoothstep(.34,.12,a.x)*step(.72,a.z), pb = smoothstep(.36,.14,b.x)*step(.6,b.z);
    float h = lo*.55 + gr*.12 + pa*.34 + pb*.16; vec3 c = vec3(.80+.20*lo) * (.90+.12*gr); c *= mix(vec3(1.), vec3(.72,.66,.62)+a.z*.22, pa); c *= mix(vec3(1.), vec3(.80,.74,.70)+b.z*.2, pb);
    c *= 1. - .22*smoothstep(.55,.35,a.x)*step(.72,a.z)*(1.-pa); return vec4(c, h);`,
  crack: `vec2 w = uv + (vec2(fb(uv*10.,10.,4), fb(uv*10.+3.,10.,4))-.5)*.06; vec3 a = vor(w*7., 7.), b = vor(w*19., 19.); float e = smoothstep(.0,.09,a.y), e2 = smoothstep(.0,.07,b.y);
    float n = fb(uv*24., 24., 4); float h = e*.7 + e2*.12 + n*.12 + smoothstep(.09,.3,a.y)*-.08; vec3 c = mix(vec3(.34,.27,.22), vec3(.92,.88,.82)+(a.z-.5)*.12, e); c *= mix(.8,1.,e2)*(.88+.2*n); return vec4(c, h);`,
  rock: `vec2 w = uv + (vec2(fb(uv*5.,5.,4), fb(uv*5.+8.,5.,4))-.5)*.16; float r = rid(w*5., 5., 6), n = fb(uv*30., 30., 4); vec3 v = vor(w*4., 4.); float ck = smoothstep(.0,.035,v.y);
    float st = fb(vec2(uv.x*22., uv.y*3.), 1., 1); float h = r*.6 + n*.2 + ck*.2; vec3 c = vec3(.66+.34*r)*(.80+.30*n); c *= mix(.62, 1., ck); c *= mix(vec3(1.), vec3(.94,.90,.80), smoothstep(.45,.7,fb(uv*9.,9.,3))); c *= .9+.16*step(.78, vn(uv*220.,220.)); return vec4(c, h);`,
  plaster: `float lo = fb(uv*3., 3., 5), md = fb(uv*14., 14., 4), hi = vn(uv*150., 150.); vec2 w = uv + (vec2(md, fb(uv*14.+5.,14.,4))-.5)*.1; vec3 v = vor(w*3., 3.); float hair = smoothstep(.0,.012,v.y);
    float chip = smoothstep(.735,.755, fb(uv*4.+2., 4., 5)); vec2 bq = vec2(uv.x*10. + step(.5, fract(uv.y*10.))*.5, uv.y*20.); vec2 bf = abs(fract(bq)-.5); float br = smoothstep(.5,.44,bf.x)*smoothstep(.5,.40,bf.y);
    float h = mix(.62 + md*.16 + hi*.05 - (1.-hair)*.12, .30 + br*.14 + hi*.08, chip); vec3 c = vec3(.86+.16*lo)*(.93+.09*md); c *= mix(.80,1.,hair); c *= mix(vec3(1.), vec3(.86,.78,.68), smoothstep(.5,.75,lo)*.6);
    vec3 m = mix(vec3(.50,.36,.25), vec3(.74,.50,.34)*(.85+.3*h1(floor(bq),40.)), br); return vec4(mix(c, m, chip), h);`,
  wood: `float r = floor(uv.y*8.), fy = fract(uv.y*8.), id = h1(vec2(r,3.),8.); vec2 p = vec2(uv.x*2.+id*7., uv.y*64.); float gr = fb(vec2(uv.x*6.+r*2., uv.y*96.), 1024., 5), kn = fb(vec2(uv.x*24., uv.y*160.), 1024., 3);
    float gap = smoothstep(.0,.05,fy)*smoothstep(1.,.95,fy); float jx = abs(fract(uv.x+id)-.5); gap *= smoothstep(.0,.004,jx); vec2 nl = vec2(abs(fract(uv.x*2.+id*2.)-.5)*128., (abs(fy-.5)-.25)*32.); float nail = smoothstep(1.3,.9,length(nl));
    vec3 c = vec3(.86+.22*id)*(.74+.42*gr)*(.88+.2*kn); c = mix(c, c*vec3(.92,.96,1.02), step(.5,id)); c *= mix(.26,1.,gap); c *= 1.-.55*nail; return vec4(c, gap*.55 + gr*.35 + nail*.1);`,
  tile: `vec2 p = vec2(uv.x*10., uv.y*6.); float rw = floor(p.y), f = fract(p.y); float cx = fract(p.x)-.5, col = floor(p.x); float id = h1(vec2(col,rw)+.5, 60.); float up = sqrt(max(0.,1.-pow(cx/.40,2.))); float cov = step(abs(cx),.40);
    float h = cov*(.45*up + .30*(1.-f)) + (1.-cov)*.05; float n = fb(uv*26., 26., 4), lo = fb(uv*4.,4.,4); vec3 c = mix(vec3(.78,.62,.54), vec3(1.04,.96,.88), id)*(.72+.42*n); c = mix(c, vec3(.50,.47,.40), smoothstep(.58,.8,lo)*.55);
    c *= mix(.30, 1., cov*smoothstep(.0,.30,up)); c *= mix(.52,1.,smoothstep(.0,.10,f)); return vec4(c, h);`,
  cloth: `float wv = sin(uv.x*6.2832*90.)*sin(uv.y*6.2832*90.), f = fb(uv*vec2(5.), 5., 5), r = rid(uv*4.+f, 4., 3); return vec4(vec3(.86+.10*f)*(.96+.05*wv)*(.94+.08*r), .4*f + .035*wv + .5*r);`,
  noise: `return vec4(fb(uv*4.,4.,7), fb(uv*9.+3.,9.,6), rid(uv*6.,6.,5), vor(uv*12.,12.).x);`,
  ripple: `vec2 w = uv + (vec2(fb(uv*6.,6.,3), fb(uv*6.+5.,6.,3))-.5)*.12; float a = rid(w*vec2(9.,14.), 126., 3), b = fb(uv*32.,32.,3); return vec4(vec3(1.), a*.7+b*.3);`,
};
const GTEX = {}; // nome -> { map, nrm }
function makeTextures() {
  const S = VIS.lite ? 512 : 1024, rt = (n, enc) => { const t = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, stencilBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, encoding: enc }); t.texture.anisotropy = VIS.lite ? 2 : 8; return t; };
  const NS = { sand: 5, crack: 7, rock: 9, plaster: 4, wood: 4, tile: 9, cloth: 5, ripple: 6 }, tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  for (const k in TEXGEN) {
    const G = GTEX[k] || (GTEX[k] = {}), n = k === 'cloth' || k === 'noise' ? 512 : S;
    if (!G.rt) { G.rt = rt(n, k === 'noise' || k === 'ripple' ? THREE.LinearEncoding : THREE.sRGBEncoding); G.map = G.rt.texture; if (NS[k]) { G.rn = rt(n, THREE.LinearEncoding); G.nrm = G.rn.texture; } }
    const m = fsMat(NOISE_GLSL + `vec4 gen(vec2 uv){ ${TEXGEN[k]} } void main(){ gl_FragColor = clamp(gen(vUv), 0., 1.); }`, {}); FSQ.draw(m, G.rt); m.dispose();
    if (G.rn) { const q = fsMat('uniform sampler2D t; uniform float px, k; void main(){ float l=texture2D(t,vUv-vec2(px,0.)).a, r=texture2D(t,vUv+vec2(px,0.)).a, d=texture2D(t,vUv-vec2(0.,px)).a, u=texture2D(t,vUv+vec2(0.,px)).a; vec3 n = normalize(vec3((l-r)*k, (d-u)*k, 1.)); gl_FragColor = vec4(n*.5+.5, 1.); }', { t: { value: G.map }, px: { value: 1 / n }, k: { value: NS[k] * n / 1024 } }); FSQ.draw(q, G.rn); q.dispose(); }
  }
  renderer.setRenderTarget(null); renderer.toneMapping = tm;
}
makeTextures();
renderer.domElement.addEventListener('webglcontextrestored', () => setTimeout(makeTextures, 0));

/* ---------- materiais iluminados por pixel ---------- */
function litMat(o = {}, tex, nk = 1) {
  const p = Object.assign({ vertexColors: true, shininess: 12, specular: 0x0c0a08 }, o);
  if (tex) { p.map = GTEX[tex].map; p.normalMap = GTEX[tex].nrm; p.normalScale = new THREE.Vector2(nk, nk); }
  return new THREE.MeshPhongMaterial(p);
}
// chuva: superfícies molhadas escurecem e ganham brilho
function wettable(m) {
  m.onBeforeCompile = sh => { sh.uniforms.uWet = VIS.wet; sh.fragmentShader = 'uniform float uWet;\n' + sh.fragmentShader.replace('#include <specularmap_fragment>', '#include <specularmap_fragment>\n diffuseColor.rgb *= 1. - .38 * uWet; specularStrength = 1. + uWet * 14.;'); };
  return m;
}

/* ---------- pós-processamento ---------- */
const POST = {
  on: false, level: -1, w: 0, h: 0, sf: 0, track: 0, dof: 0, expo: 1, focus: 6, hurt: 0,
  ok: renderer.capabilities.isWebGL2 && !!renderer.extensions.get('EXT_color_buffer_float'),
  setup(level) {
    this.on = this.ok && level > 0; this.level = level; renderer.toneMapping = this.on ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    document.body.classList.toggle('post', this.on); this.w = 0;
    if (this.on && !this.M) this.build();
    if (this.M) { const c = this.M.comp, a = level >= 2 ? 1 : 0; if (c.defines.AO !== a) { c.defines.AO = a; c.needsUpdate = true; } }
  },
  target(w, h, o = {}) { return new THREE.WebGLRenderTarget(w, h, Object.assign({ type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false }, o)); },
  size() {
    const v = renderer.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(8, v.x), h = Math.max(8, v.y); if (w === this.w && h === this.h) return;
    this.w = w; this.h = h; for (const t of this.all || []) t.dispose(); this.all = [];
    const T = (d, o) => { const t = this.target(Math.max(2, w / d | 0), Math.max(2, h / d | 0), o); this.all.push(t); return t; };
    this.main = T(1, { depthBuffer: true }); this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.main.depthTexture.format = THREE.DepthFormat;
    this.ldr = T(1, { type: THREE.UnsignedByteType }); this.b = [2, 4, 8, 16, 32].map(d => T(d)); this.u = [2, 4, 8, 16].map(d => T(d)); this.rays = T(4);
    if (this.level >= 2) { this.ao = T(2, { type: THREE.UnsignedByteType }); this.ao2 = T(2, { type: THREE.UnsignedByteType }); }
  },
  build() {
    const D = 'uniform sampler2D tD; uniform float near, far; float lz(vec2 u){ float z = texture2D(tD,u).x*2.-1.; return 2.*near*far/(far+near-z*(far-near)); }\n', V2 = () => ({ value: new THREE.Vector2() }), T = () => ({ value: null }), F = v => ({ value: v });
    this.M = {
      down: fsMat('uniform sampler2D t; uniform vec2 px; uniform float first; void main(){ vec3 c = texture2D(t,vUv).rgb*.5; c += (texture2D(t,vUv+px*vec2(1.,1.)).rgb + texture2D(t,vUv+px*vec2(-1.,1.)).rgb + texture2D(t,vUv+px*vec2(1.,-1.)).rgb + texture2D(t,vUv+px*vec2(-1.,-1.)).rgb)*.125; c = min(c, vec3(24.)); gl_FragColor = vec4(c,1.); }', { t: T(), px: V2(), first: F(0) }),
      up: fsMat('uniform sampler2D t, s; uniform vec2 px; uniform float k; void main(){ vec3 c = texture2D(t,vUv).rgb*.25; c += (texture2D(t,vUv+px*vec2(1.,0.)).rgb+texture2D(t,vUv-px*vec2(1.,0.)).rgb+texture2D(t,vUv+px*vec2(0.,1.)).rgb+texture2D(t,vUv-px*vec2(0.,1.)).rgb)*.125; c += (texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv+px*vec2(-1.,1.)).rgb)*.0625; gl_FragColor = vec4(mix(texture2D(s,vUv).rgb, c, k),1.); }', { t: T(), s: T(), px: V2(), k: F(.6) }),
      rays: fsMat(D + 'uniform sampler2D t; uniform vec2 sun; uniform float k; void main(){ vec2 d = (sun - vUv)/22.; vec2 u = vUv + d*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.0058)))); vec3 c = vec3(0.); float w = 1.; for(int i=0;i<22;i++){ vec2 q = clamp(u,0.,1.); float sk = step(.99999, texture2D(tD,q).x); c += min(texture2D(t,q).rgb, vec3(5.))*sk*w; w *= .945; u += d; } float r = length((sun-vUv)*vec2(1.6,1.)); gl_FragColor = vec4(c/22.*k*exp(-r*2.1),1.); }', { t: T(), tD: T(), near: F(.1), far: F(1000), sun: V2(), k: F(1) }),
      ao: fsMat(D + `uniform mat4 pi; uniform vec2 sc; vec3 vp(vec2 u){ float z = lz(u); vec4 p = pi*vec4(u*2.-1., 1., 1.); return p.xyz/p.w*(z/(-p.z/p.w)); }
        void main(){ vec3 p = vp(vUv); float z = -p.z; if (z > 90.) { gl_FragColor = vec4(1.); return; } vec3 n = normalize(cross(dFdx(p), dFdy(p))); float a = 6.2832*fract(52.9829*fract(dot(gl_FragCoord.xy, vec2(.06711,.00584)))), R = .75 + z*.012; float o = 0.;
          for (int i=0;i<11;i++){ float f = (float(i)+.5)/11., th = a + float(i)*2.4; vec2 u = vUv + vec2(cos(th),sin(th))*sc*R*f/z; vec3 v = vp(u)-p; float d = length(v); o += max(0., dot(v,n)/(d+1e-3) - .12)*smoothstep(R*1.6, R*.3, d); }
          gl_FragColor = vec4(vec3(mix(clamp(1. - o/11.*2.3, 0., 1.), 1., smoothstep(45.,90.,z))), 1.); }`, { tD: T(), near: F(.1), far: F(1000), pi: F(new THREE.Matrix4()), sc: V2() }),
      aob: fsMat(D + 'uniform sampler2D t; uniform vec2 px; void main(){ float z = lz(vUv), s = 0., w = 0.; for(int i=-3;i<=3;i++){ vec2 u = vUv + px*float(i); float k = exp(-abs(lz(u)-z)*6./(1.+z*.1))*(1.-abs(float(i))*.18); s += texture2D(t,u).r*k; w += k; } gl_FragColor = vec4(vec3(s/w),1.); }', { t: T(), tD: T(), near: F(.1), far: F(1000), px: V2() }),
      comp: fsMat(D + `uniform sampler2D t, tB, tH, tA, tR; uniform float expo, sf, track, dof, focus, time, night, hurt; uniform vec2 px;
        vec3 aces(vec3 c){ c *= .92; const mat3 a = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777), b = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); c = a*c; c = (c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081); return clamp(b*c,0.,1.); }
        void main(){ vec2 q = vUv - .5; float r2 = dot(q,q); vec3 c = texture2D(t,vUv).rgb; float z = lz(vUv);
          float coc = dof * clamp(abs(z-focus)/max(focus,1.)*.7 - .22, 0., 1.); coc = max(coc, dof*smoothstep(1.7,.7,z)); if (coc > .01) c = mix(c, texture2D(tH,vUv).rgb, coc);
          #if AO
            c *= mix(vec3(1.), vec3(texture2D(tA,vUv).r) + vec3(.05,.02,.0), 1.-coc);
          #endif
          c = mix(c, texture2D(tB,vUv).rgb, .075 + .05*night); c += texture2D(tR,vUv).rgb;
          c *= expo * (1. - r2*.62); if (sf > .001) c = mix(c, vec3(dot(c,vec3(.3,.6,.1)))*vec3(1.25,.62,.42), sf*.62); if (track > .001) c = mix(c, vec3(dot(c,vec3(.3,.6,.1)))*vec3(1.1,.95,.68), track*.6);
          c = aces(c*1.12); float l = dot(c, vec3(.2126,.7152,.0722)); c = mix(vec3(l), c, 1.10 - .12*night); c = mix(c, c*vec3(1.045,1.0,.93), smoothstep(.25,.9,l)*(1.-night)); c += vec3(-.004,.002,.010)*(1.-smoothstep(.0,.35,l)); c = mix(c, c*c*(3.-2.*c), .20);
          c = mix(c, vec3(.45,.02,.01), clamp((hurt+sf*.45)*smoothstep(.12,.55,r2), 0., .8));
          c = mix(c*12.92, 1.055*pow(max(c,vec3(1e-5)), vec3(1./2.4)) - .055, step(.0031308, c)); float g = fract(sin(dot(gl_FragCoord.xy + fract(time)*61., vec2(12.9898,78.233)))*43758.5453) - .5; c += g*(.012 + .010*night); gl_FragColor = vec4(c, dot(c, vec3(.299,.587,.114))); }`,
        { t: T(), tB: T(), tH: T(), tA: T(), tR: T(), tD: T(), near: F(.1), far: F(1000), expo: F(1), sf: F(0), track: F(0), dof: F(0), focus: F(6), time: F(0), night: F(0), hurt: F(0), px: V2() }, { AO: 1 }),
      fxaa: fsMat(`uniform sampler2D t; uniform vec2 px; void main(){ vec4 M = texture2D(t,vUv); float m = M.a, a = texture2D(t,vUv+px*vec2(-1.,-1.)).a, b = texture2D(t,vUv+px*vec2(1.,-1.)).a, c = texture2D(t,vUv+px*vec2(-1.,1.)).a, d = texture2D(t,vUv+px*vec2(1.,1.)).a;
        float lo = min(m,min(min(a,b),min(c,d))), hi = max(m,max(max(a,b),max(c,d))); if (hi-lo < max(.04, hi*.11)) { vec3 s = (texture2D(t,vUv+px*vec2(1.,0.)).rgb+texture2D(t,vUv-px*vec2(1.,0.)).rgb+texture2D(t,vUv+px*vec2(0.,1.)).rgb+texture2D(t,vUv-px*vec2(0.,1.)).rgb)*.25; gl_FragColor = vec4(M.rgb + (M.rgb-s)*.22, 1.); return; }
        vec2 dir = vec2(-((a+b)-(c+d)), (a+c)-(b+d)); float rd = max((a+b+c+d)*.03125, 1./128.); dir = clamp(dir/(min(abs(dir.x),abs(dir.y))+rd), -8., 8.)*px;
        vec3 A = .5*(texture2D(t,vUv+dir*(-.16667)).rgb + texture2D(t,vUv+dir*.16667).rgb), B = A*.5 + .25*(texture2D(t,vUv-dir*.5).rgb + texture2D(t,vUv+dir*.5).rgb); float lb = dot(B, vec3(.299,.587,.114)); gl_FragColor = vec4(lb < lo || lb > hi ? A : B, 1.); }`, { t: T(), px: V2() }),
    };
  },
  render(scene, cam) {
    this.size(); const M = this.M, U = (m, o) => { for (const k in o) { const v = m.uniforms[k]; if (v.value && v.value.isVector2) v.value.set(o[k][0], o[k][1]); else v.value = o[k]; } return m; }, dt = this.main.depthTexture, nf = { tD: dt, near: cam.near, far: cam.far };
    renderer.setRenderTarget(this.main); renderer.clear(); renderer.render(scene, cam); const info = this.info = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
    let src = this.main; for (const b of this.b) { FSQ.draw(U(M.down, { t: src.texture, px: [1 / src.width, 1 / src.height] }), b); src = b; }
    for (let i = 3; i >= 0; i--) { FSQ.draw(U(M.up, { t: src.texture, s: this.b[i].texture, px: [1 / src.width, 1 / src.height], k: .62 }), this.u[i]); src = this.u[i]; }
    // raios de sol: só quando o sol (ou a lua) está à frente
    const L = _pv0.copy(ENV.sunDir).multiplyScalar(500).add(cam.position).project(cam), vis = L.z < 1 && Math.abs(L.x) < 1.5 && Math.abs(L.y) < 1.5 ? sstep(1.5, .9, Math.max(Math.abs(L.x), Math.abs(L.y))) * sstep(-.06, .04, ENV.e) * (1 - ENV.cover * .7) : 0;
    if (vis > .01) FSQ.draw(U(M.rays, Object.assign({ t: this.b[0].texture, sun: [L.x * .5 + .5, L.y * .5 + .5], k: vis * .5 }, nf)), this.rays); else if (this._rayOn !== false) { renderer.setRenderTarget(this.rays); renderer.clear(); } this._rayOn = vis > .01;
    if (this.level >= 2) {
      const fy = 1 / Math.tan(cam.fov * Math.PI / 360); FSQ.draw(U(M.ao, Object.assign({ pi: cam.projectionMatrixInverse, sc: [fy * .5 / cam.aspect, fy * .5] }, nf)), this.ao);
      FSQ.draw(U(M.aob, Object.assign({ t: this.ao.texture, px: [1 / this.ao.width, 0] }, nf)), this.ao2); FSQ.draw(U(M.aob, Object.assign({ t: this.ao2.texture, px: [0, 1 / this.ao.height] }, nf)), this.ao);
    }
    FSQ.draw(U(M.comp, Object.assign({ t: this.main.texture, tB: this.u[0].texture, tH: this.u[0].texture, tA: this.level >= 2 ? this.ao.texture : null, tR: this.rays.texture, expo: this.expo, sf: this.sf, track: this.track, dof: this.dof, focus: this.focus, time: VIS.time.value, night: ENV.night, hurt: this.hurt, px: [1 / this.w, 1 / this.h] }, nf)), this.ldr);
    FSQ.draw(U(M.fxaa, { t: this.ldr.texture, px: [1 / this.w, 1 / this.h] }), null); info.post = true;
  },
};
const _pv0 = new V3();
function renderFrame() { if (POST.on) POST.render(scene, camera); else { renderer.setRenderTarget(null); renderer.render(scene, camera); } }
