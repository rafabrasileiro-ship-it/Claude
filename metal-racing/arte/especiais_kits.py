"""Peças de aerodinâmica desenhadas à mão para os veículos sem para-choque comum."""
from molde import *

def quilha(M, c, k):
    """Triciclo: lâmina em V atrás da roda da frente, presa ao quadro."""
    z, x = .34, 1.02; P = [(x + .30, 0), (x - .10, .50), (x - .30, .52), (x - .16, .16), (x - .16, -.16), (x - .30, -.52), (x - .10, -.50)]
    M.prism(P, 'xy', z - .010, z + .010, 'black', .004); M.sweep([(x - .10, -.50, z + .008), (x + .30, 0, z + .008), (x - .10, .50, z + .008)], [(-.008, 0), (.008, 0), (.008, .010), (-.008, .010)], 'red', up=(0, 0, 1), ang=30)
    for s in (1, -1): M.prism([(x - .30, z), (x - .08, z), (x - .14, z + .06), (x - .28, z + .10)], 'xz', s * .505, s * .520, 'black', 0); M.cyl((x - .10, s * .12, z), (x - .22, s * .16, z + .30), .011, 'steel', seg=8)
    return True
frente = {24: quilha}
sem_aletas = {24}
