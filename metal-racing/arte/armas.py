#!/usr/bin/env python3
"""Armas, projéteis, asa e itens da pista. Uso: armas.py <assets/gl> [nome...]
Origem = ponto de apoio; +x para a frente. As traseiras crescem para -x; nitro e jatos são do lado +y (o outro lado usa a mesma malha girada)."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from caminhoes import *
OUT = sys.argv[1] + '/'

def pedestal(M, h, r=.12):
    M.lathe([(0, .001), (0, r), (.025, r), (.035, r * .8), (.05, r * .45), (h, r * .38), (h, .001)], (0, 0, -.02), (0, 0, 1), 'gun', 20, ang=35); [M.bolt((math.cos(a) * r * .82, math.sin(a) * r * .82, .005), (0, 0, 1), .014, .012) for a in np.arange(6) * pi / 3]

def cartridges(M, P, n, r=.016, L=.11, d=(0, 1, 0)):
    P = LineString(crom(P, 6)); d = np.array(d, float)
    for i in range(n if Q > .8 else n // 2): c = np.array(P.interpolate((i + .5) / n, True).coords[0]); M.lathe([(0, r), (L * .62, r), (L * .72, r * .55), (L, r * .25)], c - d * L / 2, d, 'brass', 7, (1, 1), 50, mats=['brass', 'brass', 'copper'])

def m60(M):
    pedestal(M, .15); z = .285
    M.box((.02, 0, .17), (.16, .13, .06), 'gun', .012); [M.box((.02, s * .062, .23), (.10, .014, .14), 'gun', .006) for s in (1, -1)]
    M.box((-.10, 0, z), (.66, .10, .13), 'gun', .016, 2); M.box((-.06, 0, z + .078), (.44, .092, .04), 'gun', .012); M.box((-.16, 0, z + .104), (.16, .05, .022), 'black', .006); M.box((.16, 0, z + .105), (.03, .03, .05), 'black', .005)
    M.box((-.44, 0, z - .005), (.05, .13, .13), 'gun', .012); [M.tube([(-.46, s * .055, z + .05), (-.56, s * .065, z + .05), (-.575, s * .065, z - .06), (-.50, s * .055, z - .07)], .017, 'black', 8, 4) for s in (1, -1)]; M.box((-.475, 0, z + .0), (.02, .05, .035), 'red', .006)
    M.tube([(.22, 0, z + .02), (1.24, 0, z + .02)], .030, 'barrel', 14, smooth=False); M.lathe([(0, .060), (.02, .064), (.46, .064), (.48, .05)], (.22, 0, z + .02), (1, 0, 0), 'gun', 18, (1, 1), 35)
    if Q > .8: [M.cyl((.27 + i * .062, math.cos(a) * .061, z + .02 + math.sin(a) * .061), (.27 + i * .062, math.cos(a) * .0665, z + .02 + math.sin(a) * .0665), .015, 'gasket', seg=8, cap=(0, 1)) for i in range(7) for a in np.arange(6) * pi / 3 + (pi / 6 if i % 2 else 0)]
    M.lathe([(0, .034), (.02, .050), (.05, .050), (.06, .038), (.17, .046), (.19, .046), (.19, .030), (.10, .026), (.10, .001)], (1.22, 0, z + .02), (1, 0, 0), 'barrel', 14, ang=35, mats=['barrel'] * 6 + ['gasket'] * 2); [M.box((1.33, math.cos(a) * .044, z + .02 + math.sin(a) * .044), (.10, .012, .012), 'gasket', 0, r=(a, 0, 0)) for a in np.arange(5) * 2 * pi / 5]
    M.tube([(.24, 0, z - .062), (.84, 0, z - .062)], .017, 'gun', 8, smooth=False); M.box((.86, 0, z - .03), (.05, .035, .09), 'gun', .008); M.prism([(.90, z + .04), (.99, z + .04), (.95, z + .125)], 'xz', -.008, .008, 'black'); [M.tube([(.84, s * .035, z - .02), (.36, s * .078, z - .055)], .011, 'steel', 6, smooth=False) for s in (1, -1)]
    M.tube([(.10, 0, z + .10), (.13, 0, z + .19), (.30, 0, z + .19), (.33, 0, z + .09)], .013, 'black', 7, 3)
    M.box((-.02, .185, z - .03), (.30, .16, .22), 'olive', .018, 2); M.box((-.02, .185, z + .086), (.31, .17, .018), 'olive', .004); M.box((.05, .268, z - .03), (.12, .006, .06), 'hazard', 0); M.box((-.02, .11, z - .10), (.18, .03, .03), 'gun', .004); cartridges(M, [(-.02, .16, z + .09), (-.02, .12, z + .135), (-.02, .06, z + .10)], 6, d=(1, 0, 0))
    M.anchor(20, (1.41, 0, z + .02))

def vulcan(M):
    pedestal(M, .14, .14); z = .36
    M.box((-.02, 0, .15), (.22, .30, .05), 'gun', .012); [M.prism([(-.12, .16), (.10, .16), (.05, z + .05), (-.07, z + .05)], 'xz', s * .148, s * .172, 'gun', .006) for s in (1, -1)]; M.cyl((-.01, -.185, z), (-.01, .185, z), .034, 'steel', seg=12)
    M.lathe([(0, .10), (.03, .128), (.22, .132), (.25, .145), (.31, .145), (.34, .12), (.36, .12)], (-.30, 0, z), (1, 0, 0), 'gun', 26, (1, 1), 35); M.cyl((-.40, 0, z), (-.29, 0, z), .062, 'steel', seg=14, bev=.01); M.box((-.18, 0, z + .165), (.26, .12, .10), 'gun', .02, 2); M.cyl((-.42, 0, z + .165), (-.28, 0, z + .165), .045, 'steel', seg=12)
    [M.tube([(-.38, s * .06, z + .03), (-.48, s * .085, z + .05), (-.50, s * .085, z - .07), (-.42, s * .06, z - .08)], .017, 'black', 8, 4) for s in (1, -1)]
    with M.node(2, .06, 0, z, .1, 2):
        M.lathe([(0, .10), (.02, .108), (.07, .108), (.09, .08), (.09, .001)], (.06, 0, z), (1, 0, 0), 'steel', 20, (1, 0), 35)
        for i in range(6): a = 2 * pi * i / 6; y_, z_ = math.cos(a) * .072, z + math.sin(a) * .072; M.lathe([(0, .026), (1.02, .024), (1.03, .031), (1.09, .031), (1.09, .015), (1.05, .013), (1.05, .001)], (.10, y_, z_), (1, 0, 0), 'barrel', 9, ang=40, mats=['barrel'] * 4 + ['gasket'] * 2)
        M.cyl((.12, 0, z), (1.02, 0, z), .026, 'gun', seg=8)
        for x, w in ((.46, .035), (.94, .05)): M.lathe([(0, .055), (0, .108), (w, .108), (w, .055)], (x, 0, z), (1, 0, 0), 'steel', 22, ang=35)
    # tambor e esteira flexível
    M.lathe([(0, .13), (.02, .175), (.04, .18), (.30, .18), (.32, .175), (.34, .13), (.34, .001)], (-.44, .16, z - .10), (0, 1, 0), 'olive', 26, (1, 0), 35); [M.lathe([(0, .184), (.03, .184)], (-.44, y, z - .10), (0, 1, 0), 'steel', 26) for y in (.20, .43)]; M.box((-.44, .503, z - .10), (.10, .012, .10), 'hazard', .003)
    P = crom([(-.36, .26, z + .09), (-.26, .28, z + .16), (-.14, .24, z + .10), (-.10, .14, z + .02)], 4)
    for a, b in zip(P, P[1:]): d = (b - a) / np.linalg.norm(b - a); M.loft([[p + B @ np.array([u, v, 0]) for u, v in ((-.055, -.022), (.055, -.022), (.055, .022), (-.055, .022))] for B in (frame_to(d),) for p in (a + d * .004, b - d * .006)], 'steel', ang=25)
    M.box((-.10, .165, z), (.12, .07, .12), 'brass', .012); M.box((-.10, -.165, z - .02), (.10, .05, .10), 'gun', .01); M.anchor(20, (1.19, 0, z))

def missile(M, L=.62, r=.040, at=(0, 0, 0), fins=True, body='white', tip_='red'):
    """Míssil fino com aletas; ponta em x = at.x."""
    x, y, z = at; M.lathe([(0, .003), (r * 1.2, r * .55), (r * 2.6, r * .92), (r * 4, r), (L * .30, r), (L * .31, r * 1.03), (L * .34, r * 1.03), (L * .35, r), (L - .03, r), (L, r * .8), (L, .001)], (x, y, z), (-1, 0, 0), body, 14, ang=45, mats=[tip_, tip_, tip_, body, 'hazard', 'hazard', 'hazard', body, 'gun', 'gasket'])
    if fins:
        for q in range(4):
            a = pi / 4 + q * pi / 2
            with M.at(x - L, y, z, a, 0, 0): M.prism([(.0, r * .9), (.17, r * .9), (.05, r * 2.6), (-.01, r * 2.6)], 'xz', -.005, .005, 'steel'); M.prism([(L * .62, r * .9), (L * .74, r * .9), (L * .65, r * 1.9), (L * .62, r * 1.9)], 'xz', -.004, .004, 'steel')

def pod(M):
    """Lançador de 6 tubos sobre pedestal giratório."""
    M.lathe([(0, .001), (0, .20), (.03, .20), (.05, .16), (.11, .15), (.13, .17), (.16, .17), (.16, .001)], (0, 0, -.02), (0, 0, 1), 'gun', 24, ang=35); [M.box((0, s * .26, .27), (.24, .035, .32), 'gun', .012) for s in (1, -1)]; M.box((0, 0, .15), (.22, .54, .04), 'gun', .01); M.cyl((0, -.30, .36), (0, .30, .36), .045, 'steel', seg=14)
    with M.at(-.02, 0, .40, 0, -.10, 0):
        M.box((-.02, 0, 0), (.66, .47, .32), 'olive', .03, 2); M.box((-.345, 0, 0), (.04, .43, .28), 'gun', .01); M.box((.30, 0, .0), (.05, .49, .34), 'gun', .012)
        for i in range(3):
            for j in range(2):
                y, z = (i - 1) * .152, (j - .5) * .145; M.lathe([(-.02, .066), (.035, .070), (.040, .062), (.0, .056), (-.12, .056)], (.33, y, z), (1, 0, 0), 'gun', 18, ang=35, mats=['gun', 'hazard', 'gun', 'gasket']); M.lathe([(-.10, .057), (-.10, .001)], (.33, y, z), (1, 0, 0), 'gasket', 14); missile(M, .60, .036, (.475, y, z), False); M.cyl((-.40, y, z), (-.345, y, z), .045, 'gasket', seg=12, cap=(1, 1))
        for x in (-.22, .16): M.box((x, 0, 0), (.05, .485, .335), 'gun', .008)
        M.box((-.03, 0, .163), (.26, .30, .008), 'hazard', 0); [M.box((-.03 - .09 + i * .06, 0, .1665), (.026, .30, .005), 'black', 0, r=(0, 0, .5)) for i in range(4)]; [M.box((-.03, s * .2375, 0), (.18, .006, .10), 'hazard', 0) for s in (1, -1)]
        M.box((.10, .18, .20), (.16, .10, .08), 'gun', .016, 2); lamp(M, (.183, .18, .20), .030, (1, 0, 0), 'black', 'glass'); M.tube([(-.30, -.20, .16), (-.32, -.20, .46)], .006, 'black', 5, smooth=False)
    M.anchor(20, (.50, 0, .45))

def podf(M):
    """Lançadores duplos da barriga do caça (origem na barriga; crescem para baixo)."""
    with M.mirror():
        M.box((.0, .25, -.05), (.80, .06, .14), 'steel', .01); M.box((-.02, .25, -.13), (.86, .30, .04), 'gun', .01)
        for d in (-.085, .085):
            M.lathe([(-.42, .001), (-.42, .070), (-.38, .076), (.38, .076), (.42, .072), (.425, .062), (.36, .058), (.28, .058)], (.0, .25 + d, -.215), (1, 0, 0), 'white', 18, ang=35, mats=['gasket', 'gun', 'white', 'hazard', 'gun', 'gasket', 'gasket']); M.lathe([(.30, .06), (.30, .001)], (0, .25 + d, -.215), (1, 0, 0), 'gasket', 14); missile(M, .70, .038, (.585, .25 + d, -.215), False)
            for x in (-.24, .20): M.lathe([(0, .079), (.04, .079)], (x, .25 + d, -.215), (1, 0, 0), 'steel', 18)
    M.anchor(20, (.60, .25, -.21))

def morteiro(M):
    M.lathe([(0, .001), (0, .34), (.03, .34), (.05, .30), (.08, .29), (.08, .001)], (-.10, 0, -.02), (0, 0, 1), 'gun', 28, ang=30); [M.bolt((-.10 + math.cos(a) * .315, math.sin(a) * .315, .012), (0, 0, 1), .02, .014) for a in np.arange(10) * pi / 5]; M.box((-.30, 0, .10), (.16, .22, .12), 'gun', .02)
    a = .92; d = np.array([math.cos(a), 0, math.sin(a)]); o = np.array([-.33, 0, .13]); P = lambda t: o + d * t
    M.ball(o, .125, 'steel', 18, 10); M.lathe([(.0, .118), (.06, .125), (.10, .105), (.86, .100), (.88, .112), (.93, .112), (.94, .085), (.80, .078), (.55, .078)], o, d, 'olive', 26, (1, 0), 35, mats=['gun', 'gun', 'olive', 'gun', 'gun', 'gun', 'gasket', 'gasket']); M.lathe([(.56, .08), (.56, .001)], o, d, 'gasket', 18); [M.lathe([(t, .102), (t, .118), (t + .05, .118), (t + .05, .102)], o, d, 'gun', 24, ang=30) for t in (.30, .60)]
    [M.tube([P(.62) + [0, s * .11, 0], (.32, s * .26, .06)], .026, 'gun', 9, smooth=False) for s in (1, -1)]; [M.ball((.32, s * .26, .05), .045, 'steel', 10, 6) for s in (1, -1)]; M.tube([(.20, -.20, .26), (.20, .20, .26)], .016, 'steel', 7, smooth=False); M.tube([P(.32) + [.02, 0, -.10], (.21, 0, .25)], .022, 'chrome', 8, smooth=False); M.tube([P(.45) + [0, .11, 0], P(.45) + [0, .20, .02], P(.52) + [0, .22, .02]], .012, 'steel', 6)
    M.box((-.42, .34, .10), (.34, .22, .20), 'olive', .014); [M.lathe([(0, .045), (.10, .045), (.15, .028), (.17, .008)], (-.52 + i * .10, .34, .16), (0, 0, 1), 'olive', 12, ang=45, mats=['olive', 'hazard', 'steel']) for i in range(3)]; M.anchor(20, tuple(P(.95)))

def emp(M):
    M.lathe([(0, .001), (0, .30), (.04, .30), (.07, .26), (.13, .25), (.15, .16), (.15, .001)], (0, 0, -.02), (0, 0, 1), 'gun', 28, ang=30); [M.lathe([(0, .035), (.03, .055), (.05, .035), (.08, .055), (.10, .035), (.13, .05), (.15, .02)], (math.cos(a) * .205, math.sin(a) * .205, .11), (0, 0, 1), 'cream', 12, (0, 1), 60) for a in np.arange(6) * pi / 3]
    M.lathe([(0, .085), (.42, .07), (.46, .11), (.50, .07)], (0, 0, .12), (0, 0, 1), 'copper', 18, ang=40); [M.lathe([(q, .092 + .004 * (i % 2))], (0, 0, .15), (0, 0, 1), 'copper', 18) for i, q in enumerate(())]
    for r, z, t in ((.33, .27, .034), (.255, .40, .030), (.18, .52, .026)):
        M.tube([(math.cos(a) * r, math.sin(a) * r, z) for a in np.arange(24) * pi / 12], t, 'copper', 10, 1, closed=True); M.tube([(math.cos(a) * r, math.sin(a) * r, z + t * 1.08) for a in np.arange(24) * pi / 12], .010, 'jetglow', 5, 1, closed=True); [M.tube([(0, 0, z), (math.cos(a) * r, math.sin(a) * r, z)], .010, 'steel', 5, smooth=False) for a in np.arange(3) * 2 * pi / 3]
    M.ball((0, 0, .73), .135, 'chrome', 24, 14); M.tube([(math.cos(a) * .137, math.sin(a) * .137, .73) for a in np.arange(24) * pi / 12], .014, 'jetglow', 6, 1, closed=True); M.box((-.33, 0, .10), (.22, .30, .22), 'black', .025, 2); M.box((-.445, .0, .12), (.012, .18, .06), 'jetglow', 0); [M.tube([(-.24, s * .08, .16), (-.16, s * .09, .26), (-.06, s * .04, .20)], .014, ('red', 'black')[s > 0], 6) for s in (1, -1)]
    M.anchor(20, (0, 0, .73))

def hitch(M): M.box((.12, 0, .02), (.34, .16, .07), 'gun', .012); M.box((-.02, 0, .0), (.10, .70, .06), 'gun', .01); [M.bolt((-.02, y, .035), (0, 0, 1), .02, .014) for y in (-.28, .28)]

def minas(M):
    hitch(M); M.box((-.33, 0, .20), (.52, .86, .36), 'indust' if False else 'hazard', .03, 2); [M.box((-.33, y, .20), (.53, .055, .37), 'black', .004) for y in (-.33, .33)]; M.box((-.33, 0, .395), (.44, .72, .03), 'black', .01); [M.box((-.598, y, .20), (.012, .055, .20), 'black', 0, r=(.7, 0, 0)) for y in np.linspace(-.22, .22, 5)]
    M.box((-.62, 0, .075), (.10, .56, .07), 'steel', .01, r=(0, -.35, 0)); disco(M, (-.56, .0, .09)); [M.tube([(-.20, y, .41), (-.20, y, .52), (-.46, y, .52), (-.46, y, .41)], .014, 'steel', 6, 3) for y in (-.26, .26)]
    M.lathe([(0, .05), (.03, .05), (.03, .04), (.07, .035), (.09, .001)], (-.33, 0, .41), (0, 0, 1), 'beaconR', 14, ang=50, mats=['black', 'black', 'beaconR', 'beaconR']); M.box((-.33, .436, .22), (.20, .008, .12), 'black', 0); M.box((-.33, -.436, .22), (.20, .008, .12), 'black', 0); M.anchor(20, (-.7, 0, .05))

def disco(M, c=(0, 0, 0), k=1.):
    """Mina terrestre."""
    with M.at(*c, 0, 0, 0, k): M.lathe([(-.03, .17), (-.01, .20), (.03, .20), (.05, .175), (.055, .10), (.075, .095), (.08, .001)], (0, 0, 0), (0, 0, 1), 'olive', 26, (1, 0), 35, mats=['gun', 'gun', 'olive', 'olive', 'gun', 'gun']); M.ball((0, 0, .08), .035, 'beaconR', 12, 6, 0.); [M.box((math.cos(a) * .145, math.sin(a) * .145, .052), (.05, .025, .018), 'hazard', .003, r=(0, 0, a)) for a in np.arange(6) * pi / 3]

def oleo(M):
    hitch(M); [M.box((-.32, y, .03), (.50, .06, .08), 'gun', .01) for y in (-.26, .26)]
    M.lathe([(0, .24), (.015, .27), (.03, .26), (.24, .26), (.255, .275), (.27, .26), (.50, .26), (.515, .275), (.53, .26), (.74, .26), (.755, .27), (.77, .24), (.75, .23), (.75, .001)], (-.32, -.385, .33), (0, 1, 0), 'black', 30, (1, 0), 35, mats=['black'] * 6 + ['hazard'] + ['black'] * 6); [M.lathe([(0, .264), (.10, .264)], (-.32, y, .33), (0, 1, 0), 'orange', 30) for y in (-.06,)]
    M.cyl((-.32, .36, .45), (-.32, .39, .45), .04, 'steel', seg=12); M.tube([(-.32, 0, .08), (-.50, 0, .04), (-.62, 0, .02), (-.72, 0, -.02)], .045, 'steel', 12); M.lathe([(0, .05), (.05, .075), (.06, .07), (.02, .03)], (-.72, 0, -.02), (-1, 0, -.25), 'steel', 14); M.lathe([(0, .012), (0, .075), (.02, .075), (.02, .012)], (-.52, .10, .10), (0, 1, 0), 'red', 14, (1, 1)); M.tube([(-.52, 0, .05), (-.52, .10, .10)], .014, 'steel', 6, smooth=False)
    [M.box((-.32, y, .33), (.56, .035, .56), 'gun', .0) if False else M.lathe([(0, .272), (.035, .272)], (-.32, y, .33), (0, 1, 0), 'steel', 30) for y in (-.27, .235)]; M.anchor(20, (-.78, 0, -.03))

def napalm(M):
    hitch(M); M.box((-.28, 0, .02), (.46, .74, .05), 'checker', .008)
    for s in (1, -1): M.lathe([(0, .05), (.02, .12), (.06, .155), (.12, .165), (.50, .165), (.56, .155), (.60, .12), (.62, .06), (.68, .05), (.68, .001)], (-.28, s * .19, .04), (0, 0, 1), 'orange', 26, (1, 0), 50, mats=['orange'] * 3 + ['orange'] + ['orange'] * 3 + ['brass', 'brass']); M.lathe([(0, .168), (.10, .168)], (-.28, s * .19, .30), (0, 0, 1), 'hazard', 26); [M.lathe([(0, .170), (.03, .170)], (-.28, s * .19, z), (0, 0, 1), 'gun', 26) for z in (.20, .52)]; M.lathe([(0, .012), (0, .055), (.018, .055), (.018, .012)], (-.28, s * .19, .73), (0, 0, 1), 'red', 14, (1, 1))
    M.tube([(-.28, .19, .70), (-.36, .14, .80), (-.44, .0, .78), (-.52, 0, .50), (-.58, 0, .26)], .020, 'brass', 8, 4); M.tube([(-.28, -.19, .70), (-.36, -.14, .80), (-.44, .0, .78)], .020, 'brass', 8, 4); M.lathe([(-.16, .035), (.0, .040), (.12, .060), (.14, .056), (.05, .03)], (-.60, 0, .20), (-1, 0, .10), 'gun', 16, (1, 0)); M.lathe([(0, .02), (.05, .022), (.05, .001)], (-.70, 0, .285), (-1, 0, 0), 'brass', 10); M.box((-.445, 0, .36), (.012, .22, .14), 'hazard', 0); M.box((-.452, 0, .36), (.008, .10, .08), 'black', 0); M.anchor(20, (-.78, 0, .24)); M.anchor(21, (-.76, 0, .30))

def flak(M):
    hitch(M); M.lathe([(0, .001), (0, .30), (.05, .30), (.08, .25), (.14, .24), (.14, .001)], (-.30, 0, .02), (0, 0, 1), 'gun', 26, ang=30); [M.box((-.30, s * .27, .28), (.20, .04, .26), 'gun', .012) for s in (1, -1)]
    with M.at(-.30, 0, .36, 0, .62, 0):
        M.box((.06, 0, 0), (.34, .44, .26), 'steel', .025, 2)
        for y in (-.115, .115):
            for z in (-.065, .065): M.lathe([(0, .055), (.40, .050), (.41, .062), (.46, .062), (.465, .040), (.36, .036)], (-.10, y, z), (-1, 0, 0), 'gun', 16, ang=35, mats=['gun', 'orange', 'orange', 'gasket', 'gasket']); M.lathe([(.37, .04), (.37, .001)], (-.10, y, z), (-1, 0, 0), 'gasket', 12)
        M.box((.06, 0, .15), (.20, .20, .05), 'hazard', .01)
    M.box((-.12, .36, .16), (.30, .14, .24), 'olive', .016); M.box((-.12, -.36, .16), (.30, .14, .24), 'olive', .016); M.anchor(20, (-.72, 0, .66))

def nitro(M):
    """Dois cilindros de óxido nitroso num berço, lado +y."""
    for i, (y, z) in enumerate(((.085, .075), (.085, -.085))):
        M.lathe([(-.50, .001), (-.50, .040), (-.47, .066), (-.43, .076), (.36, .076), (.42, .066), (.47, .036), (.52, .026), (.52, .001)], (0, y, z), (1, 0, 0), 'blue', 22, ang=50, mats=['blue'] * 6 + ['chrome', 'chrome']); M.lathe([(0, .078), (.12, .078)], (-.06, y, z), (1, 0, 0), 'white', 22); M.lathe([(0, .079), (.03, .079)], (-.015, y, z), (1, 0, 0), 'nCyan', 22)
        M.lathe([(0, .030), (.05, .030), (.06, .018)], (.52, y, z), (1, 0, 0), 'brass', 12, (1, 1)); M.lathe([(0, .01), (0, .038), (.014, .038), (.014, .01)], (.55, y + .03, z), (0, 1, 0), 'red', 12, (1, 1)); M.tube([(.56, y, z), (.64, y, z * .6), (.70, .03, 0), (.72, -.05, 0)], .012, 'chrome', 7, 4)
    for x in (-.30, .24): M.box((x, .035, 0), (.05, .07, .36), 'gun', .008); M.lathe([(0, .081), (.05, .081)], (x - .025, .085, .075), (1, 0, 0), 'steel', 22); M.lathe([(0, .081), (.05, .081)], (x - .025, .085, -.085), (1, 0, 0), 'steel', 22)
    M.cyl((-.40, .085, .155), (-.36, .085, .155), .001, 'steel', seg=5) if False else None

def jatos(M):
    """Propulsor de salto (um por posição), lado +y: bocal para baixo."""
    M.box((0, .07, .08), (.24, .16, .20), 'steel', .025, 2); M.lathe([(0, .055), (.05, .075), (.12, .105), (.20, .118), (.205, .105), (.12, .09), (.06, .06)], (0, .09, -.02), (0, 0, -1), 'gun', 20, ang=35, mats=['steel', 'gun', 'gun', 'gun', 'gasket', 'gasket']); M.lathe([(.10, .085), (.10, .001)], (0, .09, -.02), (0, 0, -1), 'nOra', 16); M.box((0, .09, .195), (.20, .13, .04), 'hazard', .01); [M.box((-.06 + i * .06, .152, .09), (.022, .008, .13), 'black', 0, r=(0, .4, 0)) for i in range(3)]
    M.tube([(.10, .07, .16), (.17, .07, .14), (.17, .05, .02), (.10, .05, -.02)], .016, 'copper', 7, 3); M.lathe([(-.09, .001), (-.09, .04), (-.07, .055), (.07, .055), (.09, .04), (.09, .001)], (-.17, .075, .08), (0, 0, 1), 'red', 14, ang=50); M.anchor(20, (0, .09, -.24), (0, 0, -1))

def asa(M):
    """Aerofólio traseiro: origem no centro da tampa."""
    with M.mirror():
        M.prism([(-.10, .0), (.14, .0), (.04, .36), (-.14, .36)], 'xz', .50, .525, 'gun', .006); M.box((.02, .512, .012), (.30, .10, .02), 'gun', .005); M.box((-.10, .88, .40), (.46, .018, .22), 'paint', .006); M.box((-.10, .892, .40), (.30, .006, .07), 'slot', 0)
    for dz, L, x0 in ((.37, .40, .10), (.50, .20, -.16)):
        R = []
        for y in np.linspace(-.88, .88, 9): c = dz + .02 * math.cos(y * 1.6); R.append([(x0 - L * u, y, c + L * v) for u, v in ((0, .0), (.05, .05), (.30, .075), (.70, .085), (1.0, .14), (1.0, .125), (.70, .045), (.30, -.01), (.05, -.02))])
        M.loft(R, 'paint' if L > .3 else 'black', ang=34, wear=.7)

def grana(M):
    """Maleta de dinheiro aberta com maços."""
    M.box((0, 0, .10), (.62, .86, .18), 'steel', .03, 2); M.box((0, 0, .195), (.54, .78, .02), 'black', 0); M.box((-.36, 0, .42), (.10, .86, .56), 'steel', .03, 2, r=(0, -.25, 0)); M.box((-.305, 0, .42), (.012, .76, .46), 'black', 0, r=(0, -.25, 0)); g = np.random.default_rng(4)
    for i in range(3):
        for j in range(5):
            h = .06 + g.uniform(0, .07); M.box((-.17 + i * .17, -.30 + j * .15, .19 + h / 2), (.155, .135, h), 'nGre' if False else 'cash', .004, r=(0, 0, g.uniform(-.06, .06))); M.box((-.17 + i * .17, -.30 + j * .15, .191 + h / 2), (.05, .138, h + .004), 'cream', 0)
    [M.box((x, .435, .10), (.09, .03, .08), 'brass', .006) for x in (-.2, .2)]

def reparo(M):
    """Caixa de ferramentas vermelha com chave cromada."""
    M.box((0, 0, .20), (.46, .86, .36), 'red', .03, 2); M.prism([(-.24, .38), (.24, .38), (.10, .54), (-.10, .54)], 'xz', -.43, .43, 'red', .015); M.box((0, 0, .385), (.48, .88, .02), 'steel', .004); M.tube([(0, -.24, .53), (0, -.22, .66), (0, .22, .66), (0, .24, .53)], .026, 'black', 10, 4); [M.box((.238, y, .33), (.02, .10, .13), 'chrome', .008) for y in (-.26, .26)]; M.box((.235, 0, .18), (.008, .24, .08), 'white', 0); M.box((.236, 0, .18), (.008, .08, .24), 'white', 0); M.box((-.235, 0, .18), (.008, .24, .08), 'white', 0); M.box((-.236, 0, .18), (.008, .08, .24), 'white', 0)
    with M.at(.0, .46, .52, 0, 0, 0): M.prism([(-.03, -.40), (.03, -.40), (.03, .28), (.10, .36), (.10, .50), (.04, .50), (.04, .42), (-.04, .42), (-.04, .50), (-.10, .50), (-.10, .36), (-.03, .28)], 'xz', -.018, .018, 'chrome', .006)

def municao(M):
    """Cunhete verde aberto com projéteis."""
    M.box((0, 0, .19), (.52, .90, .36), 'olive', .02); [M.box((x, y, .19), (.05, .05, .38), 'olive', .006) for x in (-.25, .25) for y in (-.44, .44)]; M.box((0, 0, .375), (.44, .82, .01), 'black', 0); M.box((-.34, 0, .52), (.05, .90, .44), 'olive', .012, r=(0, -.35, 0)); [M.box((.264, 0, .25 - i * .13), (.006, .70, .05), 'hazard', 0) for i in range(2)]; [M.box((s * .0, s * .47, .26), (.20, .05, .04), 'wood', .008) for s in (1, -1)]
    for i in range(4):
        for j in range(7): M.lathe([(0, .040), (.20, .040), (.24, .030), (.30, .029), (.38, .012), (.39, .001)], (-.15 + i * .10, -.33 + j * .11, .30), (0, 0, 1), 'brass', 9, ang=45, mats=['brass', 'brass', 'brass', 'copper', 'copper'])

def capsula(M): M.lathe([(0, .02), (.0, .03), (.02, .03), (.025, .026), (.15, .026), (.17, .018), (.21, .018), (.21, .012)], (-.1, 0, 0), (1, 0, 0), 'brass', 10, (1, 1), 40)
def granada(M): M.lathe([(0, .004), (.03, .03), (.10, .062), (.18, .070), (.26, .055), (.34, .024), (.40, .024), (.40, .001)], (.22, 0, 0), (-1, 0, 0), 'olive', 16, ang=50, mats=['brass', 'brass', 'olive', 'hazard', 'olive', 'steel', 'steel']); [M.box((-.15, math.cos(a) * .045, math.sin(a) * .045), (.09, .06, .006), 'steel', 0, r=(a, 0, 0)) for a in np.arange(6) * pi / 3]
def pmissil(M): missile(M, .95, .055, (.45, 0, 0), True)

W = dict(m60=m60, vulcan=vulcan, pod=pod, podf=podf, morteiro=morteiro, emp=emp, minas=minas, oleo=oleo, napalm=napalm, flak=flak, nitro=nitro, jatos=jatos, asa=asa, grana=grana, reparo=reparo, municao=municao, mina=lambda M: disco(M, (0, 0, .03), 1.6), capsula=capsula, granada=granada, missil=pmissil)
if __name__ == '__main__':
    from armas_niveis import NIVEL
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for n in (sys.argv[2:] or W):
        M = Model(n)
        try:
            W[n](M)
            if n in NIVEL:
                M.niveis = True
                for l, f in enumerate(NIVEL[n]):
                    with M.group(l + 1): f(M)
                V = np.concatenate(M.V); G = np.concatenate(M.GRP)
                for l in range(5): q = V[G == l].reshape(-1, 3); c = (q.min(0) + q.max(0)) / 2; M.anch.append((29, [*c, l, 0, 0, 0]))      # onde a peça do nível encaixa
            finish(M, OUT + 'w_%s.bin' % n, ground=None if n not in ('grana', 'reparo', 'municao', 'mina') else 0., dist=.4)
        except Exception: import traceback; print('FALHA', n); traceback.print_exc(limit=-4)
