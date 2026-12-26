import bpy,sys,json,numpy as np,math
from mathutils import Vector
sys.path.insert(0,'.'); from stawy import *
AR=dict(arm=(-.01,.10),delt=(-.06,.09),kl=.5,naj=.35,cl=.9,sc=.85,ck=.6,it=30)
if '--' in sys.argv: AR.update(json.loads(sys.argv[-1]))
bpy.ops.wm.open_mainfile(filepath='lo_uv.blend'); lo=bpy.data.objects['lo']; bpy.data.objects.remove(bpy.data.objects['hi'])
bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active=lo
m=lo.modifiers.new('m','MIRROR'); m.merge_threshold=1e-5; m.use_clip=True; bpy.ops.object.modifier_apply(modifier='m')
bl=lambda p:Vector((p[0],-p[2],p[1]))
ad=bpy.data.armatures.new('A'); ar=bpy.data.objects.new('A',ad); bpy.context.collection.objects.link(ar); bpy.context.view_layer.objects.active=ar; bpy.ops.object.mode_set(mode='EDIT')
SEG={'pelvis':((0,.90,-.02),(0,1.0,-.03)),'spine_01':(C['spine_01'],C['spine_02']),'spine_02':(C['spine_02'],C['spine_03']),'spine_03':(C['spine_03'],C['spine_04']),'spine_04':(C['spine_04'],C['spine_05']),'spine_05':(C['spine_05'],(0,1.43,-.05)),
'neck_01':(C['neck_01'],C['neck_02']),'neck_02':(C['neck_02'],C['head']),'head':(C['head'],(0,1.70,.01))}
for k,s in((1,'_l'),(-1,'_r')):
    f=lambda p:(p[0]*k,p[1],p[2])
    A={'clavicle':((.03,1.41,.03),(.15,1.415,-.0)),'scapula':((.15,1.40,-.07),(.09,1.27,-.105)),'upper_arm':(L['upper_arm'],L['forearm']),'forearm':(L['forearm'],L['hand']),'hand':(L['hand'],(.383,.835,.045)),'thigh':(L['thigh'],L['shin']),'shin':(L['shin'],L['foot']),'foot':(L['foot'],L['toes']),'toes':(L['toes'],(.16,.018,.14))}
    for q in('index','middle','ring','little','thumb'): A.update({q+'_01':(L[q+'_01'],L[q+'_02']),q+'_02':(L[q+'_02'],L[q+'_03']),q+'_03':(L[q+'_03'],T[q])})
    for n,(a,b) in A.items(): SEG[n+s]=(f(a),f(b))
for n,(a,b) in SEG.items(): e=ad.edit_bones.new(n); e.head=bl(a); e.tail=bl(b)
bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); ar.select_set(True); bpy.context.view_layer.objects.active=ar
print(bpy.ops.object.parent_set(type='ARMATURE_AUTO'))
me=lo.data; n=len(me.vertices); G=[g.name for g in lo.vertex_groups]; W=np.zeros((n,len(G)))
for v in me.vertices:
    for g in v.groups: W[v.index,g.group]=g.weight
print('bez wag',(W.sum(1)<1e-4).sum(),'z',n); 
b=np.empty(n*3,np.float32); me.vertices.foreach_get('co',b); b=b.reshape(-1,3); V=np.stack([b[:,0],b[:,2],-b[:,1]],1).astype(float)
e=np.empty(len(me.edges)*2,np.int32); me.edges.foreach_get('vertices',e); e=e.reshape(-1,2)
cn=np.bincount(e.ravel(),minlength=n)[:,None]
_i=np.concatenate([e[:,0],e[:,1]]); _j=np.concatenate([e[:,1],e[:,0]]); _o=np.argsort(_i,kind='stable'); _j=_j[_o]; _s=np.searchsorted(_i[_o],np.arange(n))
def sm(A,k,a=.6,mask=None):
    for _ in range(k):
        s=np.add.reduceat(A[_j],_s,axis=0); q=a if mask is None else a*mask; A=A*(1-q)+q*s/cn
    return A
