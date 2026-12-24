# Os motores da oficina: cada carro tem um tipo próprio e cada um dos cinco níveis é um modelo diferente.
#   flecha: motor em V de corrida      canhao: V8 americano          besouro: boxer refrigerado a ar
#   gatuno: motor elétrico de bobinas  brutus: diesel de caminhão    foguete: turbina a jato
#
#   python arte/motores.py [carro ...]        grava modelos/motor_<carro>.json
#   SO=img python arte/motores.py [carro ...] grava tex/motor_<carro>_<nível>.webp (foto de estúdio)

import subprocess
import sys
import time

from kit_motor import *  # noqa
from kit_carro import _co

ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'main', 'assets')


# ============================================================== 1. FLECHA: V de corrida, central, com câmbio atrás
def flecha(m, nv):
    n, p = {1: (3, .15), 2: (3, .15), 3: (4, .125), 4: (5, .112), 5: (6, .102)}[nv]
    tampa, bloco = {1: 'enrugado', 2: 'vermelho', 3: 'carbono', 4: 'azul_motor', 5: 'ouro'}[nv], {5: 'alu_escuro'}.get(nv, 'aluminio')
    v = MotorV(m, n, p, 45 if nv == 1 else 38, cy=.145, deck=.165, w=.145, cab=.07, bloco=bloco, tampa=tampa, estilo='ohv' if nv == 1 else 'dohc', bobina='vermelho' if nv == 5 else 'preto')
    L = v.L
    # câmbio aparafusado atrás
    m += [giro([(.165, -L / 2), (.165, -L / 2 - .02), (.115, -L / 2 - .10)], 'z', (0, .165, 0), 'fundido', 22), caixa(0, .165, (-L / 2 - .10 - .47) / 2 - .01, .20, .20, .47 - L / 2 - .08, 'fundido', .02, 2)]
    m += [caixa(0, .165, z, .215, .215, .012, 'aluminio', .003, 1) for z in np.linspace(-L / 2 - .12, -.46, 3)] + [parafusos([(math.cos(a) * .150, .165 + math.sin(a) * .150, -L / 2 - .02) for a in np.linspace(0, 2 * PI, 10)[:-1]], (0, 0, -1), .010, .010)]
    esc = {1: 'fundido', 2: 'ferrugem', 3: 'inox', 4: TITANIO, 5: [(.30, 'ouro'), (.55, 'tit_roxo'), (.80, 'tit_azul'), (1, 'ouro')]}[nv]
    frente_v(m, v, L / 2, .062, .040, mat={5: 'ouro'}.get(nv, 'aco'))
    if nv == 2:                                                               # escape curto até os turbos
        for s in (1, -1):
            t = (s * .335, .30, -.255)
            for i, z in enumerate(v.zs):
                q = np.array(v.onde(s, .08, .21, z)); m += [cano([q, q + v.dir(s, .055, -.02), (s * .345, .17, z * .8 - .04), (s * .335, .20, -.17 + i * .02)], .021, 'ferrugem', 9, .05), para(caixa(0, 0, 0, .062, .010, .055, 'aco', .003, 1), v.dir(s, 1, -.1), tuple(q))]
            fixo, rot = turbo(.095, (0, 0, -1), (t[0], t[1], -.330), quente='ferrugem', saida=PI / 2 if s > 0 else PI / 2)
            m += fixo; m.roda(rot, 'z', (t[0], t[1], -.330), 60)
            m += [cano([(s * .335, .41, -.32), (s * .33, .475, -.24), (s * .25, .50, -.12), (s * .13, .485, -.02)], .034, [(.22, 'silicone_verm'), (.80, 'inox'), (1, 'silicone_verm')], 12, .035), abraca((s * .325, .462, -.265), (0, .6, .8), .038), abraca((s * .175, .492, -.05), (.8 * s, .1, -.5), .038)]
        m += [suaviza(prisma([(-.115, .405), (.115, .405), (.125, .43), (.105, .52), (.06, .542), (-.06, .542), (-.105, .52), (-.125, .43)], 'z', -.20, .20, 'aluminio'), 30), escrita('BITURBO', .072, (0, .5435, 0), (0, 0, -1), (-1, 0, 0), 'vermelho'), giro([(.036, .20), (.036, .235), (.030, .24), (.030, .235), (0, .235)], 'z', (0, .475, 0), ['aluminio', 'aluminio', 'interno', 'interno'], 16)]
        m += [cano([v.onde(s, -.075, .20, z), (s * .085, .36, z), (s * .075, .42, z)], .026, 'aluminio', 10, .04) for s in (1, -1) for z in v.zs]
    else:
        v.escapes(m, {1: .020, 3: .0205, 4: .019, 5: .0175}[nv], (.21, .27, -.46), esc, desce=.12, sai=.05)
    if nv == 1:
        m += [cano([v.onde(s, -.07, .20, z), (s * .07, .36, z), (s * .03, .40, z)], .024, 'aluminio', 9, .04) for s in (1, -1) for z in v.zs]
        m += [caixa(0, .430, 0, .235, .08, L * .94, 'preto', .024, 3, afina=(.86, .94)), caixa(0, .4725, 0, .15, .010, L * .72, 'enrugado', .004, 1), escrita('V6', .15, (0, .4788, 0), (0, 0, -1), (-1, 0, 0), 'branco'), cano([(0, .43, L * .42), (0, .445, L * .60), (.09, .44, L * .72)], .040, 'mangueira', 12, .04), abraca((0, .436, L * .50), (0, .1, 1), .044)]
        v.cabos(m, (0, .42, -L * .50), 'cabo_azul'); m += [cilindro((0, .44, -L * .53), .032, .07, 'y', 'preto', 14, b=.008), cilindro((0, .38, -L * .53), .016, .10, 'y', 'aluminio', 10)]
    if nv == 3:                                                               # caixa de ar de carbono com cornetas curtas à mostra
        m += [caixa(0, .408, 0, .235, .018, L * .96, 'aluminio', .005, 1)]
        for s in (1, -1):
            for z in v.zs:
                m += [cano([v.onde(s, -.075, .20, z), (s * .080, .355, z), (s * .066, .405, z)], .026, 'aluminio', 10, .04), move(corneta(.042, .085, 'vermelho'), s * .062, .412, z)]
        m += [bisel(prisma([(-.135, .43), (.135, .43), (.13, .47), (.10, .545), (.06, .558), (-.06, .558), (-.10, .545), (-.13, .47)], 'z', L * .13, L * .62, 'carbono'), .006, 1), escrita('V8', .085, (0, .5595, L * .36), (1, 0, 0), (0, 0, -1), 'amarelo'), caixa(0, .50, L * .625, .19, .072, .006, 'interno'), caixa(0, .50, L * .628, .20, .010, .010, 'amarelo')]
        m += [cano([(s * .045, .425, -L * .47), (s * .045, .428, L * .1)], .0085, 'latao', 7) for s in (1, -1)]
    if nv in (4, 5):
        cor = 'aluminio' if nv == 4 else 'ouro'; h = .128 if nv == 4 else .132; r = .046 if nv == 4 else .0435
        for s in (1, -1):
            for z in v.zs:
                m += [cano([v.onde(s, -.075, .20, z), (s * .084, .355, z), (s * .068, .408, z)], .024, cor, 10, .04), move(corneta(r, h, cor), s * .066, .425, z), cano([(s * .115, .445, z), (s * .092, .43, z)], .008, 'latao', 6)]
            m += [cano([(s * .118, .447, -L * .46), (s * .118, .447, L * .46)], .0095, 'cabo_verm' if nv == 5 else 'inox', 8)]
        m += [caixa(0, .413, 0, .225, .022, L * .97, 'carbono' if nv == 5 else 'aluminio', .006, 1)]
        nome = 'V10' if nv == 4 else 'V12'; m += [bisel(caixa(0, .428, z, .085, .012, .055, 'carbono'), .003, 1) for z in (L * .47,)] + [escrita(nome, .046, (0, .4355, L * .47), (1, 0, 0), (0, 0, -1), 'branco' if nv == 4 else 'ouro')]
        if nv == 5:                                                           # linhas de óleo trançadas
            m += [cano([(s * .16, .10, L * .40), (s * .30, .09, L * .30), (s * .31, .10, -L * .3), (s * .13, .17, -.44)], .012, 'inox', 7, .06) for s in (1, -1)]
            m += [caixa(0, .432, z, .05, .016, .05, 'vermelho', .005, 1) for z in v.zs]


