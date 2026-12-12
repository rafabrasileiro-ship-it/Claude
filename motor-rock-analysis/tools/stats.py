import sys, xml.etree.ElementTree as ET, re
D=sys.argv[1]
def load(f):
    t=open(f"{D}/{f}","rb").read().decode("utf-8-sig"); return ET.fromstring(t.split("?>",1)[1] if t.startswith("<?xml") else t)
w=load("workshop.xml").find("workshop")
print("== WEAPONS (damage, charges, cost per charge, delay)")
for it in w:
    if it.findtext("type") in ("5","6","7","8","9"):
        i=it.find("item")
        g=lambda k:(i.findtext(k) or "").strip()
        print(f"{it.tag:15} t{it.findtext('type')} dmg={g('damage'):>6} maxCh={g('maxCharge'):>4} cnt={g('cntCharge'):>3} chCost={g('chargeCost'):>6} step={g('chargeStep'):>4} delay={g('shotDelay'):>5} repair={g('repairValue')}/{g('repairPeriod')} refl={g('reflectValue')}")
print("== sample projList for rifleWeapon")
r=w.find("rifleWeapon/item/projList"); print(ET.tostring(r,encoding="unicode")[:700])
print("== UPGRADE EFFECTS per car (maxSpeed / maxTorque / life) engine1..3, armor1..3")
for up in ("engine1","engine2","engine3","armor1","armor2","armor3","wheel1","wheel3"):
    for f in w.find(up+"/item/carFuncMap"):
        car=f.findtext("car").split("\\")[-1]
        if car in("marauder","monstertruck","podushka"):
            print(up,car,{k:f.findtext(k) for k in("maxTorque","life","maxSpeed","tireSpring") if f.findtext(k) is not None})
g=load("garage.xml")
print("== CAR fields for marauder");
c=g.find("cars/car0"); print([e.tag for e in c])
for e in c:
    if e.tag in("hp","mass","life","maxLife","maxSpeed","armor","cost","engine","engineMode","wheelsCount","weapons","slots"): print(e.tag,(e.text or "").strip()[:80])
print({e.tag:(e.text or '').strip() for e in g if e.tag!="cars"})
