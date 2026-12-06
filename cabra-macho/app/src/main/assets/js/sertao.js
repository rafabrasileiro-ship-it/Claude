/* Cabra Macho — o sertão em si: Cococi, Quixadá (açude, monólitos), Pereiro, Missão Velha (estação), Crato (memorial) e a Grota Seca. */
'use strict';
const RAILS = { x: RAIL_X, z0: RAIL_Z0, z1: RAIL_Z1 };
const SPOTS = {}; // pontos de interesse (pistas e cenas) preenchidos pelas funções abaixo

function caseCol() { return pick([0xe6d2b5, 0xd9c29a, 0xcfae84, 0xe8dcc4]); }
function taipaHouse(x, z, ry, o = {}) { return building(Object.assign({ x, z, ry, w: 7, d: 6.5, h: 3.2, fh: 0, style: 'taipa', col: caseCol(), roof: pick([0x9a4a2c, 0x8a3e24, 0xa4552f]), props: true, doorCol: 0x2f5f7a, shutters: 0x2f5f7a, hr: 1.6 }, o)); }

function monolith(x, z, hgt, rad, seed = 0) { // inselberg granítico: a "Pedra da Galinha Choca" é o maior
  const F = new Frame(B, x, groundY(x, z) - 3, z, seed);
  F.put('plain', 'fcone:9', 0x8a8478, 0, hgt * .5, 0, rad * 2, hgt, rad * 1.7, 0, 0, 0, { ao: false, uv: 10 });
  F.put('plain', 'fcone:8', 0x7a7468, rad * .5, hgt * .32, rad * .3, rad * 1.4, hgt * .64, rad * 1.2, 0, 1, .06, { ao: false, uv: 10 });
  F.put('plain', 'sph:10:6', 0x9a9486, -rad * .15, hgt * .88, 0, rad * 1.1, hgt * .3, rad * .9, 0, 0, 0, { ao: false, uv: 6 }); // o "bico" arredondado
  addWallC(x, z, rad * .7, hgt);
}

function buildRail() {
  const x0 = RAIL_X;
  for (let z = RAIL_Z0; z < RAIL_Z1; z += 20) {
    const F = new Frame(B, x0, 0, z + 10, 0);
    F.box(0x8a7c6a, 0, .05, 0, 3.6, .1, 20, { uv: 4, ao: false });
    for (let k = -9.5; k < 10; k += 1.6) F.wood(0x4a3220, 0, .16, k, 2.5, .12, .3, { ao: false });
    for (const s of [-1, 1]) F.put('plain', 'box', 0x5a5048, s * .72, .27, 0, .1, .14, 20, 0, 0, 0, { ao: false });
  }
  // poste de telégrafo ao longo da linha
  for (let z = RAIL_Z0 + 8; z < RAIL_Z1; z += 34) { const F = new Frame(B, x0 + 3.2, groundY(x0, z), z, 0); F.wood(0x4a3a2a, 0, 3.4, 0, .18, 6.8, .18); F.wood(0x4a3a2a, 0, 6.3, 0, 1.6, .1, .1); addWallC(x0 + 3.2, z, .12, 6); }
}

function railStation() {
  const T = 'Missão Velha', z = 96;
  // plataforma + prédio da estação (RVC)
  const P = new Frame(B, -92, 0, z, 0); P.wood(0x6b5238, 0, .3, 0, 4.2, .6, 38, { ao: false }); addFloor(-94.1, -89.9, z - 19, z + 19, .6);
  for (let k = -16; k <= 16; k += 8) { P.wood(0x4a2a18, 1.6, 2.2, k, .2, 3.6, .2); const p = P.world(1.6, 0, k); addWallC(p.x, p.z, .12, 3.8); }
  P.wood(0x6a3a2a, .2, 4.1, 0, 4.4, .16, 38, { ao: false }); // coberta
  building({ x: -84, z, ry: -HP, w: 8, d: 16, h: 4.2, fh: 0, style: 'taipa', col: 0xd9c8a0, roof: 0x7a3a24, hr: 1.4, sign: 'MISSÃO VELHA', signStyle: 'dark', enter: 'ARMAZÉM', town: T, porch: false, doorCol: 0x2f5f7a });
  const S = new Frame(B, -90.4, 0, z - 14, 0); S.wood(0x2a2a2a, 0, 1.2, 0, .08, 2.4, .08); addSign(S, 'RVC · MISSÃO VELHA', 0, 2.4, 0, 3.2, .6, 'dark'); addSign(S, 'RVC · MISSÃO VELHA', 0, 2.4, 0, 3.2, .6, 'dark', null, Math.PI);
  // caixa-d'água de locomotiva
  const W = new Frame(B, -103.5, 0, z - 24, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) W.wood(0x3a2a20, a, 3, b, .2, 6, .2);
  W.put('wood', 'cyl:0.5:0.5:14', 0x6a4a30, 0, 7, 0, 3.2, 3, 3.2); W.put('wood', 'cone:14', 0x3a2a20, 0, 8.9, 0, 3.6, 1, 3.6); addWallC(-103.5, z - 24, 1.6, 8);
  SPOTS.station = { x: -92, z }; SPOTS.railCross = { x: RAIL_X, z: z + 40 };
}

