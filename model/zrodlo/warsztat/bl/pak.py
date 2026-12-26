# pakowanie: 8 kosci na punkt (tak dokladnie jak w Blenderze), liczby 16-bit, gzip
import numpy as np,json,struct,sys,gzip,bpy
from mathutils.bvhtree import BVHTree
N=int(sys.argv[-1]); z=np.load(f'../lekki/lo_{N}.npz'); D=np.load('spaw.npz'); V,F,O=D['V'].astype(float),D['f'],D['O']; K=json.load(open('../nowa/ruchy.json'))['kosci']; P=z['v']
bv=BVHTree.FromPolygons(V.tolist(),F.tolist()); r=[bv.find_nearest(p) for p in P]; T=F[[x[2] for x in r]]; q=np.array([x[0] for x in r]); a,b,c=V[T[:,0]],V[T[:,1]],V[T[:,2]]; v0,v1,v2=b-a,c-a,q-a; d=lambda x,y:(x*y).sum(1); dn=np.maximum(d(v0,v0)*d(v1,v1)-d(v0,v1)**2,1e-18); y=(d(v1,v1)*d(v2,v0)-d(v0,v1)*d(v2,v1))/dn; w=(d(v0,v0)*d(v2,v1)-d(v0,v1)*d(v2,v0))/dn; B=np.clip(np.stack([1-y-w,y,w],1),0,1); B/=B.sum(1,keepdims=True)
W=sum(O[T[:,k]]*B[:,k:k+1] for k in range(3)); # pasek spodenek i brzuch trzymaja sie miednicy, uda ich nie ciagna
nn=[k[0] for k in K]; uda_=[i for i,x in enumerate(nn) if x.startswith(('thigh','shin'))]; tt=np.clip((P[:,1]-.915)/.06,0,1); tt=tt*tt*(3-2*tt); tt[np.abs(P[:,0])>.24]=0; W=W.copy(); prz=(W[:,uda_]*tt[:,None]).sum(1); W[:,uda_]*=(1-tt)[:,None]; W[:,nn.index('pelvis')]+=prz
# lagodniejsze przejscie wag pod pacha i na barku (zmienia tylko zginanie, nie ksztalt)
E_=np.unique(np.sort(np.concatenate([z['f'][:,[0,1]],z['f'][:,[1,2]],z['f'][:,[2,0]]]),1),axis=0); I_=np.r_[E_[:,0],E_[:,1]]; J_=np.r_[E_[:,1],E_[:,0]]; o_=np.argsort(I_,kind='stable'); J_=J_[o_]; s_=np.searchsorted(I_[o_],np.arange(len(P))); c_=np.bincount(I_,minlength=len(P))[:,None]
SH=np.array(json.load(open('stawy.json'))['stawy']['upper_arm_l']); Pa=P*[1,1,1]; Pa[:,0]=np.abs(Pa[:,0]); mk=np.clip(1.5-np.linalg.norm(Pa-(SH+[-.005,-.075,-.01]),axis=1)/.075,0,1)[:,None]*.7; tal_=np.exp(-((P[:,1]-.995)/.045)**2)*(np.abs(P[:,0])<.21)*(1-np.clip((np.abs(P[:,0])-.17)/.03,0,1)); mk=np.maximum(mk,.75*tal_[:,None]); uz=W.any(0); X=W[:,uz]
for _ in range(90): X=X*(1-mk)+mk*np.add.reduceat(X[J_],s_,axis=0)/c_
W=np.zeros_like(W); W[:,uz]=X; np.save(f'../lekki/W_{N}.npy',W.astype(np.float32)); top=np.argsort(-W,1)[:,:8]; jw=np.take_along_axis(W,top,1); print('utracona waga przy 8 kosciach maks',(1-jw.sum(1)/W.sum(1)).max().round(4)); jw/=jw.sum(1,keepdims=True)
f=z['f'].ravel(); uv=np.round(z['uv']*65535).clip(0,65535).astype(np.uint16); key=f.astype(np.int64)<<32|uv[:,0].astype(np.int64)<<16|uv[:,1]; u,i0,inv=np.unique(key,return_index=True,return_inverse=True); inv=inv.ravel()
# kolejnosc wierzcholkow wedlug uzycia: lepiej sie pakuje i szybciej rysuje
fi=np.full(len(u),len(inv)); np.minimum.at(fi,inv,np.arange(len(inv))); o=np.argsort(fi); rk=np.empty(len(o),int); rk[o]=np.arange(len(o)); idx=rk[inv].astype(np.uint32); i0=i0[o]; vi=f[i0]; n=len(vi)
np.savez(f'../lekki/uklad_{N}.npz',vi=vi,top=top[vi],jw=jw[vi],T=T,B=B); mn=P.min(0); s=(P.max(0)-mn).max(); b_=bytearray(); views=[]; acc=[]
def add(a,ty,ct,tgt=None,norm=False,mm=False,st=None):
    while len(b_)%4: b_.append(0)
    views.append({'buffer':0,'byteOffset':len(b_),'byteLength':a.nbytes,**({'target':tgt} if tgt else {}),**({'byteStride':st} if st else {})}); b_.extend(a.tobytes()); e={'bufferView':len(views)-1,'componentType':ct,'count':a.size if ty=='SCALAR' else len(a),'type':ty}
    if norm:e['normalized']=True
    if mm:e.update(min=a[:,:3].min(0).tolist(),max=a[:,:3].max(0).tolist())
    acc.append(e); return len(acc)-1