# ============================================================== 2. CANHÃO: V8 americano, do carburador ao compressor com turbos
def canhao(m, nv):
    bloco = {1: 'laranja', 2: 'azul_motor', 3: 'enrugado', 4: 'vermelho', 5: 'preto'}[nv]; tampa = {1: 'laranja', 2: 'cromo', 3: 'aluminio', 4: 'cromo', 5: 'ouro'}[nv]
    v = MotorV(m, 4, .135, 45, cy=.175, deck=.215, w=.165, cab=.078, bloco=bloco, cabecote=bloco if nv < 3 else 'aluminio', tampa=tampa, carter=bloco if nv < 3 else 'cromo'); L = v.L
    m += [giro([(.20, -L / 2), (.20, -L / 2 - .02), (.13, -L / 2 - .12), (.11, -.50)], 'z', (0, .19, 0), 'fundido' if nv < 4 else 'aluminio', 24)]
    frente_v(m, v, L / 2, .085, .055, .16 if nv < 4 else 0, mat='aco' if nv < 2 else 'cromo')
    # coletor de admissão no vale
    base = 'laranja' if nv == 1 else 'aluminio'; topo = {1: .468, 2: .474, 3: .53, 4: .455, 5: .455}[nv]
    m += [suaviza(prisma([(-.155, .40), (.155, .40), (.135, .435), (.085, .452), (-.085, .452), (-.135, .435)], 'z', -L * .47, L * .47, base), 25)]
    m += [cano([v.onde(s, -.085, .255, z), (s * .10, .455, z * .92), (s * .055, topo - .022, z * .62)], .026, base, 9, .05) for s in (1, -1) for z in v.zs]
    letra = {1: ('AUTOBOL', 'branco'), 2: ('AUTOBOL', 'azul_motor'), 3: ('RAM 8', 'vermelho'), 4: ('BUM!', 'vermelho'), 5: ('DINAMITE', 'preto')}[nv]
    v.letreiro(m, letra[0], .075, letra[1], 'shrikhand' if nv > 3 else 'barlow-800i')
    m += [cilindro(v.onde(s, 0, .385, -L * .36), .020, .016, 'y', 'cromo', 14, b=.004) for s in (1, -1)]
    # distribuidor e cabos de vela
    dz = -L * .44 if nv < 4 else L * .30; dx = 0 if nv < 4 else .0
    if nv < 4:
        m += [cilindro((0, .50, dz), .042, .05, 'y', 'cabo_verm' if nv > 1 else 'preto', 16, b=.010), cilindro((0, .45, dz), .026, .08, 'y', 'aluminio', 12)] + [cilindro((math.cos(a) * .028, .532, dz + math.sin(a) * .028), .0065, .022, 'y', 'preto', 6) for a in np.linspace(0, 2 * PI, 9)[:-1]]
        v.cabos(m, (dx, .53, dz), {1: 'mangueira', 2: 'cabo_azul', 3: 'cabo_verm'}[nv], .0065)
    if nv == 1:
        for s in (1, -1):                                                     # coletor de ferro fundido, rente ao bloco
            m += [caixa(*v.onde(s, .125, .245, 0), .060, .062, L * .92, 'fundido', .020, 2), cano([v.onde(s, .125, .24, -L * .3), (s * .345, .24, -L * .42), (s * .33, .12, -L * .52), (s * .30, .06, -.50)], .032, 'fundido', 12, .05)] + [caixa(*v.onde(s, .10, .25, z), .05, .055, .070, 'fundido', .012, 1) for z in v.zs]
        m += carburador((0, .468, 0), .13, 'aluminio', 2) + filtro_redondo((0, .55, 0), .185, .095, 'laranja', nome='V8')
    if nv == 2:
        v.escapes(m, .023, (.31, .06, -.50), 'cromo', desce=.18)
        m += carburador((0, .474, 0), .15, 'latao', 4) + filtro_redondo((0, .562, 0), .165, .088, 'cromo', 'cabo_azul', nome='V8')
        m += [cano([(.10, .47, .16), (.15, .52, .10), (.12, .53, 0), (.09, .53, -.03)], .008, 'cabo_verm', 7, .04)]
    if nv == 3:
        v.escapes(m, .025, (.33, .06, -.50), 'cromo', desce=.18)
        m += [suaviza(prisma([(-.105, .50), (.105, .50), (.105, .545), (.085, .56), (-.085, .56), (-.105, .545)], 'z', -L * .40, L * .40, 'aluminio'), 25), parafusos([(s * .092, .55, z) for s in (1, -1) for z in np.linspace(-.2, .2, 5)], (0, 1, 0), .008, .008)]
        for z in (-.125, .125):
            m += carburador((0, .56, z), .145, 'latao', 4)
        m += [cano([(-.11, .60, z), (-.125, .605, z * .5), (-.125, .605, 0)], .008, 'cabo_verm', 7) for z in (-.2, .2)] + [cano([(-.125, .605, 0), (-.16, .56, .12), (-.12, .47, .27)], .010, 'inox', 7, .05)]
        m += [cano([(.095, .625, -.19), (.095, .625, .19)], .006, 'aco', 6)]
    if nv >= 4:
        w, h, C = (.24, .118, .43) if nv == 4 else (.27, .125, .46); mc = 'aluminio' if nv == 4 else 'ouro'
        v.escapes(m, .026, (.34, .06, -.50), 'cromo' if nv == 4 else TITANIO, desce=.18)
        m += compressor((0, .455, -.03), w, h, C, mc) + chapeu((0, .455 + h, -.03), w * .90, .672 - .455 - h, C * .74, 'cromo' if nv == 4 else 'preto', 3, 'vermelho' if nv == 4 else 'laranja')
        # correia dentada do virabrequim ao compressor
        zz = L / 2 + .105; m += [cilindro((0, .455 + h * .40, C / 2 + .06), .040, .09, 'z', 'aluminio', 16, b=.006), cilindro((.105, .36, zz - .04), .018, .09, 'z', 'aco', 10)]
        P = [(0, v.cy, .092), (0, .455 + h * .40, .062)]; m += correia(P, zz, .070, .012)
        m += [caixa(*((np.array(q) + 0)), .010, .004, .068, 'interno') for q in []]
        m.roda([giro([(0, -.036), (.092, -.036), (.092, .036), (.078, .036), (.076, .010), (.030, .010), (.028, .04), (0, .04)], 'z', (0, v.cy, zz), 'cromo' if nv == 4 else 'ouro', 26)] + [cilindro((math.cos(a) * .052, v.cy + math.sin(a) * .052, zz + .012), .014, .004, 'z', 'interno', 10) for a in np.linspace(0, 2 * PI, 7)[:-1]], 'z', (0, v.cy, zz), 26)
        yb = .455 + h * .40; m.roda([giro([(0, -.036), (.062, -.036), (.062, .036), (.050, .036), (.048, .008), (.022, .008), (.020, .045), (0, .045)], 'z', (0, yb, zz), 'cromo' if nv == 4 else 'ouro', 24)] + [cilindro((math.cos(a) * .036, yb + math.sin(a) * .036, zz + .010), .009, .004, 'z', 'interno', 10) for a in np.linspace(0, 2 * PI, 6)[:-1]], 'z', (0, yb, zz), 38)
        m += [cilindro((math.cos(a) * 0 + .118, .345, zz), .030, .074, 'z', 'aco', 16) for a in (0,)]
        m += [cano([(s * .13, .47, z), (s * .165, .50, z + .02), (s * .165, .50, z + .09)], .007, 'inox', 6) for s in (1, -1) for z in (-.18, 0)]
        if nv == 5:
            for s in (1, -1):                                                 # dois turbos na frente, um de cada lado
                p = (s * .415, .40, .33); fixo, rot = turbo(.105, (0, 0, 1), p, 'cromo', 'ferrugem', -PI / 2 if s > 0 else -PI / 2); m += fixo; m.roda(rot, 'z', p, 70)
                m += [cano([(s * .415, .50, .30), (s * .40, .60, .24), (s * .30, .62, .14), (s * .20, .595, .10)], .036, [(.25, 'silicone_azul'), (.8, 'cromo'), (1, 'silicone_azul')], 12, .035), cano([(s * .415, .40, .17), (s * .42, .30, .06), (s * .37, .20, -.06)], .034, 'tit_ouro', 12, .05)]
                m += [giro([(0, -.17), (.030, -.165), (.046, -.14), (.046, .10), (.030, .14), (.014, .155), (.014, .18), (0, .18)], 'z', (s * .47, .16, -.20), ['garrafa'] * 5 + ['latao'] * 2, 16), cano([(s * .47, .16, -.01), (s * .46, .26, .04), (s * .28, .42, 0), (s * .13, .48, 0)], .007, 'inox', 6, .06), escrita('NITRO', .052, (s * .47, .2065, -.21), (0, 0, -s), (-s, 0, 0), 'branco')]