function townCococi() {
  const T = 'Cococi'; TOWNS.push({ name: T, x: 0, z: 6, r: 40 });
  taipaHouse(-12, -6, HP, { sign: 'CORREIO', signStyle: 'blue', boarded: false });
  building({ x: -12.5, z: 6, ry: HP, w: 9, d: 9, h: 3.6, fh: 0, style: 'taipa', col: 0xdcc08f, roof: 0x9a4a2c, sign: 'BODEGA DO ZÉ GATO', signStyle: 'red', enter: 'BAR', town: T, lampFront: true, doorCol: 0x2f5f7a, hr: 1.8 });
  building({ x: -12, z: 18, ry: HP, w: 8, d: 8, h: 3.6, fh: 0, style: 'taipa', col: 0xe6d2b5, roof: 0x8a3e24, sign: 'POUSADA', enter: 'HOTEL', town: T, hr: 1.7 });
  building({ x: 12, z: -6, ry: -HP, w: 8, d: 8, h: 3.6, fh: 0, style: 'taipa', col: 0xd9c29a, roof: 0x9a4a2c, sign: 'VENDA DO CORONEL', sub: 'SECOS E MOLHADOS', enter: 'ARMAZÉM', town: T, hr: 1.7 });
  building({ x: 12, z: 6, ry: -HP, w: 8, d: 8, h: 3.6, fh: 0, style: 'taipa', col: 0xcfae84, roof: 0x7a3a24, sign: 'DELEGACIA', signStyle: 'dark', enter: 'XERIFE', town: T, lampFront: true, hr: 1.7 });
  barn(12.5, 19, -HP, 'CURRAL'); chapel(-26, -4, HP, 0xece4d0);
  taipaHouse(24, 20, -HP); taipaHouse(-24, 24, HP, { w: 6.4 });
  taipaHouse(-42, 26, .3, { col: 0x3a3028, roof: 0x241c18, props: false, boarded: true, doorCol: 0x1a1410 });
  townArch(0, -33, Math.PI, 'COCOCI · INHAMUNS', 10.5);
  const F = new Frame(B, 0, 0, 0, 0);
  trough(-4.9, -.3); trough(4.9, 12.2);
  for (const [x, z] of [[-5.2, -12.5], [5.2, -14], [-5.2, 25.5], [5.2, 29]]) lamp(x, z, x < 0 ? HP : -HP);
  wagon(8, 31, .5); for (const [x, z, y] of [[-6.4, -3.2, .2], [6.6, 2.6, .2], [-6, 12.6, 0], [6.4, -9.6, .2]]) barrel(F, x, y, z);
  signpost(6.2, -27, [['Quixadá', -72, -58], ['Crato', 95, -95]]); signpost(6.2, 40, [['Pereiro', 95, 95], ['Missão Velha', -95, 95]]);
  CIVZONES.push({ town: T, x0: -4, x1: 4, z0: -24, z1: 36 });
}

