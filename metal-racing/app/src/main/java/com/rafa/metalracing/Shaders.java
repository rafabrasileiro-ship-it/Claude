package com.rafa.metalracing;

/** Programas GLSL ES 3.00 do motor 3D. Cor em luz linear; o tom final (ACES + gama) é aplicado no próprio material e o alfa guarda o brilho (bloom). */
final class Shaders {
    private Shaders() { }

    static final String V = "#version 300 es\nprecision highp float; precision highp int;\n";
    static final String F = "#version 300 es\nprecision highp float; precision highp int; precision highp sampler2DShadow; precision mediump sampler2DArray; precision mediump sampler2D; precision mediump samplerCube;\n";

    // ------------------------------------------------------------------ luz (comum a todos os materiais)
    static final String LIGHT =
        "uniform vec3 uCam, uSun, uSunC, uSH[9]; uniform float uExp, uEnvK, uTime; uniform vec4 uFog, uFogP;\n"
      + "uniform samplerCube uEnv; uniform sampler2DShadow uShadow; uniform sampler2D uNoise; uniform mat4 uShM; uniform vec3 uShS;\n"
      + "uniform vec4 uLp[6], uLc[6]; uniform int uNL;\n"
      + "vec3 irr(vec3 n){ return max(vec3(0.), uSH[0]*.282095+uSH[1]*(.488603*n.y)+uSH[2]*(.488603*n.z)+uSH[3]*(.488603*n.x)+uSH[4]*(1.092548*n.x*n.y)+uSH[5]*(1.092548*n.y*n.z)+uSH[6]*(.315392*(3.*n.z*n.z-1.))+uSH[7]*(1.092548*n.x*n.z)+uSH[8]*(.546274*(n.x*n.x-n.y*n.y))); }\n"
      + "float gR=1.;\n"   // força do reflexo em ângulo rasante (1 = física; os objetos usam menos, para a chapa não parecer vidro)
      + "vec3 envF(vec3 f0,float r,float nv){ vec4 t=r*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04); float a=min(t.x*t.x,exp2(-9.28*nv))*t.x+t.y; vec2 ab=vec2(-1.04,1.04)*a+t.zw; return f0*ab.x+ab.y*gR; }\n"
      + "float shT(vec2 b,float x,float y,float z){ return texture(uShadow,vec3(b+vec2(x,y)*uShS.y,z)); }\n"
      + "float shadow(vec3 P,vec3 n){ if(uShS.x<1.) return 1.; float nl=dot(n,uSun); vec3 p=(uShM*vec4(P+n*(uShS.z*(1.6-nl)),1.)).xyz; if(any(lessThan(p,vec3(.004)))||any(greaterThan(p,vec3(.996)))) return 1.;\n"
      + " vec2 uv=p.xy*uShS.x; vec2 b=floor(uv+.5); float s=uv.x+.5-b.x, t=uv.y+.5-b.y; b=(b-.5)*uShS.y; float z=p.z;\n"
      + "#ifdef SOFT\n"
      + " float a0=4.-3.*s,a2=1.+3.*s,u0=(3.-2.*s)/a0-2.,u1=(3.+s)/7.,u2=s/a2+2.,b0=4.-3.*t,b2=1.+3.*t,v0=(3.-2.*t)/b0-2.,v1=(3.+t)/7.,v2=t/b2+2.;\n"
      + " return (b0*(a0*shT(b,u0,v0,z)+7.*shT(b,u1,v0,z)+a2*shT(b,u2,v0,z))+7.*(a0*shT(b,u0,v1,z)+7.*shT(b,u1,v1,z)+a2*shT(b,u2,v1,z))+b2*(a0*shT(b,u0,v2,z)+7.*shT(b,u1,v2,z)+a2*shT(b,u2,v2,z)))/144.;\n"
      + "#else\n"
      + " float a0=3.-2.*s,a1=1.+2.*s,u0=(2.-s)/a0-1.,u1=s/a1+1.,b0=3.-2.*t,b1=1.+2.*t,v0=(2.-t)/b0-1.,v1=t/b1+1.;\n"
      + " return (b0*(a0*shT(b,u0,v0,z)+a1*shT(b,u1,v0,z))+b1*(a0*shT(b,u0,v1,z)+a1*shT(b,u1,v1,z)))/16.;\n"
      + "#endif\n}\n"
      + "float gEv=99., gSp=1.25; vec3 lim(vec3 e){ return e*min(1.,gEv/max(max(e.r,e.g),max(e.b,1e-3))); }\n"   // teto do brilho refletido (as poças não devem estourar)
      + "float ggx(float nh,float a2){ float d=nh*nh*(a2-1.)+1.; return a2/(3.14159*d*d); }\n"
      // alb, rug = rugosidade, met = metal, ao, n = normal com relevo, g = normal da malha, coat = verniz, emi = emissão
      + "vec3 shade(vec3 alb,float rug,float met,float ao,vec3 n,vec3 g,float coat,vec3 emi,vec3 P,vec3 V,float sh){\n"
      + " float nv=max(dot(n,V),.02); vec3 dn=dFdx(n),dm=dFdy(n),dg=dFdx(g),dh=dFdy(g); float qn=dot(dn,dn)+dot(dm,dm), qg=dot(dg,dg)+dot(dh,dh), es=float(textureSize(uEnv,0).x)*1.27; float a=max(rug*rug,.002); float a2=min(1.,a*a+min(.18,.35*qn)); rug=sqrt(sqrt(a2)); \n"
      + " vec3 f0=mix(vec3(.04),alb,met), df=alb*(1.-met); vec3 R=reflect(-V,n); float so=clamp(pow(nv+ao,exp2(-16.*rug-1.))-1.+ao,0.,1.)*mix(1.,smoothstep(-.35,.25,R.z),.7);\n"
      + " vec3 c=df*irr(n)*ao*uEnvK; vec3 ev=lim(textureLod(uEnv,R,max(rug*4.,log2(sqrt(qn)*es+1e-6))).rgb*uEnvK); float cb=gR<1.?1.-.75*coat*(1.-met):1.; c+=ev*envF(f0,rug,nv)*so*cb;\n"   // sob o verniz a base reflete pouco (senão o céu entra duas vezes e lava a cor)
      + " float nl=max(dot(n,uSun),0.)*step(0.,dot(g,uSun)+.15); vec3 H=normalize(uSun+V); float nh=max(dot(n,H),0.), vh=max(dot(V,H),0.); float k=a*.5+.0001; float vis=.25/((nl*(1.-k)+k)*(nv*(1.-k)+k)); vec3 F=f0+(1.-f0)*gR*pow(1.-vh,5.);\n"
      + " float sp=gR<1.?min(gSp,.02+qg*6e3):gSp; vec3 sun=uSunC*(sh*nl); c+=sun*(df+min(F*(ggx(nh,a2)*vis*3.14159),vec3(sp))*cb);\n"   // chapa plana: clarão contido; curva: brilho pequeno e forte
      + " if(coat>.001){ float gv=max(dot(g,V),.02); float fc=(.04+.96*gR*pow(1.-gv,5.))*coat; vec3 Rg=reflect(-V,g); float gs=mix(1.,smoothstep(-.35,.25,Rg.z),.6)*min(1.,ao*1.3); c=c*(1.-fc)+lim(textureLod(uEnv,Rg,max(.35,log2(sqrt(qg)*es+1e-6))).rgb*uEnvK)*fc*gs; float gh=max(dot(g,H),0.); c+=sun*min(fc*min(ggx(gh,.0045+min(.1,.4*qg)),42.)*.8,sp); }\n"
      + " for(int i=0;i<uNL;i++){ vec3 l=uLp[i].xyz-P; float d2=dot(l,l); float q=1.-d2*uLp[i].w; if(q>0.){ l*=inversesqrt(d2+.01); float w=max(dot(n,l),0.)*q*q; vec3 h=normalize(l+V); c+=uLc[i].rgb*w*(df/(1.+2.2*df.g)+F*ggx(max(dot(n,h),0.),max(a2,.004))*.25*(1.+coat)); } }\n"
      + " return c+emi; }\n"
      + "vec3 fog(vec3 c,vec3 P){ float d=length(uCam-P); float f=1.-exp(-max(0.,d-uFogP.x)*uFog.a); float h=exp(-max(0.,P.z-uFogP.y)*uFogP.z)*uFogP.w; if(h>.003) h*=.55+.9*texture(uNoise,P.xy*.011+vec2(uTime*.006,uTime*.003)).r; return mix(c,uFog.rgb,clamp(max(f,h),0.,.92)); }\n"
      + "vec4 tone(vec3 c){ c*=uExp; float m=max(c.r,max(c.g,c.b)); float b=clamp((m-1.15)*.30,0.,1.); c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); return vec4(pow(clamp(c,0.,1.),vec3(.4545)),b); }\n"
      + "vec3 bump(vec3 g,vec3 P,vec2 uv,vec2 t,float k){ vec3 a=dFdx(P),b=dFdy(P); vec2 c=dFdx(uv),d=dFdy(uv); vec3 e=cross(b,g),f=cross(g,a); vec3 T=e*c.x+f*d.x, B=e*c.y+f*d.y; float m=max(dot(T,T),dot(B,B)); if(m<1e-12) return g; float i=inversesqrt(m)*sign(dot(a,e)); t*=k; return normalize(g*sqrt(max(.08,1.-dot(t,t)))+(T*t.x+B*t.y)*i); }\n";

