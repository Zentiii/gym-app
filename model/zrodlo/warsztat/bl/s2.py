# sam szkielet + wagi, zero korekt ksztaltu. Ruch: wznosy bokiem
import sys,time; sys.path.insert(0,'.'); from scena import *
from mathutils import Quaternion
t0=time.time(); ob,P=wczytaj(); sc,tlo,piv,co=studio(720,960,0)
R=json.load(open('../nowa/ruchy.json')); K=R['kosci']; cw=R['cwiczenia']['wznosy']; nm=[k[0] for k in K]; par=[k[1] for k in K]; Z=np.load('siatka_s.npz')
pos=np.zeros((len(K),3)); 
for i,k in enumerate(K): pos[i]=np.array(k[2:5])+(pos[k[1]] if k[1]>=0 else 0)
bl=lambda p:Vector((p[0],-p[2],p[1])); C3=Matrix(((1,0,0),(0,0,-1),(0,1,0)))
ad=bpy.data.armatures.new('Szkielet'); ar=bpy.data.objects.new('Szkielet',ad); sc.collection.objects.link(ar); bpy.context.view_layer.objects.active=ar; bpy.ops.object.mode_set(mode='EDIT')
dz={i:[j for j in range(len(K)) if par[j]==i and np.linalg.norm(pos[j]-pos[i])>.012] for i in range(len(K))}
for i,k in enumerate(K):
    e=ad.edit_bones.new(k[0]); e.head=bl(pos[i]); d=pos[dz[i][0]] if len(dz[i]) else pos[i]+np.array([0,.03,0]); e.tail=bl(d); e.use_connect=False
    if par[i]>=0: e.parent=ad.edit_bones[nm[par[i]]]
bpy.ops.object.mode_set(mode='OBJECT'); rest=[ad.bones[n].matrix_local.copy() for n in nm]
WP=np.load('waga_s.npy'); WP/=WP.sum(1,keepdims=True)
for i,n in enumerate(nm):
    g=ob.vertex_groups.new(name=n); w=WP[:,i]; q=np.round(w*1000).astype(int)
    for s in np.unique(q[q>0]): g.add(np.nonzero(q==s)[0].tolist(),float(s)/1000,'REPLACE')
m=ob.modifiers.new('Szkielet','ARMATURE'); m.object=ar; mw=ob.matrix_world.copy(); ob.parent=ar; ob.matrix_world=mw
# ruch: w gore 1,3 s, pauza, w dol 1,9 s, pauza
T=cw['czas']; N=cw['klatki']; fps=30; razem=round(sum(T)*fps); ea=lambda t:t*t*(3-2*t)
def u_(t):
    a,b,c,d=T
    return ea(t/a) if t<a else 1. if t<a+b else 1-ea((t-a-b)/c) if t<a+b+c else 0.
def quat(n,u):
    if n in cw['ruch']:
        r=cw['ruch'][n]; x=u*(N-1); i=min(int(x),N-2); f=x-i; A=np.array(r[i*4:i*4+4]); B=np.array(r[i*4+4:i*4+8]); B=B if A@B>=0 else -B; q=A*(1-f)+B*f
    else: q=np.array(cw['stale'].get(n,[0,0,0,1]),float)
    q=q/np.linalg.norm(q); return Quaternion((q[3],q[0],q[1],q[2]))
for pb in ar.pose.bones: pb.rotation_mode='QUATERNION'
pop={}
for f in range(razem):
    u=u_(f/fps); M=[None]*len(K)
    for i,n in enumerate(nm):
        r=quat(n,u).to_matrix(); M[i]=r if par[i]<0 else M[par[i]]@r
        # obrot lokalny kosci w ukladzie Blendera: rest^-1 * r * rest (rest rodzica i dziecka to ta sama os swiata)
        Rb=(C3@r@C3.transposed()); B=rest[i].to_3x3(); q=(B.transposed()@Rb@B).to_quaternion()
        if n in pop and pop[n].dot(q)<0: q.negate()
        pop[n]=q; pb=ar.pose.bones[n]; pb.rotation_quaternion=q
        if n in cw['ruch'] or f==0: pb.keyframe_insert('rotation_quaternion',frame=f+1)
sc.frame_start=1; sc.frame_end=razem; ar.hide_render=True; ar.show_in_front=True; ad.display_type='STICK'
kadr(co,piv,tlo,cw['kamera'][0],(0,0,.93),4.7,.06); podglad_okna(); sc.frame_set(1); print('kosci',len(K),'klatki',razem,round(time.time()-t0,1))
# kontrola: czy Blender ustawia punkty dokladnie tak jak wzor szkieletu
fr=round((T[0]+.1)*fps); sc.frame_set(fr); dg=bpy.context.evaluated_depsgraph_get(); ev=ob.evaluated_get(dg); n=len(ob.data.vertices); v=np.empty(n*3,np.float32); ev.data.vertices.foreach_get('co',v); v=v.reshape(-1,3); mw_=np.array(ob.matrix_world); v=v@mw_[:3,:3].T+mw_[:3,3]
A=[np.array(M_) for M_ in [None]*0]; G=[None]*len(K); H=[None]*len(K)
for i,nn in enumerate(nm):
    r=np.array(quat(nn,1.).to_matrix()); G[i]=r if par[i]<0 else G[par[i]]@r; H[i]=pos[i] if par[i]<0 else G[par[i]]@(pos[i]-pos[par[i]])+H[par[i]]
G=np.array(G); H=np.array(H); V=Z['pos'].astype(float); W=np.zeros_like(V)
for j in range(len(K)):
    W+=WP[:,j:j+1]*((V-pos[j])@G[j].T+H[j])
print('roznica Blender/wzor mm maks',(np.abs(v-W[:,[0,2,1]]*[1,-1,1]).max()*1000).round(2))
sc.frame_set(1); bpy.ops.wm.save_as_mainfile(filepath='../surowy/surowy_wznosy.blend',compress=True); print('zapis',round(time.time()-t0,1))
for i,(f,k,s,d) in enumerate([(1,28,(0,0,.93),4.7),(20,28,(0,0,.93),4.7),(fr,28,(0,0,.93),4.7),(fr,0,(0,0,1.32),2.2),(fr,180,(0,0,1.32),2.2),(1,28,(0,0,1.32),2.2)]):
    sc.frame_set(f); kadr(co,piv,tlo,k,s,d,.06); sc.render.filepath=f'../surowy/r{i}.png'; bpy.ops.render.render(write_still=True)
print('koniec',round(time.time()-t0,1))
