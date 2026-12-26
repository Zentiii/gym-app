/* Liczy animacje ćwiczeń z kilku kątów w stawach i zapisuje ruchy.json obok siebie (do aplikacji: ../do_aplikacji.sh).
   Uruchomienie z folderu warsztat: node nowa/ruchy.mjs rig   (rig/human-muscle-rig.json z wydania 1.1.1, github.com/robin38n/human-muscle-rig).
   solve() to przepisane na JS zasady z viewer/src/engine/rig.ts (MIT, © Robin Neubauer): łopatka idzie za ręką itd.
   Osie modelu: metry, y w górę, z do przodu, x w lewą stronę postaci. Strony mają te same kąty. */
import fs from 'node:fs';
import {Quaternion as Q, Vector3 as V, Matrix4 as M4} from '../../../three.min.js';

const dir=process.argv[2], meta=JSON.parse(fs.readFileSync(dir+'/human-muscle-rig.json','utf8')), out=new URL('.',import.meta.url);
const rad=Math.PI/180, clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), mix=(a,b,t)=>a+(b-a)*t, v3=a=>new V(...a);
const ix=new Map(meta.joints.map((j,i)=>[j.name,i]));
const J=meta.joints.map(j=>({name:j.name,parent:j.parent===null?-1:ix.get(j.parent),pos:v3(j.position),
  dof:Object.entries(j.dof||{}).map(([n,a])=>[n,v3(a).normalize()]),limits:j.limits||{},ease:j.ease&&{of:ix.get(j.ease.of),share:j.ease.share}}));
J.forEach(j=>{j.off=j.parent<0?j.pos.clone():j.pos.clone().sub(J[j.parent].pos)});
const compose=(j,ang)=>{const q=new Q(), t=new Q(); for(const [n,a] of j.dof){const x=ang&&ang[n]; if(x)q.multiply(t.setFromAxisAngle(a,x*rad))} return q};

function solve(ang){
  const q=J.map(j=>compose(j,ang[j.name])), R=meta.drivers.shoulder_rhythm;
  for(const s of ['_r','_l']){
    const a=ix.get('upper_arm'+s), bone=J[ix.get('forearm'+s)].pos.clone().sub(J[a].pos).normalize(), d=bone.clone().applyQuaternion(q[a]);
    const f=x=>clamp((x-R.from)*R.share,0,R.limit);
    const turn=f(Math.acos(clamp(bone.dot(d),-1,1))/rad)-2*f(Math.asin(clamp(-d.z,0,1))/rad), c=ix.get('scapula'+s), sc={...ang['scapula'+s]};
    sc.upward=(sc.upward||0)+turn; q[c]=compose(J[c],sc); q[a].premultiply(q[c].clone().invert());
    const F=meta.drivers.follow[0], p=new V(F.point[0]*(s==='_r'?1:-1),F.point[1],F.point[2]), k=ix.get('clavicle'+s), o=J[k].pos, pv=J[c].pos;
    const m=p.clone().sub(pv).applyQuaternion(q[c]).add(pv);
    q[k].setFromUnitVectors(p.clone().sub(o).normalize(),m.sub(o).normalize());
  }
  J.forEach((j,i)=>{if(j.ease)q[i].slerpQuaternions(new Q(),q[j.ease.of],j.ease.share)});
  return q;
}
function world(q,root){const r=[],p=[]; J.forEach((j,i)=>{
  if(j.parent<0){r.push(q[i].clone());p.push(j.off.clone().add(v3(root)))}
  else{r.push(r[j.parent].clone().multiply(q[i]));p.push(j.off.clone().applyQuaternion(r[j.parent]).add(p[j.parent]))}}); return {r,p}}