    // ------------------------------------------------------------------ objetos: veículos, armas, estruturas, cenário
    /** 64 materiais × 4 vec4, numa textura de 4×64 (como variáveis passariam do limite de 256 vetores de alguns aparelhos): {cor, modo}, {camada, escala uv, relevo, rugosidade×}, {metal, verniz, emissão, canal}, {rugosidade+, sujeira, desgaste, efeito}. */
    static final int NMAT = 64;
    static final String OBJ_V = V
        + "layout(location=0) in vec4 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec2 aUv; layout(location=3) in uvec4 aIdx;\n"
        + "uniform highp sampler2D uMt;\n"
        + "uniform mat4 uVP; uniform vec4 uNode[48]; uniform float uScale, uLit[8]; uniform vec3 uPaint, uPaint2, uSlot; uniform int uInst, uMatO;\n"
        + "out vec3 vP, vN; out vec4 vO; out vec2 vUv; flat out vec4 vC, vA, vB; flat out float vL;\n"
        + "void main(){ int m=int(aIdx.x)+uMatO, n=(uInst>0?gl_InstanceID:int(aIdx.y))*3; vec4 p=vec4(aPos.xyz*uScale,1.);\n"
        + " vP=vec3(dot(uNode[n],p),dot(uNode[n+1],p),dot(uNode[n+2],p)); vN=normalize(vec3(dot(uNode[n].xyz,aNrm.xyz),dot(uNode[n+1].xyz,aNrm.xyz),dot(uNode[n+2].xyz,aNrm.xyz)));\n"
        + " vec4 a=texelFetch(uMt,ivec2(0,m),0),b=texelFetch(uMt,ivec2(1,m),0),c=texelFetch(uMt,ivec2(2,m),0),d=texelFetch(uMt,ivec2(3,m),0); vec3 col=a.rgb; int q=int(a.w+.5); if(q==1) col*=uPaint; else if(q==2) col*=uPaint2; else if(q==3) col*=uSlot;\n"
        + " vC=vec4(col,q>0?1.:0.); vL=b.x; vUv=aUv*(b.y/256.); vA=vec4(b.z,b.w,c.x,c.y); vB=vec4(c.z*uLit[int(c.w+.5)],d.x,d.y,d.z); float wl=float(aIdx.w)/255.; vO=vec4(float(aIdx.z)/255.*(1.-.75*wl*max(0.,vN.z)),aPos.w,wl>0.?.55:p.z,d.w);\n"
        + " gl_Position=uVP*vec4(vP,1.); }\n";
    static final String OBJ_F = F + LIGHT
        + "in vec3 vP, vN; in vec4 vO; in vec2 vUv; flat in vec4 vC, vA, vB; flat in float vL; uniform sampler2DArray uAlb, uNrm; uniform vec4 uDirt; uniform vec4 uCond; uniform vec3 uFlash; uniform vec4 uPeek; uniform float uRoll, uFade; uniform vec3 uCover, uMir; out vec4 o;\n"
        + "void main(){\n"
        + "#ifdef PEEK\n"
        + " if(uPeek.z>0.){ vec2 q=(gl_FragCoord.xy-uPeek.xy)/uPeek.z; float r=dot(q,q); if(r<1.&&gl_FragCoord.w>uPeek.w){ ivec2 i=ivec2(gl_FragCoord.xy)&1; float th=float(i.x*2+(i.x^i.y))*.25; if(1.-r*r>th+.02) discard; } }\n"
        + " if(uFade<1.){ ivec2 i=ivec2(gl_FragCoord.xy); int x=i.x^i.y, h=((x&1)<<3)|((i.y&1)<<2)|(x&2)|((i.y&2)>>1); if((float(h)+.5)*.0625>uFade) discard; }\n"
        + "#endif\n"
        + " vec4 a=texture(uAlb,vec3(vUv,vL)), t=texture(uNrm,vec3(vUv,vL)); vec3 g=normalize(vN); vec3 V=normalize(uCam-vP);\n"
        + "#ifdef FOL\n if(a.a<.45) discard;\n#else\n if(!gl_FrontFacing) g=-g;\n#endif\n"
        + " gR=.2; gEv=5.; vec3 n=vA.x>.01?bump(g,vP,vUv,vec2(t.a,t.g)*2.-1.,vA.x):g; float ao=vO.x*t.b, rug=clamp(t.r*vA.y+vB.y,.04,1.), met=vA.z, coat=vA.w;\n"
        + " vec3 alb=vC.a>.5?mix(a.rgb,vC.rgb*(a.r*.35+.72),a.a):a.rgb*vC.rgb; if(vC.a>.5&&a.a<.5){ coat=0.; met=.25; }\n"
        + " if(vO.w>1.5&&vO.w<2.5){ float q=fract(vUv.x*6.9444+uRoll), h=smoothstep(0.,.09,q)*(1.-smoothstep(.56,.66,q)); alb*=mix(.22,1.1,h); ao*=mix(.3,1.,h); rug=mix(1.,rug,h); met*=h; }\n"
        + " vec4 z=texture(uNoise,vUv*.19+vec2(.37,.11)*vL); if(vO.w>2.5&&vB.w>.01){ float c=smoothstep(.62,.18,(1.-max(0.,n.z))+(z.r-.5)*.55+(1.-vB.w)*.45); alb=mix(alb,uCover*(.82+.36*z.g),c); rug=mix(rug,.85,c); met*=1.-c; ao=mix(ao,1.,c*.4); n=normalize(mix(n,g,c*.5)); }\n"
        + " float w=clamp((vO.w>2.5?-1.:(vO.y*vB.w*uCond.x*(.55+z.g)-.42)*6.),0.,1.); if(w>0.){ alb=mix(alb,vec3(.33,.31,.29),w); met=mix(met,.9,w); rug=mix(rug,.42,w); coat*=1.-w; }\n"
        + " float hs=1.-smoothstep(uCond.w*.15,uCond.w,vO.z); float d=vB.z*clamp((hs*hs*1.2+max(0.,g.z)*.22+(1.-vO.x)*.45)*(z.r*1.5+.1)*(.45+uDirt.a)-.42+uDirt.a*.75,0.,.92)*min(1.,uDirt.a*4.); alb=mix(alb,uDirt.rgb*(.7+.6*z.g),d); rug=mix(rug,.92,d); met*=1.-d; coat*=1.-d*.92;\n"
        + " float so=uCond.y*clamp(z.r*1.8-.25+uCond.y*.35,0.,1.); alb*=1.-.86*so; coat*=1.-so; rug=mix(rug,.85,so);\n"
        + " vec3 em=alb*vB.x; if(vO.w>.5){ if(vO.w<1.5){ float e=uCond.z; em+=vec3(3.2,.55,.06)*e*e+vec3(2.,1.6,.6)*e*e*e*e; } }\n"
        + " vec3 c=shade(alb,rug,met,ao,n,g,coat,em,vP,V,shadow(vP,g)); c+=uFlash*(.08+pow(1.-max(dot(g,V),0.),2.2)); o=tone(fog(c,vP));\n"
        + "#ifdef MIR\n o.a=uMir.y*exp(-max(0.,vP.z-uMir.x)*uMir.z);\n#endif\n}\n";
    static final String DEPTH_V = V
        + "layout(location=0) in vec4 aPos; layout(location=2) in vec2 aUv; layout(location=3) in uvec4 aIdx; uniform mat4 uVP; uniform vec4 uNode[48]; uniform float uScale; uniform int uInst; out vec2 vUv;\n"
        + "void main(){ vUv=aUv/16384.; int n=(uInst>0?gl_InstanceID:int(aIdx.y))*3; vec4 p=vec4(aPos.xyz*uScale,1.); gl_Position=uVP*vec4(dot(uNode[n],p),dot(uNode[n+1],p),dot(uNode[n+2],p),1.); }\n";
    static final String DEPTH_F = "#version 300 es\nprecision mediump float;\nvoid main(){}\n";
    static final String DEPTH_FOL_F = "#version 300 es\nprecision highp float; precision mediump sampler2DArray; uniform sampler2DArray uAlb; uniform float uLayer; in vec2 vUv; void main(){ if(texture(uAlb,vec3(vUv,uLayer)).a<.45) discard; }\n";

