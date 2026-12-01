const fs=require("fs");
const src=fs.readFileSync("../vivacril-app/www/produtos.js","utf8");
const g={}; new Function("g", src+";g.C=COLORS;g.P=defaultProducts;")(g);
const lin=c=>{c/=255;return c<=0.04045?c/12.92:Math.pow((c+0.055)/1.055,2.4)};
const lrv=h=>{const r=parseInt(h.slice(1,3),16),gg=parseInt(h.slice(3,5),16),b=parseInt(h.slice(5,7),16);
  return Math.round((0.2126*lin(r)+0.7152*lin(gg)+0.0722*lin(b))*100)};
const norm=a=>a.map(c=>({name:c.n||c.name,hex:(c.h||c.hex).toUpperCase()}));
const withLrv=a=>norm(a).map(c=>({...c,lrv:c.lrv??lrv(c.hex)}));
const byId=id=>g.P.find(p=>p.id===id);
// Linhas do handoff (10). Cores: catálogo oficial do site quando existe; senão, as do handoff.
const L=[
 {id:"latex-fosco",site:9,name:"Látex Acrílico Fosco",category:"Tintas Funcionais",finish:"MATTE",type:0,tex:null,ps:0,sc:1},
 {id:"emborrachada",site:8,name:"Tinta Emborrachada",category:"Tintas Funcionais",finish:"MATTE_FLEX",type:0,tex:null,ps:0,sc:1,
   colors:[{name:"Branco",hex:"#F7F7F5",lrv:88},{name:"Cinza Claro",hex:"#CFD2D4",lrv:64},{name:"Areia",hex:"#D8CBB8",lrv:60}]},
 {id:"termica",site:7,name:"Tinta Térmica Refletiva",category:"Tintas Funcionais",finish:"HIGH_ALBEDO_MATTE",type:0,tex:null,ps:0,sc:1,
   colors:[{name:"Branco Refletivo",hex:"#FAFAFA",lrv:92}]},
 {id:"cimento-queimado",site:1,name:"Cimento Queimado",category:"Efeitos Especiais",finish:"VELVET_MOTTLED",type:1,tex:"cimento_queimado_tile.png",ps:0.30,sc:3},
 {id:"arenatto-dubai",site:2,name:"Arenatto Dubai – Pedras Naturais",category:"Efeitos Especiais",finish:"MINERAL_STONE",type:2,tex:"arenatto_stone_tile.png",ps:0.30,sc:14},
 {id:"arenatto-fosco-cristal",site:3,name:"Arenatto Fosco e Cristal",category:"Efeitos Especiais",finish:"MINERAL_CRYSTAL",type:2,tex:"arenatto_stone_tile.png",ps:0.18,sc:14},
 {id:"arenatto-perolizado",site:4,name:"Arenatto Perolizado",category:"Efeitos Especiais",finish:"PEARLESCENT",type:3,tex:"arenatto_stone_tile.png",ps:0.14,sc:14},
 {id:"grafiato",site:5,name:"Grafiato Hidrorepelente",category:"Texturas",finish:"TEXTURE_GROOVED",type:4,tex:"grafiato_normal_tile.png",ps:0.30,sc:6},
 {id:"textura-acrilica",site:6,name:"Textura Acrílica Hidrorepelente",category:"Texturas",finish:"TEXTURE_RUSTIC",type:5,tex:"textura_rustica_tile.png",ps:0.28,sc:8},
 {id:"piso",site:10,name:"Tinta para Pisos e Cimentados",category:"Tintas Funcionais",finish:"SATIN_TOUGH",type:0,tex:null,ps:0,sc:1},
];
const out={_meta:{fonte:"Cores: catálogo de cores publicado em tintasvivacril.com (valores sRGB medidos nas amostras do PDF). Térmica e Emborrachada não têm cores no site: usam as do handoff. LRV calculado a partir do hex (luminância relativa Y×100), exceto onde informado.",versao:1},
 products:L.map(l=>({id:l.id,name:l.name,category:l.category,finishType:l.finish,shaderFinish:l.type,texture:l.tex,patternStrength:l.ps,patternScale:l.sc,url:byId(l.site).url,
   colors:l.colors||withLrv(byId(l.site).colors)}))};
fs.writeFileSync("app/src/main/assets/catalog/vivacril_catalog.json",JSON.stringify(out,null,1));
for(const p of out.products)console.log(p.id,p.colors.length,p.colors.slice(0,2).map(c=>c.name+" "+c.hex+" "+c.lrv));