/* ---- nowa postać: te same kąty, inne położenia stawów i inna poza spoczynkowa ---- */
const ST=JSON.parse(fs.readFileSync(new URL('../bl/stawy.json',import.meta.url),'utf8')), P2=J.map(j=>v3(ST.stawy[j.name]));
const O2=J.map((j,i)=>j.parent<0?P2[i].clone():P2[i].clone().sub(P2[j.parent]));
const uv=(a,b)=>b.clone().sub(a).normalize(), od=(a,b)=>[uv(P2[ix.get(a)],P2[ix.get(b)]),uv(J[ix.get(a)].pos,J[ix.get(b)].pos)];
const baza=(d,c)=>{const x=d.clone(), z=c.clone().addScaledVector(x,-c.dot(x)).normalize(), y=new V().crossVectors(z,x); return new Q().setFromRotationMatrix(new M4().makeBasis(x,y,z))};
const A=J.map(()=>new Q());
for(const s of ['_l','_r']){
  const put=(n,q)=>A[ix.get(n+s)].copy(q), at=n=>A[ix.get(n+s)], minr=(n,k,par)=>{const [a,b]=od(n+s,k+s), q=par?at(par):new Q(); put(n,new Q().setFromUnitVectors(a.clone().applyQuaternion(q),b).multiply(q))};
  minr('upper_arm','forearm'); minr('forearm','hand','upper_arm');
  const wp=od('index_01'+s,'little_01'+s), h=od('hand'+s,'middle_01'+s), f=od('forearm'+s,'hand'+s);
  put('hand',baza(h[1],wp[1]).multiply(baza(h[0],wp[0]).invert())); put('radius',baza(f[1],wp[1]).multiply(baza(f[0],wp[0]).invert()));
  for(const p of ['index','middle','ring','little','thumb']){minr(p+'_01',p+'_02','hand'); minr(p+'_02',p+'_03',p+'_01'); put(p+'_03',at(p+'_02'))}
  minr('thigh','shin'); minr('shin','foot','thigh'); minr('foot','toes','shin'); put('toes',at('foot'));
}
J.forEach((j,i)=>{if(j.ease){const o=j.ease.of, pr=J[i].parent; A[i].slerpQuaternions(A[J[o].parent],A[o],j.ease.share)}});
const NOGI=/^(thigh|shin|foot|toes)/;
function swiat2(q,root,stoi){const w=world(q,[0,0,0]), R=[],p=[]; J.forEach((j,i)=>{
  R.push(stoi&&NOGI.test(j.name)?new Q():w.r[i].clone().multiply(A[i])); p.push(j.parent<0?O2[i].clone().add(v3(root)):O2[i].clone().applyQuaternion(R[j.parent]).add(p[j.parent]))}); return {r:R,p}}
const lokalne=R=>J.map((j,i)=>j.parent<0?R[i].clone():R[j.parent].clone().invert().multiply(R[i]));
const both=o=>Object.fromEntries(Object.entries(o).flatMap(([k,a])=>ix.has(k)?[[k,a]]:[[k+'_r',a],[k+'_l',a]]));

/* Kontrola przepisanych zasad: pozy z wydania muszą wyjść identycznie. */
{const mo=JSON.parse(fs.readFileSync(dir+'/human-muscle-rig.motion.json','utf8')).poses; let worst=0;
  for(const n of Object.keys(mo).filter(n=>meta.poses[n]&&!/stand|rest|step/.test(n)&&!mo[n].hang)){const q=solve(mo[n].angles), ref=meta.poses[n].rotations;
    J.forEach((j,i)=>{if(j.name==='root')return; const r=ref[j.name]?new Q(...ref[j.name]):new Q(); worst=Math.max(worst,2*Math.acos(Math.min(1,Math.abs(q[i].dot(r))))/rad)})}
  if(worst>0.2)throw Error('Silnik póz nie zgadza się z wydaniem: '+worst.toFixed(2)+'°'); console.log('zgodność z wydaniem: '+worst.toFixed(3)+'°')}

const GRIP={index_01:{flexion:65},index_02:{flexion:75},index_03:{flexion:20},middle_01:{flexion:75},middle_02:{flexion:95},middle_03:{flexion:15},
  ring_01:{flexion:80},ring_02:{flexion:80},ring_03:{flexion:20},little_01:{flexion:72},little_02:{flexion:65},little_03:{flexion:40},
  thumb_01:{flexion:-13,abduction:15,rotation:11},thumb_02:{flexion:9},thumb_03:{flexion:53}};
