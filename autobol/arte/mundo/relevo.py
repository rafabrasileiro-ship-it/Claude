# Relevo de base da ilha: costa desenhada à mão, serra ao norte, colinas no meio, vale do rio, praias e falésias.
from base import *  # noqa
from scipy import ndimage as nd

COSTA = [(-1180, -620), (-1060, -880), (-800, -1120), (-420, -1270), (0, -1330), (420, -1290), (780, -1160), (1040, -930), (1200, -650), (1262, -330), (1225, -60), (1180, 130),
         (1290, 250), (1385, 400), (1360, 545), (1235, 640), (1130, 700), (1105, 800), (1060, 930), (950, 1060), (760, 1150), (560, 1175), (430, 1125), (350, 1042), (232, 972), (70, 934), (-92, 966), (-205, 1040), (-300, 1130),
         (-440, 1190), (-650, 1175), (-860, 1070), (-1010, 910), (-1110, 760), (-1170, 650), (-1140, 585), (-1060, 560), (-975, 548), (-908, 512), (-880, 455), (-884, 396), (-920, 352), (-985, 330), (-1070, 336), (-1160, 330), (-1270, 330),
         (-1395, 240), (-1420, 110), (-1330, 0), (-1250, -130), (-1262, -340)]
# onde a costa é baixa (praia): centro, raio, largura da praia
PRAIAS = [((70, 950), 330, 52), ((-650, 1150), 190, 34), ((-900, 440), 90, 16), ((1110, 780), 110, 26), ((-1255, -230), 120, 24)]

# morros e serras: (linha ou ponto, altura, largura)
MORROS = [([(-620, -800), (-240, -970), (120, -975), (470, -850)], 190, 225), ([(60, -970), (170, -980)], 36, 130), ([(470, -850), (760, -720)], 100, 165), ([(860, -520), (900, -300)], 46, 150),
          ([(-560, -330)], 88, 165), ([(-950, -240), (-820, 40)], 58, 190), ([(90, 60)], 34, 240), ([(560, 640), (420, 520)], 52, 190), ([(-480, 930), (-700, 780)], 34, 160), ([(880, 60), (720, 200)], 30, 170), ([(1290, 420)], 34, 150),
          ([(-480, -570)], 46, 120), ([(180, -165), (430, -215)], 32, 130), ([(-1300, 170)], 26, 120), ([(-1010, 690)], 26, 130), ([(-1010, 240)], 46, 120), ([(850, 900)], 48, 170)]

RIO = [(60, -760), (-20, -640), (-150, -520), (-215, -390), (-190, -240), (-250, -110), (-300, 40), (-250, 180), (-190, 330), (-230, 470), (-215, 600), (-275, 730), (-300, 860), (-375, 980), (-390, 1100), (-420, 1230)]

# lugares: nome, (x, z), altura do chão (None = a do relevo), raio plano, raio de transição
LUGARES = dict(
    lucera=((90, 60), 69.0, 135, 130), castelletto=((-560, -330), 152.0, 84, 150), fastello=((-430, 580), 38.0, 105, 120), villapace=((610, -400), 102.0, 95, 150),
    portino=((-835, 436), 3.0, 66, 60), conca=((68, 836), 5.4, 118, 70), vecchia=((1235, 400), 40.0, 128, 70), torre=((126, -957), 217.0, 20, 60))
CAVA = ((905, -205), 74.0, 44)       # pedreira de mármore: centro, chão, raio do pátio


