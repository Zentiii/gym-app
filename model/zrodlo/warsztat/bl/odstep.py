# odstep drazka (os wzdluz x) i hantli od ciala w calym ruchu; dlonie i przedramiona pominiete
# ./run.sh odstep.py — ujemna liczba = gryf wchodzi w cialo
import numpy as np
src=open('kor3.py').read(); i=src.index('# ARAP'); exec(src[:i])
nm=[k[0] for k in K]; dom=ji[np.arange(n),jw.argmax(1)]; pom=[j for j,b in enumerate(nm) if b.startswith(('hand','forearm','radius','index','middle','ring','little','thumb','forearm_ease','hand_'))]
ok=~np.isin(dom,pom); Vv=V[ok]
for id,cw in R['cwiczenia'].items():
    pr=[p for p in cw['sprzet'] if p.get('z')=='drazek' and 'a' in p and abs(p['a'][1])<1e-6 and abs(p['b'][1])<1e-6 and abs(p['a'][2])<1e-6 and p['r']<.03 and p['m']=='stal']
    if not pr or not cw.get('drazek'): continue
    x0=min(min(p['a'][0],p['b'][0]) for p in pr); x1=max(max(p['a'][0],p['b'][0]) for p in pr); o=[]
    for u in range(0,cw['klatki'],2):
        P=poza(cw,u)[0][ok]; W=np.einsum('nab,nb->na',P[:,:,:3],Vv)+P[:,:,3]; b=np.array(cw['drazek'][u*3:u*3+3]); s=(W[:,0]>x0)&(W[:,0]<x1); d=np.hypot(W[:,1]-b[1],W[:,2]-b[2]); d[~s]=9; k=d.argmin(); pas=s&(np.abs(W[:,0])<.30)&(np.abs(W[:,1]-b[1])<.012)&(W[:,2]>b[2]-.35); fr=b[2]-pr[0]['r']-W[pas,2].max() if pas.any() else 9; o.append((fr if fr<d[k]-pr[0]['r'] and id in ('martwy','szrugis','wioslog','wiosloi','narciarz','biceps') else d[k]-pr[0]['r'],u,nm[dom[ok][k]]))
    m=min(o); print(id.ljust(9),'najbliżej %.0f mm'%(m[0]*1000),'kl.',m[1],m[2],'|',' '.join('%.0f'%(x[0]*1000) for x in o))
