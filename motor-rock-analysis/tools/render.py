import sys, os, numpy as np
sys.path.insert(0,os.path.dirname(__file__))
import r3d, matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from mpl_toolkits.mplot3d.art3d import Poly3DCollection
R=sys.argv[1]; OUT=sys.argv[2]
def tris(p):
    V,I,_,_=r3d.load(p); a=np.array(V); idx=np.array(I).reshape(-1,3)
    return a[:,:3],idx
def draw(ax,P,idx,elev=25,azim=-60,color=(.75,.45,.2)):
    T=P[idx]; n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
    L=np.array([.4,-.5,.75]);L/=np.linalg.norm(L); s=np.clip(np.abs(n@L),0,1)*.8+.2
    # z-up in game? use y-up/ z-up guess: treat Z as up
    col=np.array(color)[None]*s[:,None]
    pc=Poly3DCollection(T,facecolors=col,edgecolor="none"); ax.add_collection3d(pc)
    c=(P.max(0)+P.min(0))/2; r=(P.max(0)-P.min(0)).max()/2
    ax.set_xlim(c[0]-r,c[0]+r);ax.set_ylim(c[1]-r,c[1]+r);ax.set_zlim(c[2]-r,c[2]+r)
    ax.set_box_aspect((1,1,1)); ax.view_init(elev,azim); ax.set_axis_off()
def sheet(files,out,cols=4,title=""):
    rows=(len(files)+cols-1)//cols; fig=plt.figure(figsize=(4*cols,3.6*rows),dpi=70,facecolor="#14161c")
    for k,(f,lab) in enumerate(files):
        ax=fig.add_subplot(rows,cols,k+1,projection="3d"); ax.set_facecolor("#14161c")
        try: P,idx=tris(f); draw(ax,P,idx)
        except Exception as e: print("fail",f,e)
        ax.set_title(lab,color="w",fontsize=10)
    fig.suptitle(title,color="w"); fig.tight_layout(); fig.savefig(out,facecolor=fig.get_facecolor()); plt.close(fig)
D=R+"/Data"
cars=sorted(f for f in os.listdir(D+"/Car") if f.endswith(".r3d") and "Wheel" not in f and "Crush" not in f)
sheet([(f"{D}/Car/{f}",f[:-4]) for f in cars],OUT+"/renders/cars.png",4,"Carros (.r3d)")
wp=sorted(os.listdir(D+"/Weapon"))[:0]
for sub in ["Weapon","Bonus","Upgrade"]:
    fs=sorted(f for f in os.listdir(f"{D}/{sub}") if f.endswith(".r3d"))[:16]
    sheet([(f"{D}/{sub}/{f}",f[:-4]) for f in fs],f"{OUT}/renders/{sub.lower()}.png",4,sub)
for w in range(1,7):
    fs=sorted(f for f in os.listdir(f"{D}/World{w}") if f.endswith(".r3d"))[:8]
    sheet([(f"{D}/World{w}/{f}",f[:-4]) for f in fs],f"{OUT}/renders/world{w}_props.png",4,f"World{w}")
tk=sorted(os.listdir(D+"/World1/Track")); print(len(tk),tk[:20])
sheet([(f"{D}/World1/Track/{f}",f[:-4]) for f in tk if f.endswith(".r3d")][:12],OUT+"/renders/world1_track_pieces.png",4,"World1/Track")
for f in cars: 
    V,I,_,_=r3d.load(f"{D}/Car/{f}"); r3d.obj(V,I,f"{OUT}/obj/{f[:-4]}.obj")
print("done")