@njit(cache=True)
def _gotas(H, M, n, semente, raio, passos, inercia, capac, depoe, erode, evapora, grav):
    """Erosão por gotas de chuva: cada gota desce a encosta, leva terra embora e larga onde perde força. M: quanto cada lugar pode mudar."""
    np.random.seed(semente); L = H.shape[0]; k = 0; bx = np.empty(200, np.int64); bz = np.empty(200, np.int64); bw = np.empty(200)
    s = 0.0
    for dz in range(-raio, raio + 1):
        for dx in range(-raio, raio + 1):
            d = math.sqrt(dx * dx + dz * dz)
            if d < raio:
                bx[k] = dx; bz[k] = dz; bw[k] = raio - d; s += raio - d; k += 1
    bw /= s
    for g in range(n):
        x = np.random.random() * (L - 2 * raio - 3) + raio + 1; z = np.random.random() * (L - 2 * raio - 3) + raio + 1
        if M[int(z), int(x)] < .05:
            continue
        dx = dz = 0.0; v = 1.0; agua = 1.0; terra = 0.0
        for p in range(passos):
            i, j = int(z), int(x); a, b = z - i, x - j
            h00, h01, h10, h11 = H[i, j], H[i, j + 1], H[i + 1, j], H[i + 1, j + 1]
            gx = (h01 - h00) * (1 - a) + (h11 - h10) * a; gz = (h10 - h00) * (1 - b) + (h11 - h01) * b
            h = (h00 * (1 - b) + h01 * b) * (1 - a) + (h10 * (1 - b) + h11 * b) * a
            dx = dx * inercia - gx * (1 - inercia); dz = dz * inercia - gz * (1 - inercia); q = math.sqrt(dx * dx + dz * dz)
            if q < 1e-9:
                break
            dx /= q; dz /= q; x += dx; z += dz
            if x < raio + 1 or z < raio + 1 or x > L - raio - 3 or z > L - raio - 3:
                break
            i2, j2 = int(z), int(x); a2, b2 = z - i2, x - j2
            h2 = (H[i2, j2] * (1 - b2) + H[i2, j2 + 1] * b2) * (1 - a2) + (H[i2 + 1, j2] * (1 - b2) + H[i2 + 1, j2 + 1] * b2) * a2
            dh = h2 - h; cap = max(-dh, .01) * v * agua * capac
            if terra > cap or dh > 0:
                t = min(dh, terra) if dh > 0 else (terra - cap) * depoe
                terra -= t; t *= M[i, j]
                H[i, j] += t * (1 - a) * (1 - b); H[i, j + 1] += t * (1 - a) * b; H[i + 1, j] += t * a * (1 - b); H[i + 1, j + 1] += t * a * b
            else:
                t = min((cap - terra) * erode, -dh)
                for c in range(k):
                    H[i + bz[c], j + bx[c]] -= t * bw[c] * M[i, j]
                terra += t
            v = math.sqrt(max(0.0, v * v - dh * grav)); agua *= 1 - evapora
            if h2 < -4:
                break
    return H


def base():
    X, Z = grade()
    # costa com recortes
    wx = fbm(X, Z, 420, 11, 5, .55) * 74 + fbm(X, Z, 90, 13, 3) * 9; wz = fbm(X, Z, 420, 12, 5, .55) * 74 + fbm(X, Z, 90, 14, 3) * 9
    calma = np.zeros_like(X)
    for (cx, cz), r, _ in PRAIAS:
        calma = np.maximum(calma, 1 - suave(r * .6, r * 1.25, np.hypot(X - cx, Z - cz)))
    porto = 1 - suave(120, 260, np.hypot(X + 890, Z - 440)); cabo = 1 - suave(150, 260, np.hypot(X - 1250, Z - 420))
    solto = 1 - np.maximum(np.maximum(calma * .94, porto * .9), cabo * .8)
    costa = catmull(COSTA, 12, True)
    d = dentro_poligono(X + wx * solto, Z + wz * solto, costa)

    # altura larga: planície, morros, colinas. As coordenadas entram tortas para nenhum morro sair redondo
    qx, qz = X + fbm(X, Z, 620, 81, 4, .5) * 130, Z + fbm(X, Z, 620, 82, 4, .5) * 130
    m = np.full_like(X, 24.0)
    for lin, alt, larg in MORROS:
        q = np.array(lin, 'f8')
        r = np.hypot(qx - q[0, 0], qz - q[0, 1]) if len(q) == 1 else perto_da_linha(qx, qz, catmull(q, 20))[0]
        m += alt * (.55 * np.exp(-(r / larg) ** 2) + .45 / (1 + (r / (larg * .72)) ** 2.4))
    serra = suave(75, 200, m)                                  # onde é montanha
    colinas = fbm(X, Z, 410, 21, 4, .48) * 46 + np.abs(fbm(X, Z, 230, 25, 3, .45)) * 26 - 9
    crista = 1 - np.abs(fbm(X, Z, 560, 31, 7, .52, 0))
    pedra = (crista ** 3 - .62) * 210 * serra + fbm(X, Z, 210, 35, 6, .52) * 46 * serra
    h = m + colinas * (1 - .55 * serra) + pedra - 8 * serra

    # vale do rio
    rio = catmull(RIO, 8); dr, tr = perto_da_linha(X, Z, rio); t = tr / len(rio)
    # o fundo desce sempre: acompanha o terreno e nunca volta a subir, até virar mar
    terra = le_varios(nd.gaussian_filter(h, 5), rio); q = np.linspace(0, 1, len(rio)); fundo = np.minimum.accumulate(np.minimum(terra - 3.2, np.interp(q, [0, .72, .90, 1], [400, 60, 2.2, -1.6])))
    for v in range(3):
        fundo = np.minimum(fundo, nd.gaussian_filter1d(fundo, 7, mode='nearest')); fundo = np.minimum.accumulate(fundo)
    leito = np.interp(tr, np.arange(len(rio)), fundo)
    abre = 1 + .8 * fbm(X, Z, 260, 51, 3)
    vale = leito + 2.2 + (np.maximum(0, dr - 9) * .15 + np.maximum(0, dr - 55) * .24 + np.maximum(0, dr - 120) * .5) * abre
    h = -np.logaddexp(-h / 9, -vale / 9) * 9                   # fica com o menor dos dois, sem quina
    guarda = dict(vale=vale, fundo=fundo)

    # praia de um lado, falésia do outro
    duro = suave(-.25, .35, fbm(X, Z, 380, 43, 3))             # rocha que resiste (paredão) ou que desmancha (rampa)
    alto = np.interp(d, [0, 5, 14, 30, 70, 150, 270], [-1.0, 7, 21, 34, 48, 80, 400]) * (.55 + .75 * duro) + 9 * fbm(X, Z, 70, 41, 5, .55) * suave(4, 30, d)
    baixo = np.interp(d, [0, 40, 90, 190, 330, 500], [-.35, 2.3, 7.5, 26, 80, 400])
    tetoc = alto * (1 - calma) + baixo * calma
    h = -np.logaddexp(-h / 4, -tetoc / 4) * 4
    fora = np.interp(-d, [0, 14, 50, 160, 400], [-.6, -3.2, -7.5, -15, -24]); rasa = np.interp(-d, [0, 40, 110, 230, 400], [-.35, -1.6, -4.0, -11, -24])
    ilhotas = np.maximum(0, fbm(X, Z, 120, 71, 4, .5) - .36) * 150 * suave(8, 45, -d) * (1 - suave(120, 200, -d)) * (1 - np.maximum(calma, porto))
    h = np.where(d > 0, h, fora * (1 - calma) + rasa * calma + ilhotas)
    return h, dict(d=d, serra=serra, calma=calma, dr=dr, tr=tr, leito=leito, rio=rio, X=X, Z=Z, **guarda)