    // ------------------------------------------------------------------ chão: pista, terreno e líquidos
    /** Vértice: posição, normal, (s, d) = metros ao longo e de lado na pista, dados suaves (borda da zona, zebra, aberto/perto do líquido, oclusão) e (zona, tipo). */
    static final String GND_V = V
        + "layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec2 aSd; layout(location=3) in vec4 aDat; layout(location=4) in uvec4 aKind;\n"
        + "uniform mat4 uVP; out vec3 vP, vN; out vec2 vS; out vec4 vD; flat out ivec2 vK;\n"
        + "void main(){ vP=aPos; vN=aNrm.xyz; vS=aSd; vD=aDat; vK=ivec2(aKind.xy); gl_Position=uVP*vec4(aPos,1.); }\n";
    static final String GND_DEPTH_V = V + "layout(location=0) in vec3 aPos; uniform mat4 uVP; void main(){ gl_Position=uVP*vec4(aPos,1.); }\n";
    /** uG: 0 escalas das 4 camadas; 1..4 cor de pista, chão A, chão B, rocha (a = 1/brilho médio, usado na variação de longe); 5 faixa (a = emissão); 6, 7 zebra; 8 (poças, onde a terra começa a invadir, quantidade do chão B, nível do líquido); 9 luz do líquido (a = alcance). */
    static final String GND = F + LIGHT
        + "in vec3 vP, vN; in vec2 vS; in vec4 vD; flat in ivec2 vK; uniform sampler2DArray uAlb, uNrm; uniform vec4 uG[10]; uniform float uLen; out vec4 o;\n"
        + "struct Sf{ vec3 alb; float rug, met, ao, coat; vec2 tn; vec3 emi; vec3 gr; };\n"
        + "vec4 N(vec2 p){ return texture(uNoise,p); }\n"
        + "vec4 Ns(vec2 p){ p=p*32.+.5; vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return textureLod(uNoise,(i+f-.5)/32.,3.); }\n"
        // ondas na água: inclinação lida direto do ruído suave (derivar a altura daria pontilhado)
        + "vec3 wave(vec2 p,vec2 q){ return vec3(Ns(p).rg+Ns(q).gr-1.,0.); }\n"
        // inclinação do relevo de altura h (metros) no ponto P
        + "vec3 rel(vec3 g,vec3 P,float h){ vec3 a=dFdx(P),b=dFdy(P),e=cross(b,g),f=cross(g,a); float t=dot(a,e); return (e*dFdx(h)+f*dFdy(h))/(abs(t)<1e-9?1e-9:t); }\n"
        + "vec3 film(float x){ return .5+.5*cos(6.2832*(vec3(0.,.33,.67)+x)); }\n"
        + "void lava(vec2 w,vec4 nl,vec4 nm,inout Sf f,float k){ vec2 q=w*.052+(N(w*.021+uTime*.004).rg-.5)*.3; float v=N(q).b, v2=N(w*.16+nl.rg*.15-uTime*.003).b; float cr=max((1.-smoothstep(0.,.30,v))*.95,(1.-smoothstep(0.,.20,v2))*.62); float h=cr*(.82+.25*sin(uTime*1.4+nl.r*24.))+smoothstep(.60,.86,nl.g)*.34; h=clamp(h,0.,1.10);\n"
        + " f.alb=mix(f.alb,vec3(.026,.019,.017)+nm.g*.022,k); f.rug=mix(f.rug,.78,k); f.met=0.; f.coat*=1.-k; f.emi+=k*(vec3(4.6,.62,.045)*h*h+vec3(3.4,2.3,.55)*pow(h,6.)); f.tn*=1.-k; }\n"
        + "void ice(vec2 w,vec4 nl,vec4 nm,vec4 nf,inout Sf f,float k){ vec3 V=normalize(uCam-vP); vec2 par=V.xy/max(V.z,.3), ww=vec2(dot(w,vec2(.92,.39)),dot(w,vec2(-.39,.92))); vec2 j=(Ns(w*.05).rg-.5)*1.6; float c1=N((w+j)*.034).b, c2=N((w+j*1.6)*.090+.3).b, c3=N((w-par*.7+j)*.050+.61).b, c4=N((w-par*1.3)*.150+.17).b; float cr=(1.-smoothstep(.01,.085,c1))+(1.-smoothstep(0.,.11,c2))*.42; float dp=(1.-smoothstep(.02,.20,c3))*.55+(1.-smoothstep(0.,.22,c4))*.24;\n"
        + " float sm=Ns(vec2(ww.x*.016,ww.y*.045)).g*.62+Ns(ww*.045+.4).r*.30+nf.a*.08; float sn=smoothstep(.565,.615,sm); vec3 c=mix(vec3(.050,.115,.150),vec3(.115,.215,.260),clamp(nl.r*.9+nm.g*.5-.2,0.,1.))+vec3(.17,.23,.27)*dp; c=mix(c,vec3(.62,.72,.79),clamp(cr*.70,0.,1.)); c=mix(c,vec3(.55,.60,.66)*(.62+.42*nf.r+.34*nm.g),sn);\n"
        + " f.alb=mix(f.alb,c,k); f.rug=mix(f.rug,mix(.10+.12*nf.g,.72,sn)+cr*.22,k); f.met=0.; f.coat=mix(f.coat,(1.-sn)*.55,k); f.tn*=1.-k; f.gr+=rel(normalize(vN),vP,sn*(.045+.05*nf.a+.09*nm.r)*k); f.ao=mix(f.ao,mix(1.,.72+.35*nf.g,sn),k); }\n"
        + "void acid(vec2 w,vec4 nl,vec4 nm,inout Sf f,float k,float ed){ float a=Ns(w*.075+vec2(uTime*.018,-uTime*.012)).g, b=Ns(w*.16+vec2(-uTime*.02,uTime*.016)+a*.1).r; float v=N(w*.13+a*.07+uTime*.004).b; float bb=smoothstep(.60,.90,v)*(.5+.5*sin(uTime*2.6+nl.r*40.+nm.r*20.)); float h=a*.6+b*.5, q=smoothstep(.40,.80,h); vec3 c=mix(vec3(.010,.055,.002),vec3(.13,.36,.012),q); c+=vec3(.30,.42,.10)*(ed*.55+bb*.40);\n"
        + " f.alb=mix(f.alb,c,k); f.rug=mix(f.rug,.08+.5*ed,k); f.met=0.; f.coat=mix(f.coat,1.,k); f.tn*=1.-k; f.gr+=(wave(w*.075+vec2(uTime*.018,-uTime*.012),w*.16+vec2(-uTime*.02,uTime*.016))*.55+rel(normalize(vN),vP,bb*.05))*k; f.emi+=k*c*(.22+.55*q*q+bb*.6); }\n"
        + "void oil(vec2 w,vec4 nl,vec4 nm,inout Sf f,float k,float nv){ float th=nl.r*2.2+nm.g*.7+nv*1.1+uTime*.008; vec3 c=film(th); float ed=1.-abs(k*2.-1.); float ir=smoothstep(.52,.74,nm.r*.6+nl.g*.4)*.5+ed*.8; f.alb=mix(f.alb,vec3(.0065,.006,.0075)+c*c*.045*ir,k); f.rug=mix(f.rug,.05,k); f.met=mix(f.met,.0,k); f.coat=mix(f.coat,1.,k); f.tn*=1.-k*.96; f.ao=mix(f.ao,1.,k); }\n"
        + "float ripple(vec2 w,vec4 nl,vec4 nm){ float q=(w.x*.93+w.y*.37)*2.35+(nm.r-.5)*7.+(nl.g-.5)*13.; float r=.5+.5*sin(q); return r*r*(.55+.45*r); }\n"
        + "void mud(vec2 w,float s,float d,vec4 nl,vec4 nm,vec4 nf,inout Sf f,float k){ float r=sin(d*2.3+nm.r*4.+sin(s*.13)*1.4)*.5+.5; float h=r*.55+nm.g*.45+nf.r*.15;\n"
        + " if(uG[7].a>.5){ float rp=ripple(w,nl,nm); vec3 c=uG[3].a*.0+mix(vec3(.40,.255,.140),vec3(.70,.485,.290),clamp(rp*.55+nm.g*.35+nf.r*.15,0.,1.)); f.alb=mix(f.alb,c,k); f.rug=mix(f.rug,.93,k); f.met=0.; f.coat*=1.-k; f.tn*=1.-k*.75; f.gr+=rel(normalize(vN),vP,(rp*.075+h*.22)*k); return; }\n"
        + " float hs=r*.55+Ns(w*.071+vec2(.31,.77)).g*.45+.075; vec3 c=mix(vec3(.040,.023,.012),vec3(.145,.088,.048),h); float wt=1.-smoothstep(.42,.52,hs+(nl.r-.5)*.5); c*=mix(1.,.55,wt); f.alb=mix(f.alb,c,k); f.rug=mix(f.rug,mix(.80,.09,wt),k); f.met=0.; f.coat=mix(f.coat,wt*.7,k); f.tn*=1.-k*mix(.5,1.,wt); f.gr+=rel(normalize(vN),vP,mix(hs+(h-hs)*.4,.40,wt)*.32*k); }\n"
        + "void swamp(vec2 w,vec4 nl,vec4 nm,vec4 nf,inout Sf f,float k){ vec2 wr=mat2(.79,.61,-.61,.79)*w; float a=Ns(w*.0137+.2).g*.52+Ns(wr*.040+.4).r*.33+Ns(wr*.13+.13).g*.15; float g1=N(wr*.31).r, g2=N(w*.83+.3).g; float al=smoothstep(.535,.575,a+(g1-.5)*.05);\n"
        + " vec3 c=mix(vec3(.011,.016,.008),mix(vec3(.030,.050,.009),vec3(.085,.115,.022),clamp(g1*.7+g2*.4,0.,1.))*(.7+.6*nl.b),al); f.alb=mix(f.alb,c,k); f.rug=mix(f.rug,mix(.17,.85,al),k); f.met=0.; f.coat=mix(f.coat,(1.-al)*.35,k); f.tn*=1.-k; f.gr+=(wave(w*.10+uTime*.011,wr*.17-uTime*.013)*.16*(1.-al)+rel(normalize(vN),vP,al*.05))*k; }\n"
        + "void city(vec2 w,vec4 nl,vec4 nm,vec4 nf,inout Sf f,float k){ vec2 q=w/7.5, id=floor(q), p=abs(fract(q)-.5); float e=max(p.x,p.y), se=smoothstep(.482,.490,e), rn=fract(sin(dot(id,vec2(12.9,78.2)))*43758.5); vec2 q2=w/2.5, p2=abs(fract(q2)-.5); float s2=smoothstep(.478,.492,max(p2.x,p2.y))*step(rn,.42);\n"
        + " f.alb*=mix(1.,.50+.62*rn,k); f.rug=mix(f.rug,mix(.30,.62,rn)+nf.a*.12,k); f.alb*=1.-.65*max(se,s2*.6)*k; f.coat=mix(f.coat,.35*(1.-se),k);\n"
        + " vec2 g4=w/30., i4=floor(g4+.5), d4=abs(fract(g4+.5)-.5)*30.; float r1=fract(sin(i4.x*91.7)*437.5), r2=fract(sin(i4.y*57.3)*811.3); float lx=(1.-smoothstep(.07,.16,d4.x))*step(.35,r1), ly=(1.-smoothstep(.07,.16,d4.y))*step(.35,r2); vec3 cx=r1>.68?vec3(1.3,.08,.85):vec3(.06,.75,1.35), cy=r2>.68?vec3(1.3,.08,.85):vec3(.06,.75,1.35);\n"
        + " float px=.30+1.5*pow(.5+.5*sin(w.y*.11-uTime*1.8+r1*20.),6.), py=.30+1.5*pow(.5+.5*sin(w.x*.11+uTime*1.8+r2*20.),6.); f.emi+=k*(lx*cx*px+ly*cy*py); }\n"
        + "void neon(vec2 w,vec4 nl,vec4 nm,inout Sf f,float k){ vec3 wv=wave(w*.09+uTime*.016,w.yx*.15-uTime*.019); vec2 q=abs(fract(w/6.)-.5); float gl=smoothstep(.485,.5,max(q.x,q.y)); f.alb=mix(f.alb,vec3(.008,.006,.016),k); f.rug=mix(f.rug,.24,k); f.met=0.; f.coat=mix(f.coat,.25,k); f.tn*=1.-k; f.gr+=wv*.22*k; f.emi+=k*gl*vec3(.10,.55,1.2)*(.4+.6*sin(uTime*.9+nl.r*18.+w.x*.05)); }\n"
        + "float hz(float x){ return smoothstep(.47,.53,abs(fract(x)*2.-1.)); }\n";
    static final String ROAD_F = GND
        + "void main(){ gEv=1.5; gSp=.8; vec3 g=normalize(vN), V=normalize(uCam-vP); vec2 w=vP.xy, wx=dFdx(w), wy=dFdy(w); float s=vS.x,d=vS.y,ed=abs(d); if(s>uLen*.5) s-=uLen;\n"
        + " vec4 nl=N(w*.0137), nm=N(w*.071+vec2(.31,.77)), nf=N(w*.37); vec2 uv=w*uG[0].x; vec4 a=texture(uAlb,vec3(uv,0.)), t=texture(uNrm,vec3(uv,0.)); vec3 m=texture(uAlb,vec3(uv.yx*.23+.37,0.)).rgb;\n"
        + " Sf f; f.alb=a.rgb*uG[1].rgb*mix(vec3(1.),m*uG[1].a,.65)*(.80+.40*nl.g); f.rug=t.r; f.met=0.; f.ao=t.b; f.coat=0.; f.tn=vec2(t.a,t.g)*2.-1.; f.emi=vec3(0.); f.gr=vec3(0.);\n"
        // faixas de rodagem emborrachadas, remendos e juntas
        + " float st=N(vec2(s*.0052,d*.115)).g, sq=N(vec2(s*.021,d*.31+.5)).r; float rb=clamp(exp(-pow((ed-5.1)/2.3,2.))*.55+smoothstep(.46,.86,st)*.55+smoothstep(.6,.9,sq)*.25,0.,1.); f.alb*=1.-.42*rb; f.rug=mix(f.rug,f.rug*.74,rb);\n"
        + " vec2 pc=floor(vec2(s/9.,(d+12.)/8.)); float ph=fract(sin(dot(pc,vec2(12.9,78.2)))*43758.5); if(ph>.86){ vec2 q=abs(fract(vec2(s/9.,(d+12.)/8.))-.5); float e=max(q.x,q.y); float pt=1.-smoothstep(.36,.365,e+(nf.r-.5)*.012); f.alb=mix(f.alb,f.alb*.62,pt); }\n"
        // terra, neve ou areia invadindo as bordas
        + " float cre=smoothstep(uG[8].y,13.4,ed+(nm.r-.5)*4.6+(nl.g-.5)*3.6); if(ed>7.){ vec2 ua=w*uG[0].y; vec4 b=textureGrad(uAlb,vec3(ua,1.),wx*uG[0].y,wy*uG[0].y), tb=textureGrad(uNrm,vec3(ua,1.),wx*uG[0].y,wy*uG[0].y); b.rgb*=uG[2].rgb; if(ed>12.){ vec4 b2=textureGrad(uAlb,vec3(w*uG[0].z,2.),wx*uG[0].z,wy*uG[0].z); float kb=clamp((nl.r*.62+nm.g*.42+uG[8].z-1.+(b2.a-b.a)*.18)*7.+.5,0.,1.)*smoothstep(12.,13.4,ed); b.rgb=mix(b.rgb,b2.rgb*uG[3].rgb,kb); } float k=clamp((cre*1.7-.75+(b.a-.5)*.55-(a.a-.5)*.25)*3.,0.,1.); f.alb=mix(f.alb,b.rgb*mix(1.,.74+.52*nl.g,uG[6].a),k); f.rug=mix(f.rug,tb.r,k); f.ao=mix(f.ao,tb.b,k); f.tn=mix(f.tn,vec2(tb.a,tb.g)*2.-1.,k); cre=k; if(uG[7].a>1.5) city(w,nl,nm,nf,f,k); } else cre=0.;\n"
        // pintura: linhas de borda, eixo, zebra e bordas sem mureta
        + " float wr=smoothstep(.26,.50,nf.a*.45+nm.g*.38+a.a*.22)*(1.-cre); float ln=smoothstep(11.02,11.05,ed)*(1.-smoothstep(11.32,11.35,ed)); ln=max(ln,(1.-smoothstep(.13,.16,ed))*(smoothstep(0.,.01,fract(s/18.))-smoothstep(.5,.51,fract(s/18.)))); int z=vK.x; float e=(vD.x*2.-1.)*16.;\n"
        + " if(z==7||z==6||z==9) ln*=1.-smoothstep(-.2,0.,e); vec3 pc1=uG[5].rgb; float pk=ln*wr*.88; f.alb=mix(f.alb,pc1,pk); f.rug=mix(f.rug,.55,pk); f.emi+=uG[5].rgb*uG[5].a*ln*(.75+.25*sin(uTime*2.+s*.05));\n"
        + " if(vD.y>.02){ float kb=smoothstep(10.50,10.54,ed)*(1.-smoothstep(12.25,12.3,ed))*smoothstep(.15,.45,vD.y); float q=smoothstep(.48,.50,fract(s/3.))-smoothstep(.98,1.,fract(s/3.)); vec3 kc=mix(uG[6].rgb,uG[7].rgb,q); float kw=kb*(1.-cre*.7)*(.72+.28*wr); f.alb=mix(f.alb,kc*(.62+.5*nf.r)*(1.-.35*rb),kw); f.rug=mix(f.rug,.5,kw); f.tn*=1.-.7*kw; f.gr+=rel(g,vP,smoothstep(10.30,10.72,ed)*(1.-smoothstep(12.1,12.4,ed))*smoothstep(.15,.45,vD.y)*(.05+.030*abs(sin(s*4.1888)))); f.ao*=1.-.22*(smoothstep(10.2,10.5,ed)-smoothstep(10.5,10.8,ed))*smoothstep(.15,.45,vD.y); }\n"
        + " if(vD.z>.02){ float hb=smoothstep(11.35,11.4,ed)*vD.z; vec3 hc=mix(vec3(.015),vec3(.85,.50,.02),hz((s+d*sign(d))/1.6)); f.alb=mix(f.alb,hc,hb*(.55+.45*wr)); f.rug=mix(f.rug,.5,hb); }\n"
        // largada: quadriculado e vagas do grid
        + " if(s>-62.&&s<4.&&ed<12.2){ float wk=.55+.45*wr; if(s>0.&&s<3.){ vec2 c=floor(vec2(s/1.5,(d+12.)/2.)); float b=mod(c.x+c.y,2.); f.alb=mix(f.alb,mix(vec3(.012),vec3(.80),b),wk); f.rug=mix(f.rug,.45,wk); } float x4=ed-4.5; float g1=0.; vec4 q=vec4(-6.4,-21.4,-33.4,-48.4); for(int i=0;i<4;i++){ float r=s-q[i]; if(r>-9.&&r<.3&&abs(x4)<2.6){ float fr=step(0.,r), sd=step(2.3,abs(x4))*step(-3.2,r); g1=max(g1,max(fr,sd)); } } f.alb=mix(f.alb,vec3(.78),g1*wk*.9); }\n"
        // zonas de efeito
        + " float zk=0., nv=max(dot(g,V),0.); if(z>0){ float ee=e+(z==6||z==7||z==9?0.:(nm.r-.5)*5.+(nf.r-.5)*1.6); float k=smoothstep(-.35,.35,ee)*(z!=7?1.-smoothstep(12.05,12.35,ed+(nf.r-.5)*.3):1.); float lm=z!=7?1.-smoothstep(12.05,12.35,ed+(nf.r-.5)*.3):1.; zk=smoothstep(-2.,0.,ee);\n"
        + "  if(z==1) ice(w,nl,nm,nf,f,smoothstep(-.9,.9,ee)*lm); else if(z==2) mud(w,s,d,nl,nm,nf,f,smoothstep(-1.2,1.,ee)*lm); else if(z==3) oil(w,nl,nm,f,k*smoothstep(.30,.42,nl.g*.4+nm.r*.5+k*.16+(1.-smoothstep(8.,12.,ed))*.10),nv); else if(z==4) acid(w,nl,nm,f,k,k*(1.-smoothstep(.2,2.,ee))); else if(z==5) lava(w,nl,nm,f,k);\n"
        + "  else if(z==6){ float q=fract((s+ed*.62)/5.-uTime*1.7), on=smoothstep(0.,.03,q)*(1.-smoothstep(.40,.43,q))*(1.-smoothstep(10.3,10.4,ed)); float fr=max(1.-smoothstep(.5,.55,e),smoothstep(10.9,10.95,ed))*k; vec2 pl=abs(fract(vec2(s/3.,(d+12.)/3.))-.5); float gp=smoothstep(.485,.495,max(pl.x,pl.y)); vec3 b=vec3(.070,.072,.080)*(.7+.6*nf.r); b=mix(b,mix(vec3(.015),vec3(.90,.55,.02),hz((s+d)/1.4)),fr); f.alb=mix(f.alb,b,k); f.met=mix(f.met,.75*(1.-fr),k); f.rug=mix(f.rug,.34+.2*nf.a,k); f.tn*=1.-k; f.emi+=k*on*vec3(3.4,1.65,.10)*(1.-fr)*mix(.26,1.,smoothstep(.08,.50,nv))/max(1.,uExp); f.ao*=1.-.4*gp*k; }\n"
        + "  else if(z==7){ vec2 pl=abs(fract(vec2(s/3.,(d+12.)/4.))-.5); float gp=smoothstep(.485,.495,max(pl.x,pl.y)); vec2 rv=fract(vec2(s/.5,(d+12.)/.5))-.5; float r1=(1.-smoothstep(.16,.24,length(rv)))*smoothstep(.43,.44,max(pl.x*.98,pl.y))*(1.-smoothstep(.475,.48,max(pl.x,pl.y))); float ch=fract((s+ed*.7)/6.); float ar=smoothstep(0.,.02,ch)*(1.-smoothstep(.30,.32,ch))*(1.-smoothstep(8.6,8.7,ed)); float ru=smoothstep(.52,.74,nm.g*.7+nf.r*.4); vec3 b=mix(vec3(.23,.235,.25),vec3(.17,.075,.03),ru)*(.75+.5*nf.a); b=mix(b,vec3(.85,.52,.03),ar*.9*(1.-ru*.6)); float hb=smoothstep(10.6,10.65,ed); b=mix(b,mix(vec3(.02),vec3(.85,.50,.02),hz((s+ed)/1.6)),hb); f.alb=mix(f.alb,b,k); f.met=mix(f.met,.7*(1.-ru)*(1.-ar)*(1.-hb),k); f.rug=mix(f.rug,mix(.36,.8,ru),k); f.tn*=1.-k; f.gr+=rel(g,vP,(r1*.03-gp*.03)*k); f.ao*=1.-.45*gp*k; }\n"
        + "  else if(z==9){ vec2 p=vec2(s,d)/2.6, r=vec2(1.,1.7320508), h=r*.5, a1=mod(p,r)-h, b1=mod(p-h,r)-h; vec2 gv=dot(a1,a1)<dot(b1,b1)?a1:b1; float hx=max(dot(abs(gv),vec2(.5,.8660254)),abs(gv.x)); float li=smoothstep(.445,.47,hx); vec2 id=p-gv; float pu=pow(.5+.5*sin(id.x*.55-uTime*5.+sin(id.y*1.7)),3.); f.alb=mix(f.alb,vec3(.040,.032,.062)*(.7+.6*nf.r),k); f.met=mix(f.met,.6,k); f.rug=mix(f.rug,.26+.2*nf.a,k); f.tn*=1.-k; f.emi+=k*(li*vec3(.95,.22,2.6)*(.35+1.1*pu)+(1.-li)*vec3(.10,.02,.30)*pu); }\n"
        + " }\n"
        // poças e umidade
        + " if(uG[8].x>0.&&z!=1){ float pd=smoothstep(.60,.70,nl.r*.55+Ns(w*.071+vec2(.31,.77)).r*.29+nm.r*.03+uG[8].x)*smoothstep(.90,.97,g.z)*(1.-cre*.5)*(1.-zk); f.alb*=mix(1.,.42,pd); f.rug=mix(f.rug,.035,pd); f.tn*=1.-pd*.97; f.gr*=1.-pd; f.coat=max(f.coat,pd*.8); }\n"
        + " vec3 n=normalize(g+vec3(f.tn*.85,0.)-f.gr); vec3 em=f.emi+f.alb*uG[9].rgb*vD.w*0.; vec3 c=shade(f.alb,clamp(f.rug,.04,1.),f.met,f.ao*vD.w,n,g,f.coat,em,vP,V,shadow(vP,g)); o=tone(fog(c,vP)); }\n";
    /**
     * Superfície por dentro de uma casca. vS = (metros ao longo, metros em volta a partir do piso); vK.x: 0 = tubo de concreto com teto de grade, 1 = trilha de setas de luz (vD.x = fração
     * percorrida), 2 = fundo de chapas do globo. uTb: 0 (1/raio, cor das luzes), 1 cor da parede, 2 cor do piso.
     */
    static final String CASCA_F = F + LIGHT
        + "in vec3 vP, vN; in vec2 vS; in vec4 vD; flat in ivec2 vK; uniform sampler2DArray uAlb, uNrm; uniform vec4 uG[10], uTb[3]; uniform float uLen; out vec4 o;\n"
        + "vec4 N(vec2 p){ return texture(uNoise,p); }\n"
        + "void main(){ gEv=1.6; gSp=.7; vec3 g=normalize(vN), V=normalize(uCam-vP); float s=vS.x,d=vS.y,ed=abs(d); if(s>uLen*.5&&vK.x==0) s-=uLen; vec3 em=vec3(0.); float nv=max(dot(g,V),0.);\n"
        + " if(vK.x==1){ float q=fract((s+ed*.8)/5.-uTime*1.5), a=smoothstep(0.,.03,q)*(1.-smoothstep(.34,.37,q))*(1.-smoothstep(1.56,1.62,ed)); if(a<.03) discard; vec3 c=mix(vec3(1.75,.70,.04),vec3(.12,1.45,.24),smoothstep(.62,.78,vD.x))*mix(.35,1.,smoothstep(.08,.5,nv))/max(1.,uExp); o=tone(fog(c*a,vP)); return; }\n"
        + " vec4 nl=N(vS*.0137), nm=N(vS*.071+vec2(.31,.77)), nf=N(vS*.37); vec3 alb; float rug, met=0., ao, k=.9; vec2 uv; vec4 t;\n"
        + " if(vK.x==2){ uv=vP.xy*.42; vec4 a=texture(uAlb,vec3(uv,9.)); t=texture(uNrm,vec3(uv,9.)); float ru=smoothstep(.50,.78,nm.g*.7+nf.r*.4); vec2 j=vec2((.5-abs(fract(s/3.1)-.5))*3.1,(.5-abs(fract(d*8./6.28318)-.5))*6.28318/8.*max(s,.6)); float gp=1.-smoothstep(.03,.08,min(j.x,j.y)); alb=a.rgb*mix(vec3(.62,.64,.68),vec3(.46,.24,.13),ru*.7)*(.72+.5*nl.g); met=.75*(1.-ru*.8); rug=clamp(t.r*mix(.75,1.3,ru),.1,1.); ao=t.b*(1.-.5*gp); float b=smoothstep(uTb[2].a-1.15,uTb[2].a-1.1,s); vec3 rc=mix(uG[6].rgb,uG[7].rgb,step(.5,fract(d*18./6.28318))); alb=mix(alb,rc*(.7+.4*nf.r),b*.92); met*=1.-b; rug=mix(rug,.5,b); }\n"
        + " else {\n"
        // teto de grade de aço: só as barras existem
        + "  if(ed*uTb[0].x>2.02){ vec2 q=abs(fract(vec2(s/2.4,d/2.35619)+.5)-.5)*vec2(2.4,2.35619); if(min(q.x,q.y)>.085) discard; o=tone(fog(shade(vec3(.30,.30,.31),.5,.8,1.,g,g,0.,em,vP,V,shadow(vP,g)),vP)); return; }\n"
        + "  uv=vS*.35; vec4 a=texture(uAlb,vec3(uv,12.)); t=texture(uNrm,vec3(uv,12.)); float fl=1.-smoothstep(8.55,8.62,ed); vec2 pc=vec2(s/6.,(ed-8.6)/4.7), pl=(.5-abs(fract(pc)-.5))*vec2(6.,4.7); float h=fract(sin(dot(floor(pc)+vec2(d>0.?7.:0.,0.),vec2(12.9,78.2)))*43758.5);\n"
        + "  float gp=(1.-smoothstep(.025,.06,min(pl.x,pl.y)))*(1.-fl); vec2 bv=(abs(fract(vec2(s/1.5,(ed-8.6)/1.175))-.5))*vec2(1.5,1.175); float bo=(1.-smoothstep(.045,.06,length(bv)))*(1.-smoothstep(.22,.26,min(pl.x,pl.y)))*(1.-fl);\n"
        + "  alb=a.rgb*mix(uTb[1].rgb*(.80+.34*h),uTb[2].rgb,fl)*(.76+.46*nl.g); float ld=smoothstep(.35,.95,nm.g*.6+N(vec2(s*.31,d*.021)).r*.6); alb*=1.-.30*ld*(1.-fl); rug=t.r; ao=t.b*(1.-.55*gp)*(1.-.35*bo); alb=mix(alb,vec3(.16,.155,.15),bo); met=bo*.8;\n"
        // piso: borracha, linhas e largada
        + "  float rb=clamp(exp(-pow((ed-3.2)/1.7,2.))*.5+smoothstep(.46,.86,N(vec2(s*.0052,d*.115)).g)*.55,0.,1.)*fl; alb*=1.-.42*rb; float wr=smoothstep(.26,.50,nf.a*.45+nm.g*.38+a.a*.22); float ln=smoothstep(8.00,8.03,ed)*(1.-smoothstep(8.32,8.35,ed)); ln=max(ln,(1.-smoothstep(.12,.15,ed))*(smoothstep(0.,.01,fract(s/12.))-smoothstep(.5,.51,fract(s/12.)))); alb=mix(alb,uG[5].rgb,ln*wr*.88); em+=uG[5].rgb*uG[5].a*ln;\n"
        + "  if(s>0.&&s<3.&&ed<8.6){ vec2 c=floor(vec2(s/1.5,(d+9.)/1.5)); alb=mix(alb,mix(vec3(.012),vec3(.80),mod(c.x+c.y,2.)),.55+.45*wr); }\n"
        // luzes: duas fitas ao longo das paredes e um anel a cada 24 m (branco na largada)
        + "  float rg=abs(fract(s/24.+.5)-.5)*24.; vec3 lc=abs(s)<6.?vec3(1.4):uTb[0].yzw; float li=max((1.-smoothstep(.08,.12,abs(ed-12.57)))*step(.10,fract(s/6.)),(1.-smoothstep(.09,.13,rg))*smoothstep(8.62,8.7,ed)); em+=lc*li*2.1/max(1.,uExp); alb=mix(alb,vec3(.05),li);\n"
        + " }\n"
        + " vec3 n=bump(g,vP,uv,vec2(t.a,t.g)*2.-1.,k); o=tone(fog(shade(alb,clamp(rug,.04,1.),met,ao*vD.w,n,g,0.,em,vP,V,shadow(vP,g)),vP)); }\n";
    static final String TERR_F = GND
        + "void main(){ vec3 g=normalize(vN), V=normalize(uCam-vP); vec2 w=vP.xy; vec4 nl=N(w*.0137), nm=N(w*.071+vec2(.31,.77)), nf=N(w*.37); vec3 dx=dFdx(vP), dy=dFdy(vP);\n"
        + " vec2 ua=w*uG[0].y, ub=w*uG[0].z; vec4 a=texture(uAlb,vec3(ua,1.)), t=texture(uNrm,vec3(ua,1.)), b=texture(uAlb,vec3(ub,2.)), q=texture(uNrm,vec3(ub,2.)); vec3 ma=texture(uAlb,vec3(ua.yx*.21+.4,1.)).rgb;\n"
        + " float k=clamp((nl.r*.62+nm.g*.42+uG[8].z-1.+(b.a-a.a)*.18)*7.+.5,0.,1.); Sf f; f.alb=mix(a.rgb*uG[2].rgb*mix(vec3(1.),ma*uG[2].a,.55),b.rgb*uG[3].rgb,k)*mix(1.,.74+.52*nl.g,uG[6].a); f.rug=mix(t.r,q.r,k); f.ao=mix(t.b,q.b,k); f.tn=mix(vec2(t.a,t.g),vec2(q.a,q.g),k)*2.-1.; f.met=0.; f.coat=0.; f.emi=vec3(0.); f.gr=vec3(0.);\n"
        + " if(uG[7].a>1.5) city(w,nl,nm,nf,f,smoothstep(.90,.985,g.z)*(1.-vD.z*.0)); else if(uG[7].a>.5){ float fl=smoothstep(.80,.95,g.z)*smoothstep(.30,.55,nl.b*.5+nm.g*.4+.1); float rp=ripple(w*.8,nl,nm); f.gr+=rel(g,vP,rp*.085*fl); f.alb*=1.+(rp-.4)*.16*fl; }\n"
        + " vec3 n=normalize(g+vec3(f.tn*1.0,0.)-f.gr); float rk=1.-smoothstep(.60,.80,g.z+(nm.r-.5)*.22); if(rk>.004){ vec3 aw=abs(g); aw.xy=pow(aw.xy,vec2(3.)); float wx=aw.x/(aw.x+aw.y+1e-4); float sc=uG[0].w; vec2 u1=vP.yz*sc, u2=vP.xz*sc; vec4 r1=textureGrad(uAlb,vec3(u1,3.),dx.yz*sc,dy.yz*sc), r2=textureGrad(uAlb,vec3(u2,3.),dx.xz*sc,dy.xz*sc), s1=textureGrad(uNrm,vec3(u1,3.),dx.yz*sc,dy.yz*sc), s2=textureGrad(uNrm,vec3(u2,3.),dx.xz*sc,dy.xz*sc); vec4 r=mix(r2,r1,wx), s=mix(s2,s1,wx); vec3 rc=r.rgb*uG[4].rgb*(.72+.55*nl.b); vec3 nr=normalize(g*1.1+vec3((s2.a*2.-1.)*(1.-wx),(s1.a*2.-1.)*wx,mix(s2.g,s1.g,wx)*2.-1.)); f.alb=mix(f.alb,rc,rk); f.rug=mix(f.rug,s.r,rk); f.ao=mix(f.ao,s.b,rk); n=normalize(mix(n,nr,rk)); }\n"
        + " float lv=uG[8].w-8.*vD.x, wt=vD.z*(1.-smoothstep(.0,.9,vP.z-lv-(nm.r-.5)*.5)); if(uG[9].a<.5&&(uG[7].a<.5||uG[7].a>1.5)) { f.alb*=1.-.55*wt; f.rug=mix(f.rug,.22,wt); } float gl=vD.z*exp(-max(0.,vP.z-lv)*.55); f.emi+=f.alb*uG[9].rgb*gl*uG[9].a;\n"
        + " vec3 c=shade(f.alb,clamp(f.rug,.05,1.),0.,f.ao*vD.w,n,g,0.,f.emi,vP,V,shadow(vP,g)); o=tone(fog(c,vP)); }\n";
    static final String LIQ_F = GND
        + "void main(){ vec3 g=vec3(0.,0.,1.), V=normalize(uCam-vP); vec2 w=vP.xy; vec4 nl=N(w*.0137), nm=N(w*.071+vec2(.31,.77)), nf=N(w*.37); float sh=1.-smoothstep(0.,.10,vD.x+(nf.r-.5)*.05); int z=vK.x;\n"
        + " Sf f; f.alb=vec3(.05); f.rug=.5; f.met=0.; f.ao=1.; f.coat=0.; f.tn=vec2(0.); f.emi=vec3(0.); f.gr=vec3(0.);\n"
        + " if(z==1) ice(w,nl,nm,nf,f,1.); else if(z==3){ oil(w,nl,nm,f,1.,V.z); f.gr+=wave(w*.09+uTime*.01,w.yx*.15-uTime*.012)*.14; } else if(z==4) acid(w,nl,nm,f,1.,sh*.7); else if(z==5){ lava(w,nl,nm,f,1.); f.emi+=vec3(3.6,.7,.05)*sh; } else if(z==11) swamp(w,nl,nm,nf,f,1.); else neon(w,nl,nm,f,1.);\n"
        + " vec3 n=normalize(g-f.gr); vec3 c=shade(f.alb,clamp(f.rug,.04,1.),f.met,1.,n,g,f.coat,f.emi,vP,V,shadow(vP,g)); o=tone(fog(c,vP)); }\n";

