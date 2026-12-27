# korekty ksztaltu: dla kluczowych faz ruchu wygladzenie + odtworzenie rzezby (delta mush), zapisane jako przesuniecia w pozie spoczynkowej
import numpy as np,json,sys,time
t0=time.time(); PR=dict(it=70,klucze=7,miek=.4,ai=14,dg=10,ob=0); 
if '--' in sys.argv: PR.update(json.loads(sys.argv[-1]))
D=np.load('spaw.npz'); V=D['V']; e=D['e']; F=D['f']; ji=D['ji']; jw=D['jw']; vi=D['vi']; lb=D['lb']; n=len(V); R=json.load(open('../nowa/ruchy.json')); K=R['kosci']; NJ=len(K)
i2=np.concatenate([e[:,0],e[:,1]]); j2=np.concatenate([e[:,1],e[:,0]]); o=np.argsort(i2,kind='stable'); i2=i2[o]; j2=j2[o]; st=np.searchsorted(i2,np.arange(n)); cn=np.diff(np.append(st,len(i2)))[:,None]; first=j2[st]
def smooth(P,k):
    for _ in range(k): P=P+.6*(np.add.reduceat(P[j2],st,axis=0)/cn-P)
    return P
def norm(P):
    c=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); N=np.stack([sum(np.bincount(F[:,k],c[:,a],n) for k in range(3)) for a in range(3)],1); return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
def ramka(P):
    N=norm(P); T=P[first]-P; T-=N*(T*N).sum(1,keepdims=True); T/=np.maximum(np.linalg.norm(T,axis=1,keepdims=True),1e-9); return np.stack([T,np.cross(N,T),N],2)
rk=np.array([[k[2],k[3],k[4]] for k in K]); par=[k[1] for k in K]; RP=np.zeros((NJ,3))
for i in range(NJ): RP[i]=rk[i]+(RP[par[i]] if par[i]>=0 else 0)
def q2m(q): x,y,z,w=q/np.linalg.norm(q); return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
Vs=smooth(V,PR['it']); B0=ramka(Vs); dl=np.einsum('nji,nj->ni',B0,V-Vs)
maska=np.ones(n); maska[np.isin(lb,['_dlon','_stopa','_glowa'])]=0; maska=np.clip(smooth(maska[:,None],12)[:,0]*2-1,0,1); wyn={}; ax_=np.abs(V[:,0]); dogl=np.clip(1.25-np.sqrt(((ax_-.12)/.10)**2+((V[:,1]-1.42)/.07)**2+((V[:,2]+.03)/.12)**2),0,1); dogl=np.maximum(dogl,.8*np.exp(-((V[:,1]-1.0)/.035)**2)*(ax_<.2)); dogl[np.isin(lb,['_dlon','przedr'])]=0
def poza(cw,f):
    M=np.zeros((NJ,3,4)); 
    for i,k in enumerate(K):
        q=cw['ruch'][k[0]][f*4:f*4+4] if k[0] in cw['ruch'] else cw['stale'].get(k[0],[0,0,0,1]); r=q2m(np.array(q,float)); t=rk[i].copy()
        if par[i]<0: t+=np.array(cw['root'][f*3:f*3+3]); M[i,:,:3]=r; M[i,:,3]=t
        else: p=M[par[i]]; M[i,:,:3]=p[:,:3]@r; M[i,:,3]=p[:,:3]@t+p[:,3]
    A=M.copy(); A[:,:,3]-=np.einsum('nij,nj->ni',M[:,:,:3],RP); return (A[ji]*jw[:,:,None,None]).sum(1),np.einsum('nj,jab->nab',D['O'],A),A
# ARAP: w okolicy barku kazdy maly fragment ma zachowac ksztalt, brzegi trzymaja sie ciala
SH=np.array(json.load(open('stawy.json'))['stawy']['upper_arm_l'])
def cotw():
    W={}; acc=np.zeros(0); a=[];b=[];c=[]
    for k in range(3):
        p,q,r=F[:,k],F[:,(k+1)%3],F[:,(k+2)%3]; u=V[p]-V[r]; v=V[q]-V[r]; ct=(u*v).sum(1)/np.maximum(np.linalg.norm(np.cross(u,v),axis=1),1e-9); a+=[p,q]; b+=[q,p]; c+=[ct/2,ct/2]
    a=np.concatenate(a);b=np.concatenate(b);c=np.concatenate(c); key=a*n+b; o=np.argsort(key); uq,s=np.unique(key[o],return_index=True); return uq,np.add.reduceat(c[o],s)