function townQuixada() {
  const T = 'Quixadá'; TOWNS.push({ name: T, x: -72, z: -58, r: 56 });
  const bd = { h: 3.6, fh: 0, style: 'taipa', hr: 1.8, town: T };
  building(Object.assign({ x: -45, z: -72, w: 11, d: 9, col: 0xdcc08f, roof: 0x9a4a2c, sign: 'BODEGA DO AÇUDE', signStyle: 'red', enter: 'BAR', lampFront: true }, bd));
  building(Object.assign({ x: -78, z: -72, w: 11, d: 9, col: 0xd9c29a, roof: 0x8a3e24, sign: 'VENDA SERTANEJA', sub: 'FERRAGENS · MUNIÇÃO', enter: 'ARMAZÉM' }, bd));
  building(Object.assign({ x: -116, z: -72, w: 9, d: 9, col: 0xe6d2b5, roof: 0x9a4a2c, sign: 'POUSADA', enter: 'HOTEL' }, bd));
  building(Object.assign({ x: -66, z: -43, ry: Math.PI, w: 10, d: 9, col: 0xcfae84, roof: 0x7a3a24, sign: 'DELEGACIA', signStyle: 'dark', enter: 'XERIFE', lampFront: true }, bd));
  building(Object.assign({ x: -50, z: -43, ry: Math.PI, w: 9, d: 8, col: 0xe8dcc4, roof: 0x9a4a2c, sign: 'BARBEIRO E RAIZEIRO', enter: 'BARBEARIA' }, bd));
  taipaHouse(-84, -43, Math.PI, { sign: 'TELÉGRAFO', signStyle: 'blue' }); taipaHouse(-31, -43, Math.PI); taipaHouse(-120, -43, Math.PI);
  chapel(-127, -74, 0, 0xece4d0);
  for (const x of [-100, -64, -34]) lamp(x, -51.2, Math.PI); for (const x of [-118, -82, -46]) lamp(x, -63.8, 0);
  townArch(-27, -57.5, HP, 'QUIXADÁ', 12.5); townArch(-128, -57.5, -HP, 'SERTÃO CENTRAL', 12.5);
  trough(-38, -52.4, HP); trough(-92, -62.6, HP);
  // Açude do Cedro: parede da barragem com sangradouro e passarela
  const D = new Frame(B, -70, 0, -80.4, 0);
  D.box(0xb6aa98, 0, 1.1, 0, 78, 2.4, 3.6, { uv: 4 }); D.box(0x8a7e6c, 0, 2.38, 0, 78.4, .2, 4); for (let x = -38; x <= 38; x += 4.4) D.wood(0x4a3a2a, x, 3, 1.7, .14, 1.2, .14, { ao: false });
  D.wood(0x4a3a2a, 0, 3.5, 1.7, 78, .1, .1, { ao: false }); addWall(-109.2, -30.8, -82.4, -78.4, 2.5, null, 'dam'); addFloor(-109.2, -30.8, -82.4, -78.4, 2.5);
  SPOTS.dam = { x: -70, z: -80 };
  // Pedra da Galinha Choca e demais monólitos
  monolith(-146, -26, 46, 17, 1); monolith(-158, -48, 24, 10, 2); monolith(-132, -6, 20, 9, 3); monolith(-176, -14, 30, 12, 4);
  SPOTS.galinha = { x: -146, z: -26 };
  { const F = new Frame(B, -140, groundY(-140, -34), -34, 0); addSign(F, 'PEDRA DA GALINHA CHOCA', 0, 3, 0, 4, .7, 'cream'); F.wood(0x4a2a18, 0, 1.4, 0, .18, 2.8, .18); }
  { const J = new Frame(B, -60, SEA_Y, -92, .15); J.wood(0x5a3a22, 0, .1, 0, 2.4, .3, 9); J.wood(0x7a5232, 0, .3, 0, 2.2, .08, 8.6); } // pequeno atracadouro de pescadores
  CIVZONES.push({ town: T, x0: -118, x1: -34, z0: -63, z1: -52 });
}