    // ------------------------------------------------------------------ partículas e fitas
    /** Retângulo por partícula (o escudo é uma esfera calculada raio a raio, cortada no chão): aP = centro + meia-medida; aX = eixo (faíscas alongadas) + giro; aC = cor; aK = tipo, variante, idade (0..1), força. */
    static final String PART_V = V
        + "layout(location=0) in vec4 aP; layout(location=1) in vec4 aX; layout(location=2) in vec4 aC; layout(location=3) in vec4 aK; uniform mat4 uVP; uniform vec3 uCam, uR, uU;\n"
        + "out vec3 vP; out vec2 vQ; out vec4 vT, vC; flat out vec4 vK; flat out float vM;\n"
        + "void main(){ vec2 q=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.; vec4 k=aK*255.; int t=int(k.x+.5); vec3 P; float b=.8, L=dot(aX.xyz,aX.xyz);\n"
        + " if(t==5){ P=aP.xyz+vec3(q*aP.w,0.); b=.06; } else if(L>1e-6){ float l=sqrt(L); vec3 d=aX.xyz/l, s=cross(d,normalize(uCam-aP.xyz)); s/=max(length(s),.05); P=aP.xyz+d*(q.y*(l+aP.w))+s*(q.x*aP.w); b=1.; }\n"
        + " else { float c=cos(aX.w),n=sin(aX.w); vec2 v=t==4?vec2(q.x*.85,q.y*1.25+.75):q; P=aP.xyz+(uR*(v.x*c-v.y*n)+uU*(v.x*n+v.y*c))*aP.w; }\n"
        + " if(t==7){ P=mix(aP.xyz,P,1.35); q*=1.35; } vP=P; vQ=q; vC=aC; vK=vec4(float(t),k.y,aK.z,aK.w); vec2 u=vec2(q.x*.5+.5,.5-q.y*.5); bool ex=t==1||t==4; vec2 g=ex?vec2(8.,6.):vec2(8.); float nf=ex?47.:15., f=t==4?2.+k.y*1.3+aK.z*13.:aK.z*nf, i0=floor(f), i1=min(i0+1.,nf), o=ex?0.:floor(k.y+.5)*16.; vM=f-i0; i0+=o; i1+=o;\n"
        + " vT=vec4((vec2(mod(i0,8.),floor(i0/8.))+u)/g,(vec2(mod(i1,8.),floor(i1/8.))+u)/g); float mx=6.; if(t==7){ vT=aP; b=1.6; mx=11.; }\n"
        // puxa só a profundidade para perto da câmera: o disco de fumaça não é cortado pelo chão
        + " gl_Position=uVP*vec4(P,1.); vec4 e=uVP*vec4(P+normalize(uCam-P)*min(aP.w*b,mx),1.); gl_Position.z=e.z/e.w*gl_Position.w; }\n";
    static final String PART_F = F + LIGHT
        + "in vec3 vP; in vec2 vQ; in vec4 vT, vC; flat in vec4 vK; flat in float vM; uniform sampler2D uSm, uFa, uFb; out vec4 o;\n"
        // fogo pela temperatura h (0..1), já na cor da tela: brasa, laranja, amarelo, quase branco só no miolo; cobre o fundo em vez de somar
        + "vec3 ramp(float h){ return h<.30?mix(vec3(.36,.05,.01),vec3(.95,.34,.035),h/.30):h<.62?mix(vec3(.95,.34,.035),vec3(1.,.66,.13),(h-.30)/.32):mix(vec3(1.,.66,.13),vec3(1.,.95,.72),clamp((h-.62)/.36,0.,1.)); }\n"
        // labareda: língua que afina para cima, ondula e é roída por ruído que sobe; mais quente na base e no miolo
        + "float flick(){ float s=vK.w*9.7+vK.y*3.3,a=vK.z,y=vQ.y*.5+.5; vec2 n=texture(uNoise,vec2(vQ.x*.16+s,y*.30-a*.55+s*1.7)).rg-.42; float x=vQ.x+n.g*1.3*y, w=mix(.74,.14,y*y), e=1.-abs(x)/w; return clamp((e*(1.30-.80*y)+n.r*1.5*y-.16)*smoothstep(-.02,.30,y+n.g*.5)-a*a*.75,0.,1.); }\n"
        + "float heat(int t){ if(t==4) return flick(); { vec2 m=mix(texture(uFb,vT.xy).rg,texture(uFb,vT.zw).rg,vM); return clamp(m.x*(.35+.65*m.x)*1.12,0.,1.)*vC.a; } }\n"
        + "float hexl(vec2 p){ vec2 r=vec2(1.,1.7320508),h=r*.5,a=mod(p,r)-h,b=mod(p-h,r)-h,g=dot(a,a)<dot(b,b)?a:b; return smoothstep(.40,.49,max(dot(abs(g),vec2(.5,.8660254)),abs(g.x))); }\n"
        + "void main(){ int t=int(vK.x+.5); vec3 c=vec3(0.); float a=0.;\n"
        + "#ifdef ADD\n"
        + " if(t==1||t==4){ float h=heat(t)*(t==4?vC.a:1.); if(h<.02) discard; o=vec4(ramp(h)*h*.10,h*h*(t==1?.34:.26)); return; }\n"
        + " if(t==2){ float w=1.-vQ.x*vQ.x, l=vQ.y*.5+.5; float e=w*w*smoothstep(0.,.55,l)*(1.-smoothstep(.86,1.,l))*vC.a; c=mix(vC.rgb*vC.rgb,vec3(1.),smoothstep(.6,1.,w*l)*.75)*e*3.2; }\n"
        + " else if(t==3){ float r=1.-min(1.,length(vQ)); c=vC.rgb*vC.rgb*(r*r*(.35+.65*r*r))*vC.a*3.*vK.w; }\n"
        + " else if(t==5){ float r=length(vQ); float n=texture(uNoise,vP.xy*.09).r; float th=vK.y>.5?.90:.72; float e=smoothstep(th,.95,r+(n-.5)*.05)*(1.-smoothstep(.95,1.,r)); c=vC.rgb*vC.rgb*e*vC.a*vK.w*2.; }\n"
        + " else if(t==7){ vec3 D=normalize(vP-uCam), oc=uCam-vT.xyz; float bq=dot(oc,D), r2=(dot(oc,oc)-bq*bq)/(vT.w*vT.w); if(r2>1.) discard; float r=sqrt(r2), z=sqrt(1.-r2), ct=0.; if(vK.w>.5){ float s=-bq-z*vT.w; if(s<.5) s=-bq+z*vT.w; float h=oc.z+D.z*s+1.15; if(h<0.) discard; ct=exp(-h*4.5); } vec2 p=vQ/(.45+z)*3.4+vec2(0.,uTime*.25); float rim=pow(r,4.)*(1.-smoothstep(.95,1.,r)), sw=pow(.5+.5*sin(vQ.y*5.-uTime*7.),8.); c=vC.rgb*vC.rgb*vC.a*(rim*.85+hexl(p)*(.12+.55*rim+.38*sw)+.03+ct*.8); }\n"
        + " c=1.-exp(-c); float m=max(c.r,max(c.g,c.b)); if(m<.003) discard; o=vec4(c,smoothstep(.30,1.,m)*.75);\n"
        + "#else\n"
        + " vec3 al=vC.rgb*vC.rgb; if(t==4){ float h=heat(4); a=smoothstep(.0,.34,h)*vC.a; if(a<.004) discard; o=vec4(ramp(h)*a,a); return; }\n"
        + " if(t<2){ vec2 m=t==0?mix(texture(uSm,vT.xy).rg,texture(uSm,vT.zw).rg,vM):mix(texture(uFa,vT.xy).rg,texture(uFa,vT.zw).rg,vM); float l=m.x*1.2; a=m.y*vC.a; c=al*(uSunC*(l*l*.80+l*.20)+irr(vec3(0.,0.,1.))*uEnvK*(.35+.65*l)); }\n"
        + " else { float r=dot(vQ,vQ); if(vK.w<.5) r+=(texture(uNoise,vQ*.09+vK.y*.37).r-.35)*1.5; a=vC.a*(1.-smoothstep(.45,1.,r)); c=al*(uSunC*(.55+.45*vQ.y)+irr(vec3(0.,0.,1.))*uEnvK)*(1.+vK.w*2.*smoothstep(.35,0.,abs(vQ.x-.2))); }\n"
        + " if(a<.004&&t!=1) discard; c=tone(fog(c,vP)).rgb*a; if(t==1){ float h=heat(1), b=smoothstep(.02,.32,h); c=mix(c,ramp(h),b); a=mix(a,1.,b); if(a<.004) discard; } o=vec4(c,a);\n"
        + "#endif\n}\n";
    /** Fitas: posição, (de lado −1..1, ao longo 0..1), cor, (tipo, semente, força, puxada para a câmera em 1/50 m). */
    static final String RIB_V = V
        + "layout(location=0) in vec3 aPos; layout(location=1) in vec2 aUv; layout(location=2) in vec4 aC; layout(location=3) in vec4 aK; uniform mat4 uVP; uniform vec3 uCam; out vec3 vP; out vec2 vU; out vec4 vC; flat out vec4 vK;\n"
        + "void main(){ vP=aPos; vU=aUv; vC=aC; vK=vec4(aK.x*255.,aK.yz,aC.r); gl_Position=uVP*vec4(aPos,1.); vec4 e=uVP*vec4(aPos+normalize(uCam-aPos)*aK.w*5.1,1.); gl_Position.z=e.z/e.w*gl_Position.w; }\n";
    static final String RIB_F = F + LIGHT
        + "in vec3 vP; in vec2 vU; in vec4 vC; flat in vec4 vK; out vec4 o;\n"
        + "vec4 flame(){ float x=vU.y,y=vU.x; vec2 n=texture(uNoise,vec2(x*.30-uTime*1.7+vK.y*3.,vK.y*7.3+y*.05)).rg; float w=(1.-pow(x,1.5))*(.60+.40*smoothstep(0.,.14,x))*(.72+.56*n.r); float e=1.-smoothstep(0.,1.,abs(y)/max(w,.02)); e*=1.-smoothstep(.72,1.,x+n.g*.25); float co=smoothstep(.28,.62,e)*(1.-smoothstep(.22,.70,x)); float dm=pow(.5+.5*cos(x*44.),5.)*(1.-smoothstep(.04,.46,x))*smoothstep(.3,.8,e); return vec4(e,co,dm,x)*vec4(smoothstep(1.2,4.,distance(uCam,vP)),1.,1.,1.); }\n"
        // cor da chama já na tela (cobre o fundo, não soma): vK.z = 0 azul; .5 laranja de miolo claro; 1 amarelo-laranja de miolo azul (dois nitros)
        + "vec4 fire(){ vec4 f=flame(); float e=f.x,x=f.w,k=vK.z; vec3 c; if(k<.25){ c=mix(vec3(.03,.13,.90),vec3(.20,.56,1.),smoothstep(.05,.75,e)); c=mix(c,vec3(.80,.94,1.),f.y); } else { float t=clamp(x*.74+(1.-e)*.50-.16,0.,1.), b=k<.75?f.y:smoothstep(.58,.92,e)*(1.-smoothstep(.12,.40,x)); c=t<.5?mix(vec3(1.,.80,.24),vec3(1.,.47,.05),t*2.):mix(vec3(1.,.47,.05),vec3(.84,.14,.02),t*2.-1.);\n"
        + " c=mix(c,k<.75?vec3(1.,.96,.84):mix(vec3(.05,.24,1.),vec3(.40,.74,1.),smoothstep(.75,1.,e)*(1.-smoothstep(0.,.22,x))),b); } c+=f.z*.22; return vec4(min(c,vec3(1.)),smoothstep(0.,.50,e)*(1.-.35*x)); }\n"
        + "void main(){ int t=int(vK.x+.5); vec3 c=vec3(0.); float a=0.;\n"
        + "#ifdef ADD\n"
        + " if(t==0){ vec4 f=fire(); if(f.a<.01) discard; o=vec4(f.rgb*f.a*f.a*.10,f.a*f.a*vK.w)*vC.a; return; }\n"
        + " else if(t==1){ float w=1.-vU.x*vU.x, l=vU.y; c=vC.rgb*vC.rgb*(w*w*1.5+pow(w,5.)*1.3)*smoothstep(0.,.75,l)*(1.-smoothstep(.93,1.,l))*vC.a; }\n"
        + " else if(t==2){ float x=vU.y,y=vU.x; vec2 n=texture(uNoise,vec2(x*.6-uTime*2.3,vK.y*5.+y*.09)).rg; float w=(1.-x*x)*(.7+.6*n.r); float e=1.-smoothstep(0.,1.,abs(y)/max(w,.02)); c=(vec3(1.,.34,.05)*e*2.+vec3(1.,.85,.55)*pow(e,3.)*(1.-x)*2.6)*vC.a; }\n"
        + " else if(t==4){ float x=vU.y, y=vU.x; float s=.10+.42*x, e=(exp(-pow((y-.26-.10*x)/s,2.))+exp(-pow((y+.26+.10*x)/s,2.)))*smoothstep(0.,.10,x)*pow(1.-x,1.4); c=vC.rgb*e*vC.a; o=vec4(c,0.); return; }\n"
        + " c=1.-exp(-c); float m=max(c.r,max(c.g,c.b)); if(m<.003) discard; o=vec4(c,smoothstep(.25,1.,m)*.8);\n"
        + "#else\n"
        + " if(t==0){ vec4 f=fire(); a=f.a*vC.a; if(a<.004) discard; o=vec4(f.rgb*a,a); return; }\n"
        + " if(t<=2){ a=max(0.,1.-abs(vU.x))*(t==1?vU.y*.75:(1.-vU.y)*.55)*vC.a; }\n"
        + " else if(t==5){ float n=texture(uNoise,vP.xy*.9).r; a=vC.a*(1.-smoothstep(.55,1.,abs(vU.x)))*(.62+.6*n); c=vC.rgb*vC.rgb; }\n"
        + " else if(t==6){ vec2 d=abs(vU); a=vC.a*(1.-smoothstep(.30,1.,d.x))*(1.-smoothstep(.42,1.,d.y)); }\n"
        + " else if(t==7){ float r=length(vU), n=texture(uNoise,vP.xy*.11+vK.y).r, m=texture(uNoise,vP.xy*.31).g; a=(1.-smoothstep(.80,.86,r+(n-.5)*.42+(m-.5)*.10))*vC.a; if(a<.01) discard; vec3 V=normalize(uCam-vP), g=vec3(0.,0.,1.); float th=n*2.6+m*.8+dot(V,g)*1.1; vec3 ir=.5+.5*cos(6.2832*(vec3(0.,.33,.67)+th)); c=shade(vec3(.006)+ir*ir*.030*smoothstep(.35,.8,r),.05,0.,1.,g,g,1.,vec3(0.),vP,V,shadow(vP,g)); o=vec4(tone(fog(c,vP)).rgb*a,a); return; }\n"
        + " else if(t==8){ float r=length(vU), n=texture(uNoise,vP.xy*.17+vK.y).r, m=texture(uNoise,vP.xy*.6).g; a=vC.a*(1.-smoothstep(.25,.95,r+(n-.5)*.55))*(.70+.5*m); c=vec3(.004,.0035,.003); }\n"
        + " if(a<.004) discard; o=vec4(tone(c).rgb*a,a);\n"
        + "#endif\n}\n";
    /** Tempo: neve, cinza, brasas, chuva, areia ao vento; tudo calculado no processador gráfico numa caixa em volta da câmera. */
    static final String WEA_V = V
        + "uniform mat4 uVP; uniform vec3 uCam,uR,uU,uVel; uniform vec4 uBox,uKind; uniform float uTime; out vec2 vQ; out float vA; flat out float vS;\n"
        + "float h(float n){ return fract(sin(n)*43758.5453); }\n"
        + "void main(){ vec2 q=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.; float i=float(gl_InstanceID); vec3 r=vec3(h(i*1.31+.7),h(i*2.17+3.1),h(i*3.73+5.9)); float s=h(i*4.91+1.7);\n"
        + " vec3 S=vec3(uBox.w,uBox.w,22.), p=r*S*2.+uVel*uTime*(.7+.6*s); p.xy+=vec2(sin(uTime*(.6+s)+i),cos(uTime*(.5+r.x)+i*1.7))*uKind.w; p=mod(p-uBox.xyz+S,S*2.)-S+uBox.xyz; p.z=uBox.z+abs(p.z-uBox.z)*.9;\n"
        + " float z=uKind.y*(.5+s); vec3 P; if(uKind.z>0.){ vec3 d=normalize(uVel), k=normalize(cross(d,uCam-p)); P=p+d*q.y*uKind.z*(.6+.8*s)+k*q.x*z; } else P=p+(uR*q.x+uU*q.y)*z;\n"
        + " vec2 e=abs(p.xy-uBox.xy)/uBox.w; vA=(1.-smoothstep(.72,1.,max(e.x,e.y)))*(.45+.55*h(i*7.1)); vQ=q; vS=s; gl_Position=uVP*vec4(P,1.); }\n";
    static final String WEA_F = "#version 300 es\nprecision mediump float;\nin vec2 vQ; in float vA; flat in float vS; uniform vec4 uCol; uniform highp float uTime; uniform vec4 uKind2; out vec4 o;\n"
        + "void main(){ float r=dot(vQ,vQ); float a=uKind2.x>0.?(1.-abs(vQ.x))*(1.-vQ.y*vQ.y):1.-smoothstep(.15,1.,r); a*=vA*uCol.a; if(uKind2.y>0.) a*=.25+.75*pow(.5+.5*sin(float(uTime)*(1.5+3.*vS)+vS*40.),2.); if(a<.004) discard; o=vec4(uCol.rgb*a,uKind2.z>0.?a*uKind2.z:a); }\n";