const HR=ix.get('hand_r'), PALM={offset:v3([-.354,.820,.045]).sub(P2[HR]).toArray(),along:v3(meta.anchors.palm_r.along).applyQuaternion(A[HR].clone().invert()).toArray()}, palm=w=>{const h=ix.get('hand_r'); return {at:v3(PALM.offset).applyQuaternion(w.r[h]).add(w.p[h]),along:v3(PALM.along).applyQuaternion(w.r[h])}};

/* Dłoń ma trzymać drążek: szuka kątów prawej ręki, zaczynając od poprzedniej klatki (Levenberg–Marquardt). */
const ARM=[['upper_arm','flexion'],['upper_arm','abduction'],['upper_arm','rotation'],['forearm','flexion'],['radius','supination'],['hand','flexion'],['hand','deviation']];
function reach(base,root,target,along,elbow,x0,prefer){
  const pose=x=>{const a={}; ARM.forEach(([j,d],i)=>{(a[j]||(a[j]={}))[d]=x[i]}); return {...base,...both(a)}};
  const res=x=>{const w=swiat2(solve(pose(x)),root), p=palm(w), e=w.p[ix.get('forearm_r')], c=p.along.clone().cross(along), r=[];
    r.push(...p.at.sub(target).multiplyScalar(400).toArray(),...c.multiplyScalar(30).toArray(),p.along.dot(along)<0?10:0,(e.x-elbow.x)*12,(e.z-elbow.z)*12);
    ARM.forEach(([j,d],i)=>{const [lo,hi]=J[ix.get(j+'_r')].limits[d].limit; r.push(Math.max(0,x[i]-hi+3,lo+3-x[i])*4,(x[i]-prefer[i])*(j==='hand'?.03:.004))}); return r};
  let x=[...x0], mu=1; const cost=r=>r.reduce((s,v)=>s+v*v,0); let r=res(x), c=cost(r);
  for(let k=0;k<200;k++){
    const D=x.map((_,i)=>{const y=[...x]; y[i]+=.05; return res(y).map((v,n)=>(v-r[n])/.05)});
    const A=D.map((a,i)=>D.map((b,j)=>a.reduce((s,v,n)=>s+v*b[n],0)+(i===j?mu*.01:0))), g=D.map(a=>-a.reduce((s,v,n)=>s+v*r[n],0));
    for(let i=0;i<7;i++)for(let j=i+1;j<7;j++){const f=A[j][i]/A[i][i]; for(let n=i;n<7;n++)A[j][n]-=f*A[i][n]; g[j]-=f*g[i]}
    const s=Array(7); for(let i=6;i>=0;i--)s[i]=(g[i]-A[i].reduce((t,v,n)=>n>i?t+v*s[n]:t,0))/A[i][i];
    const y=x.map((v,i)=>v+clamp(s[i],-12,12)), ry=res(y), cy=cost(ry);
    if(cy<c){const d=c-cy; x=y;r=ry;c=cy;mu=Math.max(1e-3,mu/3); if(d<1e-9)break}else{mu*=4; if(mu>1e9)break}
  }
  const p=palm(swiat2(solve(pose(x)),root));
  return {x,angles:pose(x),miss:p.at.distanceTo(target)*1000,tilt:Math.acos(clamp(p.along.dot(along),-1,1))/rad};
}

/* ================= ćwiczenia =================
   klatka(u): u=0 początek ruchu, u=1 koniec. Zwraca kąty, przesunięcie postaci i pozycję ruchomego sprzętu.
   czas: ruch, zatrzymanie, powrót, przerwa (s). kamera: [obrót °, wysokość °, odległość m, środek y, środek z].
   sprzęt: walec {r,a,b} albo klocek {size,at}; m: 'stal'|'guma'|'skaj'|'linka'; z: 'rece' (w dłoniach), 'drazek', 'stos' (jadą z ruchem), 'linka' (koniec b na drążku), 'linkaStosu' (koniec b na stosie). przod: znika, gdy patrzymy z przodu, bo zasłaniałby sylwetkę. */
