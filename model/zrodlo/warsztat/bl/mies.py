# pola miesni w wierzcholkach lekkiego modelu (etykiety z oryginalu), granice wygladzone
import numpy as np,json,gzip
from mathutils.kdtree import KDTree
N=100000; L=np.load(f'../lekki/lo_{N}.npz'); U=np.load(f'../lekki/uklad_{N}.npz'); X=L['v']; F=L['f']; vi=U['vi']; n=len(X); HV=np.load('hi_pos.npy'); HL=np.load('lab.npy'); nm=json.load(open('lab.json')); SP=np.load('spod.npy')
kd=KDTree(len(HV)); [kd.insert(v,i) for i,v in enumerate(HV)]; kd.balance(); Q=X.copy(); Q[:,0]=np.abs(Q[:,0]); q=np.array([kd.find(p)[1] for p in Q]); lb=HL[q]; print('spodenki',SP.shape,SP.dtype)
E=np.unique(np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1),axis=0); i=np.r_[E[:,0],E[:,1]]; j=np.r_[E[:,1],E[:,0]]; o=np.argsort(i,kind='stable'); j=j[o]; s=np.searchsorted(i[o],np.arange(n)); c=np.bincount(i,minlength=n)[:,None]
# rowna granica: srednia etykiet w kuli ok. 1,6 cm (waga Gaussa), a nie po krawedziach siatki
R_=.026; sg=.0115; ks=np.arange(0,len(HV),12); k2=KDTree(len(ks)); [k2.insert(HV[i],i) for i in ks]; k2.balance(); P=np.zeros((n,len(nm)))
for a,p in enumerate(Q):
    r=k2.find_range(p,R_)
    if not r: P[a,lb[a]]=1; continue
    P[a]=np.bincount(HL[[x[1] for x in r]],np.exp(-(np.array([x[2] for x in r])/sg)**2/2),len(nm))
P/=P.sum(1,keepdims=True)
for _ in range(4): P=.5*P+.5*np.add.reduceat(P[j],s,axis=0)/c
# poswiata: jak gleboko punkt lezy w miesniu (0 na brzegu, 1 w srodku)
kt=P.argmax(1); ZLACZ={'plecy':['srodek','czwd'],'barkpb':['barkp','barkb']}; nm=nm+list(ZLACZ); P=np.c_[P,np.zeros((n,len(ZLACZ)))]; gleb=np.zeros_like(P); HP=np.c_[HV]; li=np.array([x.startswith('_') for x in nm])
for m in range(len(nm)):
    w_=(kt==m) if nm[m] not in ZLACZ else np.isin(kt,[nm.index(z) for z in ZLACZ[nm[m]]]); w=np.nonzero(w_)[0]
    if li[m] or len(w)<20: continue
    ob=np.nonzero(~w_)[0]; ob=ob[(np.linalg.norm(Q[ob]-Q[w].mean(0),axis=1)<.40)]; k3=KDTree(len(ob)); [k3.insert(Q[z],z) for z in ob]; k3.balance(); d_=np.array([k3.find(Q[z])[2] for z in w]); dm=np.percentile(d_,96); gleb[w,m]=.35*np.clip(d_/min(dm,.030),0,1)+.65*np.clip(d_/dm,0,1); print(nm[m],'glebokosc mm',(np.percentile(d_,96)*1000).round(1),end='; ')
print()
for _ in range(70): gleb=.4*gleb+.6*np.add.reduceat(gleb[j],s,axis=0)/c
gleb/=np.maximum(gleb.max(0),1e-6)
# boczny bark wewnatrz wspolnej poswiaty: szerokie, lagodne przejscie zamiast krawedzi
ib,iu=nm.index('barkb'),nm.index('barkpb'); wsp=np.isin(kt,[nm.index('barkp'),ib]); f_=(kt==ib).astype(float); wj=wsp[j].astype(float); cw=np.maximum(np.add.reduceat(wj,s),1e-9)
for _ in range(150): f_=np.where(wsp,.4*f_+.6*np.add.reduceat(f_[j]*wj,s)/cw,f_)
for _ in range(9): f_=.5*f_+.5*np.add.reduceat(f_[j],s)/np.ravel(c)
nm=nm+['barkbs']; gleb=np.c_[gleb,gleb[:,iu]*np.clip(f_/max(f_.max(),1e-6),0,1)**.8]; P=gleb
S_=SP[q].astype(float)[:,None]
for _ in range(2): S_=.4*S_+.6*np.add.reduceat(S_[j],s,axis=0)/c
P=np.c_[P,S_]; nm=nm+['spodenki']
use=[k for k,x in enumerate(nm) if not x.startswith('_')]; o=np.round(P[vi][:,use]*255).astype(np.uint8).T; gz=gzip.compress(o.tobytes(),9); open('../nowa/lmies.gz','wb').write(gz); json.dump([nm[k] for k in use],open('../nowa/lmies.json','w')); print('kB',len(gz)//1024,[nm[k] for k in use])