function townMissao() {
  const T = 'Missão Velha'; TOWNS.push({ name: T, x: -90, z: 95, r: 36 });
  railStation();
  const bd = { h: 3.4, fh: 0, style: 'taipa', hr: 1.7, town: T };
  building(Object.assign({ x: -76, z: 76, ry: -HP, w: 9, d: 9, col: 0xdcc08f, roof: 0x9a4a2c, sign: 'BODEGA DA ESTAÇÃO', signStyle: 'red', enter: 'BAR', lampFront: true }, bd));
  building(Object.assign({ x: -76, z: 116, ry: -HP, w: 8, d: 8, col: 0xd9c29a, roof: 0x8a3e24, sign: 'PENSÃO', enter: 'HOTEL' }, bd));
  taipaHouse(-112, 80, HP); taipaHouse(-114, 100, HP); taipaHouse(-112, 118, HP); taipaHouse(-70, 98, -HP);
  chapel(-116, 62, HP, 0xece4d0);
  for (const z of [78, 114]) lamp(-86, z, -HP);
  signpost(-84, 66, [['Cococi', 0, 6], ['Quixadá', -72, -58]]);
  CIVZONES.push({ town: T, x0: -90, x1: -80, z0: 72, z1: 120 });
}

function townPereiro() {
  const T = 'Serra do Pereiro'; TOWNS.push({ name: T, x: 95, z: 95, r: 40 });
  // casarão da fazenda Pereiro (sede dos Ferreira) + casas de taipa dos moradores e um curral
  building({ x: 98, z: 100, ry: Math.PI, w: 15, d: 11, h: 4.0, fh: 0, style: 'taipa', col: 0xefe2c4, roof: 0x8a3e24, hr: 2.2, enter: 'CASA', sign: 'FAZENDA PEREIRO', town: T, pd: 3, columns: false });
  for (const [x, z, ry] of [[80, 84, HP], [112, 82, -HP], [80, 112, HP], [114, 112, -HP]]) building({ x, z, ry, w: 7.5, d: 6.8, h: 3.2, fh: 0, style: 'taipa', col: caseCol(), roof: 0x9a4a2c, hr: 1.6, enter: 'CASA', town: T, porch: true });
  barn(98, 72, Math.PI, 'ENGENHO'); chapel(96, 122, Math.PI, 0xece4d0);
  fenceLine([[68, 68], [124, 68], [124, 124]], 1.1); fenceLine([[68, 124], [68, 68]], 1.1);
  for (const [x, z] of [[90, 94], [106, 94]]) lamp(x, z, 0);
  wagon(90, 104, .4); { const F = new Frame(B, 106, 0, 106, 0); for (let i = 0; i < 6; i++) hay(F, i % 3 * 1.2, 0, Math.floor(i / 3) * 1.2); }
  SPOTS.fazenda = { x: 98, z: 100 }; SPOTS.fazendaHouses = [[80, 84], [112, 82], [80, 112], [114, 112]];
  CIVZONES.push({ town: T, x0: 86, x1: 110, z0: 90, z1: 98 });
}