A=34962; p4=np.zeros((n,4),np.uint16); p4[:,:3]=np.round((P[vi]-mn)/s*65535); n4=np.zeros((n,4),np.int16); n4[:,:3]=np.round(z['n'][vi]*32767); uu=uv[i0].copy(); uu[:,1]=65535-uu[:,1]; ji=top[vi].astype(np.uint8); w16=np.round(jw[vi]*65535).astype(np.uint16); ji[w16==0]=0
at={'POSITION':add(p4,'VEC3',5123,A,True,True,8),'NORMAL':add(n4,'VEC3',5122,A,True,st=8),'TEXCOORD_0':add(uu,'VEC2',5123,A,True),'JOINTS_0':add(ji[:,:4].copy(),'VEC4',5121,A),'WEIGHTS_0':add(w16[:,:4].copy(),'VEC4',5123,A,True),'JOINTS_1':add(ji[:,4:].copy(),'VEC4',5121,A),'WEIGHTS_1':add(w16[:,4:].copy(),'VEC4',5123,A,True)}
ii=add(idx if n>65535 else idx.astype(np.uint16),'SCALAR',5125 if n>65535 else 5123,34963); Wp=[]; nodes=[]; ib=[]
for nm,p,x,y_,zz in K:
    c=np.array([x,y_,zz])+(Wp[p] if p>=0 else 0); Wp.append(c); nodes.append({'name':nm,'translation':[x,y_,zz]}); m=np.eye(4,dtype=np.float32)*s; m[3]=[*(mn-c),1]; ib.append(m)
    if p>=0: nodes[p].setdefault('children',[]).append(len(nodes)-1)
im=add(np.array(ib,np.float32).reshape(-1,16),'MAT4',5126); nodes.append({'name':'cialo','mesh':0,'skin':0})
js={'asset':{'version':'2.0'},'extensionsUsed':['KHR_mesh_quantization'],'extensionsRequired':['KHR_mesh_quantization'],'scene':0,'scenes':[{'nodes':[0,len(K)]}],'nodes':nodes,'meshes':[{'primitives':[{'attributes':at,'indices':ii}]}],'skins':[{'joints':list(range(len(K))),'inverseBindMatrices':im,'skeleton':0}],'buffers':[{'byteLength':len(b_)}],'bufferViews':views,'accessors':acc}
j=json.dumps(js).encode(); j+=b' '*(-len(j)%4); b_+=b'\0'*(-len(b_)%4); raw=struct.pack('<4sII',b'glTF',2,28+len(j)+len(b_))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(b_),b'BIN\0')+b_
gz=gzip.compress(raw,9); open(f'../nowa/lekki_{N}.glb.gz','wb').write(gz); print(N,'punkty',n,'surowo kB',len(raw)//1024,'po spakowaniu kB',len(gz)//1024)
