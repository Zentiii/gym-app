# korekty ksztaltu: dla kluczowych faz ruchu wygladzenie + odtworzenie rzezby (delta mush), zapisane jako przesuniecia w pozie spoczynkowej
import numpy as np,json,sys,time
t0=time.time(); PR=dict(it=45,klucze=7); 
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
maska=np.ones(n); maska[np.isin(lb,['_dlon','_stopa','_glowa'])]=0; maska=np.clip(smooth(maska[:,None],12)[:,0]*2-1,0,1); wyn={}
def poza(cw,f):
    M=np.zeros((NJ,3,4)); 
    for i,k in enumerate(K):
        q=cw['ruch'][k[0]][f*4:f*4+4] if k[0] in cw['ruch'] else cw['stale'].get(k[0],[0,0,0,1]); r=q2m(np.array(q,float)); t=rk[i].copy()
        if par[i]<0: t+=np.array(cw['root'][f*3:f*3+3]); M[i,:,:3]=r; M[i,:,3]=t
        else: p=M[par[i]]; M[i,:,:3]=p[:,:3]@r; M[i,:,3]=p[:,:3]@t+p[:,3]
    A=M.copy(); A[:,:,3]-=np.einsum('nij,nj->ni',M[:,:,:3],RP); return (A[ji]*jw[:,:,None,None]).sum(1),np.einsum('nj,jab->nab',D['O'],A)
# ARAP: w okolicy barku kazdy maly fragment ma zachowac ksztalt, brzegi trzymaja sie ciala
SH=np.array(json.load(open('stawy.json'))['stawy']['upper_arm_l']); half=V[:,0]>=-1e-6; dS=np.linalg.norm((V-SH)*[1,1,1],axis=1)
wol=half&(dS<PR.get('r',.15))&(V[:,0]>.02); ID=np.nonzero(wol)[0]; nr=-np.ones(n,int); nr[ID]=np.arange(len(ID)); m_=wol[i2]; Ei=i2[m_]; Ej=j2[m_]
def cotw():
    W={}; acc=np.zeros(0); a=[];b=[];c=[]
    for k in range(3):
        p,q,r=F[:,k],F[:,(k+1)%3],F[:,(k+2)%3]; u=V[p]-V[r]; v=V[q]-V[r]; ct=(u*v).sum(1)/np.maximum(np.linalg.norm(np.cross(u,v),axis=1),1e-9); a+=[p,q]; b+=[q,p]; c+=[ct/2,ct/2]
    a=np.concatenate(a);b=np.concatenate(b);c=np.concatenate(c); key=a*n+b; o=np.argsort(key); uq,s=np.unique(key[o],return_index=True); return uq,np.add.reduceat(c[o],s)
uq,cw_=cotw(); we=np.clip(cw_[np.searchsorted(uq,Ei*n+Ej)],.05,5); N_=len(ID); brz=np.clip((dS[ID]/PR.get('r',.15)-.75)/.25,0,1); mk=PR.get('miek',.02)+3*brz**2
Lm=np.zeros((N_,N_)); a_=nr[Ei]; b_=nr[Ej]; np.add.at(Lm,(a_,a_),we); g_=b_>=0; np.add.at(Lm,(a_[g_],b_[g_]),-we[g_]); Lm[np.arange(N_),np.arange(N_)]+=mk; Li=np.linalg.inv(Lm); print('ARAP punktow',N_,round(time.time()-t0,1),'s',flush=True)
E0=V[Ei]-V[Ej]; sI=np.searchsorted(a_,np.arange(N_)); LU=V*[-1,1,1]
from mathutils.kdtree import KDTree
kd=KDTree(n); [kd.insert(v,i) for i,v in enumerate(V)]; kd.balance(); lus=np.array([kd.find(LU[i])[1] for i in ID])
def arap(Q):
    X=Q.copy(); cel=Q[ID]
    for _ in range(PR.get('ai',40)):
        S_=np.add.reduceat(we[:,None,None]*E0[:,:,None]*(X[Ei]-X[Ej])[:,None,:],sI,axis=0); U,_s,Vt=np.linalg.svd(S_); dt=np.sign(np.linalg.det(np.einsum('nij,njk->nik',U,Vt))); U[:,:,2]*=dt[:,None]; Rr=np.einsum('nji,nkj->nik',Vt,U)
        Rf=np.zeros((n,3,3)); Rf[:]=np.nan; Rf[ID]=Rr; Rj=np.where(b_[:,None,None]>=0,Rf[Ej],Rr[a_]); b=np.add.reduceat(we[:,None]*np.einsum('nij,nj->ni',(Rr[a_]+Rj)/2,E0),sI,axis=0)+mk[:,None]*cel
        z_=~g_; np.add.at(b,a_[z_],we[z_][:,None]*X[Ej[z_]]); X[ID]=Li@b
    X[lus]=X[ID]*[-1,1,1]; return X
for cid,cw in R['cwiczenia'].items():
    fr=np.linspace(0,cw['klatki']-1,PR['klucze']).round().astype(int); C=[]; NQ=[]
    for f in fr:
        A,AF=poza(cw,f); P=np.einsum('nij,nj->ni',A[:,:,:3],V)+A[:,:,3]; PF=np.einsum('nij,nj->ni',AF[:,:,:3],V)+AF[:,:,3]; Ps=smooth(PF,PR['it']); Q=Ps+np.einsum('nij,nj->ni',ramka(Ps),dl); Q=PF+(Q-PF)*maska[:,None]
        if PR.get('arap',1): Q=arap(Q)
        d=Q-P
        c=d; NQ.append(norm(P+c)); C.append(c)
    C=np.array(C); print(cid,'korekta mm: 99%',(np.percentile(np.linalg.norm(C,axis=2),99)*1000).round(1),'maks',(np.linalg.norm(C,axis=2).max()*1000).round(1)); wyn[cid]=(fr/(cw['klatki']-1),C[:,vi],np.array(NQ)[:,vi])
out=bytearray(); meta={}
for cid,(u,C,NN) in wyn.items():
    while len(out)%4: out.append(0)
    q=np.clip(np.round(C/.2*32767),-32767,32767).astype(np.int16); m={'u':u.tolist(),'od':len(out),'n':C.shape[1]}; out.extend(q.tobytes()); m['no']=len(out); out.extend(np.round(NN*127).astype(np.int8).tobytes()); meta[cid]=m
open('../nowa/korekty.bin','wb').write(out); json.dump(meta,open('../nowa/korekty.json','w')); print('czas',round(time.time()-t0,1),'rozmiar',len(out)//1024,'kB')
