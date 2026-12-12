import struct, sys, os
def load(path):
    d=open(path,"rb").read()
    flags=d[4:6]; n=struct.unpack_from("<I",d,6)[0]
    V=[struct.unpack_from("<8f",d,10+32*i) for i in range(n)]
    o=10+32*n; t=struct.unpack_from("<I",d,o)[0]; o+=4
    I=struct.unpack_from(f"<{t*3}I",d,o); tail=d[o+t*12:]
    return V,I,tail,flags
def obj(V,I,out):
    with open(out,"w") as f:
        for v in V: f.write("v %f %f %f\n"%v[:3])
        for v in V: f.write("vn %f %f %f\n"%v[3:6])
        for v in V: f.write("vt %f %f\n"%(v[6],1-v[7]))
        for i in range(0,len(I),3):
            a,b,c=[x+1 for x in I[i:i+3]]; f.write(f"f {a}/{a}/{a} {b}/{b}/{b} {c}/{c}/{c}\n")
if __name__=="__main__":
    root=sys.argv[1]; bad=0; tot=0; tails={}
    for dp,_,fs in os.walk(root):
        for fn in fs:
            if fn.lower().endswith(".r3d"):
                p=os.path.join(dp,fn); tot+=1
                try:
                    V,I,tail,fl=load(p)
                    if max(I)>=len(V) or len(tail)>200: bad+=1; print("BAD",p,len(V),max(I),len(tail))
                    tails[len(tail)]=tails.get(len(tail),0)+1
                except Exception as e: bad+=1; print("ERR",p,e)
    print("files",tot,"bad",bad); print("tail sizes",sorted(tails.items())[:15])
