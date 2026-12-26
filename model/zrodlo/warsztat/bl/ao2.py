# cienie zaglebien: R = rece opuszczone, G = rece uniesione; plus kolor do webp
import sys,time; sys.path.insert(0,'.'); from scena import *
N=100000; t0=time.time(); hi,P=wczytaj(); sc=bpy.context.scene; Z=np.load(f'../lekki/lo_{N}.npz'); R=json.load(open('../nowa/ruchy.json')); K=R['kosci']; cw=R['cwiczenia']['wznosy']; par=[k[1] for k in K]; pos=np.zeros((len(K),3))
for i,k in enumerate(K): pos[i]=np.array(k[2:5])+(pos[k[1]] if k[1]>=0 else 0)
from mathutils import Quaternion
G=[];H=[]
for i,k in enumerate(K):
    q=cw['ruch'][k[0]][-4:] if k[0] in cw['ruch'] else [0,0,0,1]; r=np.array(Quaternion((q[3],q[0],q[1],q[2])).normalized().to_matrix()); G.append(r if par[i]<0 else G[par[i]]@r); H.append(pos[i] if par[i]<0 else G[par[i]]@(pos[i]-pos[par[i]])+H[par[i]])
def zegnij(V,W):
    o=np.zeros_like(V)
    for j in range(len(K)): 
        w=W[:,j]; m=w>1e-5; o[m]+=w[m,None]*((V[m]-pos[j])@G[j].T+H[j])
    return o
y=lambda p:np.stack([p[:,0],p[:,2],-p[:,1]],1); b=lambda p:np.stack([p[:,0],-p[:,2],p[:,1]],1)
hr=y(P); lr=Z['v']; Wl=np.load(f'../lekki/W_{N}.npy')
me=bpy.data.meshes.new('lo'); me.from_pydata(b(lr).tolist(),[],Z['f'].tolist()); u=me.uv_layers.new(name='u'); u.data.foreach_set('uv',Z['uv'].astype(np.float32).ravel()); me.shade_smooth(); lo=bpy.data.objects.new('lo',me); sc.collection.objects.link(lo); hi.matrix_world=Matrix.Identity(4); hi.data.materials.clear()
sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=32; mt=bpy.data.materials.new('w'); mt.use_nodes=True; me.materials.append(mt); nd=mt.node_tree.nodes.new('ShaderNodeTexImage'); mt.node_tree.nodes.active=nd; bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active=lo; wo=bpy.data.worlds.new('w'); sc.world=wo; wo.light_settings.distance=.10; k=sc.render.bake; k.use_selected_to_active=True; k.cage_extrusion=.006; k.max_ray_distance=.014; k.margin=12
def zapisz(tab,plik,q,roz):
    o=np.ones((roz*roz,4),np.float32); o[:,:3]=tab; im=bpy.data.images.new('x',roz,roz); im.colorspace_settings.name='Non-Color'; im.pixels.foreach_set(o.ravel()); s.quality=q; im.save_render(plik,scene=sc); return im
sc.view_settings.view_transform='Raw'; s=sc.render.image_settings; s.file_format='WEBP'; s.color_mode='RGB'
def wypiek(typ,roz):
    im=bpy.data.images.new(typ,roz,roz,float_buffer=typ=='NORMAL'); im.colorspace_settings.name='Non-Color'; nd.image=im; bpy.ops.object.bake(type=typ); p=np.empty(4*roz*roz,np.float32); im.pixels.foreach_get(p); print(typ,round(time.time()-t0,1),flush=True); return p.reshape(-1,4)[:,:3]
co=lambda m,p:(m.vertices.foreach_set('co',b(p).astype(np.float32).ravel()),m.update())
# szczegoly: bardzo krotki promien, bo lekka siatka odbiega od oryginalu najwyzej o 0,26 mm
co(hi.data,hr); k.cage_extrusion=.0007; k.max_ray_distance=.0016; sc.cycles.samples=4; zapisz(wypiek('NORMAL',2048),f'../nowa/lekki_NORMAL_{N}.webp',92,2048)
# cienie zaglebien: sama lekka siatka w obu pozach
hi.hide_render=True; hi.select_set(False); k.use_selected_to_active=False; sc.cycles.samples=32; w=[]
for c in(lr,zegnij(lr,Wl)): co(me,c); w.append(wypiek('AO',1024)[:,0])
zapisz(np.stack([w[0],w[1],w[1]],1),f'../nowa/lekki_AO_{N}.webp',88,1024)
I=bpy.data.images.load('../nowa/surowa_kolor.jpg'); I.colorspace_settings.name='Non-Color'; s.quality=88; I.save_render('../nowa/surowa_kolor.webp',scene=sc)
