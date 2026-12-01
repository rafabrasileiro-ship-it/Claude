import numpy as np
from PIL import Image
rng=np.random.default_rng(7)
N=512
def filt(sx,sy,seed):
    r=np.random.default_rng(seed); w=r.standard_normal((N,N))
    fx=np.fft.fftfreq(N)[None,:]; fy=np.fft.fftfreq(N)[:,None]
    k=np.exp(-((fx*sx)**2+(fy*sy)**2)/2)   # gaussiano: sx,sy = largura (px) do grão
    a=np.real(np.fft.ifft2(np.fft.fft2(w)*k)); a-=a.mean(); a/=a.std(); return a
def save(a,name,std=0.2):
    a=np.clip(0.5+a*std,0,1); Image.fromarray((a*255).astype(np.uint8)).save('app/src/main/assets/textures/'+name,optimize=True)
# cimento queimado: nuvens grandes + grão fino
c=filt(40,40,1)*0.8+filt(12,12,2)*0.45+filt(2.5,2.5,3)*0.25; c/=c.std(); save(c,'cimento_queimado_tile.png',0.18)
# pedra/areia: grão mineral fino + pontos
s=filt(1.6,1.6,4)*0.8+filt(0.8,0.8,5)*0.6; s=np.sign(s)*np.abs(s)**1.15; s/=s.std(); save(s,'arenatto_stone_tile.png',0.2)
# grafiato: riscos horizontais (alongados em x) + leve nuvem
g=filt(90,1.4,6)*0.9+filt(3,3,7)*0.25; g/=g.std(); save(g,'grafiato_normal_tile.png',0.2)
# rústica: relevo médio irregular
t=filt(4.5,4.5,8)*0.8+filt(1.5,1.5,9)*0.45; t/=t.std(); save(t,'textura_rustica_tile.png',0.2)
