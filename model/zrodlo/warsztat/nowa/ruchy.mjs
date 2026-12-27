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
    r.push(...p.at.sub(target).multiplyScalar(400).toArray(),...c.multiplyScalar(30).toArray(),p.along.dot(along)<0?10:0,(e.x-elbow.x)*12,(e.y-elbow.y)*(elbow.wy||0),(e.z-elbow.z)*12);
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
   sprzęt: walec {r,a,b} albo klocek {size,at}; m: 'stal'|'guma'|'skaj'|'linka'; z: 'rece' (w dłoniach), 'drazek', 'stos' (jadą z ruchem), 'linka' (koniec b na drążku), 'linkaStosu' (koniec b na stosie), 'ram' (ramię maszyny: część prawej strony, lewa powstaje jako odbicie; położenie i obrót co klatkę z pola ram), 'lina' (od karabinka do dłoni). obrot: pochylenie klocka w stopniach. przod: znika, gdy patrzymy z przodu, bo zasłaniałby sylwetkę. */
const N=16;
/* hantel w dłoniach: uchwyt, dwa talerze i końcówki (promień talerza, jego grubość) */
const HANTEL=(R=.047,g=.065)=>[{r:.0135,a:-.062,b:.062,m:'stal',z:'rece'},...[-1,1].flatMap(s=>{const w=[s*.065,s*(.065+g)].sort((x,y)=>x-y), k=[s*(.065+g),s*(.069+g)].sort((x,y)=>x-y); return [{r:R,f:.009,a:w[0],b:w[1],m:'guma',z:'rece'},{r:.02,a:k[0],b:k[1],m:'stal',z:'rece'}]})];
/* Ustawia hantel w zadanym kierunku, a dłoń i łokieć zostawia tam, gdzie wynikają z podanych kątów (os: kierunek dla prawej ręki; bez niego zostaje obecny). */
const trzymaj=(ang,os,waga,prev)=>{const w=swiat2(solve(ang),[0,0,0]), p=palm(w), e=w.p[ix.get('forearm_r')], x=ARM.map(([j,d])=>ang[j+'_r'][d]||0), along=p.along.clone().normalize().lerp(new V(...os).normalize(),waga).normalize();
  const g=reach(ang,[0,0,0],p.at,along,e,prev||x,x); return {stoi:1,root:[0,0,0],ang:g.angles,x:g.x,miss:g.miss,tilt:g.tilt}};
