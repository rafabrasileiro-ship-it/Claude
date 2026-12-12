import sys, xml.etree.ElementTree as ET, re, json
D=sys.argv[1]
def load(f):
    t=open(f"{D}/{f}","rb").read().decode("utf-8-sig")
    return ET.fromstring(t.split("?>",1)[1] if t.startswith("<?xml") else t)
def txt(path):
    b=open(path,"rb").read()
    s=b.decode("utf-16") if b[:2] in (b"\xff\xfe",b"\xfe\xff") else b.decode("latin-1")
    d={}
    for l in s.splitlines():
        m=re.match(r'\s*(\w+)\s+"(.*)"\s*$',l)
        if m: d[m.group(1)]=m.group(2)
    return d
L=txt(f"{D}/Data/english.txt"); P=txt(f"{D}/Data/portuguese.txt")
print("strings:",len(L))
g=load("garage.xml")
print("== CARS")
for c in g.find("cars"):
    nm=c.findtext("name"); print(c.tag, c.find("record").text.split("\\")[-1], "| name:",L.get(nm,nm),"| cost:",c.findtext("cost"),"|",L.get(c.findtext("desc"),"")[:110])
print("garage other tags:",[e.tag for e in g if e.tag!="cars"])
w=load("workshop.xml")
print("== WORKSHOP")
ws=w.find("workshop")
for it in ws:
    i=it.find("item"); 
    print(it.tag,"type",it.findtext("type"),"|",L.get(i.findtext("name"),i.findtext("name")),"| cost",i.findtext("cost"),"|",L.get(i.findtext("info"),"")[:100], "| cars:",len(i.find("carFuncMap")) if i.find("carFuncMap") is not None else 0, "| tags:",sorted({e.tag for e in i})[:14])
t=load("tournamet.xml")
print("== TOURNAMENT")
for p in t.find("planets"):
    tm=p.find("trackMap")
    print(p.tag,L.get(p.findtext("name"),p.findtext("name")),p.findtext("worldType"),[ (tr.get("pass"),len(tr)) for tr in tm],"laps",{x.text for x in tm.iter("numLaps")})
print("other tournament tags:",[(e.tag) for e in t if e.tag!="planets"])
a=load("achievment.xml")
print("== UNLOCKS")
for it in a.find("items"): print(it.tag,it.findtext("price"),[r.text.split("\\")[-1] for r in it.find("records")])