    // ------------------------------------------------------------------ garagem dos menus
    /** Céu para as câmeras baixas: o ambiente do planeta, dissolvido na névoa perto do horizonte. */
    static final String SKY_F = F + LIGHT + "uniform highp sampler2D uSky; in vec2 uv; uniform vec3 uA, uB, uC; uniform vec4 uSk; out vec4 o; void main(){ vec2 q=uv*2.-1.; vec3 d=normalize(uA+uB*q.x+uC*q.y); float e=degrees(asin(clamp(d.z,-1.,1.)));\n"
      + " vec3 c=texture(uSky,vec2(atan(d.y,d.x)*.1591549+.5,clamp((46.-e)*.02,.004,.996))).rgb; c=mix(c,tone(textureLod(uEnv,d,2.).rgb*uEnvK).rgb,smoothstep(38.,46.,e)); c=mix(c,tone(uFog.rgb).rgb,uSk.x*exp(-max(0.,e)*uSk.y)); float m=max(c.r,max(c.g,c.b)); o=vec4(c*uSk.z,clamp((m-.93)*uSk.w,0.,1.)); }\n";
    /** Fundo pronto da garagem: uMap = escala e deslocamento de uv; uK = (claridade, granulado). Fora da imagem, o piso espelha e escurece; o teto só apaga. */
    static final String PLATE_F = F + "in vec2 uv; uniform sampler2D uT; uniform vec4 uMap; uniform vec3 uK; out vec4 o; void main(){ vec2 q=uv*uMap.xy+uMap.zw, b=max(vec2(max(.04-q.x,q.x-.96),q.y-.96),0.); float t=smoothstep(-.005,.13,q.y); q=1.-abs(1.-abs(q)); vec3 c=texture(uT,q).rgb*exp(-90.*dot(b,b))*t; float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))+uK.z)); o=vec4(c*uK.x+(n-.5)*uK.y,0.); }\n";
    /** Sombra larga e macia no piso: mapa de sombras com 24 amostras + oclusão de contato (retângulo arredondado sob o carro). */
    static final String SOFTSH_V = V + "uniform mat4 uVP; uniform vec2 uZ; out vec3 vP; void main(){ vec2 q=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.; vP=vec3(q*uZ.y,uZ.x); gl_Position=uVP*vec4(vP,1.); }\n";
    static final String SOFTSH_F = F + "in vec3 vP; uniform sampler2DShadow uShadow; uniform mat4 uShM; uniform vec4 uBox, uK; uniform vec3 uO; out vec4 o;\n"
        + "void main(){ float l=0.; for(int i=0;i<24;i++){ float a=float(i)*2.39996, r=sqrt((float(i)+.5)/24.)*uK.z; vec3 p=(uShM*vec4(vP+vec3(cos(a)*r,sin(a)*r,.02),1.)).xyz; l+=texture(uShadow,p); } l=mix(1.,l/24.,uK.y);\n"
        + " vec2 w=vP.xy-uO.xy, q=abs(vec2(w.x*uBox.x+w.y*uBox.y,-w.x*uBox.y+w.y*uBox.x)-vec2(uK.w,0.))-uBox.zw+.9; float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.9; float a=1.-uK.x*(1.-smoothstep(-1.1,.85,d)); float e=1.-smoothstep(.73,.973,length(vP.xy)/uO.z); o=vec4(vec3(mix(1.,l*a,e)),1.); }\n";