/* ---- pomoce do ćwiczeń na ławce i maszynach ---- */
function lm(res,x0,krok=12){ /* Levenberg–Marquardt dla dowolnej liczby kątów */
  const n=x0.length, cost=r=>r.reduce((s,v)=>s+v*v,0); let x=[...x0], mu=1, r=res(x), c=cost(r);
  for(let k=0;k<200;k++){
    const D=x.map((_,i)=>{const y=[...x]; y[i]+=.05; return res(y).map((v,m)=>(v-r[m])/.05)}), A=D.map((a,i)=>D.map((b,j)=>a.reduce((s,v,m)=>s+v*b[m],0)+(i===j?mu*.01:0))), g=D.map(a=>-a.reduce((s,v,m)=>s+v*r[m],0));
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const f=A[j][i]/A[i][i]; for(let m=i;m<n;m++)A[j][m]-=f*A[i][m]; g[j]-=f*g[i]}
    const s=Array(n); for(let i=n-1;i>=0;i--)s[i]=(g[i]-A[i].reduce((t,v,m)=>m>i?t+v*s[m]:t,0))/A[i][i];
    const y=x.map((v,i)=>v+clamp(s[i],-krok,krok)), ry=res(y), cy=cost(ry); if(cy<c){const d=c-cy; x=y;r=ry;c=cy;mu=Math.max(1e-3,mu/3); if(d<1e-9)break}else{mu*=4; if(mu>1e9)break}
  } return x;
}
const staw=(ang,root,n,stoi)=>swiat2(solve(Object.keys(ang).some(k=>/_r$/.test(k))?ang:both(ang)),root,stoi).p[ix.get(n)].clone();
const biodro=(ang,cel)=>{const h=staw(ang,[0,0,0],'thigh_r'); return [0,cel[1]-h.y,cel[2]-h.z]}; /* przesunięcie postaci, przy którym biodra są w zadanym punkcie */
const obroc=(st,root,p)=>new V(...p).applyAxisAngle(new V(1,0,0),st*rad).add(v3(root)).toArray(); /* punkt ciała w pozie spoczynkowej -> miejsce po pochyleniu */
const os=(o,st)=>new Q().setFromAxisAngle(v3(o),st*rad).toArray();
/* Stopa płasko na podłodze: kąty nogi dla kostki w zadanym punkcie, palce o tyle stopni na zewnątrz. */
const LEG=[['thigh','flexion'],['thigh','abduction'],['thigh','rotation'],['shin','flexion'],['foot','dorsiflexion'],['foot','inversion']];
function noga(ang,root,kostka,palce,x0,kolano=-.02){
  const poz=x=>{const a={}; LEG.forEach(([j,d],i)=>{(a[j]||(a[j]={}))[d]=x[i]}); return a}, cel=new Q().setFromAxisAngle(new V(0,1,0),-palce*rad).invert(), st=[60,15,5,80,5,0];
  const res=x=>{const w=swiat2(solve(both({...ang,...poz(x)})),root), f=ix.get('foot_r'), q=w.r[f].clone().multiply(cel), z=q.w<0?-1:1, r=w.p[f].clone().sub(v3(kostka)).multiplyScalar(400).toArray();
    r.push(q.x*z*60,q.y*z*14,q.z*z*60,(w.p[ix.get('shin_r')].x-kostka[0]+kolano)*150); LEG.forEach(([j,d],i)=>{const [lo,hi]=J[ix.get(j+'_r')].limits[d].limit; r.push(Math.max(0,x[i]-hi+2,lo+2-x[i])*4,(x[i]-st[i])*(i===2?.02:.004))}); return r};
  const x=lm(res,x0||st), m=swiat2(solve(both({...ang,...poz(x)})),root).p[ix.get('foot_r')].distanceTo(v3(kostka))*1000; if(m>4)console.log('  stopa mija cel o '+m.toFixed(0)+' mm',x.map(v=>v.toFixed(0)).join(' '));
  return {ang:poz(x),x};
}
const chwyt=(base,root,cel,along,lokiec,x0,wol,stoi)=>{const g=reach(base,root,cel,along,lokiec,x0,wol); return {...(stoi?{stoi:1}:{}),root,ang:g.angles,x:g.x,miss:g.miss,tilt:g.tilt}};
const wznios=(P,D0,D,c)=>{const l=v3(P).distanceTo(D); if(D0)return Math.max(0,l-v3(P).distanceTo(v3(D0))); c.l0=c.l0===undefined?l:c.l0; return Math.max(0,l-c.l0)};
/* słup ze stosem ciężarów; z: gdzie stoi (minus = za postacią) */
const KOLUMNA=(z,h=2.25)=>{const s=Math.sign(z), p=z>0?{przod:1}:{}, w=z-s*.09; return [...[-.2,.2].map(x=>({size:[.06,h,.06],at:[x,h/2,z],m:'rama',...p})),{size:[.46,.06,.06],at:[0,h,z],m:'rama',...p},{size:[.56,.045,.12],at:[0,.0225,z],m:'rama',...p},...[-.09,.09].map(x=>({r:.011,a:[x,.04,w],b:[x,h,w],m:'stal',...p})),
  ...Array.from({length:6},(_,i)=>({size:[.3,.03,.12],at:[0,.09+i*.034,w],m:'plyta',...p})),...Array.from({length:6},(_,i)=>({size:[.3,.03,.12],at:[0,.30+i*.034,w],m:'plyta',z:'stos',...p})),{r:.004,a:[0,h-.05,w],b:[0,.5,w],m:'linka',z:'linkaStosu',...p}]};