def aplaina(h, i):
    """Assenta os lugares: chão quase plano no meio, voltando ao relevo na borda, sem desenhar um círculo. Abre a pedreira em degraus."""
    X, Z = i['X'], i['Z']; largo = nd.gaussian_filter(h, 26)
    for n, (nome, ((cx, cz), alt, r0, r1)) in enumerate(LUGARES.items()):
        r = np.hypot(X - cx, Z - cz) * (1 + .34 * fbm(X, Z, 210, 60 + n, 3)); k = (1 - suave(r0 * .85, r0 + r1, r)) * (suave(18, 62, i['d']) if nome in ('conca', 'portino') else 1)
        if alt is None:
            alt = float(h[(np.hypot(X - cx, Z - cz) < 60)].max()) - 3; inclina = 0
        else:
            jeito = le(largo, cx, cz); inclina = np.clip((largo - jeito) * .10, -5, 5) * suave(r0 * .3, r0, np.hypot(X - cx, Z - cz))
        h = h * (1 - k) + (alt + inclina) * k
    (cx, cz), chao, r0 = CAVA; r = np.hypot((X - cx) * .8, Z - cz) * (1 + .22 * fbm(X, Z, 120, 77, 3)); deg = np.maximum(0, r - r0) / 11.0; fr = deg - np.floor(deg)
    teto = chao + 9.0 * (np.floor(deg) + suave(.0, .34, fr)); k = r < r0 + 11 * 8
    h = np.where(k, np.minimum(h, teto), h); piso = 1 - suave(r0 * .8, r0 + 26, r); h = np.where(h < chao, h + (chao - h) * piso, h)
    i['cava'] = np.where(k, 1 - suave(r0 + 60, r0 + 88, r), 0)
    return h


def gera():
    h, i = base()
    M = np.clip(suave(4, 26, h) * (.34 + .66 * i['serra']) * suave(8, 40, i['d']), 0, 1)
    h = h.copy(order='C'); _gotas(h, M, 420000, 5, 3, 52, .10, 5.0, .30, .26, .016, 4.0)
    h = nd.gaussian_filter(h, .8) * .6 + h * .4
    h = aplaina(h, i)
    return h, i


if __name__ == '__main__':
    import time
    from PIL import Image
    t = time.time(); h, i = gera(); print('relevo', round(time.time() - t, 1), 's  max', h.max().round(1), 'min', h.min().round(1))
    np.save(os.path.join(TRAB, 'base.npy'), h)
    s = sombreado(h); c = np.stack([np.interp(h, [-24, -4, -.4, 0, 2.5, 3.5, 40, 110, 200, 330], v) for v in ([30, 60, 120, 225, 225, 120, 150, 140, 150, 215], [80, 130, 190, 205, 205, 150, 160, 135, 135, 210], [130, 165, 190, 160, 160, 80, 85, 80, 110, 205])], -1)
    im = c * np.where(h > 0, .35 + .85 * s, 1)[..., None]
    Image.fromarray(np.clip(im, 0, 255).astype('u1')).save(os.path.join(TRAB, 'base.png'))