const N=16;
const CW={
  wznosy:{czas:[1.3,.35,1.9,.35],kamera:[28,8,3.85,.90,.06],
    klatka(u){
      const a=mix(9,87,u);
      return {stoi:1,root:[0,0,0],ang:both({...GRIP,upper_arm:{horizontal:mix(4,16,u),abduction:a,flexion:mix(3,0,u),rotation:0},scapula:{elevation:mix(0,3,u)},
        forearm:{flexion:mix(14,18,u)},radius:{supination:mix(-72,-80,u)},hand:{flexion:0,deviation:0}})}},
    sprzet:[{r:.0135,a:-.062,b:.062,m:'stal',z:'rece'},{r:.047,f:.009,a:-.13,b:-.065,m:'guma',z:'rece'},{r:.047,f:.009,a:.065,b:.13,m:'guma',z:'rece'},{r:.02,a:-.134,b:-.13,m:'stal',z:'rece'},{r:.02,a:.13,b:.134,m:'stal',z:'rece'}]},

  drazek:{czas:[1.4,.4,2.1,.3],kamera:[150,10,4.35,.97,.2],podloga:-.05,
    klatka(u,prev){
      const lean=mix(-3,-9,u), base=both({...GRIP,pelvis:{flexion:lean},spine_03:{flexion:mix(0,-3,u)},spine_04:{flexion:mix(0,-4,u)},spine_05:{flexion:mix(0,-4,u)},
        neck_01:{flexion:mix(-4,2,u)},head:{flexion:mix(-6,3,u)},scapula:{elevation:mix(3,-7,u),protraction:mix(4,-14,u)},
        thigh:{flexion:90+lean,abduction:14,rotation:10},shin:{flexion:90},foot:{dorsiflexion:2,inversion:0}});
      const hip=new V(-.087,.462,.079), w=swiat2(solve(base),[0,0,0]), h=w.p[ix.get('thigh_r')], root=[0,hip.y-h.y,hip.z-h.z];
      const bar=new V(0,mix(1.51,1.03,u),mix(.17,.215,u)), sh=swiat2(solve(base),root).p[ix.get('upper_arm_r')];
      const start=prev||[130,40,-20,20,-150,0,0];
      const g=reach(base,root,bar.clone().add(new V(-.37,0,0)),new V(-1,0,0),new V(mix(-.33,-.31,u),0,sh.z+mix(.08,.02,u)),start,[mix(130,25,u),mix(45,40,u),0,mix(15,115,u),-150,0,0]);
      return {root,ang:g.angles,bar:bar.toArray(),x:g.x,miss:g.miss,tilt:g.tilt}},
    sprzet:[
      {r:.014,a:[-.44,0,0],b:[.44,0,0],m:'stal',z:'drazek'},{r:.014,a:[-.44,0,0],b:[-.56,-.07,0],m:'stal',z:'drazek'},{r:.014,a:[.44,0,0],b:[.56,-.07,0],m:'stal',z:'drazek'},
      {r:.004,a:[0,2.16,.2],b:[0,0,0],m:'linka',z:'linka'},{r:.05,a:[-.015,2.2,.23],b:[.015,2.2,.23],m:'guma'},
      {size:[.07,.07,.86],at:[0,2.27,.56],m:'rama'},{size:[.46,.06,.06],at:[0,2.27,.95],m:'rama'},
      ...[-.2,.2].map(x=>({size:[.06,2.33,.06],at:[x,1.115,.95],m:'rama',przod:1})),{size:[.56,.05,.12],at:[0,-.025,.95],m:'rama'},{size:[.07,.06,1.0],at:[0,0,.46],m:'rama'},{size:[.46,.05,.1],at:[0,-.025,-.04],m:'rama'},
      ...[-.09,.09].map(x=>({r:.011,a:[x,0,.86],b:[x,2.25,.86],m:'stal',przod:1})),
      ...Array.from({length:6},(_,i)=>({size:[.3,.03,.12],at:[0,.09+i*.034,.86],m:'plyta',przod:1})),
      ...Array.from({length:6},(_,i)=>({size:[.3,.03,.12],at:[0,.30+i*.034,.86],m:'plyta',z:'stos',przod:1})),{r:.004,a:[0,2.2,.86],b:[0,.5,.86],m:'linka',z:'linkaStosu',przod:1},{r:.055,f:.004,a:[-.016,2.2,.81],b:[.016,2.2,.81],m:'guma'},
      {size:[.36,.075,.34],at:[0,.318,.03],m:'skaj',zaokr:.03},{size:[.07,.29,.07],at:[0,.145,.03],m:'rama'},
      {r:.055,f:.008,a:[-.3,.612,.36],b:[-.05,.612,.36],m:'skaj'},{r:.055,f:.008,a:[.05,.612,.36],b:[.3,.612,.36],m:'skaj'},{r:.016,a:[-.31,.612,.36],b:[.31,.612,.36],m:'stal'},{size:[.05,.61,.05],at:[0,.305,.36],m:'rama'},
      {r:.0185,a:[-.44,0,0],b:[-.3,0,0],m:'guma',z:'drazek'},{r:.0185,a:[.44,0,0],b:[.3,0,0],m:'guma',z:'drazek'}]}
};