uq,cw_=cotw(); LU=V*[-1,1,1]
from mathutils.kdtree import KDTree
kd=KDTree(n); [kd.insert(v,i) for i,v in enumerate(V)]; kd.balance()
def uklad(s): # uklad rownan dla jednego barku: s=1 lewy (x>0), s=-1 prawy
    dS=np.linalg.norm(V-SH*[s,1,1],axis=1); wol=(dS<PR.get('r',.15))&(V[:,0]*s>.02); ID=np.nonzero(wol)[0]; nr=-np.ones(n,int); nr[ID]=np.arange(len(ID)); m_=wol[i2]; Ei=i2[m_]; Ej=j2[m_]
    we=np.clip(cw_[np.searchsorted(uq,Ei*n+Ej)],.05,5); N_=len(ID); brz=np.clip((dS[ID]/PR.get('r',.15)-.75)/.25,0,1); mk=PR.get('miek',.02)+3*brz**2
    Lm=np.zeros((N_,N_)); a_=nr[Ei]; b_=nr[Ej]; np.add.at(Lm,(a_,a_),we); g_=b_>=0; np.add.at(Lm,(a_[g_],b_[g_]),-we[g_]); Lm[np.arange(N_),np.arange(N_)]+=mk; Li=np.linalg.inv(Lm); print('ARAP punktow',N_,round(time.time()-t0,1),'s',flush=True)
    return ID,Ei,Ej,we,mk,a_,b_,g_,Li,V[Ei]-V[Ej],np.searchsorted(a_,np.arange(N_))
UKL={1:uklad(1)}; lus=np.array([kd.find(LU[i])[1] for i in UKL[1][0]])
def niesym(cw): # czy ruch jest rozny po obu stronach (np. praca jedna reka, na zmiane albo skret tulowia); sprawdza kazda klatke
    q=lambda k,f:np.array(cw['ruch'][k][f*4:f*4+4] if k in cw['ruch'] else cw['stale'].get(k,[0,0,0,1]),float)
    return any(abs(cw['root'][f*3])>1e-4 or any(np.abs(q(k[0],f)-q(k[0][:-2]+'_l',f)*[1,-1,-1,1]).max()>2e-3 for k in K if k[0].endswith('_r') and k[0].startswith(('upper_arm','forearm','scapula','thigh'))) or any(np.abs(q(k[0],f)[1:3]).max()>2e-3 for k in K if k[0].startswith(('root','pelvis','spine'))) for f in range(cw['klatki']))
def arap(Q,obie=False):
    X=Q.copy()
    for s in ((1,-1) if obie else (1,)):
        if s not in UKL: UKL[s]=uklad(s)
        ID,Ei,Ej,we,mk,a_,b_,g_,Li,E0,sI=UKL[s]; cel=Q[ID]
        for _ in range(PR.get('ai',40)):
            S_=np.add.reduceat(we[:,None,None]*E0[:,:,None]*(X[Ei]-X[Ej])[:,None,:],sI,axis=0); U,_s,Vt=np.linalg.svd(S_); dt=np.sign(np.linalg.det(np.einsum('nij,njk->nik',U,Vt))); U[:,:,2]*=dt[:,None]; Rr=np.einsum('nji,nkj->nik',Vt,U)
            Rf=np.zeros((n,3,3)); Rf[:]=np.nan; Rf[ID]=Rr; Rj=np.where(b_[:,None,None]>=0,Rf[Ej],Rr[a_]); b=np.add.reduceat(we[:,None]*np.einsum('nij,nj->ni',(Rr[a_]+Rj)/2,E0),sI,axis=0)+mk[:,None]*cel
            z_=~g_; np.add.at(b,a_[z_],we[z_][:,None]*X[Ej[z_]]); X[ID]=Li@b
    if not obie: X[lus]=X[UKL[1][0]]*[-1,1,1]
    return X