/* wysięgnik z górnym kółkiem wyciągu i linką do drążka */
const GORA=(z,k)=>[{size:[.07,.07,z-k+.05],at:[0,2.27,(z+k)/2],m:'rama'},{r:.05,a:[-.015,2.2,k+.03],b:[.015,2.2,k+.03],m:'guma'},{r:.055,f:.004,a:[-.016,2.2,z-.14],b:[.016,2.2,z-.14],m:'guma'},{r:.004,a:[0,2.16,k],b:[0,0,0],m:'linka',z:'linka'}];
const SIEDZISKO=z=>[{size:[.34,.075,.38],at:[0,.385,z],m:'skaj',zaokr:.03},{size:[.07,.35,.07],at:[0,.18,z],m:'rama'},{size:[.42,.045,.07],at:[0,.0225,z+.02],m:'rama'}];
/* rozpiętki: ramiona obracają się nad barkami wokół pionowej osi, uchwyty wiszą na wysokości barków; s: po której stronie stoi słup */
const RB=.56, OSB=[-.2,1.53,-.02], MOTYL=(s,d=.55)=>[{r:.024,a:[0,0,0],b:[-RB,0,0],m:'rama',z:'ram'},{r:.018,a:[-RB,.012,0],b:[-RB,-.46,0],m:'rama',z:'ram'},{r:.0175,a:[-RB,-.46,0],b:[-RB,-.64,0],m:'guma',z:'ram'},{r:.036,f:.005,a:[0,-.045,0],b:[0,.05,0],m:'guma',z:'ram'},
  {size:[.5,.06,.07],at:[0,1.60,-.02],m:'rama'},{size:[.07,.06,d],at:[0,1.60,s*d/2],m:'rama'},{size:[.07,.05,d],at:[0,.03,s*d/2],m:'rama'},...KOLUMNA(s*d,1.63)];
const motyl=(c,fi,cialo,b,prev,u)=>{const root=biodro(cialo,b), L=noga(cialo,root,[-.21,.085,.36],10,c.n); c.n=L.x; const base=both({...GRIP,...cialo,...L.ang}), k=(f,l)=>[-Math.cos(f*rad)*l,Math.sin(f*rad)*l], [x,z]=k(fi,RB), sh=staw(base,root,'upper_arm_r'), [ex,ez]=k(fi-13,.27), e=new V(sh.x+ex,sh.y-.02,sh.z+ez); e.wy=9;
  return {...chwyt(base,root,new V(OSB[0]+x,.98,OSB[2]+z),new V(0,-1,0),e,prev||(u<.5?[0,85,0,20,-80,0,0]:[88,0,0,20,-80,0,0]),[mix(0,88,u),mix(85,0,u),0,20,-80,0,0]),bar:[0,0,0],stos:.2*u,ram:[...OSB,...os([0,1,0],fi)]}};