const r4=x=>Math.round(x*1e4)/1e4, wynik={};
for(const [id,c] of Object.entries(CW)){
  const fr=[]; let prev=null, miss=0, tilt=0, poza=[];
  for(let i=0;i<=N;i++){const k=c.klatka(i/N,prev); prev=k.x||null; miss=Math.max(miss,k.miss||0); tilt=Math.max(tilt,k.tilt||0);
    for(const [j,a] of Object.entries(k.ang))for(const [d,x] of Object.entries(a)){const l=J[ix.get(j)].limits[d]; if(l&&(x<l.limit[0]-.5||x>l.limit[1]+.5))poza.push(j+'.'+d+' '+x.toFixed(0))}
    fr.push({q:lokalne(swiat2(solve(k.ang),k.root,k.stoi).r),root:k.root,bar:k.bar,x:k.x})}
  const stale={}, ruch={};
  J.forEach((j,i)=>{const a=fr.map(f=>f.q[i]); for(let n=1;n<a.length;n++)if(a[n].dot(a[n-1])<0)a[n].set(-a[n].x,-a[n].y,-a[n].z,-a[n].w);
    const same=a.every(q=>Math.abs(q.dot(a[0]))>1-1e-7), arr=q=>[q.x,q.y,q.z,q.w].map(r4);
    if(same){if(Math.abs(a[0].w)<1-1e-7)stale[j.name]=arr(a[0])}else ruch[j.name]=a.flatMap(arr)});
  wynik[id]={czas:c.czas,kamera:c.kamera,...(c.podloga?{podloga:c.podloga}:{}),klatki:N+1,stale,ruch,root:fr.flatMap(f=>f.root.map(r4)),...(fr[0].bar?{drazek:fr.flatMap(f=>f.bar.map(r4))}:{}),sprzet:c.sprzet};
  console.log(id,'ruchomych stawów '+Object.keys(ruch).length,'dłoń od drążka maks. '+miss.toFixed(1)+' mm, '+tilt.toFixed(1)+'°',poza.length?'POZA ZAKRESEM '+[...new Set(poza)].join(', '):'');
  if(process.env.DBG&&fr[0].x)fr.forEach((f,i)=>i%4||console.log(i,f.x.map(v=>v.toFixed(0)).join(' ')));
}
fs.writeFileSync(new URL('ruchy.json',out),JSON.stringify({kosci:J.map((j,i)=>[j.name,j.parent,...O2[i].toArray().map(r4)]),dlon:{offset:PALM.offset,os:PALM.along},cwiczenia:wynik}));

