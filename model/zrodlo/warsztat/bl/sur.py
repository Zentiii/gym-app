# oryginal z Magnific 1:1 (kazdy punkt, wlasna tekstura) + szkielet; ksztalt spoczynkowy bez zmian
import numpy as np,json,struct,time,re
from mathutils.bvhtree import BVHTree
t0=time.time(); raw=open('../postac/model.glb','rb').read(); jl=struct.unpack('<I',raw[12:16])[0]; J=json.loads(raw[20:20+jl]); B=raw[28+jl:]
print('material',json.dumps(J['materials'])[:400]); pr=J['meshes'][0]['primitives'][0]; print({k:J['accessors'][v]['count'] for k,v in pr['attributes'].items()},'wezly',[{k:v for k,v in n.items() if k!='name'} for n in J['nodes']][:4])
def acc(i):
    a=J['accessors'][i]; v=J['bufferViews'][a['bufferView']]; dt={5126:np.float32,5125:np.uint32,5123:np.uint16}[a['componentType']]; c={'VEC3':3,'VEC2':2,'SCALAR':1}[a['type']]; return np.frombuffer(B,dt,a['count']*c,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,c)
at=pr['attributes']; G=acc(at['POSITION']).astype(float); uv=acc(at['TEXCOORD_0']); idx=acc(pr['indices']).ravel().astype(np.uint32); hv=np.load('hi_v.npy')
M=lambda g:np.stack([-g[:,2],g[:,1],g[:,0]],1)
P=M(G); k=1.75/(P[:,1].max()-P[:,1].min()); P*=k; P[:,1]-=P[:,1].min(); P[:,0]+=(hv[:,0].min()+hv[:,0].max()-P[:,0].min()-P[:,0].max())/2; P[:,2]+=(hv[:,2].min()+hv[:,2].max()-P[:,2].min()-P[:,2].max())/2
print('zgodnosc z poprzednim ukladem',np.abs(P.min(0)-hv.min(0)).max().round(4),np.abs(P.max(0)-hv.max(0)).max().round(4))
if 'NORMAL' in at: N=M(acc(at['NORMAL']).astype(float))
else:
    F=idx.reshape(-1,3); c=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); N=np.stack([sum(np.bincount(F[:,q],c[:,a],len(P)) for q in range(3)) for a in range(3)],1)
N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
im=J['images'][0]; v=J['bufferViews'][im['bufferView']]; open('../nowa/surowa_kolor.jpg','wb').write(B[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']])
# wagi i ruch z najblizszego trojkata lekkiej siatki
src=open('kor.py').read(); src=src[:src.index("for cid,(u,C,NN) in")] if "for cid,(u,C,NN) in" in src else src
src=src.replace("d=Q-P\n","d=Q-P; QF.setdefault(cid,[]).append((Q-PF,MJ))\n").replace("np.einsum('nj,jab->nab',D['O'],A)","np.einsum('nj,jab->nab',D['O'],A),A").replace("A,AF=poza(cw,f)","A,AF,MJ=poza(cw,f)").replace("C=np.array(C); print","C=np.array(C); print")
src=re.sub(r"out=bytearray\(\).*","",src,flags=re.S); import sys; sys.argv=['x','--','{"it":70,"klucze":7,"miek":0.4,"ai":14}']
g={'QF':{}}; exec(src,g); V,FF,O=g['V'],g['F'],g['D']['O']
bv=BVHTree.FromPolygons(V.tolist(),FF.tolist()); fi=np.empty(len(P),int); q=np.empty((len(P),3))
for i,p in enumerate(P): l,_,a,_ = bv.find_nearest(p); fi[i]=a; q[i]=l
print('najdalszy punkt od lekkiej siatki mm',(np.linalg.norm(P-q,axis=1).max()*1000).round(1),'srednio',(np.linalg.norm(P-q,axis=1).mean()*1000).round(2),round(time.time()-t0,1),'s',flush=True)
T=FF[fi]; a,b,c=V[T[:,0]],V[T[:,1]],V[T[:,2]]; v0,v1,v2=b-a,c-a,q-a; d00=(v0*v0).sum(1);d01=(v0*v1).sum(1);d11=(v1*v1).sum(1);d20=(v2*v0).sum(1);d21=(v2*v1).sum(1);dn=np.maximum(d00*d11-d01*d01,1e-18); y=(d11*d20-d01*d21)/dn; z=(d00*d21-d01*d20)/dn; w=np.clip(np.stack([1-y-z,y,z],1),0,1); w/=w.sum(1,keepdims=True)
I=lambda X:X[T[:,0]]*w[:,:1]+X[T[:,1]]*w[:,1:2]+X[T[:,2]]*w[:,2:]
W=I(O); np.save('waga_s.npy',W.astype(np.float32)); top=np.argpartition(-W,4,1)[:,:4]; jw=np.take_along_axis(W,top,1); jw/=jw.sum(1,keepdims=True)
np.savez('siatka_s.npz',pos=P.astype(np.float32),nor=N.astype(np.float32),uv=uv,ji=top.astype(np.uint8),jw=jw.astype(np.float32),idx=idx)
meta={'n':len(P)}; out=open('../nowa/surowa.bin','wb'); od=0; Ph=np.c_[P,np.ones(len(P))]
for cid,l in g['QF'].items():
    meta[cid]={'od':od,'u':g['wyn'][cid][0].tolist()}
    for dl,A in l:
        A2=A.reshape(len(A),12); full=np.einsum('nij,nj->ni',(W@A2).reshape(-1,3,4),Ph); four=np.einsum('nij,nj->ni',(A2[top]*jw[:,:,None]).sum(1).reshape(-1,3,4),Ph); r=np.clip(np.round((full+I(dl)-four)/.2*32767),-32767,32767).astype(np.int16); out.write(np.c_[r,np.zeros(len(r),np.int16)].tobytes()); od+=len(r)*8
json.dump(meta,open('../nowa/surowa.json','w')); print('punkty',len(P),'trojkaty',len(idx)//3,'czas',round(time.time()-t0,1))