W/=np.maximum(W.sum(1,keepdims=True),1e-9)
# bark, biodro i tulow: szersze przejscia
d=lambda p:np.minimum(np.linalg.norm(V-np.array(p),axis=1),np.linalg.norm(V*[-1,1,1]-np.array(p),axis=1))
big=np.clip(1.6-d(L['upper_arm'])/.11,0,1)+np.clip(1.5-d(L['thigh'])/.13,0,1)+((V[:,1]>1.0)&(abs(V[:,0])<.16))*.7
W=sm(W,4); W=sm(W,28,.6,np.clip(big,0,1)[:,None]); W/=W.sum(1,keepdims=True)
# --- bark: wlasny podzial wedlug miesni
from mathutils.kdtree import KDTree
import os
HV=np.load('hi_pos.npy'); HL=np.load('lab.npy'); nm=json.load(open('lab.json'))
kd=KDTree(len(HV)); [kd.insert(v,i) for i,v in enumerate(HV)]; kd.balance()
Q=V*np.sign(np.where(V[:,0]==0,1,V[:,0]))[:,None]**[1,0,0]; Q[:,0]=np.abs(V[:,0]); lb=np.array([nm[HL[kd.find(p)[1]]] for p in Q])
ss=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); isin=lambda *k:np.isin(lb,k)
SH=np.array(L['upper_arm']); EL=np.array(L['forearm']); hd=(EL-SH)/np.linalg.norm(EL-SH); th=(Q-SH)@hd; x,y,z=Q.T
arm=np.zeros(n); m=isin('biceps','triceps','ramien','_pacha'); arm[m]=ss(th,*AR['arm'])[m]; m=isin('przedr','_dlon'); arm[m]=1
m=isin('barkp','barkb','barkt'); arm[m]=ss(th,*AR['delt'])[m]
m=isin('klatka','klatkag'); arm[m]=(AR['kl']*ss(x,.12,.19))[m]; m=isin('najsz','rot'); arm[m]=(AR['naj']*ss(y,1.17,1.31)*ss(x,.12,.18))[m]
fr=ss(z,-.07,.0)                                  # przod -> obojczyk, tyl -> lopatka
clav=fr*ss(x,.03,.16)*ss(y,1.24,1.40)*(1-ss(y,1.46,1.50)); scap=(1-fr)*ss(x,.03,.10)*ss(y,1.17,1.29)*(1-ss(y,1.45,1.49))
m=isin('barkp','barkb','barkt'); clav[m]=np.maximum(clav,fr*.95)[m]; scap[m]=np.maximum(scap,(1-fr)*.95)[m]
m=isin('klatka','klatkag'); clav[m]=(AR['ck']*ss(x,.05,.20)*ss(y,1.26,1.42))[m]
m=isin('kaptur'); clav[m]=(.6*ss(x,.02,.12))[m]; scap[m]=(.4*ss(x,.02,.12))[m]
m=isin('_szyja','_glowa'); clav[m]*=.2; scap[m]*=.2
tr=isin('kaptur','barkp','barkb','barkt'); clav=np.where(tr,clav,clav*AR['cl']); scap=np.where(tr,scap,scap*AR['sc']); gora=y>1.0; reka=isin('_pacha','biceps','triceps','ramien','przedr','_dlon','barkp','barkb','barkt')
G_=lambda s:G.index(s); BASE=[i for i,g in enumerate(G) if g.startswith(('spine','neck','head','pelvis'))]
S3=sm(np.stack([arm,clav,scap],1),AR['it'],.6); arm,clav,scap=S3.T; clav=np.where(gora,clav,0); scap=np.where(gora,scap,0)
for s,k in(('_l',1),('_r',-1)):
    side=V[:,0]*k>1e-5; mid=np.abs(V[:,0])<=1e-5; w=side&(gora|reka); lowarm=[i for i,g in enumerate(G) if g.endswith(s) and g.startswith(('forearm','hand','index','middle','ring','little','thumb'))]
    A_=arm.copy(); A_[isin('_spod','posl','odw','biodro','czwor','przyw','dwug')]=0
    lo_=W[:,lowarm].sum(1)*np.clip(A_*1.5-.4,0,1); W[np.ix_(w,lowarm)]*=(np.clip(A_*1.5-.4,0,1))[w,None]
    b=W[:,BASE]/np.maximum(W[:,BASE].sum(1,keepdims=True),1e-6); miss=W[:,BASE].sum(1)<1e-3; sp5=BASE.index(G_('spine_05')); b[miss]=0; b[miss,sp5]=1
    up_=np.maximum(A_-lo_,0); rest=np.clip(1-lo_-up_,0,1); cs=np.clip(clav+scap,0,1)
    W[w,G_('upper_arm'+s)]=up_[w]; W[w,G_('clavicle'+s)]=(rest*clav)[w]; W[w,G_('scapula'+s)]=(rest*scap)[w]
    W[np.ix_(w,BASE)]=(b*(rest*(1-cs))[:,None])[w]; o=[i for i,g in enumerate(G) if g.endswith('_r' if s=='_l' else '_l') and not g.startswith(('thigh','shin','foot','toes'))]; W[np.ix_(w,o)]=0