# przeniesienie na lekka siatke zrobiona z oryginalu
N=100000; L0=np.load(f'../lekki/lo_{N}.npz'); U=np.load(f'../lekki/uklad_{N}.npz'); X0=L0['v']; Fl=L0['f']; T,B=U['T'],U['B']; WL=np.load(f'../lekki/W_{N}.npy').astype(float); nl=len(X0); I=lambda A:sum(A[T[:,q]]*B[:,q:q+1] for q in range(3))
El=np.unique(np.sort(np.concatenate([Fl[:,[0,1]],Fl[:,[1,2]],Fl[:,[2,0]]]),1),axis=0); il=np.r_[El[:,0],El[:,1]]; jl=np.r_[El[:,1],El[:,0]]; ol=np.argsort(il,kind='stable'); jl=jl[ol]; sl=np.searchsorted(il[ol],np.arange(nl)); cl=np.bincount(il,minlength=nl)[:,None]; lap=lambda A:np.add.reduceat(A[jl],sl,axis=0)/cl
def norml(P):
    c=np.cross(P[Fl[:,1]]-P[Fl[:,0]],P[Fl[:,2]]-P[Fl[:,0]]); M=np.stack([sum(np.bincount(Fl[:,k],c[:,a],nl) for k in range(3)) for a in range(3)],1); return M/np.maximum(np.linalg.norm(M,axis=1,keepdims=True),1e-12)
def gnij(A,W,P,kier=False):
    M=(W@A.reshape(len(A),12)).reshape(-1,3,4); r=np.einsum('nij,nj->ni',M[:,:,:3],P); return r if kier else r+M[:,:,3]
