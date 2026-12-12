import sys, os, re, json, numpy as np, xml.etree.ElementTree as ET
sys.path.insert(0,os.path.dirname(__file__)); import r3d
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
from matplotlib.collections import PolyCollection
R=sys.argv[1]; OUT=sys.argv[2]; Dt=R+"/Data"
db=ET.parse(R+"/db.xml").getroot()
def meshof(rec):
    parts=rec.replace("\\","/").split("/")[3:]   # world/db/root/<ct>/...
    e=db
    for p in parts:
        e=e.find(p)
        if e is None: return None
    for m in e.iter("mesh"):
        if "ivbMeshLib" in (m.text or ""): return m.get("item")
cache={}
def geom(item):
    if item not in cache:
        try:
            V,I,_,_=r3d.load(f"{Dt}/{item.replace(chr(92),'/')}"); cache[item]=(np.array(V)[:,:3],np.array(I).reshape(-1,3))
        except Exception as e: cache[item]=None
    return cache[item]
def quat(q):
    x,y,z,w=q; n=(x*x+y*y+z*z+w*w)**.5; x,y,z,w=x/n,y/n,z/n,w/n
    return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def vec(s): return [float(v) for v in s.split()]
def items(sec):
    out=[]
    for it in sec.iter("items"):
        for x in it:
            if x.find("record") is not None: out.append(x)
    return out
stats={}
def render(world,n,ax):
    p=f"{Dt}/Map/World{world}/map{n}.r3dMap"
    m=ET.parse(p).getroot().find("map"); polys=[];zs=[];cols=[]
    for kind,color in(("ctTrack",(.78,.5,.25)),("ctDecoration",(.25,.45,.28))):
        for x in items(m.find(kind)):
            rec=x.find("record").text; item=meshof(rec)
            if not item: continue
            g=geom(item)
            if g is None: continue
            P,I=g; pos=vec(x.findtext("pos")); sc=np.array(vec(x.findtext("scale"))); R_=quat(vec(x.findtext("rot")))
            W=(P*sc)@R_.T+pos; T=W[I]
            polys+= [t[:,:2] for t in T]; zs+=list(T[:,:,2].mean(1)); cols+=[color]*len(T)
    o=np.argsort(zs); 
    shade=np.array(cols)[o]*(0.55+0.45*np.clip((np.array(zs)[o]-min(zs))/(max(zs)-min(zs)+1e-9),0,1))[:,None]
    ax.add_collection(PolyCollection([polys[i] for i in o],facecolors=shade,edgecolors="none"))
    wp=[vec(x.findtext("pos")) for x in items(m.find("ctWaypoint"))]
    bon={}
    for x in items(m.find("ctBonus")):
        t=x.find("record").text.split("\\")[-1]; q=vec(x.findtext("pos")); bon.setdefault(t,[]).append(q)
    pal={"money":"#ffd23c","ammo":"#46c8ff","armor":"#78ff78"}
    for t,l in bon.items():
        l=np.array(l); ax.scatter(l[:,0],l[:,1],s=10,c=pal.get(t,"#ff5ab4"),zorder=5)
    if wp: w=np.array(wp); ax.plot(w[:,0],w[:,1],lw=.6,c="w",alpha=.5)
    ax.autoscale_view(); ax.set_aspect("equal"); ax.set_axis_off(); ax.set_facecolor("#14161c")
    L=0
    if len(wp)>1: w=np.array(wp)[:,:2]; L=float(np.linalg.norm(np.diff(w,axis=0),axis=1).sum())
    stats[f"W{world}m{n}"]={"track_pieces":len(items(m.find("ctTrack"))),"decor":len(items(m.find("ctDecoration"))),"waypoints":len(wp),"approx_len":round(L),"bonus":{k:len(v) for k,v in bon.items()},"weapons":len(items(m.find("ctWeapon"))),"cars_spawn":len(items(m.find("ctCar")))}
for w in range(1,7):
    maps=sorted(int(re.findall(r"map(\d+)",f)[0]) for f in os.listdir(f"{Dt}/Map/World{w}") if f.lower().endswith(".r3dmap"))
    maps=maps[:12]; cols=4; rows=(len(maps)+cols-1)//cols
    fig=plt.figure(figsize=(4.2*cols,4*rows),dpi=70,facecolor="#14161c")
    for k,n in enumerate(maps):
        ax=fig.add_subplot(rows,cols,k+1)
        try: render(w,n,ax)
        except Exception as e: print("fail",w,n,repr(e)[:80])
        ax.set_title(f"World{w} map{n}",color="w",fontsize=9)
    fig.tight_layout(); fig.savefig(f"{OUT}/renders/maps_world{w}.png",facecolor=fig.get_facecolor()); plt.close(fig); print("world",w,len(maps))
json.dump(stats,open(OUT+"/map_stats.json","w"),indent=1)