const CW={
  wznosy:{czas:[1.3,.35,1.9,.35],kamera:[28,8,3.85,.90,.06],
    klatka(u){
      const a=mix(9,87,u);
      return {stoi:1,root:[0,0,0],ang:both({...GRIP,upper_arm:{horizontal:mix(4,16,u),abduction:a,flexion:mix(3,0,u),rotation:0},scapula:{elevation:mix(0,3,u)},
        forearm:{flexion:mix(14,18,u)},radius:{supination:mix(-72,-80,u)},hand:{flexion:0,deviation:0}})}},
    sprzet:[{r:.0135,a:-.062,b:.062,m:'stal',z:'rece'},{r:.047,f:.009,a:-.13,b:-.065,m:'guma',z:'rece'},{r:.047,f:.009,a:.065,b:.13,m:'guma',z:'rece'},{r:.02,a:-.134,b:-.13,m:'stal',z:'rece'},{r:.02,a:.13,b:.134,m:'stal',z:'rece'}]},

  bich:{czas:[1.2,.35,1.8,.35],kamera:[32,8,3.85,.90,.06],
    klatka(u,prev){
      const s=clamp(u/.6,0,1), obrot=s*s*(3-2*s); /* dłoń obraca się w pierwszej części ruchu */
      return trzymaj(both({...GRIP,upper_arm:{horizontal:0,abduction:mix(9,7,u),flexion:mix(-2,16,u),rotation:mix(0,-4,u)},scapula:{elevation:mix(0,1,u)},
        forearm:{flexion:mix(12,132,u)},radius:{supination:mix(-78,-6,obrot)},hand:{flexion:mix(0,6,u),deviation:0}}),[-1,.12,.1],obrot,prev)},
    sprzet:HANTEL()},

  wznosyp:{czas:[1.3,.35,1.9,.35],kamera:[30,8,3.85,.90,.12],
    klatka(u,prev){
      return trzymaj(both({...GRIP,upper_arm:{horizontal:mix(30,4,u),abduction:mix(7,4,u),flexion:mix(15,88,u),rotation:mix(10,0,u)},scapula:{elevation:mix(0,2,u)},
        forearm:{flexion:mix(16,12,u)},radius:{supination:mix(-150,-155,u)},hand:{flexion:0,deviation:0}}),[-1,.05,-.12],1,prev)},
    sprzet:HANTEL()},

  ohphs:{czas:[1.3,.35,1.8,.35],kamera:[28,6,4.2,1.02,.03],
    klatka(u,prev){
      const base=both({...GRIP,scapula:{elevation:mix(0,8,u)}}), x=-mix(.37,.225,Math.pow(u,1.3)), y=mix(1.47,2.01,u);
      const g=reach(base,[0,0,0],new V(x,y,mix(.05,.0,u)),new V(-1,0,0),new V(mix(-.40,-.27,u),0,mix(.07,.03,u)),prev||[20,45,0,120,-150,0,0],[mix(20,60,u),mix(45,130,u),0,mix(125,15,u),-150,0,0]);
      return {stoi:1,root:[0,0,0],ang:g.angles,x:g.x,miss:g.miss,tilt:g.tilt}},
    sprzet:HANTEL()},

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
Object.assign(CW,{
  /* ---- ławka ---- */
  plaska:{czas:[1.2,.3,1.9,.35],kamera:[50,16,3.7,.56,.10],
    klatka(u,prev){
      const w0={root:{flexion:-90},scapula:{protraction:mix(-12,-4,u)},neck_01:{flexion:-6},head:{flexion:-8}}, root=[0,.583,1.1], L=noga({...w0},root,[-.25,.085,.66],8,this.n); this.n=L.x;
      const base=both({...GRIP,...w0,...L.ang}), sh=staw(base,root,'upper_arm_r'), e=new V(mix(-.435,-.235,u),mix(.47,.82,u),sh.z+mix(.13,.03,u)); e.wy=6;
      return chwyt(base,root,new V(mix(-.415,-.15,Math.pow(u,1.2)),mix(.765,1.125,u),sh.z+mix(.12,.03,u)),new V(-.95,0,.3),e,prev||[10,60,0,100,-150,0,0],[mix(5,88,u),mix(60,8,u),0,mix(100,12,u),-150,0,0])},
    sprzet:[...HANTEL(.055,.08),{size:[.29,.075,1.08],at:[0,.39,-.17],m:'skaj',zaokr:.03},{size:[.07,.06,1.0],at:[0,.325,-.17],m:'rama'},...[-.55,.22].flatMap(z=>[{size:[.06,.30,.06],at:[0,.165,z],m:'rama'},{size:[.42,.045,.07],at:[0,.0225,z],m:'rama'}]),{size:[.05,.045,.74],at:[0,.03,-.165],m:'rama'}]},

  skos:{czas:[1.2,.3,1.9,.35],kamera:[46,13,3.75,.66,.09],
    klatka(u,prev){
      const w0={root:{flexion:-60},scapula:{protraction:mix(-12,-4,u)},neck_01:{flexion:-2},head:{flexion:-6}}, root=biodro({...w0},[0,.55,.19]), L=noga(w0,root,[-.24,.085,.66],8,this.n); this.n=L.x;
      const base=both({...GRIP,...w0,...L.ang}), sh=staw(base,root,'upper_arm_r'), e=new V(mix(-.435,-.235,u),sh.y+mix(-.13,.26,u),sh.z+mix(.09,.03,u)); e.wy=6;
      return chwyt(base,root,new V(mix(-.415,-.15,Math.pow(u,1.2)),sh.y+mix(.17,.565,u),sh.z+mix(.12,.04,u)),new V(-.95,0,.3),e,prev||[20,60,0,110,-150,0,0],[mix(20,110,u),mix(55,15,u),0,mix(110,12,u),-150,0,0])},
    sprzet:()=>{const r=biodro({root:{flexion:-60}},[0,.55,.19]), p=(y,z)=>obroc(-60,r,[0,y,z]); return [...HANTEL(.055,.08),{size:[.29,.86,.075],at:p(1.30,-.195),obrot:[-60,0,0],m:'skaj',zaokr:.03},{size:[.07,.72,.05],at:p(1.29,-.255),obrot:[-60,0,0],m:'rama'},
      {size:[.32,.075,.36],at:[0,.405,.25],obrot:[-12,0,0],m:'skaj',zaokr:.03},{size:[.07,.33,.07],at:[0,.2,.2],m:'rama'},{size:[.05,.045,1.0],at:[0,.03,-.17],m:'rama'},{size:[.42,.045,.07],at:[0,.0225,.3],m:'rama'},{size:[.42,.045,.07],at:[0,.0225,-.62],m:'rama'},{r:.022,a:[0,.05,-.55],b:p(1.42,-.27),m:'rama'}]}},

  vraise:{czas:[1.4,.5,2.0,.35],kamera:[135,20,3.85,.72,.04],
    klatka(u,prev){
      const w0={root:{flexion:45},scapula:{elevation:mix(0,-4,u),protraction:mix(10,-8,u)},neck_01:{flexion:mix(-4,-8,u)},head:{flexion:mix(-4,-10,u)}}, root=biodro(w0,[0,.845,-.17]), L=noga(w0,root,[-.15,.085,-.40],6,this.n); this.n=L.x;
      const base=both({...GRIP,...w0,...L.ang}), sh=staw(base,root,'upper_arm_r'), a=mix(0,1,u), k=new V(0,Math.cos(45*rad),Math.sin(45*rad)), t=new V(0,-Math.sin(45*rad),Math.cos(45*rad));
      const d0=new V(-.06,-1,.12).normalize(), d1=new V(-.52,0,0).addScaledVector(k,.85).addScaledVector(t,.03).normalize(), d=new V().copy(d0).applyQuaternion(new Q().slerp(new Q().setFromUnitVectors(d0,d1),a)).normalize();
      const kc=new V(0,0,1).lerp(t.clone().negate(),a), kciuk=kc.addScaledVector(d,-kc.dot(d)).normalize(), e=sh.clone().addScaledVector(d,.275); e.wy=12;
      return chwyt(base,root,sh.clone().addScaledVector(d,.565),kciuk.negate(),e,prev||[45,5,0,12,-90,0,0],[mix(45,150,u),mix(5,35,u),0,10,-90,0,0])},
    sprzet:()=>{const r=biodro({root:{flexion:45}},[0,.845,-.17]), p=(y,z)=>obroc(45,r,[0,y,z]); return [...HANTEL(.038,.05),{size:[.27,.60,.075],at:p(1.13,.172),obrot:[45,0,0],m:'skaj',zaokr:.03},{size:[.07,.5,.05],at:p(1.13,.232),obrot:[45,0,0],m:'rama'},{r:.024,a:p(1.24,.25),b:[0,.05,.42],m:'rama'},{r:.024,a:p(.95,.25),b:[0,.05,.12],m:'rama'},
      {size:[.05,.045,.72],at:[0,.03,.25],m:'rama'},{size:[.42,.045,.07],at:[0,.0225,.6],m:'rama'},{size:[.36,.045,.07],at:[0,.0225,-.08],m:'rama'}]}},

  /* ---- wyciąg ---- */
  triceps:{czas:[1.1,.4,1.7,.3],kamera:[128,9,4.1,1.0,.2],
    klatka(u,prev){
      const base=both({...GRIP,pelvis:{flexion:9},spine_03:{flexion:3},neck_01:{flexion:-3},head:{flexion:-4},scapula:{elevation:-2}}), root=[0,0,-.06], sh=staw(base,root,'upper_arm_r',1), e=new V(sh.x-.055,sh.y-.268,sh.z+.015); e.wy=12;
      const bar=new V(0,mix(1.47,1.045,u),mix(.36,.30,u)), h=new V(mix(-.075,-.205,Math.pow(u,1.6)),mix(1.215,.835,u),mix(.285,.17,u)), al=new V(mix(-.15,-.3,u),mix(-.9,-.35,u),mix(-.35,-.88,u)).normalize();
      return {...chwyt(base,root,h,al,e,prev||[10,5,0,95,-80,0,0],[10,5,0,mix(95,10,u),-80,0,0],1),bar:bar.toArray(),stos:.0+wznios([0,2.16,.46],[0,1.47,.36],bar)}},
    sprzet:()=>[{r:.0135,a:-.05,b:.07,m:'skaj',z:'rece'},{r:.021,f:.006,a:.055,b:.085,m:'guma',z:'rece'},{r:.0115,t:-.05,z:'lina',a:[0,0,0],b:[0,1,0],m:'skaj'},{r:.016,f:.005,a:[0,-.012,0],b:[0,.035,0],m:'stal',z:'drazek'},...KOLUMNA(.98),...GORA(.98,.46)]},

  biceps:{czas:[1.2,.35,1.8,.35],kamera:[38,8,4.1,.95,.2],
    klatka(u,prev){
      const base=both({...GRIP,scapula:{elevation:mix(0,1,u),protraction:-4},neck_01:{flexion:2}}), root=[0,0,-.05], sh=staw(base,root,'upper_arm_r',1), e=new V(sh.x-.05,sh.y-.268,sh.z+mix(.03,.05,u)); e.wy=12;
      const f=mix(16,128,u)*rad, bar=new V(0,e.y-.305*Math.cos(f),e.z+.305*Math.sin(f)); 
      return {...chwyt(base,root,new V(-.20,bar.y,bar.z),new V(1,0,0),e,prev||[5,5,0,15,0,0,0],[5,5,0,mix(15,125,u),0,0,0],1),bar:bar.toArray(),stos:wznios([0,.16,.62],null,bar,this)}},
    sprzet:()=>[{r:.0135,a:[-.31,0,0],b:[.31,0,0],m:'stal',z:'drazek'},...[-1,1].map(s=>({r:.0175,a:[s*.27,0,0],b:[s*.13,0,0],m:'guma',z:'drazek'})),{r:.004,a:[0,.16,.62],b:[0,0,0],m:'linka',z:'linka'},{r:.05,a:[-.015,.12,.63],b:[.015,.12,.63],m:'guma'},{size:[.09,.08,.36],at:[0,.09,.80],m:'rama'},...KOLUMNA(.98)]},

  /* ---- maszyny ---- */
  rozpkl:{czas:[1.3,.45,1.9,.3],kamera:[30,14,4.0,.80,-.02],
    klatka(u,prev){const fi=mix(6,102,u); return motyl(this,fi,{scapula:{protraction:mix(-10,14,u)}},[0,.53,.0],prev,u)},
    sprzet:()=>[...SIEDZISKO(.02),{size:[.30,.62,.08],at:[0,.86,-.168],m:'skaj',zaokr:.03},{size:[.07,1.52,.07],at:[0,.78,-.31],m:'rama'},...MOTYL(-1)]},
  rozpodw:{czas:[1.3,.45,1.9,.3],kamera:[150,15,4.0,.80,.02],
    klatka(u,prev){const fi=mix(98,-10,u); return motyl(this,fi,{scapula:{protraction:mix(12,-14,u)}},[0,.53,.0],prev,1-u)},
    sprzet:()=>[...SIEDZISKO(-.03),{size:[.26,.36,.08],at:[0,.93,.17],m:'skaj',zaokr:.03},{size:[.06,.06,.50],at:[0,.95,.45],m:'rama',przod:1},...MOTYL(1,.72)]},
  wioslo:{czas:[1.2,.45,1.8,.3],kamera:[142,13,4.0,.72,.22],
    klatka(u,prev){
      const w0={scapula:{protraction:mix(18,-16,u),elevation:mix(2,-3,u)},spine_04:{flexion:mix(2,-4,u)},spine_05:{flexion:mix(2,-4,u)},neck_01:{flexion:mix(-3,2,u)}}, root=biodro(w0,[0,.53,0]), L=noga(w0,root,[-.17,.085,.30],8,this.n); this.n=L.x;
      const base=both({...GRIP,...w0,...L.ang}), sh=staw(base,root,'upper_arm_r'), a=mix(3,-29,u), P=new V(-.27,.17,.52), l=.77, up=new V(0,Math.cos(a*rad),Math.sin(a*rad)), e=new V(mix(-.27,-.33,u),mix(.94,.79,u),mix(.26,-.14,u)); e.wy=9;
      return {...chwyt(base,root,P.clone().addScaledVector(up,l),up.clone().negate(),e,prev||[75,0,0,15,-80,0,0],[mix(75,-15,u),mix(0,15,u),0,mix(15,95,u),-80,0,0]),bar:[0,0,0],stos:.17*u,ram:[...P.toArray(),...os([1,0,0],a)]}},
    sprzet:()=>[...SIEDZISKO(-.03),{size:[.26,.36,.08],at:[0,.90,.17],m:'skaj',zaokr:.03},{size:[.06,.78,.06],at:[0,.44,.262],m:'rama'},{size:[.06,.06,.75],at:[0,.06,.62],m:'rama'},
      {r:.019,a:[-.085,0,0],b:[-.085,.60,0],m:'rama',z:'ram'},{r:.019,a:[-.085,.60,0],b:[0,.685,0],m:'rama',z:'ram'},{r:.0165,a:[0,.685,0],b:[0,.85,0],m:'guma',z:'ram'},{r:.035,f:.005,a:[-.12,0,0],b:[-.05,0,0],m:'guma',z:'ram'},{r:.018,a:[-.33,.17,.52],b:[.33,.17,.52],m:'stal'},...KOLUMNA(1.05,1.45)]},
  wznosym:{czas:[1.2,.4,1.9,.3],kamera:[26,11,4.0,.80,-.02],
    klatka(u){
      const w0={scapula:{elevation:mix(0,3,u)}}, root=biodro(w0,[0,.53,0]), L=noga(w0,root,[-.17,.085,.42],8,this.n); this.n=L.x;
      const ang=both({...GRIP,...w0,...L.ang,upper_arm:{horizontal:mix(0,8,u),abduction:mix(10,86,u),flexion:mix(4,0,u),rotation:0},forearm:{flexion:88},radius:{supination:-80},hand:{flexion:0,deviation:0}});
      const s=staw(ang,root,'upper_arm_r'), e=staw(ang,root,'forearm_r'), b=Math.atan2(s.x-e.x,s.y-e.y)/rad;
      return {root,ang,bar:[0,0,0],stos:.2*u,ram:[s.x,s.y,0,...os([0,0,1],-b)]}},
    sprzet:()=>[...SIEDZISKO(.02),{size:[.26,.62,.08],at:[0,.86,-.168],m:'skaj',zaokr:.03},{size:[.07,1.3,.07],at:[0,.65,-.42],m:'rama'},{size:[.5,.06,.06],at:[0,1.0,-.42],m:'rama'},{size:[.07,.06,.6],at:[0,.06,-.2],m:'rama'},
      {r:.04,f:.006,a:[0,0,-.40],b:[0,0,-.30],m:'guma',z:'ram'},{r:.018,a:[0,0,-.33],b:[-.075,-.255,-.33],m:'rama',z:'ram'},{r:.016,a:[-.075,-.255,-.34],b:[-.075,-.255,.27],m:'stal',z:'ram'},{r:.04,f:.012,a:[-.09,-.255,-.06],b:[-.09,-.255,.17],m:'skaj',z:'ram'},{r:.013,a:[-.075,-.255,.265],b:[.035,-.252,.283],m:'stal',z:'ram'},{r:.0145,a:-.055,b:.068,m:'guma',z:'rece'},...KOLUMNA(-.72,1.45)]},
  podciag:{czas:[1.4,.4,2.1,.3],kamera:[150,7,5.0,1.18,.12],
    klatka(u,prev){
      const lean=mix(-2,-8,u), w0={pelvis:{flexion:lean},spine_04:{flexion:mix(0,-4,u)},spine_05:{flexion:mix(0,-4,u)},neck_01:{flexion:mix(-6,0,u)},head:{flexion:mix(-10,0,u)},scapula:{elevation:mix(6,-7,u),protraction:mix(4,-12,u)},thigh:{flexion:8+lean,abduction:4},shin:{flexion:mix(92,92,u)},foot:{dorsiflexion:-38}};
      const y=.43*u, kol=[-.115,.52,.03], b0=both({...GRIP,...w0}), k0=staw(b0,[0,0,0],'shin_r'), root=[0,kol[1]+y-k0.y,kol[2]-k0.z], sh=staw(b0,root,'upper_arm_r');
      return {...chwyt(b0,root,new V(-.37,1.93,.17),new V(-1,0,0),Object.assign(new V(mix(-.33,-.37,u),mix(1.65,1.62,u),sh.z+mix(.09,.07,u)),{wy:9}),prev||[130,40,-20,20,-150,0,0],[mix(130,25,u),mix(45,40,u),0,mix(15,115,u),-150,0,0]),bar:[0,y,0],stos:.22*(1-u)}},
    sprzet:()=>[{r:.015,a:[-.5,1.93,.17],b:[.5,1.93,.17],m:'stal'},...[-1,1].flatMap(s=>[{r:.0195,a:[s*.46,1.93,.17],b:[s*.28,1.93,.17],m:'guma'},{r:.018,a:[s*.5,1.93,.17],b:[s*.3,2.05,.72],m:'rama',przod:1}]),
      {size:[.44,.07,.42],at:[0,.424,-.10],m:'skaj',zaokr:.03,z:'drazek'},{size:[.07,.05,.80],at:[0,.365,.28],m:'rama',z:'drazek'},{size:[.40,.12,.07],at:[0,.365,.70],m:'rama',z:'drazek',przod:1},...[-.25,.25].map(x=>({size:[.06,2.2,.06],at:[x,1.1,.76],m:'rama',przod:1})),{size:[.56,.06,.06],at:[0,2.17,.76],m:'rama',przod:1},...[-.25,.25].map(x=>({size:[.05,.045,1.1],at:[x*1.15,.0225,.25],m:'rama'})),{size:[.62,.045,.06],at:[0,.0225,-.27],m:'rama'},...KOLUMNA(1.0,1.9)]}
});
for(const c of Object.values(CW))if(typeof c.sprzet==='function')c.sprzet=c.sprzet();

const r4=x=>Math.round(x*1e4)/1e4, wynik={};
for(const [id,c] of Object.entries(CW)){
  const fr=[]; let prev=null, miss=0, tilt=0, poza=[];
  for(let i=0;i<=N;i++){const k=c.klatka(i/N,prev); prev=k.x||null; miss=Math.max(miss,k.miss||0); tilt=Math.max(tilt,k.tilt||0);
    for(const [j,a] of Object.entries(k.ang))for(const [d,x] of Object.entries(a)){const l=J[ix.get(j)].limits[d]; if(l&&(x<l.limit[0]-.5||x>l.limit[1]+.5))poza.push(j+'.'+d+' '+x.toFixed(0))}
    fr.push({q:lokalne(swiat2(solve(k.ang),k.root,k.stoi).r),root:k.root,bar:k.bar,x:k.x,stos:k.stos,ram:k.ram})}
  const stale={}, ruch={};
  J.forEach((j,i)=>{const a=fr.map(f=>f.q[i]); for(let n=1;n<a.length;n++)if(a[n].dot(a[n-1])<0)a[n].set(-a[n].x,-a[n].y,-a[n].z,-a[n].w);
    const same=a.every(q=>Math.abs(q.dot(a[0]))>1-1e-7), arr=q=>[q.x,q.y,q.z,q.w].map(r4);
    if(same){if(Math.abs(a[0].w)<1-1e-7)stale[j.name]=arr(a[0])}else ruch[j.name]=a.flatMap(arr)});
  wynik[id]={czas:c.czas,kamera:c.kamera,...(c.podloga?{podloga:c.podloga}:{}),klatki:N+1,stale,ruch,root:fr.flatMap(f=>f.root.map(r4)),...(fr[0].bar?{drazek:fr.flatMap(f=>f.bar.map(r4))}:{}),...(fr[0].stos!==undefined?{stos:fr.map(f=>r4(f.stos))}:{}),...(fr[0].ram?{ram:fr.flatMap(f=>f.ram.map(r4))}:{}),sprzet:c.sprzet};
  console.log(id,'ruchomych stawów '+Object.keys(ruch).length,'dłoń od drążka maks. '+miss.toFixed(1)+' mm, '+tilt.toFixed(1)+'°',poza.length?'POZA ZAKRESEM '+[...new Set(poza)].join(', '):'');
  if(process.env.DBG&&fr[0].x)fr.forEach((f,i)=>i%4||console.log(i,f.x.map(v=>v.toFixed(0)).join(' ')));
}
fs.writeFileSync(new URL('ruchy.json',out),JSON.stringify({kosci:J.map((j,i)=>[j.name,j.parent,...O2[i].toArray().map(r4)]),dlon:{offset:PALM.offset,os:PALM.along},cwiczenia:wynik}));

