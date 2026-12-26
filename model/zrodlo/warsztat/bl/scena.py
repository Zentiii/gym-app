# wspolne: oryginalny plik wczytany zwyklym importem Blendera, siatka i material nietkniete
import bpy,json,math,numpy as np
from mathutils import Matrix,Vector
def wczytaj():
    bpy.ops.wm.read_homefile(use_empty=False)
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    bpy.ops.import_scene.gltf(filepath='../postac/model.glb')
    ob=[o for o in bpy.context.scene.objects if o.type=='MESH'][0]
    for o in list(bpy.context.scene.objects):
        if o is not ob: bpy.data.objects.remove(o)
    ob.name='Model z Magnific (oryginal)'; n=len(ob.data.vertices); v=np.empty(n*3,np.float32); ob.data.vertices.foreach_get('co',v); v=v.reshape(-1,3).astype(float)
    P=np.stack([v[:,1],-v[:,0],v[:,2]],1); k=1.75/np.ptp(P[:,2]); hv=np.load('hi_v.npy'); cel=np.array([(hv[:,0].min()+hv[:,0].max())/2,-(hv[:,2].min()+hv[:,2].max())/2]); t=[cel[0]-k*(P[:,0].min()+P[:,0].max())/2,cel[1]-k*(P[:,1].min()+P[:,1].max())/2,-k*P[:,2].min()]
    ob.parent=None; ob.matrix_world=Matrix(((0,k,0,t[0]),(-k,0,0,t[1]),(0,0,k,t[2]),(0,0,0,1)))
    return ob,P*k+np.array(t)
def studio(w,h,szer):
    sc=bpy.context.scene; sc.render.engine='BLENDER_EEVEE'; sc.render.resolution_x=w; sc.render.resolution_y=h; sc.render.film_transparent=False; sc.view_settings.view_transform='AgX'; sc.eevee.taa_render_samples=32; sc.eevee.use_raytracing=True; sc.render.fps=30
    wo=bpy.data.worlds.new('tlo'); sc.world=wo; wo.use_nodes=True; bg=[x for x in wo.node_tree.nodes if x.type=='BACKGROUND'][0]; bg.inputs[0].default_value=(.30,.32,.35,1); bg.inputs[1].default_value=.8
    # gladkie tlo studyjne
    prof=[(-6,0),(1.6,0)]+[(1.6+1.6*math.sin(a),1.6-1.6*math.cos(a)) for a in np.linspace(.15,math.pi/2,10)]+[(3.2,7)]
    vs=[(x,y,z) for y,z in prof for x in(-9,9)]; me=bpy.data.meshes.new('tlo'); me.from_pydata(vs,[],[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(prof)-1)]); me.shade_smooth(); b=bpy.data.objects.new('Tlo',me); m=bpy.data.materials.new('tlo'); m.use_nodes=True; p=m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value=(.16,.17,.19,1); p.inputs['Roughness'].default_value=.9; me.materials.append(m); sc.collection.objects.link(b)
    piv=bpy.data.objects.new('Kamera i swiatla',None); sc.collection.objects.link(piv)
    def sw(n,loc,moc,roz,kol=(1,1,1)):
        l=bpy.data.lights.new(n,'AREA'); l.energy=moc; l.size=roz; l.color=kol; o=bpy.data.objects.new(n,l); o.location=loc; o.rotation_euler=(Vector((0,0,1))-Vector(loc)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(o); o.parent=piv
    sw('Glowne',(1.8,-2.6,3.0),110,1.6,(1,.98,.95)); sw('Boczne',(-2.8,-1.8,1.6),35,2.2,(.93,.96,1)); sw('Tyl lewy',(-2.0,1.4,2.4),70,1.,(.88,.93,1)); sw('Tyl prawy',(2.2,1.4,2.2),55,1.,(.92,.95,1))
    c=bpy.data.cameras.new('Kamera'); co=bpy.data.objects.new('Kamera',c); c.lens=70; sc.collection.objects.link(co); co.parent=piv; sc.camera=co
    return sc,b,piv,co
def kadr(co,piv,tlo,kat,srodek,d,wys=.12):
    a=math.radians(kat); piv.rotation_euler=(0,0,a); tlo.rotation_euler=(0,0,a); s=Matrix.Rotation(-a,3,'Z')@Vector(srodek); co.location=(s.x,s.y-d,s.z+d*wys); co.rotation_euler=(s-co.location).to_track_quat('-Z','Y').to_euler()
def podglad_okna():
    for sc in bpy.data.screens:
        for a in sc.areas:
            for sp in a.spaces:
                if sp.type=='VIEW_3D': sp.shading.type='MATERIAL'; sp.region_3d.view_perspective='CAMERA' if sp.region_3d else 'PERSP'; sp.overlay.show_bones=True