W/=W.sum(1,keepdims=True)
O=np.zeros((n,len(JN))); gi={g:i for i,g in enumerate(G)}
def lan(s,k):          # udzial s rozlozony na lancuch k+1 stawow (0..k): kolejne sasiednie dwa
    r=np.zeros((n,k+1)); x=np.clip(s,0,1)*k; i=np.minimum(x.astype(int),k-1); t=x-i; r[np.arange(n),i]=1-t; r[np.arange(n),i+1]=t; return r
for g in G: 
    if g in JN: O[:,JN.index(g)]=W[:,gi[g]]
J=JN.index
for s in('_l','_r'):
    # palce i reszta dloni zostaja; lokiec, kolano, bark, biodro: lancuch stawow posrednich
    for kid,par,k in(('forearm','upper_arm',2),('shin','thigh',2)):
        a,bb=O[:,J(kid+s)].copy(),O[:,J(par+s)].copy(); T0=a+bb; r=lan(a/np.maximum(T0,1e-9),k)*T0[:,None]; O[:,J(par+s)]=r[:,0]; O[:,J(kid+'_ease1'+s)]=r[:,1]; O[:,J(kid+s)]=r[:,2]
    for kid,par in(('upper_arm','scapula'),('thigh','pelvis')):
        a=O[:,J(kid+s)].copy(); low=O[:,[J(x+s) for x in(('forearm','forearm_ease1') if kid=='upper_arm' else('shin','shin_ease1'))]].sum(1); up=np.clip(1-a-low,0,1) ; sh=np.where(low>.02,1,a/np.maximum(a+up,1e-9)); r=lan(sh,3); act=a>1e-4
        ids=[J(kid+'_ease1'+s),J(kid+'_ease2'+s),J(kid+s)]; other=[i for i in range(len(JN)) if i not in ids and JN[i] not in((('forearm'+s),('forearm_ease1'+s)) if kid=='upper_arm' else(('shin'+s),('shin_ease1'+s)))]
        scale=np.where(act,r[:,0],1); tot=(a+up)
        so=O[:,other].sum(1); O[:,other]*=np.where(act,(r[:,0]*tot)/np.maximum(so,1e-9),1)[:,None]
        for q,i in enumerate(ids): O[:,i]=np.where(act,r[:,q+1]*tot,O[:,i])
    p0=np.array(L['forearm'])*([1,1,1] if s=='_l' else [-1,1,1]); p1=np.array(L['hand'])*([1,1,1] if s=='_l' else [-1,1,1]); t=((V-p0)@(p1-p0))/((p1-p0)@(p1-p0)); a=O[:,J('forearm'+s)].copy(); r=lan((t-.1)/.85,3)
    for q,i in enumerate(('forearm','radius_ease1','radius_ease2','radius')): O[:,J(i+s)]=r[:,q]*a
Wpelne=O/O.sum(1,keepdims=True); O[O<.004]=0; top=np.argsort(-O,1)[:,:4]; w4=np.take_along_axis(O,top,1); print('utracone wagi poza czworka',(1-w4.sum(1)/O.sum(1)).max().round(3)); w4/=w4.sum(1,keepdims=True)
me.calc_loop_triangles(); f=np.empty(len(me.loop_triangles)*3,np.int32); me.loop_triangles.foreach_get('loops',f); lv=np.empty(len(me.loops),np.int32); me.loops.foreach_get('vertex_index',lv); uv=np.empty(len(me.loops)*2,np.float32); me.uv_layers.active.data.foreach_get('uv',uv); uv=uv.reshape(-1,2)
nn=np.empty(n*3,np.float32); me.vertices.foreach_get('normal',nn); nn=nn.reshape(-1,3); N=np.stack([nn[:,0],nn[:,2],-nn[:,1]],1)
key=np.concatenate([lv[:,None],np.round(uv*1e5).astype(np.int64)],1); u,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); vi=lv[ix]
np.savez('siatka.npz',pos=V[vi].astype(np.float32),nor=N[vi].astype(np.float32),uv=uv[ix],ji=top[vi].astype(np.uint8),jw=w4[vi].astype(np.float32),idx=inv.ravel()[f].astype(np.uint32)); print('wierzcholki',len(vi),'trojkaty',len(f)//3)
np.savez('spaw.npz',O=Wpelne,V=V,ji=top,jw=w4,e=e,vi=vi,lb=lb,f=lv[f].reshape(-1,3))
bpy.ops.wm.save_as_mainfile(filepath='rig.blend')
