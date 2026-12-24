#!/usr/bin/env python3
"""Ícones da interface: converte os desenhos SVG (Material Design Icons, Apache 2.0, e game-icons.net, CC BY 3.0) em texto compacto para Icon.java.
Uso: icones.py <pasta com iconify-json-*> <Icon.java>   Cada ícone vira comandos M/L/Q/C/Z com coordenadas inteiras numa caixa de 960 unidades."""
import sys, re, json, glob
from fontTools.svgLib.path import parse_path
from fontTools.pens.recordingPen import RecordingPen
A, OUT = sys.argv[1:3]
MD, GI = 'mdi', 'game-icons'
L = [('PLAY', MD, 'play'), ('PAUSE', MD, 'pause'), ('LEFT', MD, 'chevron-left'), ('RIGHT', MD, 'chevron-right'), ('BACK', MD, 'arrow-left-thick'), ('GEAR', MD, 'cog'), ('WRENCH', MD, 'wrench'), ('FLAG', MD, 'flag-checkered'),
     ('TROPHY', MD, 'trophy'), ('GROUP', MD, 'account-group'), ('HELMET', MD, 'racing-helmet'), ('LOCK', MD, 'lock'), ('CHECK', MD, 'check-bold'), ('CASH', MD, 'cash-multiple'), ('NOTE', MD, 'music-note'), ('VOLUME', MD, 'volume-high'),
     ('VOICE', MD, 'bullhorn'), ('PAD', MD, 'gamepad-variant'), ('PEDAL', MD, 'gauge'), ('SCREEN', MD, 'format-size'), ('SERVER', MD, 'server-network'), ('TRASH', MD, 'delete-forever'), ('SKULL', MD, 'skull'), ('WIFI', MD, 'wifi'), ('WEB', MD, 'web'),
     ('ENTER', MD, 'login-variant'), ('SHARE', MD, 'share-variant'), ('RESET', MD, 'restore'), ('PLUS', MD, 'plus-thick'), ('STAR', MD, 'star'), ('PLANET', MD, 'earth'), ('NEXT', MD, 'skip-next'), ('EXIT', MD, 'exit-run'), ('MOVE', MD, 'cursor-move'),
     ('SPEED', MD, 'speedometer'), ('ACCEL', MD, 'chevron-triple-up'), ('STEER', MD, 'steering'), ('SHIELD', MD, 'shield'), ('TERRAIN', MD, 'image-filter-hdr'), ('ENGINE', MD, 'engine'), ('COIL', GI, 'spring'), ('TIRE', MD, 'tire'), ('BRAKE', MD, 'car-brake-abs'), ('AERO', MD, 'weather-windy'),
     ('CAR', MD, 'car-sports'), ('NAME', MD, 'card-account-details'), ('QUALITY', MD, 'monitor-shimmer'), ('ROTATE', MD, 'rotate-3d-variant'), ('INFO', MD, 'information'), ('HEAT', MD, 'thermometer-alert'), ('WARN', MD, 'alert'), ('MEDAL', MD, 'medal'), ('AMMO', MD, 'ammunition'), ('HOME', MD, 'home'), ('BOLT', MD, 'lightning-bolt'), ('LOOP', MD, 'reload'),
     ('GUN', GI, 'minigun'), ('MISSILE', GI, 'rocket'), ('MORTAR', GI, 'mortar'), ('EMP', GI, 'lightning-dome'), ('MINE', GI, 'land-mine'), ('OIL', GI, 'oil-drum'), ('NAPALM', GI, 'flame'), ('FLAK', GI, 'cluster-bomb'), ('NITRO', GI, 'fire-dash'), ('JETS', GI, 'rocket-thruster'),
     ('CAMERA', MD, 'video'), ('UP2', MD, 'chevron-double-up'), ('DOWN2', MD, 'chevron-double-down'), ('BUZZ', MD, 'vibrate'), ('EYE', MD, 'eye'), ('TIME', MD, 'timer-outline'), ('DUEL', MD, 'sword-cross')]
J = {k: json.load(open(glob.glob('%s/iconify-json-%s-*/package/icons.json' % (A, k))[0])) for k in (MD, GI)}
def conv(k, n):
    j = J[k]; body = j['icons'][n]['body']; box = j['icons'][n].get('width', j.get('width', 16)); f = 960. / box; o = []; q = lambda p: ' '.join('%d %d' % (round(x * f), round(y * f)) for x, y in p)
    assert 'transform' not in body, n
    for d in re.findall(r'\sd="([^"]+)"', body):
        pen = RecordingPen(); parse_path(d, pen)
        for c, a in pen.value:
            if c == 'moveTo': o.append('M' + q(a))
            elif c == 'lineTo': o.append('L' + q(a))
            elif c == 'qCurveTo': assert len(a) == 2; o.append('Q' + q(a))
            elif c == 'curveTo': assert len(a) == 3; o.append('C' + q(a))
            else: o.append('Z')
    return ''.join(o)
T = open(OUT, encoding='utf-8').read(); a = T.index('    // <dados>'); b = T.index('    // </dados>')
rows = ['    static final int ' + ', '.join('%s = %d' % (n, i) for i, (n, _, _) in enumerate(L)) + ';', '    private static final String[] D = {'] + ['        "%s",' % conv(k, n) for _, k, n in L] + ['    };']
open(OUT, 'w', encoding='utf-8').write(T[:a] + '    // <dados> (gerado por arte/icones.py)\n' + '\n'.join(rows) + '\n' + T[b:]); print(len(L), 'ícones', sum(map(len, rows)) // 1024, 'KB')