# ============================================================== 3. BESOURO: boxer a ar, visto por trás com a tampa aberta
def besouro(m, nv):
    capa = {1: 'enrugado', 2: 'cromo', 3: 'vermelho', 4: 'amarelo_diesel', 5: 'ouro'}[nv]; seis = nv == 5; zs = (-.10, .10) if not seis else (-.13, 0, .13)
    m += [bisel(prisma([(-.12, .035), (-.07, .01), (.07, .01), (.12, .035), (.125, .15), (.08, .195), (-.08, .195), (-.125, .15)], 'z', -.20, .20, 'alu_escuro' if nv < 3 else 'aluminio'), .008, 1)]
    m += [caixa(0, y, z, .262, .010, .012, 'aluminio') for y in (.06, .12) for z in (-.15, -.05, .05, .15)]
    for s in (1, -1):
        for z in zs:
            c = cilindro_aletado((0, 0, 0), .075 if not seis else .062, .125, 'fundido' if nv < 4 else 'aluminio', 8); m += move(c if s > 0 else gira(c, 'y', PI), s * .115, .100, z)
        m += [caixa(s * .268, .100, 0, .055, .145, .36, 'aluminio', .010, 1)] + [caixa(s * .268, .100, z, .058, .15, .006, 'alu_escuro') for z in np.linspace(-.16, .16, 9)]
        m += [bisel(caixa(s * .312, .095, 0, .042, .115, .34, capa if nv in (3, 4, 5) else ('enrugado' if nv == 1 else 'cromo')), .014, 2), cano([(s * .335, .155, -.12), (s * .345, .10, -.13), (s * .335, .04, -.12)], .005, 'aco', 5)]
        for z in zs:                                                          # canos até o abafador
            m += cano([(s * .27, .035, z), (s * .28, -.005 + .02, z - .03), (s * .20, .020, -.22), (s * .15, .035, -.255)], .019, 'ferrugem' if nv == 1 else 'cromo' if nv < 5 else TITANIO, 9, .05)
    zp = -.245; mp = 'aco' if nv == 1 else 'cromo' if nv < 5 else 'ouro'
    if nv < 5:
        # carenagem do ventilador, gerador e correia
        cont = [(-.255, .185), (.255, .185), (.255, .235), (.20, .27)] + [(math.cos(t) * .155, .275 + math.sin(t) * .150) for t in np.linspace(.12, PI - .12, 15)] + [(-.20, .27), (-.255, .235)]
        m += [bisel(prisma(cont, 'z', .045, .185, capa), .014, 2), giro([(.150, .040), (.150, .030), (.140, .026), (.105, .030), (.100, .042)], 'z', (0, .275, 0), capa if nv > 1 else 'preto', 30, tampa=False)]
        m += [caixa(s * .19, .212, .035, .085, .030, .012, 'enrugado' if nv > 1 else 'preto', .004, 1) for s in (1, -1)] + [parafusos([(s * .235, .222, .045), (s * .13, .20, .045), (math.cos(t) * .128, .275 + math.sin(t) * .128, .042)], (0, 0, -1), .008, .008) for s, t in ((1, .6), (-1, PI - .6), (1, 1.2), (-1, PI - 1.2))]
        gy = .292; m += [cilindro((0, gy, -.055), .052, .18, 'z', 'preto' if nv < 3 else 'aluminio', 20, b=.010), cilindro((0, gy, -.055), .054, .020, 'z', 'inox', 20), caixa(0, gy - .075, -.055, .055, .07, .10, 'alu_escuro', .008, 1)] + [caixa(math.cos(a) * .040, gy + math.sin(a) * .040, -.1455, .010, .010, .003, 'interno') for a in np.linspace(0, 2 * PI, 9)[:-1]]
        m += correia([(0, .095, .080), (0, gy, .048)], zp, .022, .010)
        m.roda(polia((0, .095, zp), .080, .028, mp, furos=6, vira=True), 'z', (0, .095, zp), 24); m.roda(polia((0, gy, zp), .048, .028, mp, furos=5, vira=True) + [cilindro((0, gy, -.19), .012, .10, 'z', 'aco', 8)], 'z', (0, gy, zp), 40)
        m.roda(move(ventoinha(.098, 9, 'aluminio', .30), 0, .275, .045), 'z', (0, .275, .045), 40)
        m += [cano([(-.10, .195, -.10), (-.105, .24, -.12)], .012, 'aluminio', 8), cilindro((-.105, .265, -.12), .030, .045, 'y', 'preto' if nv < 3 else 'cabo_verm', 14, b=.006)] + [cano([(-.105 + math.cos(a) * .016, .285, -.12 + math.sin(a) * .016), (-.105 + math.cos(a) * .045, .325, -.12 + math.sin(a) * .03), (s * .20, .22, z), (s * .235, .165, z)], .005, 'mangueira' if nv == 1 else 'cabo_verm', 5, .06) for a, s, z in ((0, 1, -.06), (1.6, 1, .05), (3.1, -1, -.06), (4.7, -1, .05))]
    if nv == 1:
        m += [cano([(-.27, .185, .01), (-.24, .222, -.03), (0, .228, -.10), (.24, .222, -.03), (.27, .185, .01)], .017, 'aluminio', 9, .05)] + carburador((.0, .232, -.155), .062, 'latao', 2)
        m += [cilindro((.135, .30, -.12), .058, .075, 'y', 'preto', 20, b=.012), cilindro((.135, .345, -.12), .040, .02, 'y', 'preto', 16, b=.006), cano([(.135, .335, -.12), (.07, .345, -.15), (.01, .30, -.158)], .020, 'preto', 10, .04), escrita('1300', .038, (.135, .356, -.12), (-1, 0, 0), (0, 0, 1), 'branco')]
    if nv == 2:
        for s in (1, -1):
            m += carburador((s * .258, .205, -.02), .075, 'aluminio', 2) + filtro_redondo((s * .258, .252, -.02), .078, .062, 'cromo', 'cabo_azul')
            m += [caixa(s * .258, .19, -.02, .07, .03, .10, 'aluminio', .006, 1)]
        m += [cano([(-.22, .262, -.07), (0, .245, -.12), (.22, .262, -.07)], .005, 'aco', 5, .06)]
    if nv == 3:
        for s in (1, -1):
            m += [caixa(s * .258, .205, 0, .075, .045, .24, 'aluminio', .010, 1), caixa(s * .258, .242, 0, .085, .040, .26, 'latao', .008, 1)] + [move(corneta(.040, .115, 'cromo'), s * .258, .262, z) for z in (-.085, 0, .085)][::2] + [move(corneta(.040, .115, 'cromo'), s * .258, .262, 0)]
            m += [cano([(s * .21, .24, -.11), (s * .21, .24, .11)], .008, 'cabo_verm', 7)]
    if nv == 4:
        p = (.145, .345, -.115); fixo, rot = turbo(.080, (0, 0, -1), p, 'cromo', 'ferrugem', PI); m += fixo; m.roda(rot, 'z', p, 75)
        m += [cano([(.06, .345, -.115), (-.04, .385, -.10), (-.17, .37, -.08), (-.245, .30, -.05)], .030, [(.2, 'silicone_azul'), (.8, 'cromo'), (1, 'silicone_azul')], 12, .035), cano([(-.245, .30, -.05), (-.262, .25, -.03), (-.262, .20, -.02)], .028, 'aluminio', 10, .04), cano([(-.20, .345, -.07), (-.06, .235, -.02), (.12, .235, -.02), (.262, .24, -.02), (.262, .19, -.02)], .022, 'aluminio', 10, .05)]
        m += [cano([(.145, .33, .02), (.24, .27, .02), (.30, .16, -.10), (.24, .05, -.21)], .022, 'ferrugem', 10, .05)]
    if nv == 5:                                                               # seis cilindros: ventilador grande em pé, seis cornetas
        gy = .262; m += [giro([(.170, -.13), (.178, -.12), (.178, .02), (.168, .03), (.160, .02), (.160, -.12), (.170, -.13)], 'z', (0, gy, 0), 'ouro', 36, tampa=False), virada(giro([(.160, -.02), (.03, -.02)], 'z', (0, gy, 0), 'interno', 24, tampa=False), (0, 0, -1)), cilindro((0, gy, -.075), .060, .09, 'z', 'preto', 20, b=.010)]
        m += [bisel(prisma([(-.30, .185), (.30, .185), (.29, .215), (.19, .245), (.17, .36), (.10, .425), (-.10, .425), (-.17, .36), (-.19, .245), (-.29, .215)], 'z', .035, .20, 'ouro_fosco'), .012, 2)]
        m.roda(move(ventoinha(.152, 11, 'ouro', .36), 0, gy, -.085) + polia((0, gy, -.225), .050, .026, 'cromo', furos=5, vira=True), 'z', (0, gy, -.10), 34)
        m += [correia([(0, .085, .060), (0, gy, .050)], -.225, .020, .009), cilindro((0, gy, -.19), .016, .08, 'z', 'aco', 10)]
        m.roda(polia((0, .085, -.225), .060, .026, 'cromo', furos=5, vira=True), 'z', (0, .085, -.225), 24)
        for s in (1, -1):
            m += [caixa(s * .262, .205, 0, .062, .045, .36, 'aluminio', .008, 1), caixa(s * .262, .240, 0, .075, .036, .37, 'preto', .008, 1), cano([(s * .218, .245, -.17), (s * .218, .245, .17)], .008, 'cabo_verm', 7)] + [move(corneta(.047, .150, 'ouro'), s * .262, .256, z) for z in zs]
        m += [escrita('BOXER 6', .034, (0, .404, .0335), (-1, 0, 0), (0, 1, 0), 'preto')]