function townCrato() {
  const T = 'Crato-Juazeiro'; TOWNS.push({ name: T, x: 95, z: -95, r: 42 });
  const bd = { h: 3.6, fh: 0, style: 'taipa', hr: 1.8, town: T };
  building(Object.assign({ x: 76, z: -86, ry: HP, w: 9, d: 9, col: 0xdcc08f, roof: 0x9a4a2c, sign: 'BODEGA DOS ROMEIROS', signStyle: 'red', enter: 'BAR', lampFront: true }, bd));
  building(Object.assign({ x: 76, z: -104, ry: HP, w: 9, d: 9, col: 0xd9c29a, roof: 0x8a3e24, sign: 'VENDA DO JUAZEIRO', enter: 'ARMAZÉM' }, bd));
  building(Object.assign({ x: 114, z: -86, ry: -HP, w: 9, d: 9, col: 0xe6d2b5, roof: 0x9a4a2c, sign: 'HOSPEDARIA', enter: 'HOTEL' }, bd));
  building(Object.assign({ x: 114, z: -104, ry: -HP, w: 9, d: 9, col: 0xcfae84, roof: 0x7a3a24, sign: 'DELEGACIA', signStyle: 'dark', enter: 'XERIFE' }, bd));
  taipaHouse(114, -70, -HP); taipaHouse(76, -70, HP); taipaHouse(78, -118, HP); taipaHouse(112, -118, -HP);
  // praça com o memorial ao Padre Cícero e a igreja
  chapel(95, -76, 0, 0xf3ecdc);
  const M = new Frame(B, 95, groundY(95, -96), -96, 0);
  for (let i = 0; i < 3; i++) M.box(0xd8cfbc, 0, .14 + i * .28, 0, 5.4 - i * .8, .28, 5.4 - i * .8, { uv: 3 });
  M.box(0xcfc6b0, 0, 1.8, 0, 2.2, 2.0, 2.2, { uv: 3 }); M.box(0xd8cfbc, 0, 3.0, 0, 2.6, .3, 2.6, { uv: 3 });
  // estátua: batina escura, mãos para a frente, chapéu
  M.put('plain', 'cyl:0.35:0.5:8', 0x2a2420, 0, 4.4, 0, 1.1, 2.6, .9); M.put('plain', 'sph:8:6', 0xc9a07a, 0, 5.9, 0, .55, .6, .55); M.put('plain', 'cyl:0.5:0.5:12', 0x1a1612, 0, 6.2, 0, 1.0, .1, 1.0);
  M.put('plain', 'cyl:0.5:0.5:8', 0x1a1612, 0, 6.4, 0, .6, .4, .6); M.put('plain', 'cyl:0.5:0.5:6', 0x4a3a2a, .5, 4.6, .45, .12, 1.5, .12, HP * .8, 0, 0);
  addSign(M, 'PADRE CÍCERO ROMÃO BATISTA', 0, 1.8, 1.12, 2.0, .5, 'cream'); addWallC(95, -96, 2.3, 7);
  fenceLine([[84, -108], [84, -86]], .9, 0x8a7a5a); fenceLine([[106, -108], [106, -86]], .9, 0x8a7a5a);
  for (const [x, z] of [[88, -94], [102, -98], [90, -102]]) { const F = new Frame(B, x, groundY(x, z), z, 0); F.put('plain', 'cyl:0.5:0.5:6', 0x8a7a68, 0, .4, 0, .5, .8, .5); } // marcos de romeiros
  for (const [x, z] of [[70, -80], [118, -96]]) lamp(x, z, x < 95 ? HP : -HP);
  townArch(68, -112, HP, 'JUAZEIRO DO NORTE', 11); // início da peregrinação
  SPOTS.memorial = { x: 95, z: -96 }; SPOTS.procession = [[78, -112], [88, -104], [95, -90], [95, -78]];
  CIVZONES.push({ town: T, x0: 88, x1: 102, z0: -90, z1: -72 });
}

function grotaSeca() {
  // desfiladeiro de pedra: paredões a leste e oeste, aberto ao norte e ao sul
  const cx = 58, cz = -18;
  for (let i = 0; i < 16; i++) { const z = cz - 24 + i * 3.2, s = wrnd(3.2, 4.6); rockOutcrop(cx - 22 - wrnd(0, 2), z, s, i); rockOutcrop(cx + 22 + wrnd(0, 2), z + 1.6, s, i + 5); }
  for (const [x, z, s] of [[cx - 13, cz - 6, 1.6], [cx + 10, cz + 4, 1.9], [cx - 4, cz + 11, 1.4], [cx + 6, cz - 15, 1.7], [cx - 8, cz - 20, 1.3]]) rockOutcrop(x, z, s, (x * 3 | 0) + 1);
  // acampamento do bando (taipa em ruínas e fogueiras)
  const T = 'Grota Seca'; TOWNS.push({ name: T, x: cx, z: cz, r: 30 });
  taipaHouse(cx - 12, cz + 6, HP, { w: 6, d: 6, roof: 0x6b4a36, boarded: true }); taipaHouse(cx + 14, cz - 6, -HP, { w: 6, d: 6, roof: 0x6b4a36 });
  campfire(cx, cz); campfire(cx + 6, cz + 6); campfire(cx - 6, cz - 12);
  for (const [x, z] of [[cx + 3, cz - 3], [cx - 3, cz + 4], [cx + 8, cz - 9]]) { const F = new Frame(B, x, groundY(x, z), z, wrnd(0, TAU)); crate(F, 0, 0, 0); }
  SPOTS.grota = { x: cx, z: cz, exits: [[cx, cz + 26], [cx, cz - 26]] };
}
