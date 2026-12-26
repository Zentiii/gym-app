# lekka wersja wprost z oryginalu: mniej trojkatow, te same UV i kolory; szczegoly z oryginalu do mapy normalnych, cienie zaglebien do AO
import sys,time; sys.path.insert(0,'.'); from scena import *
from mathutils.bvhtree import BVHTree
N=int(sys.argv[-1]); t0=time.time(); hi,_=wczytaj(); sc=bpy.context.scene; tik=lambda s:print(N,s,round(time.time()-t0,1),flush=True)
me=hi.data.copy(); me.materials.clear(); lo=bpy.data.objects.new('lo',me); lo.matrix_world=hi.matrix_world; sc.collection.objects.link(lo)
bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active=lo
if me.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-6); bpy.ops.object.mode_set(mode='OBJECT'); tik(f'zszyte {len(me.vertices)}')
m=lo.modifiers.new('d','DECIMATE'); m.ratio=N/len(me.polygons); m.use_collapse_triangulate=True; bpy.ops.object.modifier_apply(modifier='d'); me=lo.data; me.shade_smooth(); tik(f'trojkaty {len(me.polygons)} wierzcholki {len(me.vertices)}')
# odleglosc oryginalu od lekkiej siatki
g=lambda o,a,c,n,t=np.float32:(lambda b:(o.foreach_get(a,b),b.reshape(-1,c))[1])(np.empty(n*c,t)).squeeze()
mw=np.array(lo.matrix_world); vb=g(me.vertices,'co',3,len(me.vertices)).astype(float)@mw[:3,:3].T+mw[:3,3]; F=g(me.polygons,'vertices',3,len(me.polygons),np.int32)
hv=g(hi.data.vertices,'co',3,len(hi.data.vertices)).astype(float)@mw[:3,:3].T+mw[:3,3]; bv=BVHTree.FromPolygons(vb.tolist(),F.tolist()); od=np.array([bv.find_nearest(p)[3] for p in hv[::40]])*1000; tik(f'odchylka mm srednio {od.mean():.3f} 99% {np.percentile(od,99):.3f} maks {od.max():.2f}')
# wypiek
sc.render.engine='CYCLES'; sc.cycles.device='CPU'; mt=bpy.data.materials.new('w'); mt.use_nodes=True; me.materials.append(mt); nd=mt.node_tree.nodes.new('ShaderNodeTexImage'); mt.node_tree.nodes.active=nd
hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active=lo; wo=bpy.data.worlds.new('w'); sc.world=wo; wo.light_settings.distance=.10; b=sc.render.bake; b.use_selected_to_active=True; k=hi.matrix_world.to_scale().x; b.cage_extrusion=.006/k; b.max_ray_distance=.014/k; b.margin=12
for typ,sm,roz in(('NORMAL',4,2048),('AO',24,1024)):
    im=bpy.data.images.new(typ,roz,roz,float_buffer=False); im.colorspace_settings.name='Non-Color'; nd.image=im; sc.cycles.samples=sm; bpy.ops.object.bake(type=typ); im.filepath_raw=f'../lekki/{typ}_{N}.png'; im.file_format='PNG'; im.save(); tik(typ)
L=len(me.loops); np.savez(f'../lekki/lo_{N}.npz',v=np.stack([vb[:,0],vb[:,2],-vb[:,1]],1),n=(lambda n:np.stack([n[:,0],n[:,2],-n[:,1]],1))((lambda q:q/np.linalg.norm(q,axis=1,keepdims=True))(g(me.vertices,'normal',3,len(vb)).astype(float)@mw[:3,:3].T)),f=F,uv=g(me.uv_layers[0].data,'uv',2,L)); tik('zapis')