# ============================================================== 4. GATUNO: motores elétricos de bobina
def gatuno(m, nv):
    m += [caixa(0, .018, -.06, .84, .036, .62, 'carbono', .008, 1), bisel(prisma([(-.40, .24), (.40, .24), (.17, .385), (-.17, .385)], 'y', .0, .036, 'carbono'), .006, 1)]
    m += parafusos([(s * .39, .036, z) for s in (1, -1) for z in (-.33, -.12, .10, .22)], (0, 1, 0), .010, .008)
    cabo = lambda *p, r=.013, mat='cabo_lar': cano(list(p), r, mat, 8, .045)
    def presilha(x, y, z):
        return [cilindro((x, y, z), .020, .030, 'y', 'preto', 10, b=.004), cilindro((x, y - .02, z), .012, .02, 'y', 'cobre', 8)]
    def eixo_motor(x, r, comp, y, z, n=11, tampa='alu_escuro', letra=None):
        o = [bobina((x, y, z), 'x', r, comp, n)]
        for s in (1, -1):
            o += [giro([(0, s * (comp / 2 + .055)), (r * .35, s * (comp / 2 + .055)), (r * .42, s * (comp / 2 + .035)), (r * 1.02, s * (comp / 2 + .03)), (r * 1.02, s * comp / 2), (0, s * comp / 2)], 'x', (x, y, z), tampa, 24), parafusos([(x + s * (comp / 2 + .032), y + math.cos(a) * r * .82, z + math.sin(a) * r * .82) for a in np.linspace(0, 2 * PI, 9)[:-1]], (s, 0, 0), .008, .008)]
        return o + [caixa(x, y * .42, z + k * r * .62, comp * .9, y * .84, .024, 'alu_escuro', .005, 1) for k in (1, -1)]
    if nv == 1:
        m += eixo_motor(0, .150, .34, .195, .02, 11)
        m += dissipador((0, .036, -.255), .50, .13, .19, 11) + [escrita('80 kW', .055, (0, .12, -.1585), (1, 0, 0), (0, 1, 0), 'branco')]
        for x in (-.12, 0, .12):
            m += [cabo((x, .115, -.17), (x, .22, -.17), (x * .9, .33, -.10), (x * .7, .345, -.02))] + presilha(x * .7, .345, -.01)
        m.roda([cilindro((s * .285, .195, .02), .022, .10, 'x', 'aco', 12) for s in (1, -1)] + polia((.31, .195, .02), .060, .030, 'aco', 'x'), 'x', (0, .195, .02), 22)
        m += [caixa(0, .075, .27, .26, .078, .14, 'preto', .012, 2), escrita('12 V', .045, (0, .1145, .27), (-1, 0, 0), (0, 0, 1), 'amarelo')]
    if nv == 2:
        for x in (-.215, .215):
            m += eixo_motor(x, .150, .24, .195, .02, 8, 'aluminio')
            m.roda(roda_copias([caixa(x * 2.0 / 2 + math.copysign(.18, x), .195 + .055, .02, .012, .075, .022, 'cromo', .003, 1)], 6, 'x', (x, .195, .02)) + [cilindro((x + math.copysign(.18, x), .195, .02), .034, .022, 'x', 'cromo', 14)], 'x', (x, .195, .02), 24)
        m += [cilindro((0, .195, .02), .045, .12, 'x', 'cromo', 18)]
        m += dissipador((0, .036, -.255), .66, .15, .19, 15, 'aluminio') + [caixa(0, .115, -.1575, .62, .010, .006, 'ciano'), escrita('BI-MOTOR', .050, (0, .075, -.158), (-1, 0, 0), (0, 1, 0), 'preto')]
        for x in (-.28, -.21, -.14, .14, .21, .28):
            m += [cabo((x, .13, -.17), (x, .25, -.17), (x, .345, -.09), (x, .352, -.01), r=.011)] + presilha(x, .350, .0)
        m += [caixa(0, .085, .27, .30, .10, .15, 'alu_escuro', .012, 2)] + [caixa(x, .137, .27, .018, .006, .12, 'ciano') for x in (-.09, -.03, .03, .09)]
    if nv == 3:
        for x in (-.20, .20):
            for z in (-.19, .10):
                m += [bobina((x, .225, z), 'y', .118, .25, 9), cilindro((x, .375, z), .060, .045, 'y', 'cromo', 18, b=.010), toro((x, .385, z), 'y', .066, .011, 'ciano', 24, 6), cilindro((x, .42, z), .024, .05, 'y', 'cobre', 12, b=.008), cilindro((x, .055, z), .125, .035, 'y', 'preto', 24, b=.006)]
        m += [giro([(.10, .036), (.10, .10), (.075, .13), (.075, .30), (.055, .33), (0, .33)], 'y', (0, 0, -.045), ['alu_escuro', 'aluminio', 'aluminio', 'cromo', 'cromo'], 22)] + [toro((0, y, -.045), 'y', .080, .007, 'ciano', 22, 5) for y in (.17, .22, .27)]
        m.roda([toro((0, .385, -.045), 'y', .058, .010, 'cromo', 22, 6)] + roda_copias([caixa(.030, .385, -.045, .052, .010, .012, 'cromo')], 3, 'y', (0, .385, -.045)) + [cilindro((0, .385, -.045), .016, .05, 'y', 'ouro', 12)], 'y', (0, .385, -.045), 26)
        for x in (-.20, .20):
            for z in (-.19, .10):
                m += [cabo((x, .44, z), (x * .75, .485, z * .7 - .01), (x * .30, .46, z * .3 - .03), (x * .12, .35, -.045 + z * .12), r=.011, mat='cabo_lar')]
        m += dissipador((0, .036, .275), .30, .11, .16, 8, 'alu_escuro') + [caixa(0, .10, .3575, .22, .014, .004, 'ciano')]
        m += [cabo((s * .32, .05, -.30), (s * .40, .07, -.10), (s * .36, .07, .16), (s * .14, .08, .27), r=.015) for s in (1, -1)]
    if nv == 4:
        for i, (x, z) in enumerate([(-.30, -.21), (0, -.27), (.30, -.21), (-.30, .085), (0, .29), (.30, .085)]):
            y0 = .036; m += [giro([(.088, y0), (.092, y0 + .01), (.092, .30), (.084, .315), (.040, .32), (.040, .335), (0, .335)], 'y', (x, 0, z), ['preto', 'aluminio', 'aluminio', 'preto', 'preto', 'preto'], 24)] + [toro((x, y, z), 'y', .092, .008, 'ciano', 24, 5) for y in (.10, .17, .24)] + [cilindro((x + k * .028, .345, z), .012, .03, 'y', 'cobre', 10) for k in (1, -1)]
            m += [cabo((x + .028, .355, z), (x * .8, .43, z * .8), (x * .42, .41, z * .42 - .02), (x * .22, .33, z * .2 - .03), r=.010, mat='cabo_lar' if i % 2 else 'cabo_azul')]
        m += [toro((0, .165, -.03), 'y', .125, .050, 'ferro', 30, 10), enrola((0, .165, -.03), 'y', .125, .056, .0075, 34), cilindro((0, .075, -.03), .150, .08, 'y', 'alu_escuro', 28, b=.010), cilindro((0, .20, -.03), .050, .22, 'y', 'cromo', 18, b=.010)]
        m.roda([giro([(0, .315), (.085, .315), (.090, .325), (.085, .335), (.03, .345), (0, .35)], 'y', (0, 0, -.03), 'cromo', 26)] + roda_copias([caixa(.062, .345, -.03, .040, .012, .016, 'ciano', .003, 1)], 6, 'y', (0, 0, -.03)), 'y', (0, .33, -.03), 30)
        m += [escrita('800 V', .040, (x, .20, z - .0935), (-1, 0, 0), (0, 1, 0), 'preto') for x, z in ((0, -.27),)]
    if nv == 5:                                                               # reator: anel de plasma preso por bobinas douradas
        c = (0, .235, -.03); R, r = .235, .066
        m += [toro(c, 'y', R, r * .72, 'roxo', 48, 12), cilindro((0, .055, -.03), .33, .05, 'y', 'preto', 36, b=.010), toro((0, .085, -.03), 'y', .305, .012, 'roxo', 40, 6)]
        for i in range(10):
            a = 2 * PI * i / 10; o = [toro((0, 0, 0), 'z', r * 1.42, .017, 'ouro', 18, 7), caixa(0, -r * 1.9, 0, .036, r * .9, .030, 'alu_escuro', .005, 1), caixa(r * 1.62, 0, 0, .040, .055, .036, 'cobre', .006, 1)]
            gira(o, 'y', -a); m += move(o, math.cos(a) * R, c[1], c[2] + math.sin(a) * R)
        m += [bobina((0, .235, -.03), 'y', .070, .24, 9), cilindro((0, .385, -.03), .082, .035, 'y', 'ouro', 24, b=.008), cilindro((0, .41, -.03), .045, .03, 'y', 'roxo', 18, b=.006)]
        m.roda([toro((0, .425, -.03), 'y', .115, .010, 'cromo', 30, 6)] + roda_copias([caixa(.085, .425, -.03, .060, .010, .014, 'cromo', .002, 1)], 5, 'y', (0, .425, -.03)) + roda_copias([cilindro((.115, .425, -.03), .017, .030, 'y', 'ouro', 10, b=.004)], 5, 'y', (0, .425, -.03)), 'y', (0, .425, -.03), 32)
        for s in (1, -1):
            m += [cabo((s * .40, .06, -.32), (s * .39, .16, -.30), (s * .30, .235, -.22), r=.018, mat='cabo_lar'), cabo((s * .38, .06, .21), (s * .37, .15, .17), (s * .29, .235, .10), r=.018, mat='cabo_lar'), giro([(.040, .036), (.044, .045), (.044, .16), (.030, .18), (.012, .185), (0, .185)], 'y', (s * .37, 0, -.05), ['ouro', 'aluminio', 'aluminio', 'ouro', 'ouro'], 18), cano([(s * .37, .18, -.05), (s * .37, .24, -.05), (s * .31, .27, -.04)], .010, 'inox', 7, .04)]
        m += dissipador((0, .036, .315), .26, .09, .10, 7, 'alu_escuro') + [caixa(0, .085, .367, .20, .016, .004, 'roxo')]


