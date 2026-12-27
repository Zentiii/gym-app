# Cien namalowany na postaci przez Magnific (pachy, wewnetrzna strona ramion) widac po uniesieniu rak jako brud.
# Liczy, ile rozjasnic kazdy punkt: rozmyty po powierzchni kolor skory wyrownany do typowego; drobna rzezba zostaje. Tylko rozjasnia, spodenek nie rusza.
# Dopisuje pole "cien" do lmies.gz/json (uruchamiac po mies.py). Zysk = 1 + 4*pole.
import bpy,numpy as np,json,gzip
N=100000; L=np.load(f'../lekki/lo_{N}.npz'); U=np.load(f'../lekki/uklad_{N}.npz'); X=L['v']; F=L['f']; uv=L['uv'].reshape(-1,3,2); vi=U['vi']; n=len(X)
im=bpy.data.images.load('../nowa/surowa_kolor.jpg'); im.colorspace_settings.name='Non-Color'; w,h=im.size; p=np.empty(w*h*4,np.float32); im.pixels.foreach_get(p); p=p.reshape(h,w,4)[:,:,:3]; p=np.where(p<=.04045,p/12.92,((p+.055)/1.055)**2.4)@[.2126,.7152,.0722]
s=lambda q:p[np.clip((q[...,1]*h).astype(int),0,h-1),np.clip((q[...,0]*w).astype(int),0,w-1)]
# srednia z trojkata przy kazdym wierzcholku (troche do srodka, zeby nie zlapac tla przy szwie)
sr=uv.mean(1,keepdims=True); c=np.stack([s(uv*a+sr*(1-a)) for a in(.85,.5,.2)]).mean(0); lum=np.bincount(F.ravel(),c.ravel(),n)/np.maximum(np.bincount(F.ravel(),minlength=n),1)
names=json.load(open('../nowa/lmies.json')); M=np.frombuffer(gzip.open('../nowa/lmies.gz').read(),np.uint8).reshape(-1,len(vi)); 
if 'cien' in names: M=np.delete(M,names.index('cien'),0); names.remove('cien')
sp=np.zeros(n); sp[vi]=M[names.index('spodenki')]/255; sk=(sp<.02).astype(float)
E=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); E=np.unique(np.concatenate([E,E[:,::-1]]),axis=0); st=np.searchsorted(E[:,0],np.arange(n)); cn=np.bincount(E[:,0],minlength=n); lap=lambda a:np.add.reduceat(a[E[:,1]],st)/cn
def roz(a,k):
    for _ in range(k): a=.4*a+.6*lap(a)
    return a
ax=np.abs(X[:,0]); y=X[:,1]; g=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
# rece, pachy i boki tulowia oraz nogi ze stopami i spodenki; przod tulowia i glowa zostaja takie, jak byly
rece=roz(np.maximum(g(ax,.235,.26),g(ax,.115,.165)*g(y,1.0,1.08)*(1-g(y,1.42,1.47)))*(y>.7)*sk,6); nogi=roz((y<.9)*(ax<.235)*sk,3); spod=(sp>.5).astype(float); z=np.ones(n)
def wyrownaj(maska,gdzie,pc,nazwa):
    global z
    low=roz(lum*maska,18)/np.maximum(roz(maska,18),1e-3); w=(gdzie>.9)&(maska>0); cel=np.float64(pc) if pc<1 else np.percentile(low[w],pc); print(nazwa,'typowa jasnosc',cel.round(3),'rozklad',np.percentile(low[w],[1,5,10,25,50,75,95]).round(3))
    z+=(roz(np.clip(cel/np.maximum(low,1e-3),1,5),5)-1)*gdzie
wyrownaj(sk,rece*(1-nogi),80,'rece'); wyrownaj(sk,nogi,.38,'nogi'); wyrownaj(spod,roz(spod,2)*(1-nogi),75,'spodenki')
# mala plamka po wewnetrznej stronie kostki: za drobna dla rozmycia wyzej, wiec drugie, wezsze przejscie (tylko okolica kostki, tylko to, co wyraznie ciemniejsze od otoczenia)
kost=roz((y>.045)*(y<.17)*(X[:,2]<.02)*(ax<.130)*sk,4); jas=lum*z; waski=roz(jas*sk,4)/np.maximum(roz(sk,4),1e-3); szer=roz(jas*sk,60)/np.maximum(roz(sk,60),1e-3); st_=waski/szer
plama=np.clip((.97-st_)/.10,0,1)*(kost>.3)
for _ in range(4): plama=np.maximum(plama,lap(plama)) # troche szerzej niz sama plamka
plama=roz(plama,4)*kost; print('kostka: najciemniejsze miejsce',st_[kost>.9].min().round(2),'otoczenia, ile punktow',int((plama>.5).sum())); z=np.maximum(z,1+4*.72*plama) # od .25 do .75 odtwarzacz zastepuje kolor rowna skora
o=np.round(np.clip((z-1)/4,0,1)*255).astype(np.uint8)[vi]; G=gzip.compress(np.vstack([M,o[None]]).tobytes(),9); open('../nowa/lmies.gz','wb').write(G); json.dump(names+['cien'],open('../nowa/lmies.json','w')); print('kB',len(G)//1024)