vi_,top_,jw8=U['vi'],U['top'],U['jw']; W8=np.zeros((nl,NJ)); tl=np.zeros((nl,8),int); wl=np.zeros((nl,8)); tl[vi_]=top_; wl[vi_]=jw8
for q in range(8): np.add.at(W8,(np.arange(nl),tl[:,q]),wl[:,q])
ia=[k[0] for k in K].index('upper_arm_l'); ip=[k[0] for k in K].index('upper_arm_r'); d0=np.array(json.load(open('stawy.json'))['stawy']['forearm_l'])-SH if 'forearm_l' in json.load(open('stawy.json'))['stawy'] else np.array([.45,-.89,0]); d0/=np.linalg.norm(d0)
ax=np.abs(X0[:,0]); reg_=np.clip(1.7-np.sqrt(((ax-.155)/.105)**2+((X0[:,1]-1.395)/.10)**2+((X0[:,2]-.01)/.13)**2),0,1)[:,None]; ss_=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); pas_=1-(ss_(X0[:,1],.925,.965)*(1-ss_(X0[:,1],1.04,1.10))*(ax<.24))[:,None]; N0=norml(X0); out=bytearray(); meta={}; import gzip
import os; sys.path.insert(0,os.getcwd()); from pakuj import siatka,pakuj; SI=siatka(); KX,KN=2e-4,.03; TYLKO=PR.get('tylko') # {"tylko":["bich"]} = licz tylko te cwiczenia, reszta zostaje
for cid,cw in R['cwiczenia'].items():
    if TYLKO and cid not in TYLKO: continue
    fr=np.linspace(0,cw['klatki']-1,cw.get('klucze',PR['klucze'])).round().astype(int); C=[];NN=[]; NS=niesym(cw); NS and print(cid,'niesymetryczny: oba barki osobno')
    for f in fr:
        _,AF,MJ=poza(cw,f); PF=np.einsum('nij,nj->ni',AF[:,:,:3],V)+AF[:,:,3]; Ps=smooth(PF,PR['it']); Q=Ps+np.einsum('nij,nj->ni',ramka(Ps),dl); Q=PF+(Q-PF)*maska[:,None]; Q=arap(Q,NS)
        up=np.clip(((MJ[ia,:,:3]@d0)[1]+.1)/.7,0,1); uV=up
        if NS: uR=np.clip(((MJ[ip,:,:3]@(d0*[-1,1,1]))[1]+.1)/.7,0,1); st_=lambda x:np.clip(x/.06+.5,0,1); uV=uR+(up-uR)*st_(V[:,0]); up=(uR+(up-uR)*st_(X0[:,0]))[:,None]
        w_=(dogl*np.where(V[:,1]>1.2,uV,1.))[:,None]
        for _ in range(PR['dg']): Q=Q+.5*w_*(np.add.reduceat(Q[j2],st,axis=0)/cn-Q)
        d=I(Q-PF); cel=gnij(MJ,WL,X0)*0+(I(PF)+d)+gnij(MJ,WL,X0-I(V),True); run=gnij(MJ,W8,X0)
        for _ in range(PR.get('gb',320)): cel=cel+.6*reg_*up*(lap(cel)-cel)
        c=(cel-run)*pas_
        for _ in range(3): c=.5*c+.5*lap(c)
        Yk=run+c; kolce=((np.linalg.norm(lap(Yk)-Yk,axis=1)-np.linalg.norm(lap(X0)-X0,axis=1)>.0011)&(X0[:,1]>1.2)&(X0[:,1]<1.52)&(ax>.04)&(ax<.28)).astype(float)[:,None]
        for _ in range(4): kolce=np.maximum(kolce,lap(kolce)*1.2).clip(0,1)
        for _ in range(40): Yk=Yk+.6*kolce*up*(lap(Yk)-Yk)
        c=Yk-run; r=np.linalg.norm(c,axis=1); c*=np.clip((r-.0005)/.0012,0,1)[:,None]; nq=norml(run+c); nr_=gnij(MJ,W8,N0,True); nr_/=np.linalg.norm(nr_,axis=1,keepdims=True); dn=(nq-nr_)*np.clip((lap(r[:,None])-.0002)/.0008,0,1); C.append(c); NN.append(dn)
        if f in(0,cw['klatki']-1):
            Y=run+c; tn=np.cross(Y[Fl[:,1]]-Y[Fl[:,0]],Y[Fl[:,2]]-Y[Fl[:,0]]); tn/=np.maximum(np.linalg.norm(tn,axis=1,keepdims=True),1e-12); sn=nq.copy()
            for _ in range(6): sn=lap(sn)
            h_=np.linalg.norm(lap(Y)-Y,axis=1)-np.linalg.norm(lap(X0)-X0,axis=1); os_=np.nonzero((h_>.0012)&(Y[:,1]>1.015)&(np.abs(Y[:,0])<.19)&(X0[:,1]<1.5))[0]
            for z_ in(1,-1):
                w_o=os_[X0[os_,0]*z_>0]; print('ostre',cid,f,z_,len(w_o),[(X0[w].round(3).tolist(),Y[w].round(2).tolist()) for w in w_o[np.argsort(-h_[w_o])][:9]])
            odwr=(tn*sn[Fl].mean(1)).sum(1)<-.1; zl=X0[Fl[odwr]].mean(1); zl[:,0]=np.abs(zl[:,0]); g_x=zl[zl[:,1]>1.2]; print(cid,f,'odwrocone trojkaty',int(odwr.sum()),'u gory',len(g_x),'srodek',g_x.mean(0).round(3) if len(g_x) else '','zakres',g_x.min(0).round(3) if len(g_x) else '',g_x.max(0).round(3) if len(g_x) else '')
    C=np.array(C)[:,vi_]; NN=np.array(NN)[:,vi_]; print('stopa min y',[round(float((gnij(poza(cw,q)[2],W8,X0))[X0[:,1]<.05,1].min()),4) for q in(0,cw['klatki']-1)]); print(cid,'korekta mm 99%',(np.percentile(np.linalg.norm(C,axis=2),99)*1000).round(1),'maks',(np.linalg.norm(C,axis=2).max()*1000).round(1),'ruszane',round(float((np.abs(C).max((0,2))>0).mean()),2))
    a=np.clip(np.round(C/KX),-32767,32767); b=np.clip(np.round(NN/KN),-32767,32767); meta[cid]={'u':(fr/(cw['klatki']-1)).tolist(),'n':len(vi_)}; gz=pakuj(a,b,SI); open(f'../nowa/zg_{cid}.gz','wb').write(gz); print(cid,'kB',len(gz)//1024)
stare=json.load(open('../nowa/lkor.json')) if TYLKO else {}
json.dump({**{k:v for k,v in stare.items() if k in R['cwiczenia']},'kx':KX,'kn':KN,**meta},open('../nowa/lkor.json','w')); print('czas',round(time.time()-t0,1))