# ============================================================== 5. BRUTUS: diesel de caminhão
def brutus(m, nv):
    if nv <= 3:                                                               # seis em linha
        cor = {1: 'amarelo_diesel', 2: 'azul_motor', 3: 'vermelho'}[nv]; tampa = {1: 'preto', 2: 'aluminio', 3: 'cromo'}[nv]; n, p = 6, .108; L = n * p + .05; zs = [(i - 2.5) * p for i in range(n)]
        m += [caixa(0, .245, 0, .215, .25, L, cor, .012, 2), caixa(0, .075, -.02, .235, .11, L * .92, 'preto' if nv < 3 else 'cromo', .025, 2), caixa(0, .125, 0, .262, .016, L * .98, cor, .004, 1), caixa(0, .372, 0, .225, .010, L, 'cobre'), caixa(0, .418, 0, .22, .085, L, cor if nv < 3 else 'aluminio', .010, 1), caixa(0, .464, 0, .235, .012, L * 1.0, 'aluminio', .003, 1)]
        m += [caixa(s * .108, .25, z, .020, .16, p * .70, cor, .010, 1) for s in (1, -1) for z in zs]
        if nv == 2:
            m += [caixa(0, .505, (i - 1) * .222, .185, .075, .212, tampa, .018, 2, afina=(.86, .94)) for i in range(3)] + [parafusos([(s * .07, .5425, (i - 1) * .222 + k * .07) for s in (1, -1) for k in (1, -1) for i in range(3)], (0, 1, 0), .011, .010)]
        else:
            m += [caixa(0, .505, 0, .19, .075, L * .97, tampa, .024, 3, afina=(.82, .97))] + [parafusos([(s * .055, .5425, z) for s in (1, -1) for z in (-.25, 0, .25)], (0, 1, 0), .010, .010), cilindro((0, .55, L * .36), .024, .022, 'y', 'amarelo_diesel' if nv == 1 else 'ouro', 14, b=.005)]
        m += escrita({1: 'DIESEL 6', 2: 'TURBO DIESEL', 3: 'BITURBO'}[nv], .085 if nv != 2 else .062, (0, .5435, -.03 if nv != 2 else 0), (0, 0, -1), (-1, 0, 0), {1: 'amarelo_diesel', 2: 'azul_motor', 3: 'vermelho'}[nv], 'barlow-800i')
        # lado frio (−x): coletor, bomba injetora e linhas de aço
        m += [caixa(-.165, .420, 0, .085, .075, L * .94, 'aluminio' if nv > 1 else cor, .018, 2), caixa(-.185, .235, .10, .085, .10, .30, 'fundido' if nv < 3 else 'aluminio', .012, 2), cilindro((-.185, .235, .275), .048, .05, 'z', 'aluminio', 16, b=.008)]
        m += [cano([(-.185, .285, .10 + z * .36), (-.205, .345, z * .6 + .05), (-.215, .455, z * .9), (-.145, .490, z), (-.095, .478, z)], .0062, 'inox' if nv > 1 else 'aco', 5, .06) for z in zs] + [cilindro((-.09, .482, z), .013, .035, 'y', 'latao', 8) for z in zs]
        m += [cilindro((-.20, .16, -.20 + k * .10), .042, .13, 'y', 'branco' if nv < 3 else 'ouro', 16, b=.010) for k in (0, 1)] + [caixa(-.17, .235, -.15, .10, .025, .20, 'aluminio', .005, 1)]
        # lado quente (+x)
        m += [caixa(.150, .420, z, .085, .060, .066, 'ferrugem', .012, 1) for z in zs] + [cano([(.195, .425, -L * .43), (.195, .425, L * .43)], .034, 'ferrugem', 12)]
        if nv == 1:
            m += [cano([(.195, .425, -.10), (.26, .40, -.12), (.285, .28, -.16), (.285, .10, -.24), (.28, .06, -.38)], .036, 'ferrugem', 12, .05), cilindro((-.36, .36, -.02), .105, .30, 'z', 'preto', 24, b=.018), cilindro((-.36, .36, .142), .085, .03, 'z', 'amarelo_diesel', 20, b=.008), cano([(-.36, .40, -.13), (-.30, .50, -.12), (-.20, .47, -.05)], .038, 'mangueira', 12, .04), toro((-.36, .36, .06), 'z', .106, .006, 'inox', 24, 5)]
        if nv >= 2:
            p1 = (.335, .43, .12); fixo, rot = turbo(.118 if nv == 2 else .100, (0, 0, 1), p1, 'aluminio' if nv == 2 else 'cromo', 'ferrugem', -PI / 2); m += fixo; m.roda(rot, 'z', p1, 60)
            m += [cano([(.21, .425, -.02), (.27, .43, -.03), (.32, .43, -.03)], .034, 'ferrugem', 12, .04)]
        if nv == 2:
            m += [cano([(.335, .545, .10), (.30, .575, .20), (.12, .578, .30), (-.10, .572, .30), (-.19, .53, .22), (-.18, .46, .16)], .040, [(.12, 'silicone_azul'), (.86, 'cromo'), (1, 'silicone_azul')], 14, .04), cano([(.335, .43, -.08), (.35, .36, -.20), (.34, .16, -.30), (.33, .06, -.39)], .040, 'inox', 12, .05), giro([(0, 0), (.075, .0), (.082, .015), (.082, .10), (.062, .125), (.055, .125)], 'z', (.335, .43, .205), ['alu_escuro', 'aluminio', 'esponja', 'esponja', 'aluminio'], 22)]
        if nv == 3:
            p2 = (.375, .235, -.13); fixo, rot = turbo(.140, (0, 0, 1), p2, 'cromo', 'ferrugem', PI); m += fixo; m.roda(rot, 'z', p2, 45)
            m += [cano([(.375, .43, .255), (.445, .42, .27), (.47, .32, .20), (.45, .24, .10), (.40, .235, .0)], .045, [(.2, 'silicone_verm'), (.8, 'cromo'), (1, 'silicone_verm')], 14, .04), cano([(.335, .54, .11), (.30, .575, .20), (.10, .575, .30), (-.10, .572, .30), (-.19, .53, .22), (-.18, .46, .16)], .040, [(.12, 'silicone_verm'), (.86, 'cromo'), (1, 'silicone_verm')], 14, .04), cano([(.375, .235, -.33), (.375, .15, -.37), (.36, .05, -.39)], .050, 'tit_ouro', 14, .04)]
            m += [giro([(.040, -.15), (.050, -.14), (.050, .14), (.040, .15)], 'z', (-.36, .30, -.05), 'cromo', 18), giro([(0, .15), (.055, .15), (.060, .16), (.060, .19), (0, .20)], 'z', (-.36, .30, -.05), 'vermelho', 18)]
        # frente: ventilador grande
        zf = L / 2; m += [bisel(prisma([(-.12, .10), (.12, .10), (.11, .40), (-.11, .40)], 'z', zf - .01, zf + .016, 'aluminio' if nv > 1 else cor), .006, 1), cilindro((0, .34, zf + .02), .052, .05, 'z', 'aluminio', 18, b=.008), cilindro((-.17, .335, zf - .06), .050, .10, 'z', 'aluminio', 18, b=.012)]
        P = [(0, .165, .078), (0, .34, .050), (-.17, .335, .034)]; zz = zf + .045; mp = 'aco' if nv < 3 else 'cromo'; m += correia(P, zz)
        m.roda(polia((0, .165, zz), .078, .034, mp, furos=5), 'z', (0, .165, zz), 18); m.roda(polia((-.17, .335, zz), .034, .032, mp), 'z', (-.17, .335, zz), 40)
        m.roda(polia((0, .34, zz), .050, .032, mp) + move(ventoinha(.185, 7, {1: 'preto', 2: 'amarelo', 3: 'cromo'}[nv], .22), 0, .34, zz + .030), 'z', (0, .34, zz), 24)
        m += [cano([(.05, .45, zf - .02), (.09, .50, zf + .02), (.14, .46, zf + .05)], .028, 'mangueira', 12, .035)]
        return
    n, p = (4, .145) if nv == 4 else (6, .104); cor = 'verde_diesel' if nv == 4 else 'preto'; tampa = 'aluminio' if nv == 4 else 'ouro'
    v = MotorV(m, n, p, 45 if nv == 4 else 33, cy=.150, deck=.205, w=.165 if nv == 4 else .150, cab=.075, bloco=cor, cabecote=cor if nv == 4 else 'cromo', tampa=tampa, carter='preto' if nv == 4 else 'cromo'); L = v.L
    v.letreiro(m, 'V8 DIESEL' if nv == 4 else 'V12', .070 if nv == 4 else .085, 'verde_diesel' if nv == 4 else 'preto')
    frente_v(m, v, L / 2, .085, .055, .165 if nv == 4 else .15, mat='cromo')
    m += [caixa(0, .395, 0, .20 if nv == 4 else .14, .06, L * .92, 'aluminio', .014, 2)] + [cano([v.onde(s, -.08, .245, z), (s * .11, .41, z * .96), (s * .05, .40, z * .9)], .026, 'aluminio', 9, .05) for s in (1, -1) for z in v.zs]
    pares = [-.20] if nv == 4 else [-.215, .10]
    for s in (1, -1):
        for i, z in enumerate(v.zs):
            q = np.array(v.onde(s, .09, .25, z)); alvo = min(pares, key=lambda k: abs(k - z)); m += [cano([q, q + v.dir(s, .05, 0), (s * .40, .30, z * .8 + alvo * .2), (s * .405, .34, alvo - .03)], .024, 'ferrugem' if nv == 4 else 'tit_ouro', 9, .05), para(caixa(0, 0, 0, .066, .010, .060, 'aco', .003, 1), v.dir(s, 1, 0), tuple(q))]
        for z in pares:
            r = .120 if nv == 4 else .098; t = (s * .400, .445 if nv == 4 else .455, z + .10); fixo, rot = turbo(r, (0, 0, 1), t, 'cromo' if nv == 5 else 'aluminio', 'ferrugem', -PI / 2 if s > 0 else -PI / 2); m += fixo; m.roda(rot, 'z', t, 60)
            topo = .575; m += [cano([(s * .40, t[1] + r * 1.05, z + .09), (s * .34, topo, z + .06), (s * .19, topo - .005, z + .02), (s * .06, .50, z), (0, .43, z)], .034 if nv == 4 else .029, [(.18, 'silicone_verm' if nv == 5 else 'silicone_azul'), (.80, 'cromo'), (1, 'aluminio')], 12, .04)]
            if nv == 5:
                m += [giro([(r * .54, 0), (r * .60, .01), (r * .78, .045), (r * .70, .048), (r * .48, .012)], 'z', (t[0], t[1], z + .10 + r * .70), 'ouro', 20, tampa=False)]
        m += [cano([(s * .40, .445, pares[0] - .06), (s * .42, .36, -.33), (s * .41, .18, -.38), (s * .40, .06, -.39)], .040, 'inox' if nv == 4 else 'tit_azul', 12, .05)]
    if nv == 4:
        m += [caixa(0, .445, z, .12, .05, .13, 'verde_diesel', .012, 2) for z in (-.20, .20)] + [cano([(s * .045, .435, .13 + .0), (s * .06, .47, .0), (s * .045, .435, -.13)], .010, 'inox', 7, .05) for s in (1, -1)]
    else:
        m += [caixa(0, .455, -.05, .105, .060, .50, 'preto', .016, 2), escrita('QUADRITURBO', .050, (0, .4855, -.05), (0, 0, -1), (-1, 0, 0), 'ouro')] + [cano([v.onde(s, -.02, .37, z), v.onde(s, -.09, .385, z), (s * .05, .47, z * .9)], .0065, 'ouro', 5, .05) for s in (1, -1) for z in v.zs]