    // ------------------------------------------------------------------ acabamento de tela
    static final String FULL_V = V + "out vec2 uv; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); uv=p*.5+.5; gl_Position=vec4(p,0.,1.); }\n";
    static final String BRIGHT_F = F + "in vec2 uv; uniform sampler2D uT; uniform vec2 uPx; out vec4 o; vec3 s(vec2 d){ vec4 c=texture(uT,uv+d*uPx); return c.rgb*c.rgb*c.a; }\n"
        + "void main(){ o=vec4((s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*.25,1.); }\n";
    static final String DOWN_F = F + "in vec2 uv; uniform sampler2D uT; uniform vec2 uPx; out vec4 o; void main(){ vec3 c=texture(uT,uv).rgb*4.; c+=texture(uT,uv+uPx).rgb+texture(uT,uv-uPx).rgb+texture(uT,uv+vec2(uPx.x,-uPx.y)).rgb+texture(uT,uv-vec2(uPx.x,-uPx.y)).rgb; o=vec4(c*.125,1.); }\n";
    static final String UP_F = F + "in vec2 uv; uniform sampler2D uT; uniform vec2 uPx; uniform float uK; out vec4 o; void main(){ vec2 h=uPx*.5; vec3 c=texture(uT,uv+vec2(-h.x*2.,0.)).rgb+texture(uT,uv+vec2(h.x*2.,0.)).rgb+texture(uT,uv+vec2(0.,h.y*2.)).rgb+texture(uT,uv+vec2(0.,-h.y*2.)).rgb; c+=2.*(texture(uT,uv+vec2(-h.x,h.y)).rgb+texture(uT,uv+h).rgb+texture(uT,uv+vec2(h.x,-h.y)).rgb+texture(uT,uv-h).rgb); o=vec4(c*(uK/12.),1.); }\n";
    /** Composição: imagem + brilho, borrão radial (nitro), vinheta e ajuste de cor. */
    static final String FINAL_F = F + "in vec2 uv; uniform sampler2D uT, uB; uniform float uBk, uRad, uVig; uniform vec3 uLift, uGain; uniform float uSat, uFade; uniform vec2 uAA; out vec4 o;\n"
        + "float lu(vec2 d){ return dot(texture(uT,uv+d*uAA).rgb,vec3(.3,.59,.11)); }\n"
        + "vec3 aa(){ float a=lu(vec2(-.5)),b=lu(vec2(.5,-.5)),e=lu(vec2(-.5,.5)),f=lu(vec2(.5)); vec3 m=texture(uT,uv).rgb; float l=dot(m,vec3(.3,.59,.11)), lo=min(l,min(min(a,b),min(e,f))), hi=max(l,max(max(a,b),max(e,f))); if(hi-lo<.05) return m;\n"   // suaviza os degraus quando não há amostras múltiplas
        + " vec2 d=vec2((e+f)-(a+b),(a+e)-(b+f)); d*=1./(min(abs(d.x),abs(d.y))+max((a+b+e+f)*.03125,.0078)); d=clamp(d,-7.,7.)*uAA; vec3 x=.5*(texture(uT,uv-d*.1667).rgb+texture(uT,uv+d*.1667).rgb), y=x*.5+.25*(texture(uT,uv-d*.5).rgb+texture(uT,uv+d*.5).rgb); float k=dot(y,vec3(.3,.59,.11)); return k<lo||k>hi?x:y; }\n"
        + "void main(){ vec2 q=uv-vec2(.5,.42); float r2=dot(q,q); vec3 c=uAA.x>0.?aa():texture(uT,uv).rgb; if(uRad>.002){ float k=uRad*smoothstep(.05,.42,r2); if(k>.002){ float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); vec3 b=vec3(0.); for(int i=0;i<8;i++) b+=texture(uT,uv-q*k*((float(i)+j)*.125)).rgb; c=b*.125; } }\n"
        + " c+=texture(uB,uv).rgb*uBk; float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,uSat)*uGain+uLift*(1.-c); vec2 v=uv-.5; c*=1.-uVig*smoothstep(.10,.55,dot(v,v)*1.25); o=vec4(c*uFade,1.); }\n";
}
