# Pakowanie poprawek zginania: kazda wartosc jako roznica od sasiadow na siatce (ci o mniejszym numerze), wczesniej roznica miedzy fazami.
# To samo liczy przegladarka w korekty() w model3d.js, wiec zaokraglenia musza zostac calkowite.
import numpy as np,gzip,json,struct
def siatka(f='../../../postac.bin'):
    g=gzip.open(f).read(); jl=struct.unpack('<I',g[12:16])[0]; J=json.loads(g[20:20+jl]); B=g[28+jl:]
    def acc(i):
        a=J['accessors'][i]; v=J['bufferViews'][a['bufferView']]; dt=np.dtype({5121:np.uint8,5123:np.uint16,5125:np.uint32,5126:np.float32,5122:np.int16,5120:np.int8}[a['componentType']]); c={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        o=v.get('byteOffset',0)+a.get('byteOffset',0); s=v.get('byteStride',0) or dt.itemsize*c; return np.ndarray((a['count'],c),dt,B,o,(s,dt.itemsize)).copy()
    p=J['meshes'][0]['primitives'][0]; I=acc(p['indices']).reshape(-1,3).astype(int); P=acc(p['attributes']['POSITION']).astype(int); n=len(P)
    E=np.concatenate([I[:,[0,1]],I[:,[1,2]],I[:,[2,0]]]); E=np.concatenate([E,E[:,::-1]]); E=np.unique(E[E[:,1]<E[:,0]],axis=0)
    _,inv=np.unique(P,axis=0,return_inverse=True); inv=inv.ravel(); fi=np.full(inv.max()+1,n); np.minimum.at(fi,inv,np.arange(n)); return dict(n=n,E=E,cnt=np.bincount(E[:,0],minlength=n),dup=fi[inv])
def pakuj(a,b,s):
    # a,b: (fazy,n,3) calkowite; zwraca gzip
    n=s['n']; assert a.shape[1]==n; A=np.concatenate([np.concatenate([x[:1],np.diff(x,axis=0)]) for x in (a.astype(int),b.astype(int))]).transpose(1,0,2).reshape(n,-1)
    S=np.zeros_like(A); np.add.at(S,s['E'][:,0],A[s['E'][:,1]]); c=s['cnt'][:,None]; m=(2*S+c)//np.maximum(2*c,1); z=s['cnt']==0; m[z]=np.vstack([np.zeros((1,A.shape[1]),int),A[:-1]])[z]; d=s['dup']<np.arange(n); m[d]=A[s['dup'][d]]
    r=(A-m).T.reshape(-1).astype('<i2'); assert np.abs(A-m).max()<32000; return gzip.compress(np.frombuffer(r.tobytes(),np.uint8).reshape(-1,2).T.tobytes(),9)