# ============================================================== 6. FOGUETE: turbina a jato; a origem é o eixo do tubo e o motor sai pela cauda
def foguete(m, nv):
    R = {1: .30, 2: .36, 3: .43, 4: .43, 5: .43}[nv]; G = lambda per, mat, n=36, **k: giro(per, 'z', (0, 0, 0), mat, n, **k); fim = -.94
    # berço com trilhos, igual em todos
    m += [caixa(s * .22, -.44, -.05, .030, .040, 1.12, 'aluminio', .005, 1) for s in (1, -1)] + [caixa(s * .20, (-.42 - math.sqrt(max(.01, q * q - .04)) + .02) / 2, z, .040, .44 - math.sqrt(max(.01, q * q - .04)), .050, 'aluminio', .006, 1) for s in (1, -1) for z, q in ((-.42, {1: R * .78, 2: R, 3: R * .78, 4: R * .86, 5: R * .95}[nv]), (.40, R * .93))]
    anel = lambda z, r, larg=.03, mat='aco': G([(r - .012, z - larg / 2), (r + .012, z - larg / 2), (r + .012, z + larg / 2), (r - .012, z + larg / 2)], mat, 36, tampa=False)
    pinos = lambda z, r, n=16: parafusos([(math.cos(a) * r, math.sin(a) * r, z) for a in np.linspace(0, 2 * PI, n, endpoint=False)], (0, 0, -1), .010, .010)
    def linha(a, r, zs, raio, mat, da=.0):
        return cano([(math.cos(a + da * i / max(1, len(zs) - 1)) * q, math.sin(a + da * i / max(1, len(zs) - 1)) * q, z) for i, (z, q) in enumerate(zip(zs, r if isinstance(r, (list, tuple)) else [r] * len(zs)))], raio, mat, 7, .05)
    def rotor(z, r0, r1, n, mat, corda=.09, torce=.75, vel=40, cubo='aluminio', bico=0.0):
        o = [pas_jato(r0 * .96, r1, n, corda, torce, mat, z)] + [G([(0, z + .035 + bico), (r0 * .5, z + .035 + bico * .72), (r0, z + .03), (r0, z - .035), (0, z - .04)], cubo, 22)]; m.roda(o, 'z', (0, 0, z), vel)
    fundo = lambda z, r, mat: virada(G([(r, z), (.02, z - .004)], mat, 26, tampa=False), (0, 0, -1))
    if nv == 1:                                                               # um estágio só, corpo curto e bocal simples
        m += [G([(R * .62, .58), (R * .96, .54), (R, .48), (R, .28), (R * .78, .20), (R * .72, .16)], ['aluminio'] * 5), G([(R * .70, .18), (R * .82, .12), (R * .84, -.28), (R * .70, -.38)], ['fundido'] * 3), G([(R * .70, -.36), (R * .80, -.40), (R * .74, -.70), (R * .90, fim), (R * .82, fim), (R * .66, -.70), (R * .66, -.40)], ['queimado', 'queimado', 'queimado', 'queimado', 'interno', 'interno'], tampa=False), fundo(-.46, R * .68, 'brasa'), anel(.28, R, .03), pinos(.265, R * .97, 14), anel(-.38, R * .80, .03), pinos(-.395, R * .80, 12)]
        m += [caixa(0, R * .84 + .035, -.08, .16, .07, .26, 'preto', .014, 2), escrita('J1', .085, (0, R * .84 + .071, -.08), (1, 0, 0), (0, 0, -1), 'branco')]
        m += [linha(a, [R * 1.02, R * .95, R * .92, R * .86], [.34, .16, -.10, -.34], .013, 'cobre' if i % 2 else 'aco') for i, a in enumerate((.5, 1.0, 2.1, 2.7, 3.6, 5.8))]
        rotor(-.52, .075, R * .64, 14, 'aco', .06); rotor(.56, .06, R * .60, 11, 'aluminio', .08, bico=.07)
    if nv == 2:                                                               # dois estágios com latas de combustão à mostra
        m += [G([(R * .74, .62), (R * .97, .57), (R, .50), (R, .16), (R * .80, .08)], ['azul_motor', 'azul_motor', 'aluminio', 'aluminio']), G([(R * .52, .10), (R * .52, -.30)], 'fundido'), G([(R * .80, -.28), (R, -.33), (R, -.52), (R * .92, -.60), (R * .92, -.60)], ['aluminio'] * 4), anel(.40, R), anel(.18, R), pinos(.165, R * .98, 18), pinos(-.345, R * .97, 18)]
        for i in range(8):
            a = 2 * PI * i / 8 + PI / 8; o = [giro([(.050, .12), (.072, .06), (.078, -.02), (.078, -.20), (.060, -.30)], 'z', (0, 0, 0), ['aluminio', 'inox', 'inox', 'queimado'], 14), toro((0, 0, -.06), 'z', .078, .006, 'aco', 14, 5), cilindro((.0, .086, .03), .010, .03, 'y', 'latao', 7)]
            m += move(gira(o, 'z', a - PI / 2), math.cos(a) * R * .74, math.sin(a) * R * .74, 0)
        m += [toro((0, 0, .10), 'z', R * .99, .012, 'cobre', 40, 7)] + [linha(2 * PI * i / 8 + PI / 8, [R * .99, R * 1.0], [.10, .03], .008, 'cobre') for i in range(8)]
        m += [G([(R * .90, -.56), (R * .97, -.60), (R * .95, -.80), (R * .80, fim), (R * .74, fim), (R * .84, -.78), (R * .84, -.58)], ['queimado', 'queimado', 'tit_azul', 'cromo', 'interno', 'interno'], tampa=False), fundo(-.64, R * .86, 'brasa'), G([(.12, -.62), (.10, -.76), (.004, -.92)], 'aco', 22, tampa=False)]
        rotor(-.60, .12, R * .84, 18, 'aco', .06); rotor(.60, .07, R * .72, 14, 'aluminio', .08, bico=.08)
        m += [caixa(0, R + .030, .33, .15, .05, .20, 'preto', .012, 2), escrita('J2', .080, (0, R + .056, .33), (1, 0, 0), (0, 0, -1), 'azul_motor')]
    if nv == 3:                                                               # turbofan: ventilador grande na frente e bocal ondulado
        m += [G([(R * .86, .64), (R * .97, .62), (R, .56), (R, .34), (R * .94, .30), (R * .84, .30)], ['vermelho', 'vermelho', 'branco', 'branco', 'branco']), G([(R * .60, .30), (R * .72, .24), (R * .76, .02), (R * .66, -.10), (R * .70, -.34), (R * .80, -.46), (R * .80, -.60)], ['aluminio', 'aluminio', 'inox', 'fundido', 'fundido', 'aluminio']), anel(.24, R * .72), anel(-.10, R * .68), anel(-.46, R * .80), pinos(-.475, R * .79, 20)]
        m += roda_copias([caixa(R * .74, 0, .32, R * .26, .014, .07, 'aluminio')], 12, 'z') + roda_copias([cilindro((R * .72, 0, -.22), .040, .20, 'z', 'queimado', 12, b=.012)], 12, 'z')
        for i, a in enumerate((.35, .8, 1.25, 1.9, 2.35, 2.8, 3.9, 5.5)):
            m += [linha(a, [R * .96, R * .84, R * .80, R * .84], [.30, .14, -.12, -.44], .012 + .004 * (i % 2), ('cobre', 'inox', 'cabo_verm')[i % 3], .25)]
        k = 12; N = k * 6; v2, f2 = [], []                                     # bocal ondulado
        for j, (z, r, on) in enumerate(((-.58, R * .84, 0), (-.70, R * .86, .02), (-.84, R * .80, .055), (fim, R * .74, .075), (fim, R * .69, .075), (-.80, R * .76, .05), (-.60, R * .78, 0))):
            v2 += [((r + on * math.cos(2 * PI * i / 6)) * math.cos(2 * PI * i / N), (r + on * math.cos(2 * PI * i / 6)) * math.sin(2 * PI * i / N), z) for i in range(N)]
        for j in range(6):
            f2 += [(j * N + i, j * N + (i + 1) % N, (j + 1) * N + (i + 1) % N, (j + 1) * N + i) for i in range(N)]
        m += [suaviza(malha(v2, f2, ['cromo', 'tit_ouro', 'interno'], [0] * N + [0] * N + [1] * N + [1] * N + [2] * (2 * N)), 45), fundo(-.66, R * .78, 'brasa'), G([(.14, -.62), (.12, -.78), (.05, -.93), (.004, -.96)], 'inox', 24, tampa=False)]
        rotor(-.62, .14, R * .76, 22, 'aco', .06); rotor(.52, .10, R * .95, 20, 'aluminio', .11, .8, 34, 'preto', .10)
        m += [caixa(0, R * .78 + .040, .10, .13, .06, .17, 'vermelho', .012, 2), escrita('J3', .080, (0, R * .78 + .071, .10), (1, 0, 0), (0, 0, -1), 'branco')]
    if nv == 4:                                                               # pós-combustor de bocal móvel
        m += [G([(R * .80, .64), (R * .90, .60), (R * .92, .30), (R * .74, .20), (R * .74, .02), (R * .86, -.06), (R * .86, -.50), (R * .95, -.54), (R * .95, -.62)], ['preto', 'aluminio', 'aluminio', 'fundido', 'queimado', 'tit_azul', 'preto', 'preto'])]
        m += [anel(z, r, .024, 'inox') for z, r in ((.52, R * .92), (.30, R * .93), (.02, R * .76), (-.06, R * .87), (-.20, R * .87), (-.34, R * .87), (-.48, R * .87))] + [pinos(.285, R * .92, 20), pinos(-.075, R * .85, 20)]
        m += [petalas(R * .95, R * .74, -.60, fim, 16, ['queimado', 'aco']), petalas(R * .88, R * .70, -.61, fim + .01, 16, ['interno', 'interno'], .008), fundo(-.70, R * .88, 'fogo')] + [toro((0, 0, -.72), 'z', q, .012, 'brasa', 28, 5) for q in (R * .30, R * .55)]
        for i in range(8):                                                     # macacos hidráulicos das pétalas
            a = 2 * PI * i / 8 + .2; m += [linha(a, [R * .97, R * .99], [-.30, -.48], .016, 'preto'), linha(a, [R * .99, R * 1.0], [-.46, -.62], .009, 'cromo')]
        for i, a in enumerate((.6, 1.0, 1.4, 1.8, 2.2, 2.6, 4.2, 5.2)):
            m += [linha(a, [R * .97, R * .88, R * .86, R * .92], [.44, .20, 0, -.14], .013, ('laranja', 'inox', 'cobre', 'mangueira')[i % 4], .2)]
        rotor(.58, .09, R * .80, 18, 'aluminio', .09, .8, 40, 'laranja', .10)
        m += [caixa(0, R * .92 + .028, .42, .17, .045, .16, 'laranja', .010, 2), escrita('J4', .085, (0, R * .92 + .052, .42), (1, 0, 0), (0, 0, -1), 'branco')]
    if nv == 5:                                                               # reator azul: corpo negro e dourado, coração aceso e oito bocais em volta
        m += [G([(R * .78, .64), (R * .92, .60), (R * .95, .52), (R * .95, .32), (R * .70, .22)], ['ouro', 'ouro', 'preto', 'preto']), G([(R * .56, .24), (R * .56, -.22)], 'chama_azul'), G([(R * .70, -.20), (R * .95, -.30), (R * .95, -.60)], ['preto', 'preto']), anel(.32, R * .96, .03, 'ouro'), anel(-.31, R * .96, .03, 'ouro'), anel(-.59, R * .96, .04, 'ouro')]
        m += roda_copias([caixa(R * .74, 0, .0, .030, .040, .50, 'ouro', .008, 1)], 8, 'z') + [toro((0, 0, z), 'z', R * .74, .014, 'ouro', 40, 7) for z in (.14, .0, -.14)] + [pinos(.30, R * .88, 24)]
        m += [petalas(R * .62, R * .50, -.58, fim + .02, 12, ['ouro', 'tit_azul'], .014), petalas(R * .56, R * .46, -.59, fim + .03, 12, ['interno', 'interno'], .008), fundo(-.66, R * .58, 'chama_azul'), G([(.10, -.64), (.09, -.78), (.004, -.95)], 'ouro', 22, tampa=False)]
        for i in range(8):
            a = 2 * PI * i / 8 + PI / 8; x, y = math.cos(a) * R * .80, math.sin(a) * R * .80; m += [giro([(.030, -.56), (.034, -.62), (.030, -.68), (.062, -.80), (.056, -.80), (.026, -.69), (0, -.69)], 'z', (x, y, 0), ['cromo', 'cromo', 'tit_azul', 'cromo', 'chama_azul', 'chama_azul'], 14)]
        m += [linha(a, [R * .97, R * .90, R * .90, R * .97], [.36, .16, -.16, -.36], .013, ('ouro', 'inox')[i % 2], .3) for i, a in enumerate((.5, 1.1, 2.0, 2.6, 3.7, 5.6))]
        rotor(.56, .10, R * .82, 22, 'ouro', .09, .8, 46, 'preto', .11)
        m += [caixa(0, R * .95 + .026, .42, .17, .042, .15, 'preto', .010, 2), escrita('J5', .085, (0, R * .95 + .048, .42), (1, 0, 0), (0, 0, -1), 'ouro')]


MOTORES = dict(flecha=flecha, canhao=canhao, besouro=besouro, gatuno=gatuno, brutus=brutus, foguete=foguete)


def monta(nome, nv):
    limpa(); m = Motor(); MOTORES[nome](m, nv); m.fixo = [o for o in m.fixo if len(o.data.polygons)]
    return m


def pecas(nome, nv):
    """[(nome, vetores, extras)] com a sombra de contato pronta."""
    m = monta(nome, nv); d = malha_de(m.fixo); g = [(malha_de(o), e, c, v) for o, e, c, v in m.giram]
    obst = [d] + [q[0] for q in g]; d['ao'] = oclusao(d, obst, 40, .35, chao=False); r = [(f'motor_{nv}', d, None)]
    for i, (q, e, c, v) in enumerate(g):
        q['ao'] = oclusao(q, obst, 32, .35, chao=False); r.append((f'motor_{nv}_g{i}', q, dict(eixo=e, pivo=[round(float(x), 4) for x in c], vel=v)))
    return r


def grava(nome, pasta):
    g = Glb(); t0 = time.time(); info = []
    for nv in range(1, 6):
        n = [0, 0]; lo, hi = np.full(3, 9.), np.full(3, -9.)
        for k, d, ex in pecas(nome, nv):
            a, b = g.peca(k, d, extras=ex, fina=True); n[0] += a; n[1] += b; lo = np.minimum(lo, d['pos'].min(0)); hi = np.maximum(hi, d['pos'].max(0))
        print(f'{nome} {nv}: {n[1]} triângulos  x {lo[0]:.2f}..{hi[0]:.2f}  y {lo[1]:.2f}..{hi[1]:.2f}  z {lo[2]:.2f}..{hi[2]:.2f}', flush=True); info.append([round(float(v), 3) for v in (*lo, *hi)])
    arq = os.path.join(pasta, f'motor_{nome}.json'); g.grava(arq, {'caixas': info}); print(arq, os.path.getsize(arq) // 1024, 'KB', f'{time.time() - t0:.0f} s', flush=True)


if __name__ == '__main__':
    pedidos = [a for a in sys.argv[1:] if a in MOTORES] or list(MOTORES); so = os.environ.get('SO', '')
    if so == 'img':
        import foto_motor; foto_motor.fotografa(pedidos)
    elif len(pedidos) == 1:
        grava(pedidos[0], os.environ.get('SAIDA', os.path.join(ASSETS, 'modelos')))
    else:
        fila, vivos = list(pedidos), []
        while fila or vivos:
            while fila and len(vivos) < 3:
                vivos.append(subprocess.Popen([sys.executable, __file__, fila.pop(0)]))
            vivos = [p for p in vivos if p.poll() is None]; time.sleep(.2)
