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
  minr('thigh','shin'); minr('shin','foot','thigh'); /* stopy zostają jak u postaci: szkielet źródłowy stoi ze stopami rozchylonymi o ok. 20° bardziej („kaczka”) */
}
J.forEach((j,i)=>{if(j.ease){const o=j.ease.of, pr=J[i].parent; A[i].slerpQuaternions(A[J[o].parent],A[o],j.ease.share)}});
const NOGI=/^(thigh|shin|foot|toes)/;
/* osie kostki i palców obrócone tak, żeby zginały stopę wzdłuż stopy postaci, a nie rozchylonej stopy szkieletu */
const SKRET=J.map((j,i)=>{const m=/^(foot|toes)(_[rl])$/.exec(j.name); if(!m)return null; const [a,b]=od('foot'+m[2],'toes'+m[2]), y=d=>Math.atan2(d.x,d.z); return new Q().setFromAxisAngle(new V(0,1,0),y(a)-y(b))});
function swiat2(q0,root,stoi){const q=q0.map((x,i)=>SKRET[i]?SKRET[i].clone().multiply(x).multiply(SKRET[i].clone().invert()):x), w=world(q,[0,0,0]), R=[],p=[]; J.forEach((j,i)=>{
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

const palce=w=>uv(P2[HR],P2[ix.get('middle_01_r')]).applyQuaternion(w.r[HR]); /* dokąd wskazują palce prawej dłoni */
/* Dłoń ma trzymać drążek: szuka kątów prawej ręki, zaczynając od poprzedniej klatki (Levenberg–Marquardt). */
const ARM=[['upper_arm','flexion'],['upper_arm','abduction'],['upper_arm','rotation'],['forearm','flexion'],['radius','supination'],['hand','flexion'],['hand','deviation']];
function reach(base,root,target,along,elbow,x0,prefer){
  const pose=x=>{const a={}; ARM.forEach(([j,d],i)=>{(a[j]||(a[j]={}))[d]=x[i]}); return {...base,...both(a)}};
  const res=x=>{const w=swiat2(solve(pose(x)),root), p=palm(w), e=w.p[ix.get('forearm_r')], c=p.along.clone().cross(along), r=[];
    if(elbow.podloga){ /* dłoń płasko na podłodze: kłykcie i nadgarstek na stałej wysokości, palce w zadaną stronę */
      const y=n=>w.p[ix.get(n+'_r')].y, f=uv(w.p[HR],w.p[ix.get('middle_01_r')]); r.push((p.at.x-target.x)*400,(p.at.z-target.z)*400,(y('index_01')-elbow.podloga[0])*400,(y('little_01')-elbow.podloga[0])*400,(w.p[HR].y-elbow.podloga[1])*400,(f.x-elbow.palce.x)*20,(e.x-elbow.x)*(elbow.wx||12),(e.y-elbow.y)*(elbow.wy||0),(e.z-elbow.z)*(elbow.wx||12))}
    else r.push(...p.at.sub(target).multiplyScalar(400).toArray(),...c.multiplyScalar(elbow.wp||30).toArray(),p.along.dot(along)<0?10:0,(e.x-elbow.x)*(elbow.wx||12),(e.y-elbow.y)*(elbow.wy||0),(e.z-elbow.z)*(elbow.wx||12));
    if(elbow.palce&&!elbow.podloga){const f=palce(w), a=p.along.clone().normalize(); r.push(...f.addScaledVector(a,-f.dot(a)).normalize().sub(elbow.palce).multiplyScalar(elbow.wp||30).toArray())};
    ARM.forEach(([j,d],i)=>{const [lo,hi]=J[ix.get(j+'_r')].limits[d].limit; r.push(Math.max(0,x[i]-hi+3,lo+3-x[i])*4,(x[i]-prefer[i])*(j==='hand'&&!elbow.palce?elbow.wn||.03:elbow.reg&&(i===2||i===4)?elbow.reg:.004))}); return r};
  if(elbow.wiele){const b=[-60,0,60].flatMap(o=>[-150,-100,-50].map(s=>{const y=[...x0]; y[2]=o;y[4]=s; return reach(base,root,target,along,Object.assign(elbow.clone(),{wy:elbow.wy,wx:elbow.wx,palce:elbow.palce,wp:elbow.wp,reg:elbow.reg,podloga:elbow.podloga,wn:elbow.wn}),y,prefer)})); return b.reduce((a,b)=>b.koszt<a.koszt?b:a)}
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
  return {koszt:c,x,angles:pose(x),miss:p.at.distanceTo(target)*1000,tilt:Math.acos(clamp(p.along.dot(along),-1,1))/rad};
}

/* ================= ćwiczenia =================
   klatka(u): u=0 początek ruchu, u=1 koniec. Zwraca kąty, przesunięcie postaci i pozycję ruchomego sprzętu.
   czas: ruch, zatrzymanie, powrót, przerwa (s). kamera: [obrót °, wysokość °, odległość m, środek y, środek z].
   sprzęt: walec {r,a,b} albo klocek {size,at}; m: 'stal'|'guma'|'skaj'|'linka'; z: 'rece' (w dłoniach), 'drazek', 'stos' (jadą z ruchem), 'linka' (koniec b na drążku), 'linkaStosu' (koniec b na stosie), 'ram' (ramię maszyny: część prawej strony, lewa powstaje jako odbicie, a przy strona:'r' nie powstaje; położenie i obrót co klatkę z pola ram), 'lina' (od karabinka do dłoni), 'brama' (linka z kółka a do uchwytu w dłoni, po obu stronach). strona:'r': tylko w prawej dłoni. obrot: pochylenie klocka w stopniach. przod: znika, gdy patrzymy z przodu, bo zasłaniałby sylwetkę. */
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
/* Stopa płasko na podłodze: kąty nogi dla kostki w zadanym punkcie; palce = skręt stopy na zewnątrz w stopniach (naturalnie 5–15, na podpórkach prawie prosto). */
const LEG=[['thigh','flexion'],['thigh','abduction'],['thigh','rotation'],['shin','flexion'],['foot','dorsiflexion'],['foot','inversion'],['shin','rotation']];
const STOPA=9; /* o tyle stopnia na zewnątrz stoją stopy postaci w spoczynku */
function noga(ang,root,kostka,palce,x0,kolano=-.02,pochyl=0){
  const poz=x=>{const a={}; LEG.forEach(([j,d],i)=>{(a[j]||(a[j]={}))[d]=x[i]}); return a}, cel=new Q().setFromAxisAngle(new V(0,1,0),(STOPA-palce)*rad).multiply(new Q().setFromAxisAngle(new V(1,0,0),pochyl*rad)).invert(), st=[60,15,5,80,5,0,0]; x0=x0&&[...x0,0].slice(0,7);
  const res=x=>{const w=swiat2(solve(both({...ang,...poz(x)})),root), f=ix.get('foot_r'), q=w.r[f].clone().multiply(cel), z=q.w<0?-1:1, r=w.p[f].clone().sub(v3(kostka)).multiplyScalar(400).toArray();
    r.push(q.x*z*60,q.y*z*45,q.z*z*60,(w.p[ix.get('shin_r')].x-kostka[0]+kolano)*80); LEG.forEach(([j,d],i)=>{const [lo,hi]=J[ix.get(j+'_r')].limits[d].limit; r.push(Math.max(0,x[i]-hi+2,lo+2-x[i])*4,(x[i]-st[i])*(i===2||i===6?.02:.004))}); return r};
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
const motyl=(c,fi,cialo,b,prev,u)=>{const root=biodro(cialo,b), L=noga(cialo,root,[-.21,.085,.36],14,c.n); c.n=L.x; const base=both({...GRIP,...cialo,...L.ang}), k=(f,l)=>[-Math.cos(f*rad)*l,Math.sin(f*rad)*l], [x,z]=k(fi,RB), sh=staw(base,root,'upper_arm_r'), [ex,ez]=k(fi-13,.27), e=new V(sh.x+ex,sh.y-.02,sh.z+ez); e.wy=9;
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
      return trzymaj(both({...GRIP,upper_arm:{horizontal:0,abduction:mix(9,7,u),flexion:mix(-2,24,u),rotation:mix(0,-4,u)},scapula:{elevation:mix(0,1,u)},
        forearm:{flexion:mix(12,119,u)},radius:{supination:mix(-78,-6,obrot)},hand:{flexion:mix(0,6,u),deviation:0}}),[-1,.12,.1],obrot,prev)},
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
        thigh:{flexion:90+lean,abduction:14,rotation:10},shin:{flexion:90,rotation:-14},foot:{dorsiflexion:2,inversion:0}});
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
      const w0={root:{flexion:-90},scapula:{protraction:mix(-12,-4,u)},neck_01:{flexion:-6},head:{flexion:-8}}, root=[0,.583,1.1], L=noga({...w0},root,[-.25,.085,.66],15,this.n); this.n=L.x;
      const base=both({...GRIP,...w0,...L.ang}), sh=staw(base,root,'upper_arm_r'), e=new V(mix(-.435,-.235,u),mix(.47,.82,u),sh.z+mix(.13,.03,u)); e.wy=6;
      return chwyt(base,root,new V(mix(-.415,-.15,Math.pow(u,1.2)),mix(.765,1.125,u),sh.z+mix(.12,.03,u)),new V(-.95,0,.3),e,prev||[10,60,0,100,-150,0,0],[mix(5,88,u),mix(60,8,u),0,mix(100,12,u),-150,0,0])},
    sprzet:[...HANTEL(.055,.08),{size:[.29,.075,1.08],at:[0,.39,-.17],m:'skaj',zaokr:.03},{size:[.07,.06,1.0],at:[0,.325,-.17],m:'rama'},...[-.55,.22].flatMap(z=>[{size:[.06,.30,.06],at:[0,.165,z],m:'rama'},{size:[.42,.045,.07],at:[0,.0225,z],m:'rama'}]),{size:[.05,.045,.74],at:[0,.03,-.165],m:'rama'}]},

  skos:{czas:[1.2,.3,1.9,.35],kamera:[46,13,3.75,.66,.09],
    klatka(u,prev){
      const w0={root:{flexion:-60},scapula:{protraction:mix(-12,-4,u)},neck_01:{flexion:-2},head:{flexion:-6}}, root=biodro({...w0},[0,.55,.19]), L=noga(w0,root,[-.24,.085,.66],15,this.n); this.n=L.x;
      const base=both({...GRIP,...w0,...L.ang}), sh=staw(base,root,'upper_arm_r'), e=new V(mix(-.435,-.235,u),sh.y+mix(-.13,.26,u),sh.z+mix(.09,.03,u)); e.wy=6;
      return chwyt(base,root,new V(mix(-.415,-.15,Math.pow(u,1.2)),sh.y+mix(.17,.565,u),sh.z+mix(.12,.04,u)),new V(-.95,0,.3),e,prev||[20,60,0,110,-150,0,0],[mix(20,110,u),mix(55,15,u),0,mix(110,12,u),-150,0,0])},
    sprzet:()=>{const r=biodro({root:{flexion:-60}},[0,.55,.19]), p=(y,z)=>obroc(-60,r,[0,y,z]); return [...HANTEL(.055,.08),{size:[.29,.86,.075],at:p(1.30,-.195),obrot:[-60,0,0],m:'skaj',zaokr:.03},{size:[.07,.72,.05],at:p(1.29,-.255),obrot:[-60,0,0],m:'rama'},
      {size:[.32,.075,.36],at:[0,.405,.25],obrot:[-12,0,0],m:'skaj',zaokr:.03},{size:[.07,.33,.07],at:[0,.2,.2],m:'rama'},{size:[.05,.045,1.0],at:[0,.03,-.17],m:'rama'},{size:[.42,.045,.07],at:[0,.0225,.3],m:'rama'},{size:[.42,.045,.07],at:[0,.0225,-.62],m:'rama'},{r:.022,a:[0,.05,-.55],b:p(1.42,-.27),m:'rama'}]}},

  vraise:{czas:[1.4,.5,2.0,.35],kamera:[135,20,3.85,.72,.04],
    klatka(u,prev){
      const w0={root:{flexion:45},scapula:{elevation:mix(0,-4,u),protraction:mix(10,-8,u)},neck_01:{flexion:mix(-4,-8,u)},head:{flexion:mix(-4,-10,u)}}, root=biodro(w0,[0,.845,-.17]), L=noga(w0,root,[-.15,.085,-.40],9,this.n); this.n=L.x;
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
      const base=both({...GRIP,scapula:{elevation:mix(0,1,u),protraction:-4},neck_01:{flexion:2}}), root=[0,0,-.05], sh=staw(base,root,'upper_arm_r',1), e=new V(sh.x-.05,sh.y-.264,sh.z+mix(.064,.058,u)); e.wy=12; /* na dole drążek opiera się o uda */
      const f=mix(22,128,u)*rad, bar=new V(0,e.y-.305*Math.cos(f),e.z+.305*Math.sin(f)); 
      return {...chwyt(base,root,new V(-.20,bar.y,bar.z),new V(1,0,0),e,prev||[5,5,0,15,0,0,0],[5,5,0,mix(15,125,u),0,0,0],1),bar:bar.toArray(),stos:wznios([0,.16,.62],null,bar,this)}},
    sprzet:()=>[{r:.0135,a:[-.31,0,0],b:[.31,0,0],m:'stal',z:'drazek'},...[-1,1].map(s=>({r:.0175,a:[s*.27,0,0],b:[s*.13,0,0],m:'guma',z:'drazek'})),{r:.004,a:[0,.16,.62],b:[0,0,0],m:'linka',z:'linka'},{r:.05,a:[-.015,.12,.63],b:[.015,.12,.63],m:'guma'},{size:[.09,.08,.36],at:[0,.09,.80],m:'rama'},...KOLUMNA(.98)]},

  /* ---- maszyny ---- */
  rozpkl:{czas:[1.3,.45,1.9,.3],kamera:[30,14,4.0,.80,-.02],
    klatka(u,prev){const fi=mix(6,102,u); return motyl(this,fi,{scapula:{protraction:mix(-10,14,u)}},[0,.53,.0],prev,u)},
    sprzet:()=>[...SIEDZISKO(.02),{size:[.30,.62,.08],at:[0,.86,-.168],m:'skaj',zaokr:.03},{size:[.07,1.52,.07],at:[0,.78,-.31],m:'rama'},...MOTYL(-1)]},
  rozpodw:{czas:[1.3,.45,1.9,.3],kamera:[150,15,4.0,.80,.02],
    klatka(u,prev){const fi=mix(98,-10,u); return motyl(this,fi,{scapula:{protraction:mix(12,-14,u)}},[0,.53,.0],prev,1-u)},
    sprzet:()=>[...SIEDZISKO(-.03),{size:[.26,.36,.08],at:[0,.93,.17],m:'skaj',zaokr:.03},{size:[.06,.06,.50],at:[0,.95,.45],m:'rama',przod:1},...MOTYL(1,.72)]},
  wioslom:{czas:[1.2,.45,1.8,.3],kamera:[142,13,4.0,.72,.22],
    klatka(u,prev){
      const w0={scapula:{protraction:mix(18,-16,u),elevation:mix(2,-3,u)},spine_04:{flexion:mix(2,-4,u)},spine_05:{flexion:mix(2,-4,u)},neck_01:{flexion:mix(-3,2,u)}}, root=biodro(w0,[0,.53,0]), L=noga(w0,root,[-.17,.085,.30],11,this.n); this.n=L.x;
      const base=both({...GRIP,...w0,...L.ang}), sh=staw(base,root,'upper_arm_r'), a=mix(3,-29,u), P=new V(-.27,.17,.52), l=.77, up=new V(0,Math.cos(a*rad),Math.sin(a*rad)), e=new V(mix(-.27,-.33,u),mix(.94,.79,u),mix(.26,-.14,u)); e.wy=9;
      return {...chwyt(base,root,P.clone().addScaledVector(up,l),up.clone().negate(),e,prev||[75,0,0,15,-80,0,0],[mix(75,-15,u),mix(0,15,u),0,mix(15,95,u),-80,0,0]),bar:[0,0,0],stos:.17*u,ram:[...P.toArray(),...os([1,0,0],a)]}},
    sprzet:()=>[...SIEDZISKO(-.03),{size:[.26,.36,.08],at:[0,.90,.17],m:'skaj',zaokr:.03},{size:[.06,.78,.06],at:[0,.44,.262],m:'rama'},{size:[.06,.06,.75],at:[0,.06,.62],m:'rama'},
      {r:.019,a:[-.085,0,0],b:[-.085,.60,0],m:'rama',z:'ram'},{r:.019,a:[-.085,.60,0],b:[0,.685,0],m:'rama',z:'ram'},{r:.0165,a:[0,.685,0],b:[0,.85,0],m:'guma',z:'ram'},{r:.035,f:.005,a:[-.12,0,0],b:[-.05,0,0],m:'guma',z:'ram'},{r:.018,a:[-.33,.17,.52],b:[.33,.17,.52],m:'stal'},...KOLUMNA(1.05,1.45)]},
  wznosyms:{czas:[1.2,.4,1.9,.3],kamera:[26,11,4.0,.80,-.02],
    klatka(u){
      const w0={scapula:{elevation:mix(0,3,u)}}, root=biodro(w0,[0,.53,0]), L=noga(w0,root,[-.17,.085,.42],11,this.n); this.n=L.x;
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
/* ================= maszyny ze zdjęć użytkownika =================
   wioslo: wyciąg dolny siedząc – tułów prosto, kolana lekko ugięte, stopy na podpórkach, uchwyt do brzucha, łokcie blisko ciała. wznosym: stojąc na podeście twarzą do maszyny, osie tarcz na wysokości barków, prawie proste ręce do poziomu. */
const nizej=(p,d)=>p.map(o=>{const n={...o}; for(const k of ['at','a','b'])if(Array.isArray(n[k]))n[k]=[n[k][0],n[k][1]+d,n[k][2]]; return n});
const UCHW=.545, ZU=.035, KU=26; /* wznosy: uchwyt od osi, w głąb i jego pochylenie */
/* lekki skłon przy wznosach: biodra w tył, kolana miękkie, plecy proste */
const POCHYL=u=>{const w={pelvis:{flexion:13},spine_03:{flexion:1.5},spine_04:{flexion:1.5},neck_01:{flexion:-4},head:{flexion:-4},scapula:{elevation:mix(0,3,u)}}; return [w,biodro(w,[0,.862,-.125])]};
const KOSTKA=[-.115,.265,.77], PODP=-58; /* kostka na podpórce i pochylenie stopy */
Object.assign(CW,{
  wioslo:{czas:[1.2,.45,1.8,.3],kamera:[126,12,4.25,.66,.44],
    klatka(u,prev){
      const w0={pelvis:{flexion:mix(7,0,u)},spine_03:{flexion:mix(2,-1,u)},spine_04:{flexion:mix(3,-3,u)},spine_05:{flexion:mix(3,-4,u)},scapula:{protraction:mix(18,-16,u),elevation:mix(2,-4,u)},neck_01:{flexion:mix(-7,3,u)},head:{flexion:mix(-4,1,u)}}, root=biodro(w0,[0,.47,0]), L=noga(w0,root,KOSTKA,4,this.n||[80,8,5,25,0,0],-.01,PODP); this.n=L.x;
      const base=both({...GRIP,...w0,...L.ang}), sh=staw(base,root,'upper_arm_r'), bar=new V(0,mix(.80,.70,u),mix(.635,.13,u)), e=new V(mix(-.17,-.235,u),mix(.86,.72,u),mix(.35,-.20,u)); e.wy=8;
      return {...chwyt(base,root,new V(-.062,bar.y,bar.z),new V(0,-1,mix(-.15,.05,u)).normalize(),e,prev||[60,0,0,15,-80,0,0],[mix(60,-25,u),mix(0,12,u),0,mix(15,90,u),-80,0,0]),bar:bar.toArray(),stos:wznios([0,.80,1.13],null,bar,this)}},
    sprzet:()=>{const c=Math.cos(PODP*rad), s=Math.sin(PODP*rad), p=(y,z)=>[KOSTKA[1]+y*c-z*s,KOSTKA[2]+y*s+z*c], [py,pz]=p(-.0955,.066); return [
      ...[-1,1].flatMap(k=>[{r:.0145,a:[k*.062,-.075,-.012],b:[k*.062,.075,.014],m:'guma',z:'drazek'},{r:.0085,a:[k*.062,.074,.014],b:[0,.030,.125],m:'stal',z:'drazek'},{r:.0085,a:[k*.062,-.074,-.012],b:[0,-.012,.125],m:'stal',z:'drazek'}]),{r:.012,f:.004,a:[0,-.02,.125],b:[0,.038,.125],m:'stal',z:'drazek'},{r:.013,f:.004,a:[0,.008,.125],b:[0,.008,.175],m:'stal',z:'drazek'},
      {r:.004,a:[0,.80,1.13],b:[0,.008,.17],m:'linka',z:'linka'},{r:.055,f:.004,a:[-.016,.76,1.15],b:[.016,.76,1.15],m:'guma'},{size:[.45,.05,.05],at:[0,.70,1.17],m:'rama'},...[-.2,.2].map(x=>({size:[.05,.05,.25],at:[x,.70,1.30],m:'rama'})),{size:[.06,.72,.06],at:[0,.38,1.17],m:'rama'},
      {size:[.32,.075,.66],at:[0,.325,-.10],m:'skaj',zaokr:.03},{size:[.07,.05,.56],at:[0,.265,-.08],m:'rama'},{size:[.07,.24,.07],at:[0,.14,-.30],m:'rama'},{size:[.42,.045,.07],at:[0,.0225,-.30],m:'rama'},{size:[.07,.24,.07],at:[0,.14,.16],m:'rama'},{size:[.07,.06,1.75],at:[0,.05,.545],m:'rama'},
      ...[-1,1].map(k=>({size:[.13,.024,.30],at:[k*.12,py,pz],obrot:[-PODP*-1,0,0],m:'guma'})),{r:.022,a:[-.2,py-.03,pz+.045],b:[.2,py-.03,pz+.045],m:'rama'},{size:[.05,.22,.05],at:[0,.15,pz+.045],m:'rama'},...KOLUMNA(1.42,1.72)]}},

  wznosym:{czas:[1.3,.4,1.9,.3],kamera:[146,9,4.8,.98,.24],podloga:-.07,
    klatka(u,prev){
      const [w0,root]=POCHYL(u), L=noga(w0,root,[-.13,.085,-.05],10,this.n); this.n=L.x; const base=both({...GRIP,...w0,...L.ang}), s0=staw(...POCHYL(0),'upper_arm_r'), P=new V(s0.x,s0.y,0), fi=mix(9,87,u), q=new Q().setFromAxisAngle(new V(0,0,1),-fi*rad), k=(x,y,z)=>new V(x,y,z).applyQuaternion(q);
      const h=k(0,-UCHW,ZU).add(P), sh=staw(base,root,'upper_arm_r'), e=sh.clone().lerp(h,.49).add(new V(0,mix(0,.012,u),-.035)); e.wy=10;
      return {...chwyt(base,root,h,k(0,-Math.sin(KU*rad),-Math.cos(KU*rad)),e,prev||[5,9,0,15,-80,0,0],[mix(5,0,u),fi,0,15,-80,0,0]),bar:[0,0,0],stos:.24*u,ram:[P.x,P.y,0,...os([0,0,1],-fi)]}},
    sprzet:()=>{const s=staw(...POCHYL(0),'upper_arm_r'), x=-s.x, y=s.y, d=[0,-Math.sin(KU*rad),-Math.cos(KU*rad)], g=t=>[0,-UCHW+d[1]*t,ZU+d[2]*t], z0=.44, t0=-(z0-ZU)/Math.cos(KU*rad); return [
      {r:.034,f:.006,a:[0,0,z0-.025],b:[0,0,.50],m:'stal',z:'ram',przod:1},{r:.019,a:[0,.0,z0],b:[0,g(t0)[1],z0],m:'rama',z:'ram',przod:1},{r:.026,f:.004,a:[0,-.07,z0],b:[0,-.15,z0],m:'guma',z:'ram',przod:1},{r:.019,a:[0,g(t0)[1],z0],b:g(-.09),m:'rama',z:'ram',przod:1},{r:.0155,a:g(-.10),b:g(.085),m:'guma',z:'ram'},{r:.018,f:.004,a:g(.085),b:g(.093),m:'stal',z:'ram'},
      ...[-1,1].flatMap(k=>[{r:.150,f:.006,a:[k*x,y,.475],b:[k*x,y,.515],m:'guma',przod:1},{r:.128,a:[k*x,y,.470],b:[k*x,y,.476],m:'stal',przod:1},{r:.096,a:[k*x,y,.466],b:[k*x,y,.476],m:'guma',przod:1},
        {r:.015,a:[k*.29,-.02,.56],b:[k*.29,2.02,.56],m:'stal',przod:1},{r:.023,a:[k*.29,-.02,.56],b:[k*.29,.92,.56],m:'rama',przod:1},{size:[.07,.12,.07],at:[k*.29,y,.56],m:'rama',przod:1},{size:[.05,.05,.30],at:[k*.29,2.02,.69],m:'rama',przod:1},{size:[.07,.05,1.24],at:[k*.33,-.045,.28],m:'rama'}]),
      {size:[.56,.07,.05],at:[0,y,.555],m:'rama',przod:1},{size:[.24,.13,.03],at:[0,y-.20,.535],m:'rama',przod:1},{size:[.05,.2,.04],at:[0,y-.1,.55],m:'rama',przod:1},{size:[.74,.05,.07],at:[0,-.045,.88],m:'rama'},{size:[.63,.05,.05],at:[0,2.02,.84],m:'rama',przod:1},
      {size:[.72,.055,.74],at:[0,-.0275,-.05],m:'plyta',zaokr:.01},...nizej(KOLUMNA(.84,2.16),-.07)]}}
});
/* ================= klatka =================
   Założenia techniki: wyciskanie – łokcie 45–60° od tułowia, na dole przedramiona pionowo, sztanga dotyka dolnej części klatki i kończy nad barkami; rozpiętki – stałe zgięcie łokcia 10–20°,
   na dole łokcie na wysokości tułowia; pompki – ciało w jednej linii, łokcie ok. 45°; poręcze – tułów pochylony, ramię poziomo; przenoszenie – ramiona do linii tułowia. */
const PAL=[.027,.024,.018], KCI=[.031,.026,.019]; /* wysokość stawów i czubka palców nad podłogą */
const OTWARTA={index_01:{flexion:4},index_02:{flexion:6},index_03:{flexion:4},middle_01:{flexion:4},middle_02:{flexion:6},middle_03:{flexion:4},ring_01:{flexion:5},ring_02:{flexion:7},ring_03:{flexion:4},little_01:{flexion:6},little_02:{flexion:8},little_03:{flexion:4},thumb_01:{flexion:0,abduction:18},thumb_02:{flexion:6},thumb_03:{flexion:6}};
const SZTANGA=(R=.16,X=.60,L=.78)=>[{r:.014,a:[-L,0,0],b:[L,0,0],m:'stal',z:'drazek'},...[-1,1].flatMap(s=>[{r:.0235,a:[s*(X-.03),0,0],b:[s*L,0,0],m:'stal',z:'drazek'},{r:R,f:.007,a:[s*X,0,0],b:[s*(X+.035),0,0],m:'guma',z:'drazek'},{r:R*.72,f:.007,a:[s*(X+.037),0,0],b:[s*(X+.064),0,0],m:'guma',z:'drazek'}])];
const LAWKA=(k=0)=>[{size:[.29,.075,1.08-k],at:[0,.39,-.17+k/2],m:'skaj',zaokr:.03},{size:[.07,.06,1.0-k],at:[0,.325,-.17+k/2],m:'rama'},...[-.55+k,.22].flatMap(z=>[{size:[.06,.30,.06],at:[0,.165,z],m:'rama'},{size:[.42,.045,.07],at:[0,.0225,z],m:'rama'}]),{size:[.05,.045,.74-k],at:[0,.03,-.165+k/2],m:'rama'}];
const LAWKA_SKOS=()=>(typeof CW.skos.sprzet==='function'?CW.skos.sprzet():CW.skos.sprzet).filter(p=>p.z!=='rece');
const STOJAKI=(z,h)=>[-1,1].flatMap(s=>[{size:[.05,h,.05],at:[s*.47,h/2,z],m:'rama'},{size:[.05,.045,.42],at:[s*.47,.0225,z+.08],m:'rama'},{size:[.045,.03,.09],at:[s*.47,h-.05,z+.055],m:'stal'},{size:[.045,.07,.02],at:[s*.47,h-.03,z+.105],m:'stal'}]).concat({size:[.94,.05,.05],at:[0,.12,z],m:'rama'});
const lezy=(st,root,u,extra={})=>({root:{flexion:st},scapula:{protraction:mix(-14,-6,u),elevation:-2},neck_01:{flexion:st===-60?-2:-6},head:{flexion:st===-60?-6:-8},...extra});
/* sztanga: dot = punkt dotknięcia na ciele [wysokość, przód], x = połowa rozstawu dłoni, tor = jak szybko gryf wraca nad barki (0: pionowo, tylko dla suwnicy) */
function sztanga(c,u,prev,st,root,nogi,dot,x=.385,tor=1.7,pion=0){
  const w0=lezy(st,root,u), L=nogi(w0,c); const base=both({...GRIP,...w0,...L}), sh=staw(base,root,'upper_arm_r'), D=new V(...obroc(st,root,[0,dot[0],dot[1]+.016]));
  const zg=pion?D.z:sh.z+.03, dx=x+sh.x, gora=sh.y+Math.sqrt(.553*.553-dx*dx-(zg-sh.z)**2), bar=new V(0,mix(D.y,gora,u),mix(D.z,zg,1-Math.pow(1-u,tor)));
  const e=new V(mix(-x-.02,(-x+sh.x)/2-.03,u),mix(D.y-.30,(gora+sh.y)/2-.01,u),mix(D.z+(st<-100?.05:.018),(zg+sh.z)/2+.02,u)); e.wy=9;
  return {...chwyt(base,root,new V(-x,bar.y,bar.z),new V(-1,0,0),e,prev||[10,60,0,100,-150,0,0],[mix(5,88,u),mix(55,10,u),0,mix(100,12,u),-150,0,0]),bar:bar.toArray()}}
const NOGI_P=(w0,c)=>{const L=noga(w0,[0,.583,1.1],[-.25,.085,.66],15,c.n); c.n=L.x; return L.ang}, RS=()=>biodro({root:{flexion:-60}},[0,.55,.19]), NOGI_S=(w0,c)=>{const L=noga(w0,RS(),[-.24,.085,.66],15,c.n); c.n=L.x; return L.ang};
/* rozpiętki: dłoń po łuku wokół barku z kierunku d0 do d1; zg = stałe zgięcie łokcia, kciuk = dokąd wskazuje */
function luk(base,root,u,d0,d1,kciuk,prev,wol,ro=.562,stoi,zg=20,wn,lok){ /* wn: jak mocno trzymać nadgarstek w położeniu z wol; lok(u): w którą stronę odsunięty jest zgięty łokieć (bez niego: w tył po łuku) */
  let w, sh=staw(base,root,'upper_arm_r',stoi); const a=v3(d0).normalize(), b=v3(d1).normalize(), q=new Q().slerp(new Q().setFromUnitVectors(a,b),u), d=a.clone().applyQuaternion(q), os_=new V().crossVectors(a,b).normalize(), tyl=lok?v3(lok(u)):d.clone().applyAxisAngle(os_,-90*rad); if(lok)tyl.addScaledVector(d,-tyl.dot(d)).normalize();
  const k=v3(kciuk(u)), al=k.addScaledVector(d,-k.dot(d)).normalize().negate();
  for(let n=0;n<3;n++){ /* bark jedzie za ręką, więc środek łuku ustala się w kilku krokach */
  const e=sh.clone().addScaledVector(d,.272*Math.cos(zg*.52*rad)).addScaledVector(tyl,.272*Math.sin(zg*.52*rad)); e.wy=12; e.reg=.02; e.wn=wn;
  w=chwyt(base,root,sh.clone().addScaledVector(d,ro),al,e,w?w.x:prev,wol,stoi); sh=staw(w.ang,root,'upper_arm_r',stoi)}
  return w}
/* postać w wykroku przy bramie: prawa stopa z przodu, lewa z tyłu na palcach */
function wykrok(c,w0,hy=.872){const root=biodro(w0,[0,hy,0]), P=noga(w0,root,[-.12,.085,.20],7,c.p,-.0), L=noga(w0,root,[-.12,.136,-.30],10,c.l,.0,22); c.p=P.x;c.l=L.x;
  const nogi={}; for(const [k,a] of Object.entries(P.ang))nogi[k+'_r']=a; for(const [k,a] of Object.entries(L.ang))nogi[k+'_l']=a; nogi.toes_l={extension:22}; return {root,base:{...both({...GRIP,...w0}),...nogi}}}
const BRAMA=y=>[{r:.0035,z:'brama',a:[-1.10,y,-.16],b:[0,1,0],m:'linka'},...[-1,1].flatMap(s=>[{size:[.07,2.2,.07],at:[s*1.18,1.1,-.24],m:'rama'},{size:[.07,.07,.10],at:[s*1.14,y,-.19],m:'stal'},{r:.045,a:[s*1.10-.012,y,-.19],b:[s*1.10+.012,y,-.19],m:'guma'},{size:[.10,.045,.62],at:[s*1.18,.0225,-.24],m:'rama'},
  ...Array.from({length:7},(_,i)=>({size:[.12,.03,.22],at:[s*1.18,.09+i*.034,-.40],m:'plyta'})),...Array.from({length:5},(_,i)=>({size:[.12,.03,.22],at:[s*1.18,.334+i*.034,-.40],m:'plyta',z:'stos'})),{r:.010,a:[s*1.18,.04,-.40],b:[s*1.18,2.16,-.40],m:'stal'},{size:[.07,.06,.24],at:[s*1.18,2.17,-.33],m:'rama'}]),{size:[2.43,.07,.07],at:[0,2.2,-.24],m:'rama'}];
const OPARTY=()=>[...SIEDZISKO(.02),{size:[.28,.62,.08],at:[0,.86,-.168],m:'skaj',zaokr:.03},{size:[.07,1.52,.07],at:[0,.78,-.31],m:'rama'}];
/* pompki: ciało to prosta deska, która obraca się wokół palców stóp; pal = wysokość podparcia palców, k = pochylenie ciała (głowa wyżej = plus) */
/* zwalnia pod koniec ruchu, żeby łokieć nie „strzelał”, gdy ręka robi się prosta */
const hamuj=(u,p=1.5)=>1-Math.pow(1-u,p);
function pompka(u,prev,pal,k0,k1,cofnij,szyja,o={}){ const X=o.x||.36, KT=o.kat??.3; /* o.k: dokąd odsunięty łokieć (wtedy liczony z długości ręki) */
  if(o.k)u=hamuj(u,1.5); const k=mix(k0,k1,u), w0={root:{flexion:90-k},scapula:{protraction:mix(-12,12,u)},neck_01:{flexion:szyja},head:{flexion:szyja},thigh:{flexion:0,abduction:1,rotation:-7},shin:{flexion:2},foot:{dorsiflexion:14},toes:{extension:mix(72,72,u)}};
  const b=both({...OTWARTA,...w0}), t=staw(b,[0,0,0],'toes_r'), root=[0,pal+.022-t.y,-.80-t.z], sh=staw(b,root,'upper_arm_r');
  const w1={...w0,root:{flexion:90-k0}}, t1=staw(both(w1),[0,0,0],'toes_r'), s0=staw(both(w1),[0,pal+.022-t1.y,-.80-t1.z],'upper_arm_r'), H=new V(-X,o.y||0,s0.z-cofnij);
  const e=o.k?miedzy(sh,new V(-X,.045,H.z-.045),new V(...o.k),.277,.262):new V(mix(-.42,-.295,u),mix(.27,(sh.y)/2+.02,u),mix(sh.z-.19,(H.z+sh.z)/2-.03,u)); e.wy=9; e.palce=new V(Math.sin(KT),0,Math.cos(KT)); e.wiele=!prev&&!o.x0; e.podloga=o.y?[.030+o.y,.042+o.y]:[.030,.042];
  const w=chwyt(b,root,H,new V(-Math.cos(KT),0,Math.sin(KT)),e,prev||o.x0||[20,50,0,110,-150,-80,0],[mix(20,80,u),mix(50,10,u),0,mix(110,10,u),-150,-80,0]);
  const K=o.x0?'p2':'p'; if(!pompka[K]){pompka[K]={}; /* palce leżą na podłodze: kąty dobrane raz, bo dłoń się nie rusza */
    const uloz=(f,osie,x0,cel)=>{const lim=(s,d)=>J[ix.get(f+s+'_r')].limits[d].limit, kat=x=>{const a={}; osie.forEach(([s,d],i)=>{const [lo,hi]=lim(s,d); (a[f+s]||(a[f+s]={}))[d]=clamp(x[i],lo+1,hi-1)}); return a};
      const o=P2[ix.get(f+'_03_r')].clone().sub(P2[ix.get(f+'_02_r')]).multiplyScalar(f==='thumb'?.9:.95);
      const x=lm(x=>{const q=swiat2(solve({...w.ang,...both(kat(x))}),root), p=n=>q.p[ix.get(f+n+'_r')], tip=o.clone().applyQuaternion(q.r[ix.get(f+'_03_r')]).add(p('_03')); return [...[p('_02').y,p('_03').y,tip.y].map((y,i)=>(y-cel[i])*1000),...x.map((v,i)=>(v-x0[i])*.05)]},x0);
      Object.assign(pompka[K],kat(x)); if(process.env.DBG)console.log(f,JSON.stringify(kat(x)))};
    for(const f of ['index','middle','ring','little'])uloz(f,[['_01','flexion'],['_02','flexion'],['_03','flexion']],[-10,4,0],PAL);
    uloz('thumb',[['_01','flexion'],['_01','abduction'],['_01','rotation'],['_02','flexion'],['_03','flexion']],[-10,45,0,0,0],KCI)}
  return {...w,ang:{...w.ang,...both(pompka[K])}}}
Object.assign(CW,{
  lawkasz:{czas:[1.3,.3,2.0,.35],kamera:[38,20,4.15,.62,.02],klatka(u,prev){return sztanga(this,u,prev,-90,[0,.583,1.1],NOGI_P,[1.24,.134])},sprzet:()=>[...SZTANGA(),...LAWKA(),...STOJAKI(-.50,1.0)]},
  skossz:{czas:[1.3,.3,2.0,.35],kamera:[36,15,4.2,.74,.02],klatka(u,prev){return sztanga(this,u,prev,-60,RS(),NOGI_S,[1.305,.130],.385,1.5)},sprzet:()=>[...SZTANGA(),...LAWKA_SKOS(),...STOJAKI(-.52,1.28)]},
  ujemsz:{czas:[1.3,.3,2.0,.35],kamera:[42,17,4.2,.72,.10],
    klatka(u,prev){const root=biodro({root:{flexion:-110}},[0,.80,.20]); return sztanga(this,u,prev,-110,root,(w0,c)=>{const L=noga(w0,root,[-.13,.46,.735],7,c.n,.0,24); c.n=L.x; return L.ang},[1.215,.133])},
    sprzet:()=>{const r=biodro({root:{flexion:-110}},[0,.80,.20]), p=(y,z)=>obroc(-110,r,[0,y,z]); return [...SZTANGA(),{size:[.29,.98,.075],at:p(1.29,-.193),obrot:[-110,0,0],m:'skaj',zaokr:.03},{size:[.07,.9,.05],at:p(1.27,-.255),obrot:[-110,0,0],m:'rama'},{r:.024,a:p(1.62,-.26),b:[0,.05,-.44],m:'rama'},{r:.026,a:p(.93,-.26),b:[0,.05,.30],m:'rama'},
      {size:[.05,.045,1.22],at:[0,.03,.12],m:'rama'},{size:[.42,.045,.07],at:[0,.0225,-.46],m:'rama'},{size:[.42,.045,.07],at:[0,.0225,.70],m:'rama'},{size:[.05,.72,.05],at:[0,.40,.60],m:'rama'},{r:.055,f:.01,a:[-.27,.79,.565],b:[.27,.79,.565],m:'skaj'},{size:[.045,.045,.26],at:[0,.545,.72],m:'rama'},{r:.045,f:.01,a:[-.27,.555,.815],b:[.27,.555,.815],m:'skaj'}]}},
  smithpl:{czas:[1.3,.3,2.0,.35],kamera:[36,16,4.35,.76,-.02],klatka(u,prev){return sztanga(this,u,prev,-90,[0,.583,1.1],NOGI_P,[1.25,.134],.385,1.7,1)},
    sprzet:()=>{const z=1.1-1.25; return [...SZTANGA(.15,.68,.86),...LAWKA(),...[-1,1].flatMap(s=>[{r:.019,a:[s*.56,.05,z],b:[s*.56,1.62,z],m:'stal'},{r:.034,f:.004,a:[s*.56,-.05,0],b:[s*.56,.05,0],m:'guma',z:'drazek'},{size:[.06,1.67,.06],at:[s*.56,.835,z-.30],m:'rama'},{size:[.06,.05,.80],at:[s*.56,.025,z-.02],m:'rama'},{size:[.05,.05,.33],at:[s*.56,1.63,z-.15],m:'rama'}]),{size:[1.12,.06,.06],at:[0,1.64,z-.30],m:'rama'}]}},
  klmasz:{czas:[1.2,.35,1.9,.35],kamera:[40,13,4.0,.80,.06],
    klatka(u,prev){
      const w0={scapula:{protraction:mix(-13,2,u),elevation:-2}}, root=biodro(w0,[0,.53,0]), L=noga(w0,root,[-.20,.085,.38],13,this.n); this.n=L.x; const base=both({...GRIP,...w0,...L.ang}), P=new V(-.33,1.60,.33), l=.725, a=mix(-10.5,13,u), d=new V(0,-Math.cos(a*rad),Math.sin(a*rad)), h=P.clone().addScaledVector(d,l), sh=staw(base,root,'upper_arm_r');
      const e=new V(mix(-.405,-.32,u),mix(.835,.90,u),mix(h.z-.295,(h.z+sh.z)/2-.02,u)); e.wy=9;
      return {...chwyt(base,root,h,new V(-1,0,0),e,prev||[-10,50,0,90,-150,0,0],[mix(-10,75,u),mix(50,15,u),0,mix(90,15,u),-150,0,0]),bar:[0,0,0],stos:.2*u,ram:[...P.toArray(),...os([1,0,0],-a)]}},
    sprzet:()=>[...OPARTY(),{r:.021,a:[-.13,0,0],b:[-.13,-.725,0],m:'rama',z:'ram'},{r:.0165,a:[-.14,-.725,0],b:[.085,-.725,0],m:'guma',z:'ram'},{r:.036,f:.005,a:[-.16,0,0],b:[-.10,0,0],m:'guma',z:'ram'},{r:.02,a:[-.47,1.60,.33],b:[.47,1.60,.33],m:'stal'},{size:[.07,.06,.90],at:[0,1.60,-.10],m:'rama'},{size:[.07,.05,.55],at:[0,.03,-.28],m:'rama'},...KOLUMNA(-.55,1.63)]},
  klmaszs:{czas:[1.2,.35,1.9,.35],kamera:[42,12,4.1,.84,.0],
    klatka(u,prev){
      const st=-22, w0={root:{flexion:st},scapula:{protraction:mix(-13,2,u),elevation:mix(-2,2,u)},neck_01:{flexion:6},head:{flexion:6}}, root=biodro(w0,[0,.53,.08]), L=noga(w0,root,[-.20,.085,.46],13,this.n); this.n=L.x; const base=both({...GRIP,...w0,...L.ang}), sh=staw(base,root,'upper_arm_r');
      const H0=new V(...obroc(st,root,[-.35,1.325,.185])), P=new V(-.35,H0.y+.52,H0.z-.50), r0=H0.clone().sub(P), a=mix(0,-30,u), h=r0.clone().applyAxisAngle(new V(1,0,0),a*rad).add(P);
      const e=new V(mix(-.42,-.33,u),mix(H0.y-.20,(h.y+sh.y)/2-.03,u),mix(H0.z-.215,(h.z+sh.z)/2,u)); e.wy=9; 
      return {...chwyt(base,root,h,new V(-1,0,0),e,prev||[10,50,0,100,-150,0,0],[mix(10,105,u),mix(50,20,u),0,mix(100,15,u),-150,0,0]),bar:[0,0,0],stos:.2*u,ram:[...P.toArray(),...os([1,0,0],a)]}},
    sprzet:()=>{const r=biodro({root:{flexion:-22}},[0,.53,.08]), p=(y,z)=>obroc(-22,r,[0,y,z]), H=obroc(-22,r,[0,1.325,.185]), P=[H[1]+.52,H[2]-.50]; return [...SIEDZISKO(.10),{size:[.28,.64,.08],at:p(1.26,-.185),obrot:[-22,0,0],m:'skaj',zaokr:.03},{size:[.07,.6,.05],at:p(1.24,-.25),obrot:[-22,0,0],m:'rama'},{r:.024,a:p(1.2,-.26),b:[0,.05,-.30],m:'rama'},
      {r:.021,a:[-.13,0,0],b:[-.13,-.52,.50],m:'rama',z:'ram'},{r:.0165,a:[-.14,-.52,.50],b:[.085,-.52,.50],m:'guma',z:'ram'},{r:.036,f:.005,a:[-.16,0,0],b:[-.10,0,0],m:'guma',z:'ram'},{r:.02,a:[-.49,P[0],P[1]],b:[.49,P[0],P[1]],m:'stal'},{size:[.07,P[0],.07],at:[0,P[0]/2,P[1]-.05],m:'rama'},{size:[.07,.05,.75],at:[0,.03,-.22],m:'rama'},...KOLUMNA(-.78,1.5)]}},
  rozph:{czas:[1.4,.3,2.1,.35],kamera:[26,24,4.0,.60,.05],
    klatka(u,prev){const w0=lezy(-90,0,u), root=[0,.583,1.1], base=both({...GRIP,...w0,...NOGI_P(w0,this)}); return luk(base,root,u,[-1,.10,.16],[.20,1,.10],()=>[0,0,-1],prev||[0,80,0,18,-80,0,0],[mix(0,85,u),mix(80,0,u),0,18,-80,0,0])},sprzet:()=>[...HANTEL(.05,.07),...LAWKA()]},
  rozphs:{czas:[1.4,.3,2.1,.35],kamera:[28,17,4.0,.72,.02],
    klatka(u,prev){const w0=lezy(-60,0,u), root=RS(), base=both({...GRIP,...w0,...NOGI_S(w0,this)}); return luk(base,root,u,[-1,.10,.16],[.20,1,.10],()=>[0,.5,-.866],prev||[0,85,0,18,-80,0,0],[mix(0,105,u),mix(85,0,u),0,18,-80,0,0])},sprzet:()=>[...HANTEL(.05,.07),...LAWKA_SKOS()]},
  brama:{czas:[1.4,.4,2.1,.3],kamera:[22,8,5.75,1.08,.0],
    klatka(u,prev){const w0={pelvis:{flexion:12},spine_03:{flexion:3},neck_01:{flexion:-5},head:{flexion:-6},scapula:{protraction:mix(-10,12,u),elevation:mix(0,-4,u)}}, {root,base}=wykrok(this,w0);
      return {...luk(base,root,u,[-1,.0,.12],[.13,-.74,.62],t=>[mix(.1,.2,t),mix(.48,.6,t),mix(.86,.78,t)],prev||[55,70,-20,10,-85,-10,-13],[mix(55,45,u),mix(75,0,u),-20,10,-85,mix(-10,-35,u),-13],.572,undefined,20,.3),bar:[0,0,0],stos:.30*u}},sprzet:()=>[{r:.0135,a:-.074,b:.074,m:'guma',z:'rece'},...BRAMA(1.98)]},
  bramad:{czas:[1.4,.4,2.1,.3],kamera:[22,8,5.75,1.08,.0],
    klatka(u,prev){const w0={pelvis:{flexion:4},scapula:{protraction:mix(-10,12,u),elevation:mix(-3,3,u)}}, {root,base}=wykrok(this,w0);
      return {...luk(base,root,u,[-.62,-.78,.04],[.115,.25,.92],t=>[-.8,mix(.6,.55,t),mix(.3,0,t)],prev||[0,30,0,18,-60,0,0],[mix(0,105,u),mix(30,0,u),0,18,-60,0,0]),bar:[0,0,0],stos:.30*u}},sprzet:()=>[{r:.0135,a:-.074,b:.074,m:'guma',z:'rece'},...BRAMA(.16)]},
  bramas:{czas:[1.4,.4,2.1,.3],kamera:[22,8,5.75,1.08,.0],
    klatka(u,prev){const w0={pelvis:{flexion:4},scapula:{protraction:mix(-12,12,u),elevation:mix(-1,-2,u)}}, {root,base}=wykrok(this,w0);
      return {...luk(base,root,u,[-1,-.06,.05],[.13,-.14,.95],()=>[-.09,.98,.17],prev||[0,85,0,18,-80,0,0],[mix(0,85,u),mix(85,0,u),0,18,-80,mix(0,-20,u),0],.568,undefined,20,.15),bar:[0,0,0],stos:.30*u}},sprzet:()=>[{r:.0135,a:-.074,b:.074,m:'guma',z:'rece'},...BRAMA(1.28)]},
  pompki:{czas:[1.1,.3,1.7,.3],kamera:[48,9,4.1,.24,-.12],klatka(u,prev){return pompka(u,prev,.006,1.6,16.4,.05,-7)},sprzet:[]},
  pompkin:{czas:[1.1,.3,1.7,.3],kamera:[50,10,4.4,.33,-.18],klatka(u,prev){return pompka(u,prev,.444,-15.2,-3.3,-.03,-10)},sprzet:()=>[{size:[1.0,.075,.30],at:[0,.39,-.86],m:'skaj',zaokr:.03},{size:[.9,.06,.07],at:[0,.325,-.86],m:'rama'},...[-.38,.38].flatMap(x=>[{size:[.06,.30,.06],at:[x,.165,-.86],m:'rama'},{size:[.07,.045,.40],at:[x,.0225,-.86],m:'rama'}])]},
  dipkl:{czas:[1.3,.35,2.0,.3],kamera:[38,6,4.75,1.02,-.02],
    klatka(u,prev){const lean=mix(33,20,u), w0={root:{flexion:lean},scapula:{elevation:mix(4,-6,u),protraction:mix(-4,8,u)},neck_01:{flexion:-8},head:{flexion:-10},thigh:{flexion:mix(12,8,u),abduction:3},shin:{flexion:88},foot:{dorsiflexion:-35}};
      const b=both({...GRIP,...w0}), H=new V(-.285,1.16,0), s0=staw(b,[0,0,0],'upper_arm_r'), root=[0,mix(1.455,1.715,u)-s0.y,mix(.165,.05,u)-s0.z], e=new V(mix(-.36,-.30,u),mix(1.45,1.44,u),mix(-.05,-.01,u)); e.wy=9;
      return chwyt(b,root,H,new V(0,0,-1),e,prev||[-50,30,0,90,-80,0,0],[mix(-50,-5,u),mix(30,8,u),0,mix(90,8,u),-80,0,0])},
    sprzet:()=>[-1,1].flatMap(s=>[{r:.018,a:[s*.285,1.16,-.45],b:[s*.285,1.16,.40],m:'stal'},{r:.0215,a:[s*.285,1.16,-.075],b:[s*.285,1.16,.075],m:'guma'},...[-.42,.37].map(z=>({r:.022,a:[s*.285,0,z],b:[s*.285,1.16,z],m:'rama'})),{size:[.06,.05,1.05],at:[s*.285,.025,-.02],m:'rama'}]).concat({size:[.57,.05,.06],at:[0,.025,-.42],m:'rama'},{size:[.57,.05,.06],at:[0,.025,.37],m:'rama',przod:1})},
  pullover:{czas:[1.5,.3,2.3,.3],kamera:[56,15,4.35,.60,-.04],
    klatka(u,prev){const w0={...lezy(-90,0,u),scapula:{protraction:mix(0,4,u),elevation:mix(8,0,u)}}, root=[0,.583,1.1], base=both({...OTWARTA,...w0,...NOGI_P(w0,this)}); let sh=staw(base,root,'upper_arm_r'), w, h;
      for(let n=0;n<3;n++){
      const a=mix(6,97,u)*rad; h=new V(-.052,sh.y+mix(.55,.53,u)*Math.sin(a),sh.z-mix(.55,.53,u)*Math.cos(a)); const f=new V(Math.sin(.5),0,-Math.cos(.5)), al=new V(f.z,0,-f.x).normalize(), a2=mix(-1,89,u)*rad, e=new V(-.22,sh.y+.262*Math.sin(a2),sh.z-.262*Math.cos(a2)); e.wy=12; e.palce=f; e.wp=6;
      e.wiele=!prev&&!w; w=chwyt(base,root,h,al,e,w?w.x:prev||[170,10,0,25,-150,-10,0],[mix(170,85,u),10,0,25,-150,mix(-10,-75,u),0]); sh=staw(w.ang,root,'upper_arm_r')}
      return {...w,bar:[0,h.y,h.z]}},
    sprzet:()=>[{r:.0135,a:[0,-.13,0],b:[0,.02,0],m:'stal',z:'drazek'},{r:.058,f:.009,a:[0,.004,0],b:[0,.078,0],m:'guma',z:'drazek'},{r:.058,f:.009,a:[0,-.20,0],b:[0,-.126,0],m:'guma',z:'drazek'},{r:.02,a:[0,.078,0],b:[0,.082,0],m:'stal',z:'drazek'},...LAWKA(.05)]}
});

/* ================= plecy i reszta klatki =================
   Technika sprawdzona w źródłach (grudzień 2026), kąty tułowia od poziomu: ściąganie – odchylenie 5–15° do tyłu, drążek do górnej części klatki; podciąganie – od prostych rąk do brody nad drążkiem;
   wiosła w opadzie – tułów 30–45°, kolana miękkie, sztanga blisko nóg do brzucha; hantel w podporze – tułów prawie poziomo, łokieć blisko ciała, do biodra; na skosie – ławka 30–45°;
   australijskie – ciało w jednej linii, klatka do gryfu; proste ręce – skłon 20–45°, łokcie stale lekko ugięte, od wysokości głowy do ud; szrugsy – barki pionowo w górę, ręce proste;
   martwy – kolano ok. 100–115°, biodra wyżej niż kolana, barki tuż przed gryfem, gryf pionowo przy nogach, na górze pełny wyprost bez odchylania; prostowanie grzbietu – zgięcie w biodrach, plecy proste, do jednej linii. */
const spr=id=>typeof CW[id].sprzet==='function'?CW[id].sprzet():CW[id].sprzet;
const zamien=b=>Object.fromEntries(Object.entries(b).map(([k,a])=>/_[rl]$/.test(k)?[k.replace(/_([rl])$/,(_,s)=>s==='r'?'_l':'_r'),a]:[k,a.rotation||a.side_bend?{...a,rotation:-(a.rotation||0),side_bend:-(a.side_bend||0)}:a])); /* odbicie lustrzane: skręt i skłon w bok tułowia też zmieniają stronę */
/* lewa ręka osobno: liczona jako prawa w odbiciu, cel i łokieć podane po lewej stronie (x dodatnie) */
function lewa(p,base,root,cel,along,lokiec,x0,wol){
  const m=v=>{const n=new V(-v.x,v.y,v.z); for(const k of ['wy','wx','wp','reg','podloga','wiele','wn'])if(v[k]!==undefined)n[k]=v[k]; if(v.palce)n.palce=new V(-v.palce.x,v.palce.y,v.palce.z); return n};
  const l=chwyt(zamien(base),[-root[0],root[1],root[2]],m(cel),m(along),m(lokiec),x0,wol), ang={...p.ang}; for(const k of ['upper_arm','forearm','radius','hand'])ang[k+'_l']=l.ang[k+'_r'];
  return {...p,ang,lx:l.x,miss:Math.max(p.miss||0,l.miss),tilt:Math.max(p.tilt||0,l.tilt)}}
const reg=(v,o)=>Object.assign(v,{wn:.25},o); /* wn: jak mocno trzymać nadgarstek prosto */
const bark=(base,root,flexion=150,abduction=20)=>staw({...base,...both({upper_arm:{flexion,abduction}})},root,'upper_arm_r'); /* bark przy uniesionej ręce: łopatka jedzie w górę razem z nią */
/* powtarza ruch z przesuniętą postacią, aż bark (po ułożeniu ręki) trafi w zadane miejsce */
const wBarku=(ile,root,sh,licz)=>{let w; for(let i=0;i<ile;i++){w=licz(root,w&&w.x); const s=staw(w.ang,root,'upper_arm_r'); root=[root[0],root[1]+sh.y-s.y,root[2]+sh.z-s.z]} return licz(root,w.x)};
const zasieg=(sh,x,dz=0,l=.552)=>Math.sqrt(l*l-(x-sh.x)**2-dz*dz); /* jak nisko (wysoko) sięga prosta ręka */
/* ---- wyciąg górny ---- */
const siad=(u,l0,l1)=>{const lean=mix(l0,l1,u), base=both({...GRIP,pelvis:{flexion:lean},spine_03:{flexion:mix(0,-3,u)},spine_04:{flexion:mix(0,-4,u)},spine_05:{flexion:mix(0,-4,u)},neck_01:{flexion:mix(-4,2,u)},head:{flexion:mix(-6,3,u)},scapula:{elevation:mix(5,-7,u),protraction:mix(4,-14,u)},
  thigh:{flexion:90+lean,abduction:14,rotation:10},shin:{flexion:90,rotation:-14},foot:{dorsiflexion:2,inversion:0}}); return [base,biodro(base,[0,.462,.079])]};
const WYCIAG_G=(zaczep=0)=>spr('drazek').filter(p=>p.z!=='drazek').map(p=>p.z==='linka'?{...p,b:[0,zaczep,0]}:p);
/* ---- drążek do podciągania ---- */
const PDR=2.25, ZDR=.10, RAMA_DR=[{r:.016,a:[-.68,PDR,ZDR],b:[.68,PDR,ZDR],m:'stal'},...[-1,1].flatMap(s=>[{size:[.07,PDR+.06,.07],at:[s*.70,(PDR+.06)/2,ZDR],m:'rama'},{size:[.07,.05,1.1],at:[s*.70,.025,ZDR],m:'rama'},{r:.02,a:[s*.70,.05,ZDR-.48],b:[s*.70,.72,ZDR-.02],m:'rama'}]),{size:[1.4,.05,.06],at:[0,.025,ZDR+.5],m:'rama'}];
function zwis(u,prev,x,al,e1,sup,tyl=.02,przed=.165){ /* przed: jak daleko przed barkami jest drążek na górze */
  const w0={root:{flexion:mix(-2,-13,u)},spine_04:{flexion:mix(0,-4,u)},spine_05:{flexion:mix(0,-4,u)},neck_01:{flexion:mix(-6,-3,u)},head:{flexion:mix(-8,-5,u)},scapula:{elevation:mix(9,-7,u),protraction:mix(4,-12,u)},thigh:{flexion:mix(8,6,u),abduction:1},shin:{flexion:mix(14,22,u)},foot:{dorsiflexion:-34}};
  const b=both({...GRIP,...w0}), s=bark(b,[0,0,0],mix(150,40,u),30), g=zasieg(bark(b,[0,0,0]),x,.02,.566), sh=new V(s.x,PDR-mix(g,.045,u),ZDR-mix(tyl,przed,u));
  const e=reg(new V(mix((x+s.x)/2-.01,e1[0],u),mix(PDR-g/2,PDR+e1[1],u),mix(sh.z+.02,ZDR+e1[2],u)),{wy:9,reg:sup?undefined:.08}), w=[mix(130,30,u),mix(45,40,u),sup?0:12,mix(15,130,u),sup||-6,0,0];
  return wBarku(3,[0,sh.y-s.y,sh.z-s.z],sh,(root,x0)=>chwyt(b,root,new V(x,PDR,ZDR),al,e,x0||prev||[130,40,-20,20,sup,0,0],w))}
/* ---- wiosła w opadzie ---- */
/* postać w skłonie: th = pochylenie tułowia od pionu, hy = wysokość bioder, zs = gdzie są barki; stopy w miejscu */
function opad(c,u,o){
  const w0={root:{flexion:o.th},scapula:{protraction:mix(o.p0??14,-16,u),elevation:mix(2,-3,u)},neck_01:{flexion:-9},head:{flexion:-11}}, b0={root:{flexion:o.th}}, r0=biodro(b0,[0,o.hy,0]), root=[0,r0[1],r0[2]+o.zs-staw(b0,r0,'upper_arm_r').z], L=noga(w0,root,[-(o.st||.15),.085,-.045],o.palce||10,c.n); c.n=L.x;
  const base=both({...GRIP,...w0,...L.ang}); return {base,root,sh:staw(base,root,'upper_arm_r')}}
function wioslo_szt(c,u,prev,o){
  const {base,root,sh}=opad(c,u,o), D=new V(...obroc(o.th,root,[0,o.dot[0],o.dot[1]+.016])); if(!u)c.b0=sh.y-zasieg(sh,-o.x,o.zb-sh.z,.572);
  const bar=new V(0,mix(c.b0,D.y,u),mix(o.zb,D.z,Math.pow(u,1.25))), e=reg(new V(mix((-o.x+sh.x)/2-.01,-o.ex,u),mix((c.b0+sh.y)/2,D.y+.292,u),mix((o.zb+sh.z)/2,D.z+o.ez,u)),{wy:9,reg:.05});
  return {...chwyt(base,root,new V(-o.x,bar.y,bar.z),new V(o.pod?1:-1,0,0),e,prev||[45,8,0,12,o.pod?0:-150,0,0],[mix(45,-30,u),mix(8,o.pod?12:45,u),0,mix(12,85,u),o.pod?0:-150,0,0]),bar:bar.toArray()}}
/* ręce skrzyżowane na klatce: dłoń przy przeciwnym barku, przedramiona na krzyż (lewe na prawym); stałe względem tułowia */
let _krzyz=null; const KRZYZ=()=>{if(_krzyz)return _krzyz; const base=both({...Object.fromEntries(Object.entries(OTWARTA).map(([k,a])=>[k,/^thumb/.test(k)?a:{...a,flexion:(a.flexion||0)+9}])),scapula:{protraction:12}}), R=[0,0,0], w=[35,-10,40,110,-80,0,0];
  const f=(s,dz)=>[new V(-s*.085,1.345,.103+dz*.8),new V(-s*.62,-.78,0).normalize(),reg(new V(s*.165,1.14,.140+dz*.8),{wy:12,wp:20,wn:.04,wiele:true,palce:new V(-s*.80,.56,-.30).normalize()})];
  let [c,a,e]=f(-1,0), p=chwyt(base,R,c,a,e,w,w); [c,a,e]=f(1,.055); p=lewa(p,base,R,c,a,e,w,w); const q=swiat2(solve(p.ang),R); if(process.env.DBG)console.log('  ręce na klatce: mija o',p.miss.toFixed(0),'mm',['forearm_r','hand_r','middle_03_r','forearm_l','hand_l','middle_03_l'].map(n=>n+' '+q.p[ix.get(n)].toArray().map(v=>v.toFixed(2)).join(',')).join(' | '),p.x.map(v=>v.toFixed(0)).join(' '));
  _krzyz=Object.fromEntries(Object.entries(p.ang).filter(([k])=>/^(upper_arm|forearm|radius|hand|index|middle|ring|little|thumb|scapula)/.test(k))); return _krzyz};
const SMITH=(z,h)=>[...[-1,1].flatMap(s=>[{r:.019,a:[s*.56,.05,z],b:[s*.56,h-.05,z],m:'stal'},{r:.034,f:.004,a:[s*.56,-.05,0],b:[s*.56,.05,0],m:'guma',z:'drazek'},{size:[.06,h,.06],at:[s*.56,h/2,z-.30],m:'rama'},{size:[.06,.05,.80],at:[s*.56,.025,z-.02],m:'rama'},{size:[.05,.05,.33],at:[s*.56,h-.04,z-.15],m:'rama'}]),{size:[1.12,.06,.06],at:[0,h-.03,z-.30],m:'rama'}];
Object.assign(CW,{
  /* ---- klatka ---- */
  ujemh:{czas:[1.2,.3,1.9,.35],kamera:[42,18,4.0,.70,.10],
    klatka(u,prev){const root=biodro({root:{flexion:-110}},[0,.80,.20]), w0=lezy(-110,root,u), L=noga(w0,root,[-.13,.46,.735],7,this.n,.0,24); this.n=L.x; const base=both({...GRIP,...w0,...L.ang}), sh=staw(base,root,'upper_arm_r'), D=new V(...obroc(-110,root,[0,1.24,.17]));
      const xt=-.15, top=sh.y+zasieg(sh,xt,.02,.55), h=new V(mix(-.43,xt,Math.pow(u,1.2)),mix(D.y,top,u),mix(D.z,sh.z+.02,1-Math.pow(1-u,1.5))), e=reg(new V(mix(-.455,-.235,u),mix(D.y-.297,(top+sh.y)/2-.01,u),mix(D.z+.03,sh.z+.02,u)),{wy:9,wn:.03});
      return chwyt(base,root,h,new V(-.95,0,.3),e,prev||[10,60,0,100,-150,0,0],[mix(5,88,u),mix(60,8,u),0,mix(100,12,u),-150,0,0])},
    sprzet:()=>[...HANTEL(.055,.08),...spr('ujemsz').filter(p=>p.z!=='drazek')]},
  smithsk:{czas:[1.3,.3,2.0,.35],kamera:[36,14,4.5,.86,-.06],klatka(u,prev){return sztanga(this,u,prev,-60,RS(),NOGI_S,[1.352,.122],.385,1.5,1)},
    sprzet:()=>{const z=obroc(-60,RS(),[0,1.352,.138])[2]; return [...SZTANGA(.15,.68,.86),...LAWKA_SKOS(),...SMITH(z,1.95)]}},

  /* ---- wyciąg górny ---- */
  drazekw:{czas:[1.4,.4,2.1,.3],kamera:[150,10,4.35,.97,.2],podloga:-.05,
    klatka(u,prev){const [base,root]=siad(u,-3,-13), sh=staw(base,root,'upper_arm_r'); if(!u){const s=bark(base,root); this.y0=s.y+zasieg(s,-.062,.17-s.z,.566)} const bar=new V(0,mix(this.y0,.925,u),mix(.17,.20,u)), e=reg(new V(mix(-.165,-.265,u),mix((this.y0+sh.y)/2,.655,u),mix(.14,.0,u)),{wy:9});
      return {...chwyt(base,root,new V(-.062,bar.y,bar.z),new V(0,mix(0,-.15,u),1).normalize(),e,prev||[150,15,0,15,-80,0,0],[mix(150,20,u),12,0,mix(15,120,u),-80,0,0]),bar:bar.toArray()}},
    sprzet:()=>[...[-1,1].flatMap(k=>[{r:.0145,a:[k*.062,0,-.075],b:[k*.062,0,.075],m:'guma',z:'drazek'},{r:.0085,a:[k*.062,0,-.074],b:[0,.125,-.012],m:'stal',z:'drazek'},{r:.0085,a:[k*.062,0,.074],b:[0,.125,.012],m:'stal',z:'drazek'}]),{r:.012,f:.004,a:[0,.125,-.03],b:[0,.125,.03],m:'stal',z:'drazek'},{r:.013,f:.004,a:[0,.125,0],b:[0,.175,0],m:'stal',z:'drazek'},...WYCIAG_G(.17)]},
  drazekp:{czas:[1.4,.4,2.1,.3],kamera:[150,10,4.35,.97,.2],podloga:-.05,
    klatka(u,prev){const [base,root]=siad(u,-3,-10), sh=staw(base,root,'upper_arm_r'); if(!u){const s=bark(base,root); this.y0=s.y+zasieg(s,-.215,.17-s.z,.566)} const bar=new V(0,mix(this.y0,.92,u),mix(.17,.20,u)), e=reg(new V(mix(-.225,-.265,u),mix((this.y0+sh.y)/2,.665,u),mix(.14,.01,u)),{wy:9,reg:.08});
      return {...chwyt(base,root,new V(-.215,bar.y,bar.z),new V(1,0,0),e,prev||[150,10,0,15,0,0,0],[mix(150,20,u),12,14,mix(15,125,u),-10,0,0]),bar:bar.toArray()}},
    sprzet:()=>[{r:.014,a:[-.36,0,0],b:[.36,0,0],m:'stal',z:'drazek'},...[-1,1].map(s=>({r:.0185,a:[s*.29,0,0],b:[s*.14,0,0],m:'guma',z:'drazek'})),{r:.013,f:.004,a:[0,.01,0],b:[0,.05,0],m:'stal',z:'drazek'},...WYCIAG_G(.045)]},
  drazekj:{czas:[1.4,.4,2.1,.3],kamera:[150,10,4.35,.97,.2],podloga:-.05,
    klatka(u,prev){let [base,root]=siad(u,-2,-6); base={...base,scapula_r:{elevation:mix(17,-7,u),protraction:mix(8,-14,u)},scapula_l:{elevation:-1,protraction:0}}; for(const k in OTWARTA)base[k+'_l']=Object.fromEntries(Object.entries(GRIP[k]).map(([d,v])=>[d,v*(k.startsWith('thumb')?1:.42)]));
      const sh=staw(base,root,'upper_arm_r'), x0=-.165; if(!u){const s=bark(base,root); this.y0=s.y+zasieg(s,x0,.17-s.z,.566)} const bar=new V(mix(x0,-.255,u),mix(this.y0,.875,u),mix(.17,.17,u)), e=reg(new V(mix(-.20,-.30,u),mix((this.y0+sh.y)/2,.655,u),mix(.14,-.06,u)),{wy:9,wp:8});
      let p=chwyt(base,root,bar,new V(0,0,1),e,prev||[150,15,0,15,-90,0,0],[mix(150,10,u),12,0,mix(15,115,u),-80,0,0]); p=lewa(p,base,root,new V(.185,.694,.345),new V(1,0,0),reg(new V(.33,.80,.16),{wy:9}),this.l||[40,20,0,60,-150,0,0],[40,20,0,60,-150,0,0]); this.l=p.lx; return {...p,bar:bar.toArray()}},
    sprzet:()=>[{r:.0145,a:-.062,b:.062,m:'guma',z:'rece',strona:'r'},{r:.004,z:'brama',strona:'r',a:[0,2.16,.2],b:[0,1,0],m:'linka'},...WYCIAG_G(.17).filter(p=>p.z!=='linka')]},

  /* ---- podciąganie ---- */
  podcn:{czas:[1.4,.4,2.1,.3],kamera:[150,4,5.6,1.28,.06],klatka(u,prev){return zwis(u,prev,-.37,new V(-1,0,0),[-.43,-.255,-.10],-150)},sprzet:RAMA_DR},
  podcp:{czas:[1.4,.4,2.1,.3],kamera:[150,4,5.6,1.28,.06],klatka(u,prev){return zwis(u,prev,-.225,new V(1,0,0),[-.265,-.27,-.09],0,.07,.183)},sprzet:RAMA_DR},
  wioslon:{czas:[1.2,.4,1.8,.3],kamera:[122,4,4.6,.52,.0],
    klatka(u,prev){const pz=(k,u)=>{const w0={root:{flexion:k-90},scapula:{protraction:mix(12,-16,u)},neck_01:{flexion:mix(2,-2,u)},head:{flexion:mix(4,-2,u)},shin:{flexion:2},foot:{dorsiflexion:-8}}, b=both({...GRIP,...w0}), a=staw(b,[0,0,0],'foot_r'); return [b,[0,.072-a.y,.86-a.z]]};
      const K1=28, [,r1]=pz(K1,1), B=new V(...obroc(K1-90,r1,[0,1.335,.146])); if(!u){let lo=2,hi=K1; for(let i=0;i<40;i++){const m=(lo+hi)/2, [b,r]=pz(m,0), s=staw(b,r,'upper_arm_r'); s.distanceTo(new V(-.325,B.y,B.z))>.551?lo=m:hi=m} this.k0=hi; if(process.env.DBG)console.log('kąt ciała na dole',hi.toFixed(1),'gryf',B.y.toFixed(2),B.z.toFixed(2))}
      const k=mix(this.k0,K1,u), [base,root]=pz(k,u), sh=staw(base,root,'upper_arm_r'), n=new V(0,Math.cos((90-k)*rad),0); n.set(0,Math.sin((90-k)*rad),-Math.cos((90-k)*rad)*-1); const nn=v3(obroc(k-90,[0,0,0],[0,0,1]));
      const e0=sh.clone().lerp(new V(-.325,B.y,B.z),.5), e1=new V(-.405,B.y,B.z).addScaledVector(nn,-.285).add(new V(0,0,.0)), e=reg(e0.lerp(e1,u),{wy:9});
      return {...chwyt(base,root,new V(-.325,B.y,B.z),new V(-1,0,0),e,prev||[70,20,0,15,-150,0,0],[mix(70,-10,u),mix(20,50,u),0,mix(15,95,u),-150,0,0]),bar:B.toArray()}},
    sprzet:()=>{const k=28, w={root:{flexion:k-90},shin:{flexion:2},foot:{dorsiflexion:-8}}, a=staw(w,[0,0,0],'foot_r'), B=obroc(k-90,[0,.072-a.y,.86-a.z],[0,1.335,.146]); return [{r:.014,a:[-.72,B[1],B[2]],b:[.72,B[1],B[2]],m:'stal'},...[-1,1].flatMap(s=>[{size:[.07,1.15,.07],at:[s*.66,.575,B[2]-.055],m:'rama'},{size:[.05,.03,.10],at:[s*.66,B[1]-.029,B[2]+.01],m:'stal'},{size:[.07,.05,.80],at:[s*.66,.025,B[2]-.055],m:'rama'}]),{size:[1.32,.06,.05],at:[0,1.12,B[2]-.055],m:'rama'}]}}
});

/* ławka przodem (pozycja jak w vraise, inny kąt): st = pochylenie tułowia od pionu */
const LAWKA_PRZOD=(st,r,dl=.62,sr=1.15)=>{const p=(y,z)=>obroc(st,r,[0,y,z]), a=p(1.26,.25), b=p(.98,.25); return [{size:[.27,dl,.075],at:p(sr,.172),obrot:[st,0,0],m:'skaj',zaokr:.03},{size:[.07,dl-.1,.05],at:p(sr,.232),obrot:[st,0,0],m:'rama'},{r:.024,a,b:[0,.05,a[2]+.02],m:'rama'},{r:.024,a:b,b:[0,.05,b[2]-.10],m:'rama'},
  {size:[.05,.045,a[2]-b[2]+.36],at:[0,.03,(a[2]+b[2])/2-.04],m:'rama'},{size:[.42,.045,.07],at:[0,.0225,a[2]+.12],m:'rama'},{size:[.36,.045,.07],at:[0,.0225,b[2]-.20],m:'rama'}]};
const PLYTA=R=>[{r:R,f:.007,a:[0,0,0],b:[0,0,.035],m:'guma'}];
Object.assign(CW,{
  /* ---- wiosłowania ---- */
  wioslosz:{czas:[1.2,.45,1.8,.3],kamera:[126,14,4.25,.66,.44],
    klatka(u,prev){
      const w0={pelvis:{flexion:mix(6,-3,u)},spine_03:{flexion:mix(2,-1,u)},spine_04:{flexion:mix(3,-3,u)},spine_05:{flexion:mix(3,-4,u)},scapula:{protraction:mix(18,-18,u),elevation:mix(2,-4,u)},neck_01:{flexion:mix(-7,3,u)},head:{flexion:mix(-4,1,u)}}, root=biodro(w0,[0,.47,0]), L=noga(w0,root,KOSTKA,4,this.n||[80,8,5,25,0,0],-.01,PODP); this.n=L.x;
      const base=both({...GRIP,...w0,...L.ang}), sh=staw(base,root,'upper_arm_r'), X=-.37; if(!u)this.z0=sh.z+Math.sqrt(.555**2-(X-sh.x)**2-(sh.y-.82)**2); const bar=new V(0,mix(.82,.84,u),mix(this.z0,.150,u)), e=reg(new V(mix((X+sh.x)/2-.02,-.475,u),mix(.90,.80,u),mix((this.z0+sh.z)/2,-.115,u)),{wy:9});
      return {...chwyt(base,root,new V(X,bar.y,bar.z),new V(-1,0,0),e,prev||[60,20,0,15,-150,0,0],[mix(60,-10,u),mix(20,65,u),0,mix(15,95,u),-150,0,0]),bar:bar.toArray(),stos:wznios([0,.80,1.13],null,bar,this)}},
    sprzet:()=>[{r:.014,a:[-.42,0,0],b:[.42,0,0],m:'stal',z:'drazek'},...[-1,1].flatMap(s=>[{r:.014,a:[s*.42,0,0],b:[s*.53,-.06,0],m:'stal',z:'drazek'},{r:.0185,a:[s*.45,0,0],b:[s*.29,0,0],m:'guma',z:'drazek'}]),{r:.013,f:.004,a:[0,0,.01],b:[0,0,.055],m:'stal',z:'drazek'},...spr('wioslo').filter(p=>p.z!=='drazek').map(p=>p.z==='linka'?{...p,b:[0,0,.05]}:p)]},
  wiosloh:{czas:[1.2,.4,1.8,.3],kamera:[-122,24,4.1,.62,-.04],
    klatka(u,prev){
      const X=-.115, T=80, w0={root:{flexion:T},neck_01:{flexion:-11},head:{flexion:-13}}, r=biodro({root:{flexion:T}},[0,.868,-.30]), root=[X,r[1],r[2]], P=noga(w0,root,[-.325,.085,-.36],10,this.n,-.03); this.n=P.x;
      let base=both({...GRIP,...w0}); for(const [k,a] of Object.entries(P.ang))base[k+'_r']=a; for(const k in OTWARTA)base[k+'_l']=pompka.p[k]||OTWARTA[k];
      Object.assign(base,{thigh_l:{flexion:T+3,abduction:0,rotation:0},shin_l:{flexion:91},foot_l:{dorsiflexion:-42},scapula_r:{protraction:mix(16,-16,u),elevation:mix(4,-3,u)},scapula_l:{protraction:4,elevation:0}});
      const sh=staw(base,root,'upper_arm_r'), sl=staw(base,root,'upper_arm_l'); if(!u)this.y0=sh.y-zasieg(sh,-.375,.01,.572);
      const el=new V(-.395,sh.y+.045,sh.z-.225), h=new V(-.40,mix(this.y0,el.y-.295,u),mix(sh.z+.005,el.z+.02,Math.pow(u,1.15))), e=reg(new V(mix((sh.x-.375)/2,-.385,u),mix((sh.y+this.y0)/2,el.y,u),mix(sh.z-.01,el.z,u)),{wy:9,reg:.05});
      let p=chwyt(base,root,h,new V(0,0,-1),e,prev||[75,5,0,12,-80,0,0],[mix(75,-20,u),mix(5,15,u),0,mix(12,85,u),-80,0,0]);
      const B=.4275, le=reg(new V(sl.x+.03,(sl.y+B)/2+.03,sl.z-.03),{wy:9,podloga:[B+.030,B+.042],palce:new V(-.08,0,1)}); p=lewa(p,base,root,new V(sl.x-.03,B+.018,sl.z+.05),new V(1,0,0),le,this.l||[80,5,0,15,-150,-80,0],[80,5,0,15,-150,-80,0]); this.l=p.lx; return p},
    sprzet:()=>[...HANTEL(.06,.08).map(p=>({...p,strona:'r'})),...LAWKA().map(p=>{const q={...p}; q.at=[p.at[0],p.at[1],p.at[2]-.02]; return q})]},
  wioslohl:{czas:[1.2,.4,1.8,.3],kamera:[142,20,4.0,.66,.10],
    klatka(u,prev){
      const st=52, w0={root:{flexion:st},scapula:{protraction:mix(16,-18,u),elevation:mix(2,-4,u)},neck_01:{flexion:-7},head:{flexion:-8}}, root=biodro({root:{flexion:st}},[0,.78,-.17]), L=noga(w0,root,[-.15,.136,-.52],9,this.n,-.02,22); this.n=L.x; const base=both({...GRIP,...w0,...L.ang,toes:{extension:22}}), sh=staw(base,root,'upper_arm_r'); if(!u)this.y0=sh.y-zasieg(sh,-.265,.0,.572);
      const el=new V(-.375,sh.y-.035,sh.z-.215), h=new V(mix(-.265,-.335,u),mix(this.y0,el.y-.293,u),mix(sh.z,el.z+.03,Math.pow(u,1.15))), e=reg(new V(mix((sh.x-.27)/2-.01,el.x,u),mix((sh.y+this.y0)/2,el.y,u),mix(sh.z-.005,el.z,u)),{wy:9,reg:.05});
      return chwyt(base,root,h,new V(mix(-.25,-.12,u),0,-1).normalize(),e,prev||[55,5,0,12,-90,0,0],[mix(55,-20,u),mix(5,25,u),0,mix(12,85,u),-85,0,0])},
    sprzet:()=>[...HANTEL(.05,.075),...LAWKA_PRZOD(52,biodro({root:{flexion:52}},[0,.78,-.17]),.50,1.18)]},
  wioslog:{czas:[1.2,.35,1.8,.3],kamera:[126,20,4.3,.72,.06],klatka(u,prev){return wioslo_szt(this,u,prev,{th:50,hy:.80,zs:.145,zb:.138,x:.34,ex:.43,ez:-.03,dot:[1.13,.130]})},sprzet:()=>SZTANGA(.19)},
  wiosloi:{czas:[1.2,.35,1.8,.3],kamera:[126,20,4.3,.76,.04],klatka(u,prev){return wioslo_szt(this,u,prev,{th:44,hy:.81,zs:.135,zb:.138,x:.235,ex:.285,ez:-.09,dot:[1.07,.130],pod:1})},sprzet:()=>SZTANGA(.19)},
  wiosloa:{czas:[1.2,.35,1.8,.3],kamera:[126,20,4.95,.62,-.36],
    klatka(u,prev){const {base,root,sh}=opad(this,u,{th:47,hy:.79,zs:.16,st:.215,palce:14}), R=1.50, P=[0,.05,-1.26], X=-.078; if(!u){let y=sh.y-.5; for(let i=0;i<20;i++){const z=P[2]+Math.sqrt(R*R-(y-P[1])**2); y=sh.y-zasieg(sh,X,z-sh.z,.572)} this.y0=y}
      const D=obroc(47,root,[0,1.12,.128+.088]); if(!u){let b=.7; for(let i=0;i<20;i++){const z=P[2]+Math.sqrt(R*R-(b-P[1])**2), k=staw({root:{flexion:47}},root,'spine_04'); b=D[1]+(z-D[2])*Math.tan(43*rad)} this.y1=b; if(process.env.DBG)console.log('uchwyt od',this.y0.toFixed(2),'do',b.toFixed(2))}
      const y=mix(this.y0,this.y1,u), a=Math.asin((y-P[1])/R), h=new V(X,y,P[2]+R*Math.cos(a)), e=reg(new V(mix((X+sh.x)/2-.02,-.255,u),mix((sh.y+this.y0)/2,this.y1+.235,u),mix((h.z+sh.z)/2,h.z-.10,u)),{wy:9});
      return {...chwyt(base,root,h,new V(0,-Math.sin(a),-Math.cos(a)),e,prev||[45,-5,0,12,-80,0,0],[mix(45,-30,u),mix(-5,12,u),0,mix(12,90,u),-80,0,0]),bar:[0,0,0],ram:[...P,...os([1,0,0],-a/rad)]}},
    sprzet:()=>[{r:.014,a:[0,0,.05],b:[0,0,1.66],m:'stal'},{r:.0235,a:[0,0,1.64],b:[0,0,1.98],m:'stal'},{r:.125,f:.007,a:[0,0,1.70],b:[0,0,1.735],m:'guma'},{r:.125,f:.007,a:[0,0,1.738],b:[0,0,1.773],m:'guma'},{r:.09,f:.007,a:[0,0,1.776],b:[0,0,1.803],m:'guma'},{r:.03,f:.005,a:[0,0,0],b:[0,0,.14],m:'rama'},
      {r:.009,a:[-.078,0,1.565],b:[.078,0,1.565],m:'stal'},{r:.009,a:[-.078,0,1.435],b:[.078,0,1.435],m:'stal'},...[-1,1].map(s=>({r:.0145,a:[s*.078,0,1.425],b:[s*.078,0,1.575],m:'guma'}))].map(p=>({...p,z:'ram',strona:'r'})).concat({size:[.34,.022,.30],at:[0,.011,-1.26],m:'rama'},{r:.024,a:[-.055,.05,-1.26],b:[.055,.05,-1.26],m:'stal'},...[-1,1].map(s=>({size:[.014,.07,.07],at:[s*.05,.045,-1.26],m:'rama'})))},
  wysokie:{czas:[1.3,.45,1.9,.3],kamera:[142,12,4.7,.92,.34],
    klatka(u,prev){
      const w0={scapula:{protraction:mix(14,-16,u),elevation:mix(12,-6,u)},spine_04:{flexion:mix(1,-4,u)},spine_05:{flexion:mix(1,-4,u)},neck_01:{flexion:mix(-4,2,u)},head:{flexion:mix(-4,1,u)}}, root=biodro(w0,[0,.53,0]), L=noga(w0,root,[-.17,.085,.30],11,this.n); this.n=L.x; const base=both({...GRIP,...w0,...L.ang}), P=new V(-.285,.80,1.05);
      if(!u){const s=staw({...base,...both({upper_arm:{flexion:130,abduction:10}})},root,'upper_arm_r'), l=.95; let a=40; for(let i=0;i<60;i++){const h=new V(P.x,P.y+l*Math.cos(a*rad),P.z-l*Math.sin(a*rad)); a+=(h.distanceTo(s)-.563)*60} this.a0=a; if(process.env.DBG)console.log('dźwignia na górze',a.toFixed(1))}
      const l=.95, a=mix(this.a0,75,u), h=new V(P.x,P.y+l*Math.cos(a*rad),P.z-l*Math.sin(a*rad)), sh=staw(base,root,'upper_arm_r'), e=reg(new V(mix(-.27,-.36,u),mix((h.y+sh.y)/2+.02,.835,u),mix((h.z+sh.z)/2,-.10,u)),{wy:9});
      return {...chwyt(base,root,h,new V(-1,0,0),e,prev||[125,10,0,12,-150,0,0],[mix(125,5,u),mix(10,30,u),0,mix(12,115,u),-150,0,0]),bar:[0,0,0],stos:.26*u,ram:[...P.toArray(),...os([1,0,0],-a)]}},
    sprzet:()=>[...SIEDZISKO(-.03),{size:[.24,.34,.08],at:[0,.90,.17],m:'skaj',zaokr:.03},{size:[.06,.80,.06],at:[0,.45,.262],m:'rama'},{size:[.06,.06,1.25],at:[0,.06,.86],m:'rama'},{size:[.07,.80,.07],at:[0,.43,1.05],m:'rama'},{r:.022,a:[-.35,.80,1.05],b:[.35,.80,1.05],m:'stal'},
      {r:.021,a:[-.105,0,0],b:[-.105,.95,0],m:'rama',z:'ram'},{r:.0165,a:[-.115,.95,0],b:[.075,.95,0],m:'guma',z:'ram'},{r:.036,f:.005,a:[-.14,0,0],b:[-.07,0,0],m:'guma',z:'ram'},...KOLUMNA(1.52,1.75)]},

  /* ---- proste ręce, barki ---- */
  narciarz:{czas:[1.4,.4,2.0,.3],kamera:[128,9,4.7,1.02,.36],
    klatka(u,prev){
      const w0={root:{flexion:24},scapula:{elevation:mix(9,-5,u),protraction:mix(9,-6,u)},spine_04:{flexion:mix(2,-1,u)},neck_01:{flexion:-6},head:{flexion:-7}}, root=biodro({root:{flexion:24}},[0,.865,-.15]), L=noga(w0,root,[-.13,.085,-.05],10,this.n); this.n=L.x; const base=both({...GRIP,...w0,...L.ang}), a=mix(31,-83,u)*rad, X=-.215, d=new V(0,Math.sin(a),Math.cos(a)); let sh=staw({...base,...both({upper_arm:{flexion:mix(140,5,u)}})},root,'upper_arm_r'), w;
      for(let i=0;i<3;i++){const h=new V(X,sh.y,sh.z).addScaledVector(d,.556), n=new V(0,Math.cos(a),-Math.sin(a)), e=reg(new V(-.262,sh.y,sh.z).addScaledVector(d,.27).addScaledVector(n,-.02),{wy:12,reg:.03}); w={...chwyt(base,root,h,new V(-1,0,0),e,w?w.x:prev||[140,0,0,18,-150,0,0],[mix(140,-5,u),8,0,18,-150,0,0]),h}; sh=staw(w.ang,root,'upper_arm_r')}
      const bar=[0,w.h.y,w.h.z]; return {...w,bar,stos:wznios([0,2.16,1.0],null,new V(...bar),this)}},
    sprzet:()=>[{r:.0135,a:[-.31,0,0],b:[.31,0,0],m:'stal',z:'drazek'},...[-1,1].map(s=>({r:.0175,a:[s*.28,0,0],b:[s*.14,0,0],m:'guma',z:'drazek'})),{r:.012,f:.004,a:[0,.008,0],b:[0,.045,0],m:'stal',z:'drazek'},...KOLUMNA(1.52),...GORA(1.52,1.0).map(p=>p.z==='linka'?{...p,b:[0,.04,0]}:p)]},
  szrugih:{czas:[1.0,.5,1.5,.35],kamera:[148,8,3.85,.90,.02],
    klatka(u,prev){const base=both({...GRIP,scapula:{upward:mix(-7,27,u),elevation:mix(-4,12,u),protraction:mix(3,-2,u)},neck_01:{flexion:1}}), sh=staw(base,[0,0,0],'upper_arm_r',1), X=-.285, g=zasieg(sh,X,0,.573); return chwyt(base,[0,0,0],new V(X,sh.y-g,sh.z-.005),new V(0,0,-1),reg(new V((X+sh.x)/2-.012,sh.y-.272,sh.z-.012),{wy:9,reg:.03}),prev||[0,8,0,10,-80,0,0],[0,8,0,10,-80,0,0],1)},
    sprzet:()=>HANTEL(.06,.095)},
  szrugis:{czas:[1.0,.5,1.5,.35],kamera:[148,8,4.3,.90,.02],
    klatka(u,prev){const base=both({...GRIP,scapula:{upward:mix(-7,27,u),elevation:mix(-4,12,u),protraction:mix(5,0,u)},neck_01:{flexion:1}}), sh=staw(base,[0,0,0],'upper_arm_r',1), X=-.285, Z=.149, g=zasieg(sh,X,Z-sh.z,.573), bar=[0,sh.y-g,Z]; return {...chwyt(base,[0,0,0],new V(X,bar[1],Z),new V(-1,0,0),reg(new V((X+sh.x)/2-.022,sh.y-.268,(Z+sh.z)/2-.02),{wy:9,reg:.03}),prev||[10,8,0,10,-150,0,0],[10,8,0,10,-150,0,0],1),bar}},
    sprzet:()=>SZTANGA(.20)},

  /* ---- prostowniki ---- */
  martwy:{czas:[1.6,.4,2.0,.4],kamera:[124,12,4.6,.80,-.02],
    klatka(u,prev){
      /* piszczele prostują się do pionu, zanim gryf minie kolana, dopiero potem biodra idą do przodu; gryf cały czas tuż przy nogach */
      const gl=x=>{x=clamp(x,0,1); return x*x*(3-2*x)}, ZB=mix(.098,.123,u*u), X=-.27, th=73.5*(1-Math.pow(u,1.9)), A0=[-.14,.085,-.036], c={root:{flexion:th}}, s0=staw(c,[0,0,0],'upper_arm_r'), hp=staw(c,[0,0,0],'thigh_r');
      const w0={root:{flexion:th},scapula:{protraction:mix(8,-2,u),elevation:mix(-4,-3,u)},neck_01:{flexion:mix(-12,0,u)},head:{flexion:mix(-12,0,u)}}, sz=mix(.040,-.046-ZB+s0.z-hp.z,Math.pow(u,2.3));
      const poz=kz=>{const z=ZB+sz-s0.z, hz=hp.z+z, ky=A0[1]+Math.sqrt(.4312**2-(kz-A0[2])**2); return [0,ky+Math.sqrt(Math.max(0,.3937**2-(hz-kz)**2))-hp.y,z]}, gryf=root=>{const s=staw(both(w0),root,'upper_arm_r'); return s.y-zasieg(s,X,ZB-s.z,.568)};
      if(!u){let lo=0,hi=.2; for(let i=0;i<40;i++){const m=(lo+hi)/2; gryf(poz(m))>.225?lo=m:hi=m} this.k0=lo}
      const root=poz(u<.6?mix(this.k0,.004,gl(u/.6)):mix(.004,-.014,gl((u-.6)/.4))), L=noga(w0,root,A0,12,this.n,-.0); this.n=L.x; const base=both({...GRIP,...w0,...L.ang}), sh=staw(base,root,'upper_arm_r'), bar=[0,gryf(root),ZB];
      return {...chwyt(base,root,new V(X,bar[1],ZB),new V(-1,0,0),reg(new V((X+sh.x)/2-.018,(bar[1]+sh.y)/2+.01,(ZB+sh.z)/2-.02),{wy:9,reg:.03}),prev||[60,5,0,10,-150,0,0],[mix(60,8,u),6,0,10,-150,0,0]),bar}},
    sprzet:()=>SZTANGA(.225,.60,.80)},
  prostl:{czas:[1.5,.4,2.1,.3],kamera:[112,10,4.6,.78,.02],
    klatka(u){const f=mix(74,0,u), w0={root:{flexion:45+f},spine_03:{flexion:mix(2,0,u)},spine_04:{flexion:mix(2,0,u)},neck_01:{flexion:mix(2,-3,u)},head:{flexion:mix(2,-3,u)},thigh:{flexion:f,abduction:0},shin:{flexion:3},foot:{dorsiflexion:2}}; return {root:biodro({root:{flexion:45+f}},[0,.86,0]),ang:{...both(w0),...KRZYZ()}}},
    sprzet:()=>{const r=biodro({root:{flexion:45}},[0,.86,0]), p=(y,z,x=0)=>obroc(45,r,[x,y,z]); return [...[-1,1].map(s=>({size:[.17,.25,.085],at:p(.715,.150,s*.105),obrot:[45,0,0],m:'skaj',zaokr:.035})),{size:[.34,.12,.04],at:p(.715,.21),obrot:[45,0,0],m:'rama'},{size:[.06,.75,.06],at:p(.355,.235),obrot:[45,0,0],m:'rama'},{size:[.42,.03,.32],at:p(-.018,.045),obrot:[45,0,0],m:'guma'},
      {r:.045,f:.01,a:p(.20,-.150,-.24),b:p(.20,-.150,.24),m:'skaj'},...[-1,1].map(s=>({r:.014,a:p(.20,-.150,s*.235),b:p(.20,.235,s*.235),m:'stal'})),{r:.018,a:p(.20,.235,-.24),b:p(.20,.235,.24),m:'stal'},{size:[.06,.045,1.25],at:[0,.03,-.10],m:'rama'},{size:[.50,.045,.07],at:[0,.0225,.50],m:'rama'},{size:[.50,.045,.07],at:[0,.0225,-.70],m:'rama'},{r:.026,a:p(.60,.24),b:[0,.05,.44],m:'rama'}]}},
  prostm:{czas:[1.5,.4,2.1,.3],kamera:[116,12,4.3,.80,-.18],
    klatka(u){const f=mix(30,-24,u), w0={pelvis:{flexion:f},spine_03:{flexion:mix(3,-2,u)},spine_04:{flexion:mix(3,-2,u)},neck_01:{flexion:mix(-3,3,u)},head:{flexion:mix(-3,3,u)}}, root=biodro(w0,[0,.55,0]), L=noga(w0,root,[-.13,.215,.46],8,this.n||[90,5,5,60,0,0],-.01,-18); this.n=L.x; return {root,ang:{...both({...w0,...L.ang}),...KRZYZ()},bar:[0,0,0],stos:.22*u,ram:[0,.55,0,...os([1,0,0],f)]}},
    sprzet:()=>[{size:[.36,.08,.42],at:[0,.40,.06],m:'skaj',zaokr:.03},{size:[.08,.36,.08],at:[0,.18,.02],m:'rama'},{size:[.30,.16,.07],at:[0,.56,-.185],m:'skaj',zaokr:.03},{size:[.06,.30,.05],at:[0,.42,-.235],m:'rama'},{size:[.40,.03,.28],at:[0,.105,.555],obrot:[-18,0,0],m:'guma'},{size:[.07,.10,.07],at:[0,.06,.56],m:'rama'},{size:[.07,.05,1.55],at:[0,.03,-.13],m:'rama'},{size:[.50,.045,.07],at:[0,.0225,.02],m:'rama'},
      {r:.065,f:.012,a:[-.23,.43,-.232],b:[.23,.43,-.232],m:'skaj',strona:'r'},{r:.016,a:[-.27,.43,-.232],b:[.27,.43,-.232],m:'stal',strona:'r'},{r:.021,a:[-.27,0,0],b:[-.27,.43,-.232],m:'rama'},{r:.036,f:.005,a:[-.30,0,0],b:[-.235,0,0],m:'guma'}].map((p,i)=>i>7?{...p,z:'ram'}:p).concat([-1,1].map(s=>({size:[.05,.52,.05],at:[s*.335,.27,0],m:'rama'})),{size:[.72,.045,.06],at:[0,.0225,0],m:'rama'},KOLUMNA(-.92,1.45))}
});
/* ================= barki =================
   Technika sprawdzona w źródłach (grudzień 2026). Wyciskanie nad głowę: oparcie 80–85°, hantle od wysokości uszu, łokcie lekko przed tułowiem, na górze prawie proste ręce nad barkami; sztanga – chwyt tuż za szerokość barków, na dole gryf na obojczykach i przedramiona pionowo, głowa cofa się, gdy gryf mija twarz;
   suwnica – gryf pionowo tuż przed twarzą, do brody; maszyna – uchwyty na dole na wysokości barków; arnoldki – z dłoni do siebie przed twarzą, obrót w pierwszej połowie ruchu.
   Półsztanga jednorącz – przeciwna noga z przodu, lekki skłon w biodrach, ręka po skosie w górę i w przód. Wznosy na lince – łokieć stale 10–30°, do wysokości barków; bokiem: wyciąg na dole po stronie wolnej ręki, linka przed ciałem; w przód: tyłem do wyciągu, linka między nogami.
   Rozpiętki odwrotne – łokcie stale lekko ugięte, tułów się nie prostuje; na linkach: linki na krzyż, wyciągi na wysokości barków. Lina do twarzy – łokcie na wysokości barków, na końcu dłonie obok uszu, końce liny rozchylone.
   Podciąganie do klatki – chwyt na szerokość barków, łokcie najwyżej na wysokości barków. Rotacje – łokieć 90° przy tułowiu, rusza się tylko przedramię. Pompki szczytowe – biodra wysoko, głowa schodzi przed dłonie. */
const tor3=(a,b,c,u)=>new V(...[0,1,2].map(i=>a[i]*(1-u)*(1-2*u)+b[i]*4*u*(1-u)+c[i]*u*(2*u-1))); /* gładka droga przez trzy punkty: u = 0, .5, 1 */
/* lewa ręka zwisa swobodnie (ćwiczenia jedną ręką) */
const wolna=(p,kat={})=>{const ang={...p.ang}; for(const k of Object.keys(GRIP))delete ang[k+'_l']; return {...p,ang:{...ang,upper_arm_l:{abduction:3},forearm_l:{flexion:14},radius_l:{},hand_l:{},scapula_l:{},...kat}}};
/* lewa ręka z osobno policzonego ułożenia (l liczone jak prawa) */
const druga=(p,l)=>{const ang={...p.ang}; for(const k of ['upper_arm','forearm','radius','hand'])ang[k+'_l']=l.ang[k+'_r']; return {...p,ang,miss:Math.max(p.miss,l.miss),tilt:Math.max(p.tilt,l.tilt)}};
/* siedzenie na ławce z prawie pionowym oparciem; st = odchylenie w tył */
const SIAD_B=(c,st,w)=>{const w0={root:{flexion:-st},...w}, root=biodro({root:{flexion:-st}},[0,.53,0]), L=noga(w0,root,[-.20,.085,.37],12,c.n); c.n=L.x; return {root,base:both({...GRIP,...w0,...L.ang})}};
const LAWKA_PION=(st,zt=-.56)=>{const r=biodro({root:{flexion:-st}},[0,.53,0]), p=(y,z)=>obroc(-st,r,[0,y,z]); return [{size:[.34,.075,.40],at:[0,.385,.03],m:'skaj',zaokr:.03},{size:[.28,.62,.075],at:p(1.235,-.172),obrot:[-st,0,0],m:'skaj',zaokr:.03},{size:[.07,.56,.045],at:p(1.20,-.231),obrot:[-st,0,0],m:'rama'},
  {size:[.07,.055,.52],at:[0,.325,-.03],m:'rama'},{r:.022,a:p(1.30,-.25),b:[0,.05,zt],m:'rama'},{size:[.06,.30,.06],at:[0,.165,.12],m:'rama'},{size:[.05,.045,+(.20-zt).toFixed(3)],at:[0,.03,+(.08+zt/2).toFixed(3)],m:'rama'},{size:[.46,.045,.07],at:[0,.0225,+(zt-.02).toFixed(3)],m:'rama'},{size:[.36,.045,.07],at:[0,.0225,.17],m:'rama'}]};
/* wyciskanie w górę: h0/h1 = dłoń na dole i na górze względem barku [x, w górę, w przód], e0 = łokieć na dole względem barku */
const nadGlowe=(base,root,u,prev,h0,h1,e0,al=()=>new V(-1,0,0),wol0=[20,45,0,120,-150,0,0])=>{
  const sh=staw(base,root,'upper_arm_r'), up=bark(base,root,165,20), g=up.y+zasieg(up,h1[0],h1[2],h1[1]||.572), k=1-Math.pow(1-u,1.6), h=new V(mix(h0[0],h1[0],Math.pow(u,1.25)),mix(sh.y+h0[1],g,k),mix(sh.z+h0[2],up.z+h1[2],u));
  const e=reg(new V(mix(sh.x+e0[0],(h1[0]+up.x)/2-.03,u),mix(sh.y+e0[1],g-.29,k),mix(sh.z+e0[2],up.z+h1[2]*.5+.03,u)),{wy:9,reg:.02});
  return chwyt(base,root,h,al(u),e,prev||wol0,[mix(20,150,u),mix(45,25,u),0,mix(120,12,u),-150,0,0])};
/* wyciąg po jednej stronie: połowa bramy; s = strona (1 = lewa), X = gdzie stoi słup, y = wysokość kółka, dz = przesunięcie w przód, H = wysokość słupa */
const SLUP=(s,X,y,dz,H=1.85)=>BRAMA(y).flatMap(p=>{if(p.z==='brama')return [{...p,strona:'r',a:[s*(X-.08),y,-.16+dz]}]; const x=p.at?p.at[0]:(p.a[0]+p.b[0])/2; if(x*s<.1)return []; const m=v=>[v[0]+s*(X-1.18),v[1],v[2]+dz], n={...p}; for(const k of ['at','a','b'])if(p[k])n[k]=m(p[k]); if(p.size&&p.size[1]>2){n.size=[p.size[0],H,p.size[2]];n.at[1]=H/2} else if(p.b&&p.b[1]>2)n.b[1]=H-.04; else if(p.at&&p.at[1]>2)n.at[1]=H-.03; return [n]});
/* słup przed postacią z kółkiem na wybranej wysokości */
const WIEZA=(z,y)=>[...KOLUMNA(z,1.95),{size:[.46,.09,.05],at:[0,y,z],m:'rama',przod:1},...[-1,1].map(s=>({size:[.014,.07,.25],at:[s*.026,y,z-.14],m:'stal',przod:1})),{r:.045,a:[-.013,y,z-.24],b:[.013,y,z-.24],m:'guma',przod:1}];
/* podciąganie do klatki: łokieć idzie po łuku wokół barku (st = odwiedzenie), a dłoń wisi pod nim w odległości przedramienia */
const zaLokciem=(sh,st,x,z,b=.91)=>{const a=st*rad, e=new V(sh.x-.277*Math.sin(a)*b,sh.y-.277*Math.cos(a),sh.z+.277*Math.sin(a)*Math.sqrt(1-b*b)), y=e.y-Math.sqrt(Math.max(.01,.302**2-(x-e.x)**2-(z-e.z)**2)); return [reg(e,{wy:12,reg:undefined,wn:.05}),new V(x,y,z)]};
const UCHWYT={r:.0135,a:-.074,b:.074,m:'guma',z:'rece'};
/* rotacja barku: łokieć przy tułowiu zgięty pod kątem prostym, f = kierunek przedramienia od przodu (plus = do brzucha) */
const rotacja=(u,prev,f0,f1)=>{const f=mix(f0,f1,u)*rad, base=both({...GRIP,scapula:{protraction:-5,elevation:-2}}), E=reg(new V(-.262,1.102,-.012),{wy:12}), h=new V(E.x+.302*Math.sin(f),1.104,E.z+.302*Math.cos(f));
  return {...wolna(chwyt(base,[0,0,0],h,new V(0,-1,0),E,prev||[5,5,0,90,-80,0,0],[5,5,0,90,-80,0,0],1)),bar:[0,0,0],stos:.16*u}};
Object.assign(CW,{
  /* ---- nad głowę ---- */
  ohph:{czas:[1.3,.35,1.9,.35],kamera:[32,9,4.2,.88,.0],
    klatka(u,prev){const {base,root}=SIAD_B(this,8,{scapula:{elevation:mix(0,6,u)},neck_01:{flexion:4},head:{flexion:3}}); return nadGlowe(base,root,u,prev,[-.43,.265,.115],[-.215,.579,.02],[-.25,-.035,.115])},
    sprzet:()=>[...HANTEL(),...LAWKA_PION(8)]},
  ohp:{czas:[1.3,.35,1.9,.35],kamera:[32,7,4.5,1.12,.03],
    klatka(u,prev){const g=Math.sin(Math.PI*Math.min(1,u*1.35))*(u<.74?1:0), w0={scapula:{upward:mix(0,14,u),elevation:mix(0,6,u)},neck_01:{flexion:mix(-3,2,u)-7*g},head:{flexion:mix(-4,2,u)-9*g}}, base=both({...GRIP,...w0}), X=.275, up=bark(base,[0,0,0],165,20), top=up.y+zasieg(up,-X,.02,.578);
      const bar=new V(0,mix(1.425,top,1-Math.pow(1-u,1.6)),mix(mix(.108,.148,Math.sin(Math.PI*Math.min(1,u*1.6))),-.007,Math.pow(u,2.2))), e=reg(new V(mix(-.262,(-X+up.x)/2-.02,u),mix(1.19,top-.29,u),mix(.135,.03,u)),{wy:9,reg:.03});
      return {...chwyt(base,[0,0,0],new V(-X,bar.y,bar.z),new V(-1,0,0),e,prev||[40,20,0,130,-150,0,0],[mix(40,165,u),mix(20,20,u),0,mix(130,12,u),-150,0,0],1),bar:bar.toArray()}},
    sprzet:()=>SZTANGA(.16)},
  ohpm:{czas:[1.2,.35,1.9,.35],kamera:[40,12,4.5,.90,-.16],
    klatka(u,prev){const w0={scapula:{elevation:mix(-1,5,u),protraction:-4},neck_01:{flexion:-2}}, root=biodro(w0,[0,.53,0]), L=noga(w0,root,[-.20,.085,.38],13,this.n); this.n=L.x; const base=both({...GRIP,...w0,...L.ang}), X=-.35, R=.72, P=new V(X,1.30,-.66), sh=staw(base,root,'upper_arm_r'), up=bark(base,root,165,20);
      if(!u){this.a0=Math.asin((sh.y+.045-P.y)/R)/rad; let a=20; for(let i=0;i<60;i++){const h=new V(X,P.y+R*Math.sin(a*rad),P.z+R*Math.cos(a*rad)); a+=(.576-h.distanceTo(bark({...base},root,165,20)))*60} this.a1=a}
      const a=mix(this.a0,this.a1,1-Math.pow(1-u,1.5)), h=new V(X,P.y+R*Math.sin(a*rad),P.z+R*Math.cos(a*rad)), e=reg(new V(mix(X-.005,(X+up.x)/2-.03,u),mix(h.y-.295,h.y-.29,u),mix(h.z-.01,(h.z+up.z)/2+.02,u)),{wy:9,reg:.02});
      return {...chwyt(base,root,h,new V(-1,0,0),e,prev||[10,40,0,130,-150,0,0],[mix(10,150,u),mix(40,25,u),0,mix(130,12,u),-150,0,0]),bar:[0,0,0],stos:.26*u,ram:[...P.toArray(),...os([1,0,0],-a)]}},
    sprzet:()=>[...OPARTY(),{r:.021,a:[-.125,0,0],b:[-.125,0,.72],m:'rama',z:'ram'},{r:.0165,a:[-.14,0,.72],b:[.085,0,.72],m:'guma',z:'ram'},{r:.036,f:.005,a:[-.155,0,0],b:[-.095,0,0],m:'guma',z:'ram'},{r:.02,a:[-.51,1.30,-.66],b:[.51,1.30,-.66],m:'stal'},{size:[.07,.06,.64],at:[0,1.30,-.64],m:'rama'},{size:[.07,.05,.66],at:[0,.03,-.63],m:'rama'},...KOLUMNA(-.99,1.72)]},
  ohpsm:{czas:[1.3,.35,1.9,.35],kamera:[34,10,5.0,1.0,.0],
    klatka(u,prev){const st=7, {base,root}=SIAD_B(this,st,{scapula:{elevation:mix(0,6,u)},neck_01:{flexion:-3},head:{flexion:-4}}), X=-.335, z=obroc(-st,root,[0,1.56,.135])[2], y0=obroc(-st,root,[0,1.51,0])[1], up=bark(base,root,150,20), top=up.y+zasieg(up,X,z-up.z,.577), y=mix(y0,top,1-Math.pow(1-u,1.6));
      const e=reg(new V(mix(X-.03,(X+up.x)/2-.03,u),mix(y0-.297,top-.27,u),mix(z-.03,(z+up.z)/2+.02,u)),{wy:9,reg:.02}); this.z=z;
      return {...chwyt(base,root,new V(X,y,z),new V(-1,0,0),e,prev||[30,40,0,120,-150,0,0],[mix(30,145,u),mix(40,25,u),0,mix(120,12,u),-150,0,0]),bar:[0,y,z]}},
    sprzet:()=>{const r=biodro({root:{flexion:-7}},[0,.53,0]), z=obroc(-7,r,[0,1.56,.135])[2]; return [...SZTANGA(.15,.68,.86),...LAWKA_PION(7),...SMITH(z,2.05)]}},
  arnoldki:{czas:[1.5,.35,2.1,.35],kamera:[30,9,4.2,.88,.02],
    klatka(u,prev){const {base,root}=SIAD_B(this,8,{scapula:{elevation:mix(0,6,u),protraction:mix(6,0,u)},neck_01:{flexion:4},head:{flexion:3}}), up=bark(base,root,165,20), s0=staw(base,root,'upper_arm_r'), X=-.215, top=up.y+zasieg(up,X,.02,.579), k=1-Math.pow(1-u,1.35), t=Math.min(1,u/.7), f=t*t*(3-2*t)*Math.PI;
      const h=tor3([-.158,s0.y+.195,s0.z+.285],[-.385,s0.y+.335,s0.z+.125],[X,top,up.z+.02],k), e=reg(tor3([-.185,s0.y-.105,s0.z+.255],[-.445,s0.y+.050,s0.z+.115],[(X+up.x)/2-.03,top-.29,up.z+.04],k),{wy:9});
      return chwyt(base,root,h,new V(Math.cos(f),0,Math.sin(f)),e,prev||[70,0,0,120,0,0,0],[mix(70,150,u),mix(5,25,u),0,mix(120,12,u),mix(0,-150,f/Math.PI),0,0])},
    sprzet:()=>[...HANTEL(.045,.055),...LAWKA_PION(8)]},
  landmine:{czas:[1.2,.35,1.8,.35],kamera:[-80,10,5.85,.95,.62],
    klatka(u,prev){const R=2.08, P=new V(-.12,.05,1.74), poza=t=>{const w=wykrok(this,{pelvis:{flexion:mix(5,14,t)},spine_03:{flexion:mix(1,2,t)},neck_01:{flexion:-3},head:{flexion:-4},scapula:{elevation:mix(0,3,t),protraction:mix(-8,10,t)}}), b={}; for(const [k,a] of Object.entries(w.base))b[NOGI.test(k)?k.replace(/_([rl])$/,(_,s)=>s==='r'?'_l':'_r'):k]=a; return {base:b,root:w.root}};
      const cel=(x,y)=>new V(x,y,P.z-Math.sqrt(R*R-(y-P.y)**2-(x-P.x)**2)); if(!u){const w=poza(1), s=bark(w.base,w.root,125,10); let y=1.65; for(let i=0;i<60;i++)y+=(.575-cel(-.165,y).distanceTo(s))*.6; this.y1=y; this.y0=staw(poza(0).base,poza(0).root,'upper_arm_r').y+.045}
      const {base,root}=poza(u), sh=staw(base,root,'upper_arm_r'), h=cel(mix(-.235,-.165,u),mix(this.y0,this.y1,1-Math.pow(1-u,1.4))), d=h.clone().sub(P).normalize(), e=reg(new V(mix(-.29,(h.x+sh.x)/2-.03,u),mix(h.y-.27,(h.y+sh.y)/2-.02,u),mix(h.z-.10,(h.z+sh.z)/2,u)),{wy:9,reg:.02});
      return {...wolna(chwyt(base,root,h,d.clone().negate(),e,prev||[10,20,0,130,-80,0,0],[mix(10,120,u),mix(20,10,u),0,mix(130,14,u),-80,0,0])),bar:[0,0,0],ram:[...P.toArray(),...new Q().setFromUnitVectors(new V(0,0,1),d).toArray()]}},
    sprzet:()=>[{r:.014,a:[0,0,.05],b:[0,0,1.78],m:'stal'},{r:.0225,a:[0,0,1.76],b:[0,0,2.15],m:'stal'},{r:.16,f:.007,a:[0,0,1.80],b:[0,0,1.835],m:'guma'},{r:.11,f:.007,a:[0,0,1.838],b:[0,0,1.868],m:'guma'},{r:.03,f:.005,a:[0,0,0],b:[0,0,.14],m:'rama'}].map(p=>({...p,z:'ram',strona:'r'})).concat({size:[.34,.022,.30],at:[-.12,.011,1.74],m:'rama'},{r:.024,a:[-.175,.05,1.74],b:[-.065,.05,1.74],m:'stal'},...[-1,1].map(s=>({size:[.014,.07,.07],at:[-.12+s*.05,.045,1.74],m:'rama'})))},
  /* ---- wznosy na linkach ---- */
  wznosyl:{czas:[1.3,.35,2.0,.35],kamera:[18,8,4.9,1.06,.05],
    klatka(u,prev){const base=both({...GRIP,scapula:{elevation:mix(0,3,u)}}), w=luk(base,[0,0,0],u,[.16,-.93,.36],[-.96,.02,.28],t=>[mix(.75,.05,t),mix(0,-.12,t),mix(.55,1,t)],prev||[25,-5,0,18,-110,0,0],[mix(25,15,u),mix(-5,88,u),0,18,mix(-110,-85,u),0,0],.564,1,13,.05,t=>[mix(-.8,0,t),mix(0,.35,t),-1]);
      return {...wolna(w),bar:[0,0,0],stos:.26*u}},
    sprzet:()=>[{...UCHWYT,strona:'r'},...SLUP(1,.76,.14,.38)]},
  wznosypl:{czas:[1.3,.35,2.0,.35],kamera:[40,9,4.45,.95,.05],
    klatka(u,prev){const w0={pelvis:{flexion:5},scapula:{elevation:mix(0,3,u),protraction:mix(0,6,u)},neck_01:{flexion:-2},head:{flexion:-3}}, root=biodro(w0,[0,.880,-.02]), L=noga(w0,root,[-.215,.085,-.055],11,this.n); this.n=L.x; const base=both({...GRIP,...w0,...L.ang}), X=-.15, a=mix(-73.5,2,u)*rad, d=new V(0,Math.sin(a),Math.cos(a)); let sh=staw(base,root,'upper_arm_r'), w, h;
      for(let i=0;i<3;i++){h=new V(X,sh.y,sh.z).addScaledVector(d,.564); const e=reg(new V((X+sh.x)/2-.03,sh.y,sh.z).addScaledVector(d,.274).addScaledVector(new V(0,-Math.cos(a),Math.sin(a)),.010),{wy:12,reg:.02}); w=chwyt(base,root,h,new V(-1,0,0),e,w?w.x:prev||[20,5,0,18,-150,0,0],[mix(20,92,u),5,0,16,-150,0,0]); sh=staw(w.ang,root,'upper_arm_r')}
      const bar=[0,h.y,h.z]; return {...w,bar,stos:wznios([0,.15,-.29],null,new V(...bar),this)}},
    sprzet:()=>[{r:.0135,a:[-.25,0,0],b:[.25,0,0],m:'stal',z:'drazek'},...[-1,1].map(s=>({r:.0175,a:[s*.225,0,0],b:[s*.08,0,0],m:'guma',z:'drazek'})),{r:.004,a:[0,.15,-.29],b:[0,0,0],m:'linka',z:'linka'},{r:.045,a:[-.013,.105,-.30],b:[.013,.105,-.30],m:'guma'},...[-1,1].map(s=>({size:[.014,.10,.09],at:[s*.026,.085,-.305],m:'rama'})),{size:[.07,.045,.38],at:[0,.0225,-.45],m:'rama'},...KOLUMNA(-.66,1.80)]},
  /* ---- tył barków ---- */
  rozpodwh:{czas:[1.3,.4,2.0,.35],kamera:[142,18,4.2,.78,.05],
    klatka(u,prev){const th=62, {base,root}=opad(this,u,{th,hy:.80,zs:.18,st:.14,palce:10,p0:12}), k=[0,Math.cos(th*rad),Math.sin(th*rad)];
      return luk(base,root,u,[-.06,-1,.06],[-.97,.02,.20],()=>k,prev||[70,5,0,18,-80,0,0],[mix(70,20,u),mix(5,85,u),0,18,-80,0,0],.56,0,-20)},
    sprzet:()=>HANTEL(.047,.062)},
  rozpodwl:{czas:[1.3,.4,2.0,.35],kamera:[152,10,5.95,1.08,.25],
    klatka(u,prev){const base=both({...GRIP,scapula:{protraction:mix(14,-14,u),elevation:mix(1,-2,u)}}), f=(dy,p)=>luk(base,[0,0,0],u,[.20,dy,.97],[-.985,-.07,-.05],t=>[0,1,.9*t],p||[80,-10,0,18,-80,0,0],[mix(80,5,u),mix(-10,88,u),mix(0,45,u),18,-80,0,0],.558,1,-18,.05), r=f(.06,prev), l=f(-.09,this.l); this.l=l.x;
      return {...druga(r,l),bar:[0,0,0],stos:.28*u}},
    sprzet:()=>[UCHWYT,...BRAMA(1.42).flatMap(p=>{const m=v=>[v[0],v[1],v[2]+.78]; if(p.z==='brama')return [{...p,strona:'r',a:[1.10,1.44,.62]},{...p,strona:'l',a:[1.10,1.40,.62]}]; const n={...p}; for(const k of ['at','a','b'])if(p[k])n[k]=m(p[k]); return [n]})]},
  facepull:{czas:[1.2,.5,1.9,.3],kamera:[142,13,4.75,1.05,.42],
    klatka(u,prev){const base=both({...GRIP,scapula:{protraction:mix(12,-14,u),elevation:mix(2,0,u)},neck_01:{flexion:1}}), h=new V(mix(-.085,-.315,Math.pow(u,1.25)),mix(1.485,1.655,u),mix(.535,.090,Math.pow(u,1.35))), al=new V(mix(0,.10,u),mix(-1,-.30,u),mix(.10,.95,u)).normalize();
      const e=reg(new V(mix(-.205,-.465,Math.pow(u,1.2)),mix(1.375,1.405,u),mix(.245,-.050,Math.pow(u,1.2))),{wy:12}), w=chwyt(base,[0,0,0],h,al,e,prev||[82,0,-25,24,-65,0,0],[mix(85,10,u),mix(5,90,u),mix(0,-60,u),mix(16,105,u),-80,0,0],1);
      const k=h.clone().addScaledVector(al,.05), P=[0,1.62,1.28], b=new V(0,mix(1.545,1.62,u),k.z+Math.sqrt(.39**2-k.x**2-(mix(1.545,1.62,u)-k.y)**2)); return {...w,bar:b.toArray(),stos:wznios(P,null,b,this)}},
    sprzet:()=>[{r:.0135,a:-.07,b:.05,m:'skaj',z:'rece'},{r:.021,f:.006,a:-.085,b:-.055,m:'guma',z:'rece'},{r:.0115,t:.05,z:'lina',a:[0,0,0],b:[0,1,0],m:'skaj'},{r:.016,f:.005,a:[0,0,-.012],b:[0,0,.035],m:'stal',z:'drazek'},{r:.004,a:[0,1.62,1.28],b:[0,0,.03],m:'linka',z:'linka'},...WIEZA(1.52,1.62)]},
  /* ---- podciąganie do klatki ---- */
  podbrodek:{czas:[1.2,.35,1.9,.35],kamera:[30,8,4.1,.94,.05],
    klatka(u,prev){const base=both({...GRIP,scapula:{elevation:mix(0,6,u)}}), [e,h]=zaLokciem(staw(base,[0,0,0],'upper_arm_r',1),mix(12,98,u),mix(-.265,-.255,u),mix(.147,.165,Math.sin(Math.PI*u/2)),mix(.91,.975,u));
      return {...chwyt(base,[0,0,0],h,new V(-1,0,0),e,prev||[12,8,0,20,-150,0,0],[mix(12,10,u),mix(8,85,u),mix(0,60,u),mix(20,110,u),-150,0,0],1),bar:[0,h.y,h.z]}},
    sprzet:()=>SZTANGA(.115,.42,.54)},
  podbrodekl:{czas:[1.2,.35,1.9,.35],kamera:[52,10,4.6,.93,.36],
    klatka(u,prev){const base=both({...GRIP,scapula:{elevation:mix(0,6,u)}}), al=new V(-1,mix(0,-.25,u),0).normalize(), [e,h]=zaLokciem(staw(base,[0,0,0],'upper_arm_r',1),mix(11,96,u),mix(-.215,-.27,u),mix(.152,.185,u),mix(.91,.97,u));
      const w=chwyt(base,[0,0,0],h,al,e,prev||[12,0,0,24,-150,0,0],[mix(12,10,u),mix(0,85,u),mix(0,60,u),mix(24,110,u),-150,0,0],1), k=h.clone().addScaledVector(al,-.05), P=[0,.16,.62], q=new V(0,P[1]-k.y,P[2]-k.z).normalize(), b=new V(0,k.y,k.z).addScaledVector(q,Math.sqrt(.36**2-k.x**2)); return {...w,bar:b.toArray(),stos:wznios(P,null,b,this)}},
    sprzet:()=>[{r:.0135,a:-.05,b:.07,m:'skaj',z:'rece'},{r:.021,f:.006,a:.055,b:.085,m:'guma',z:'rece'},{r:.0115,t:-.05,z:'lina',a:[0,0,0],b:[0,1,0],m:'skaj'},{r:.016,f:.005,a:[0,-.035,0],b:[0,.012,0],m:'stal',z:'drazek'},{r:.004,a:[0,.16,.62],b:[0,0,0],m:'linka',z:'linka'},{r:.05,a:[-.015,.12,.63],b:[.015,.12,.63],m:'guma'},{size:[.08,.045,.38],at:[0,.045,.79],m:'rama'},...KOLUMNA(.98,1.75)]},
  /* ---- rotatory ---- */
  rotzew:{czas:[1.2,.4,1.8,.35],kamera:[-128,18,4.55,.96,.05],klatka(u,prev){return rotacja(u,prev,44,-52)},sprzet:()=>[{...UCHWYT,strona:'r'},...SLUP(1,.90,1.104,.46)]},
  rotwew:{czas:[1.2,.4,1.8,.35],kamera:[-132,18,4.75,.96,.05],klatka(u,prev){return rotacja(u,prev,-50,44)},sprzet:()=>[{...UCHWYT,strona:'r'},...SLUP(-1,.86,1.104,.50)]},
  /* ---- bez sprzętu ---- */
  pikowe:{czas:[1.2,.3,1.8,.3],kamera:[54,10,4.2,.40,-.08],
    klatka(u,prev){const Z=.44, al=mix(51,50,u), D=mix(.515,.505,u), a=al*rad, S=new V(0,mix(.288,.440,u),Z-mix(.120,.367,u)), w0={root:{flexion:90+al},scapula:{protraction:mix(-6,8,u),elevation:mix(0,8,u)},neck_01:{flexion:mix(-4,2,u)},head:{flexion:mix(-4,2,u)}}, H=S.clone().add(new V(0,D*Math.sin(a),-D*Math.cos(a))), root=biodro({root:{flexion:90+al}},[0,H.y,H.z]);
      const p=mix(45,20,u), T=Z-1.015, L=noga(w0,root,[-.10,mix(.034,.022,u)+.132*Math.sin((29.5+p)*rad),T-.132*Math.cos((29.5+p)*rad)],7,this.n||[100,3,0,6,0,0,0],-.0,p); this.n=L.x; const base=both({...OTWARTA,...w0,...L.ang,toes:{extension:p}}), sh=staw(base,root,'upper_arm_r');
      const e=new V(mix(-.415,-.285,u),mix(.255,.22,u),mix(Z-.17,Z-.19,u)); e.wy=9; e.palce=new V(Math.sin(.2),0,Math.cos(.2)); e.wiele=!prev; e.podloga=[.030,.042];
      const w=chwyt(base,root,new V(-.30,0,Z),new V(-Math.cos(.2),0,Math.sin(.2)),e,prev||[60,60,0,100,-150,-80,0],[mix(60,150,u),mix(60,20,u),0,mix(100,12,u),-150,-80,0]); if(process.env.DBG)console.log('  bark',sh.toArray().map(v=>v.toFixed(2)).join(','),'biodro',H.y.toFixed(2)); return {...w,ang:{...w.ang,...both(pompka.p)}}},
    sprzet:[]},
});
/* ================= biceps i triceps =================
   Technika sprawdzona w źródłach (grudzień 2026). Uginania: ramię nieruchomo przy tułowiu, od prawie prostej ręki do ok. 115–125° zgięcia; na skosie oparcie 55° od poziomu, ramię wisi pionowo, czyli za tułowiem;
   modlitewnik – podpora 45°, góra podpory przy pasze, na górze przedramię prawie pionowo; w podporze o udo – ramię pionowo, łokieć przy wewnętrznej stronie uda; górne wyciągi – ramiona poziomo na boki, wyciąg trochę nad barkami;
   ręka za ciałem – ramię ok. 28° za tułowiem, wyciąg na dole z tyłu, przeciwna noga z przodu.
   Prostowania: rusza się tylko przedramię. Na wyciągu od kąta prostego do prawie prostej ręki; nad głową lekki skłon, ramiona przy głowie; francuskie – ramiona prawie pionowo, gryf do czoła, hantle obok głowy; w opadzie – tułów prawie poziomo, ramię wzdłuż tułowia, przedramię od pionu.
   Wąsko – chwyt na szerokość barków, do dolnej części klatki, łokcie przy ciele. Poręcze – tułów prawie pionowo, na dole łokieć 90°, łokcie do tyłu. Pompki wąskie – dłonie pod klatką, łokcie przy ciele. */
/* f = kierunek przedramienia w stopniach: 0 w dół, 90 do przodu, 180 w górę, 270 do tyłu; KC = dokąd wskazuje kciuk przy chwycie młotkowym */
const PR=f=>new V(0,-Math.cos(f*rad),Math.sin(f*rad)), KC=f=>new V(0,Math.sin(f*rad),Math.cos(f*rad)), wek=(x,y,z)=>new V(x,y,z).normalize();
/* uchwyt pośredni: 0 = podchwyt, 90 = młotkowo, 180 = nachwyt */
const CHW=(f,o)=>new V(Math.cos(o*rad),0,0).addScaledVector(KC(f),-Math.sin(o*rad)).normalize();
/* zginanie w łokciu: ramię stoi w kierunku r, przedramię w kierunku d; o.x = stała odległość dłoni od środka (gryf), o.e = dodatkowe pola łokcia */
function zgiecie(base,root,r,d,al,prev,wol,stoi,o={}){let sh=staw(base,root,'upper_arm_r',stoi), w, E, h; r=r.clone().normalize();
  for(let n=0;n<3;n++){E=sh.clone().addScaledVector(r,.277); const k=d.clone().normalize(); if(o.x!==undefined){const x=clamp((o.x-E.x)/.303,-.9,.9), s=Math.sqrt((1-x*x)/(k.y*k.y+k.z*k.z)); k.set(x,k.y*s,k.z*s)}
    h=E.clone().addScaledVector(k,.303); w=chwyt(base,root,h,al,reg(E.clone(),{wy:45,wx:45,reg:.02,...o.e}),w?w.x:prev,wol,stoi); sh=staw(w.ang,root,'upper_arm_r',stoi)}
  return {...w,h,E,sh}}
/* łokieć między barkiem a dłonią, odsunięty w stronę k */
const miedzy=(sh,h,k,a=.277,b=.303)=>{const d=h.clone().sub(sh), l=Math.min(d.length(),a+b-.0005), t=(a*a-b*b+l*l)/(2*l); d.normalize(); const p=k.clone().addScaledVector(d,-k.dot(d)).normalize(); return sh.clone().addScaledVector(d,t).addScaledVector(p,Math.sqrt(Math.max(0,a*a-t*t)))};
const lap=(base,root,h,al,k,prev,wol,stoi)=>{let sh=staw(base,root,'upper_arm_r',stoi), w; for(let n=0;n<3;n++){w=chwyt(base,root,h,al,reg(miedzy(sh,h,k),{wy:12,reg:.02}),w?w.x:prev,wol,stoi); sh=staw(w.ang,root,'upper_arm_r',stoi)} return w};
/* gryf łamany: jedna część 'ram' bez odbicia; dłoń na skosie .195 od środka. Obrót: strona +1 podchwyt, -1 nachwyt */
const GL=[.195,-.0265], LAMANY=(R=.115)=>{const p=[[-.36,0],[-.26,0],[-.125,-.055],[-.05,-.018],[.05,-.018],[.125,-.055],[.26,0],[.36,0]]; return [...p.slice(1).map((b,i)=>({r:.0135,f:.004,a:[p[i][0]-.003,p[i][1],0],b:[b[0]+.003,b[1],0],m:'stal'})),
  ...[-1,1].flatMap(s=>[{r:.0235,a:[s*.35,0,0],b:[s*.50,0,0],m:'stal'},{r:R,f:.007,a:[s*.38,0,0],b:[s*.415,0,0],m:'guma'},{r:R*.72,f:.007,a:[s*.417,0,0],b:[s*.444,0,0],m:'guma'}])].map(q=>({...q,z:'ram',strona:'r'}))};
const lamany=(h,f,s=1)=>{const k=KC(f).multiplyScalar(s), P=new V(0,h.y,h.z).addScaledVector(k,-GL[1]); return {bar:[0,0,0],ram:[...P.toArray(),...os([1,0,0],s>0?90-f:270-f)]}};
/* modlitewnik: siad w lekkim skłonie, ramiona na podporze pochylonej o 45° */
const FM=45, modl=()=>{const w0={root:{flexion:18},scapula:{protraction:14,elevation:5},neck_01:{flexion:-5},head:{flexion:-7}}; return {w0,root:biodro({root:{flexion:18}},[0,.545,-.02])}}, MR=()=>new V(.06,PR(FM).y,PR(FM).z).normalize();
const siadM=c=>{const {w0,root}=modl(), L=noga(w0,root,[-.215,.085,.32],14,c.n); c.n=L.x; return {root,base:both({...GRIP,...w0,...L.ang})}};
let _mE=null; const lokM=()=>{if(!_mE){const {w0,root}=modl(); _mE=zgiecie(both({...GRIP,...w0}),root,MR(),PR(110),new V(1,0,0),[63,0,0,65,0,0,0],[63,0,0,65,0,0,0])} return _mE};
const PODPORA_M=(sz=.56)=>{const {sh}=lokM(), n=KC(FM), d=PR(FM), p=(s,g)=>[0,sh.y+d.y*s-n.y*g,sh.z+d.z*s-n.z*g], c=p(.30,.086), q=p(.30,.135); return [{size:[sz,.07,.30],at:c,obrot:[90-FM,0,0],m:'skaj',zaokr:.03},{size:[sz-.14,.03,.15],at:p(.345,.132),obrot:[90-FM,0,0],m:'rama'},{size:[.06,q[1]-.04,.06],at:[0,(q[1]-.04)/2+.03,q[2]-.01],m:'rama'},
  {size:[.06,.05,.72],at:[0,.03,.27],m:'rama'},{size:[.46,.045,.07],at:[0,.0225,.63],m:'rama'},...SIEDZISKO(-.04)]};
const przesun=(p,dx,dz=0)=>p.map(o=>{const n={...o}; for(const k of ['at','a','b'])if(Array.isArray(n[k])&&n.z!=='rece')n[k]=[n[k][0]+dx,n[k][1],n[k][2]+dz]; return n});
/* wykrok z lewą nogą z przodu */
const wykrokL=(c,w0)=>{const w=wykrok(c,w0), b={}; for(const [k,a] of Object.entries(w.base))b[NOGI.test(k)?k.replace(/_([rl])$/,(_,s)=>s==='r'?'_l':'_r'):k]=a; return {base:b,root:w.root}};
/* słup z kółkiem na wybranej wysokości, za postacią (z ujemne) */
const WIEZA_T=(z,y,h=1.95)=>[...KOLUMNA(z,h),{size:[.46,.09,.05],at:[0,y,z],m:'rama'},...[-1,1].map(s=>({size:[.014,.07,.25],at:[s*.026,y,z+.14],m:'stal'})),{r:.045,a:[-.013,y,z+.24],b:[.013,y,z+.24],m:'guma'}];
const LINA_K=[{r:.0135,a:-.07,b:.05,m:'skaj',z:'rece'},{r:.021,f:.006,a:-.085,b:-.055,m:'guma',z:'rece'},{r:.0115,t:.05,z:'lina',a:[0,0,0],b:[0,1,0],m:'skaj'}], LINA_M=[{r:.0135,a:-.05,b:.07,m:'skaj',z:'rece'},{r:.021,f:.006,a:.055,b:.085,m:'guma',z:'rece'},{r:.0115,t:-.05,z:'lina',a:[0,0,0],b:[0,1,0],m:'skaj'}]; /* gruby koniec liny przy kciuku / przy małym palcu */
const karabin=(h,al,t,P,l=.36)=>{const k=h.clone().addScaledVector(al,t), q=new V(0,P[1]-k.y,P[2]-k.z).normalize(); return new V(0,k.y,k.z).addScaledVector(q,Math.sqrt(l*l-k.x*k.x))};
const DOLNY=(z,y=.16)=>[{r:.004,a:[0,y,z],b:[0,0,0],m:'linka',z:'linka'},{r:.05,a:[-.015,y-.04,z+.01],b:[.015,y-.04,z+.01],m:'guma'},{size:[.08,.045,.38],at:[0,.045,z+.17],m:'rama'},...KOLUMNA(z+.36,1.85)];
const RB_=[-.18,-.953,.22]; /* ramię przy tułowiu, łokieć lekko z przodu, żeby gryf minął uda */
Object.assign(CW,{
  /* ---- biceps ---- */
  bicsz:{czas:[1.2,.35,1.8,.35],kamera:[32,8,4.1,.92,.06],
    klatka(u,prev){const f=mix(22,130,u), w=zgiecie(both({...GRIP,scapula:{protraction:-4,elevation:mix(0,1,u)}}),[0,0,0],new V(...RB_),PR(f),new V(1,0,0),prev||[8,8,0,12,0,0,0],[8,8,0,f-12,0,0,0],1,{x:-.235}); return {...w,bar:[0,w.h.y,w.h.z]}},
    sprzet:()=>SZTANGA(.125,.42,.54)},
  biclam:{czas:[1.2,.35,1.8,.35],kamera:[32,8,4.1,.92,.06],
    klatka(u,prev){const f=mix(26,130,u), w=zgiecie(both({...GRIP,scapula:{protraction:-4,elevation:mix(0,1,u)}}),[0,0,0],new V(-.18,-.95,.245),PR(f),CHW(f,22),prev||[8,8,0,12,-20,0,0],[8,8,0,f-12,-20,0,0],1,{x:-GL[0]}); return {...w,...lamany(w.h,f)}},
    sprzet:()=>LAMANY(.125)},
  bichs:{czas:[1.3,.35,2.0,.35],kamera:[48,11,4.2,.72,-.06],
    klatka(u,prev){const {base,root}=SIAD_B(this,35,{neck_01:{flexion:9},head:{flexion:8}}), f=mix(5,124,u), t=clamp((u-.55)/.42,0,1), o=mix(80,0,t*t*(3-2*t)); return zgiecie(base,root,new V(-.24,-.97,0),PR(f).add(new V(-.17*Math.sin(Math.PI*u),0,0)),CHW(f,o),prev||[-35,8,0,8,-80,0,0],[-35,8,0,f,-o,0,0])},
    sprzet:()=>[...HANTEL(),...LAWKA_PION(35,-.72)]},
  mlotki:{czas:[1.2,.35,1.8,.35],kamera:[34,8,3.85,.90,.06],
    klatka(u,prev){const f=mix(9,124,u); return zgiecie(both({...GRIP,scapula:{elevation:mix(0,1,u)}}),[0,0,0],new V(-.24,-.97,.03),PR(f),CHW(f,90),prev||[2,10,0,10,-80,0,0],[2,10,0,f,-80,0,0],1,{x:mix(-.305,-.275,u)})},
    sprzet:()=>HANTEL()},
  mlotkil:{czas:[1.2,.35,1.8,.35],kamera:[42,8,4.3,.95,.26],
    klatka(u,prev){const f=mix(22,126,u), dl=mix(25,0,u)*rad, al=KC(f).multiplyScalar(-Math.cos(dl)).addScaledVector(PR(f),Math.sin(dl)), P=[0,.16,.62], w=zgiecie(both({...GRIP,scapula:{protraction:-3,elevation:mix(0,1,u)}}),[0,0,-.05],new V(-.15,-.965,.18),PR(f),al,prev||[8,5,0,15,-80,0,10],[8,5,0,f-10,-80,0,mix(20,0,u)],1,{x:mix(-.15,-.125,u)}), b=karabin(w.h,al,.05,P);
      return {...w,bar:b.toArray(),stos:wznios(P,null,b,this)}},
    sprzet:()=>[...LINA_K,{r:.016,f:.005,a:[0,-.035,0],b:[0,.012,0],m:'stal',z:'drazek'},...DOLNY(.62)]},
  modlit:{czas:[1.3,.35,2.0,.35],kamera:[48,16,4.2,.74,.14],
    klatka(u,prev){const {base,root}=siadM(this), f=mix(FM+13,FM+123,u), w=zgiecie(base,root,MR(),PR(f),CHW(f,22),prev||[63,0,0,13,-20,0,0],[63,0,0,f-FM,-20,0,0],0,{x:-GL[0]}); return {...w,...lamany(w.h,f)}},
    sprzet:()=>[...LAMANY(.105),...PODPORA_M()]},
  modlitm:{czas:[1.2,.35,1.9,.3],kamera:[50,16,4.5,.74,.24],
    klatka(u,prev){const {base,root}=siadM(this), f=mix(FM+14,FM+122,u), w=zgiecie(base,root,MR(),PR(f),new V(1,0,0),prev||[63,0,0,13,0,0,0],[63,0,0,f-FM,0,0,0],0,{x:-.205}); return {...w,bar:[0,0,0],stos:.24*u,ram:[-.33,w.E.y,w.E.z,...os([1,0,0],-f)]}},
    sprzet:()=>MASZ_M([{r:.0165,a:[-.005,-.303,0],b:[.225,-.303,0],m:'guma',z:'ram'},{r:.019,a:[0,0,0],b:[0,-.303,0],m:'rama',z:'ram'}])},
  modlith:{czas:[1.3,.35,2.0,.35],kamera:[-50,16,4.2,.74,.14],
    klatka(u,prev){const {base,root}=siadM(this), f=mix(FM+13,FM+123,u), b={...base}; for(const k in OTWARTA)b[k+'_l']=Object.fromEntries(Object.entries(GRIP[k]).map(([d,v])=>[d,v*(k.startsWith('thumb')?1:.25)]));
      const w=zgiecie(b,root,new V(.03,PR(FM).y,PR(FM).z),PR(f),new V(1,0,0),prev||[63,0,0,13,0,0,0],[63,0,0,f-FM,0,0,0]), p=lewa(w,b,root,new V(.235,.640,.20),wek(.92,0,.38),reg(new V(.335,.80,.02),{wy:9}),this.l||[30,20,0,60,-150,0,0],[30,20,0,60,-150,0,0]); this.l=p.lx; return p},
    sprzet:()=>[...HANTEL().map(p=>({...p,strona:'r'})),...PODPORA_M()]},
  koncentr:{czas:[1.2,.4,1.9,.35],kamera:[22,12,4.0,.62,.12],
    klatka(u,prev){const w0={root:{flexion:36},spine_03:{flexion:5},spine_04:{flexion:5},spine_05:{flexion:3},scapula:{protraction:6},neck_01:{flexion:-2},head:{flexion:2}}, root=biodro(w0,[0,.53,-.02]), L=noga(w0,root,[-.32,.085,.36],15,this.n,-.0); this.n=L.x; const base=both({...GRIP,...w0,...L.ang}); for(const k in OTWARTA)base[k+'_l']=Object.fromEntries(Object.entries(GRIP[k]).map(([d,v])=>[d,v*(k.startsWith('thumb')?1:.25)]));
      const f=mix(6,128,u), az=.30, d=PR(f), w=zgiecie(base,root,new V(.17,-.98,.06),new V(d.z*Math.sin(az),d.y,d.z*Math.cos(az)),new V(Math.cos(az),0,-Math.sin(az)),prev||[45,-8,0,8,0,0,0],[45,-8,0,f,0,0,0]);
      const p=lewa(w,base,root,new V(.255,.645,.235),wek(.90,0,.42),reg(new V(.375,.80,.10),{wy:9}),this.l||[45,20,0,50,-150,0,0],[45,20,0,50,-150,0,0]); this.l=p.lx; return p},
    sprzet:()=>[...HANTEL().map(p=>({...p,strona:'r'})),{size:[1.0,.075,.30],at:[0,.39,-.05],m:'skaj',zaokr:.03},{size:[.9,.06,.07],at:[0,.325,-.05],m:'rama'},...[-.38,.38].flatMap(x=>[{size:[.06,.30,.06],at:[x,.165,-.05],m:'rama'},{size:[.07,.045,.40],at:[x,.0225,-.05],m:'rama'}])]},
  bicg:{czas:[1.3,.4,2.0,.3],kamera:[14,8,5.85,1.08,.0],
    klatka(u,prev){const t=24*rad, r=wek(-.985,.02,.16), v=new V(0,Math.cos(t),Math.sin(t)), g=mix(12,124,u)*rad, d=r.clone().multiplyScalar(Math.cos(g)).addScaledVector(v,Math.sin(g)), e={wy:12}; const w=zgiecie(both({...GRIP,scapula:{protraction:2,elevation:mix(0,2,u)}}),[0,0,0],r,d,new V(0,-Math.sin(t),Math.cos(t)),prev||[88,60,-14,0,-14,0,0],[88,60,-14,mix(0,105,u),-10,0,0],1,{e:{reg:.12}});
      return {...w,bar:[0,0,0],stos:.26*u}},
    sprzet:()=>[UCHWYT,...przesun(BRAMA(1.82),0,.24)]},
  bict:{czas:[1.3,.35,2.0,.35],kamera:[-58,8,4.9,.95,-.36],
    klatka(u,prev){const {base,root}=wykrokL(this,{pelvis:{flexion:6},scapula:{protraction:-8},neck_01:{flexion:-2},head:{flexion:-2}}), f=mix(-18,98,u), w=zgiecie(base,root,new V(-.14,PR(-28).y,PR(-28).z),PR(f),new V(1,0,0),prev||[-32,6,0,10,0,0,0],[-32,6,0,f+28,0,0,0],0,{x:-.265,e:{reg:.15}}); return {...wolna(w),bar:[0,0,0],stos:.26*u}},
    sprzet:()=>[{...UCHWYT,strona:'r'},{r:.0035,z:'brama',strona:'r',a:[-.27,.15,-.72],b:[0,1,0],m:'linka'},...przesun([...KOLUMNA(-1.10,1.85),{r:.045,a:[-.013,.105,-.73],b:[.013,.105,-.73],m:'guma'},...[-1,1].map(s=>({size:[.014,.10,.09],at:[s*.026,.085,-.735],m:'rama'})),{size:[.07,.045,.38],at:[0,.0225,-.89],m:'rama'}],-.27)]},
  /* ---- triceps ---- */
  tricdr:{czas:[1.1,.4,1.7,.3],kamera:[122,7,5.0,1.13,.26],
    klatka(u,prev){const base=both({...GRIP,pelvis:{flexion:9},spine_03:{flexion:3},neck_01:{flexion:-3},head:{flexion:-4},scapula:{elevation:-2}}), f=mix(106,16,u), w=zgiecie(base,[0,0,-.06],new V(-.16,-.975,.08),PR(f),new V(-1,0,0),prev||[14,6,0,98,-150,0,0],[14,6,0,f-5,-150,0,0],1,{x:-.195}), bar=new V(0,w.h.y,w.h.z); return {...w,bar:bar.toArray(),stos:wznios([0,2.16,.46],null,bar,this)}},
    sprzet:()=>[{r:.0135,a:[-.29,0,0],b:[.29,0,0],m:'stal',z:'drazek'},...[-1,1].map(s=>({r:.0175,a:[s*.27,0,0],b:[s*.12,0,0],m:'guma',z:'drazek'})),{r:.012,f:.004,a:[0,.008,0],b:[0,.045,0],m:'stal',z:'drazek'},...KOLUMNA(.98),...GORA(.98,.46).map(p=>p.z==='linka'?{...p,b:[0,.04,0]}:p)]},
  tricj:{czas:[1.1,.4,1.7,.3],kamera:[-124,7,5.1,1.13,.28],
    klatka(u,prev){const base=both({...GRIP,pelvis:{flexion:7},spine_03:{flexion:2},neck_01:{flexion:-3},head:{flexion:-3},scapula:{elevation:-2}}), f=mix(106,17,u), w=zgiecie(base,[.22,0,-.06],new V(-.13,-.98,.06),PR(f),CHW(f,150),prev||[12,5,0,98,-120,0,0],[12,5,0,f-4,-120,0,0],1); return {...wolna(w),bar:[0,0,0],stos:.26*u}},
    sprzet:()=>[{...UCHWYT,strona:'r'},{r:.004,z:'brama',strona:'r',a:[0,2.16,.56],b:[0,1,0],m:'linka'},...KOLUMNA(1.08),...GORA(1.08,.56).filter(p=>p.z!=='linka')]},
  tricgl:{czas:[1.2,.4,1.9,.3],kamera:[50,9,5.0,1.08,-.42],
    klatka(u,prev){const {base,root}=wykrok(this,{pelvis:{flexion:20},spine_03:{flexion:3},scapula:{elevation:mix(4,7,u)},neck_01:{flexion:-6},head:{flexion:-7}}), f=mix(271,163,u), al=CHW(f,90), P=[0,1.88,-1.02], w=zgiecie(base,root,new V(.09,PR(151).y,PR(151).z),PR(f),al,prev||[165,5,0,115,-80,0,0],[165,5,0,f-151,-80,0,0],0,{x:mix(-.085,-.155,Math.pow(u,1.5))}), b=karabin(w.h,al,-.05,P); return {...w,bar:b.toArray(),stos:wznios(P,null,b,this)}},
    sprzet:()=>[...LINA_M,{r:.016,f:.005,a:[0,0,-.035],b:[0,0,.012],m:'stal',z:'drazek'},{r:.004,a:[0,1.88,-1.02],b:[0,0,-.03],m:'linka',z:'linka'},...WIEZA_T(-1.26,1.88,2.1)]},
  francuz:{czas:[1.2,.35,2.0,.35],kamera:[52,16,4.3,.64,-.10],
    klatka(u,prev){const w0={...lezy(-90,0,u),scapula:{protraction:-4,elevation:mix(3,2,u)}}, root=[0,.583,1.1], base=both({...GRIP,...w0,...NOGI_P(w0,this)}), f=mix(293,197,u), w=zgiecie(base,root,new V(.02,PR(186).y,PR(186).z),PR(f),CHW(f,158),prev||[96,5,0,105,-130,0,0],[96,5,0,f-186,-130,0,0],0,{x:-GL[0]}); return {...w,...lamany(w.h,f,-1)}},
    sprzet:()=>[...LAMANY(.115),...LAWKA()]},
  francuzh:{czas:[1.2,.35,2.0,.35],kamera:[54,17,4.3,.62,-.10],
    klatka(u,prev){const w0={...lezy(-90,0,u),scapula:{protraction:-4,elevation:mix(3,2,u)}}, root=[0,.583,1.1], base=both({...GRIP,...w0,...NOGI_P(w0,this)}), f=mix(302,197,u); return zgiecie(base,root,new V(.03,PR(186).y,PR(186).z),PR(f),CHW(f,90),prev||[96,5,0,115,-80,0,0],[96,5,0,f-186,-80,0,0],0,{x:-.185})},
    sprzet:()=>[...HANTEL(.045,.06),...LAWKA()]},
  francuzg:{czas:[1.3,.35,2.1,.35],kamera:[58,9,4.6,1.08,-.02],
    klatka(u,prev){const base=both({...OTWARTA,scapula:{elevation:mix(5,9,u)},neck_01:{flexion:1},head:{flexion:2}}), R=[0,0,0], fU=174, f=mix(291,178,u), pl=new V(Math.sin(.5),0,-Math.cos(.5)), al=new V(pl.z,0,-pl.x).normalize(), r=new V(.13,PR(fU).y,PR(fU).z).normalize(); let sh=bark(base,R,165,8), w, h;
      for(let n=0;n<3;n++){const E=sh.clone().addScaledVector(r,.277), k=PR(f).multiplyScalar(mix(.95,.99,u)); h=E.clone().addScaledVector(k,.232).addScaledVector(pl,.075); h.y+=.012; h.x=-.052; const e=E.clone(); e.wy=12; e.palce=pl; e.wp=6; e.wiele=!prev&&!w; w=chwyt(base,R,h,al,e,w?w.x:prev||[170,8,0,115,-150,-10,0],[170,8,0,f-fU,-150,mix(-15,-75,u),0],1); sh=staw(w.ang,R,'upper_arm_r',1)}
      return {...w,bar:[0,h.y,h.z]}},
    sprzet:()=>spr('pullover').filter(p=>p.z==='drazek')},
  waski:{czas:[1.3,.3,2.0,.35],kamera:[52,17,4.1,.62,.02],
    klatka(u,prev){const root=[0,.583,1.1], w0=lezy(-90,root,u), base=both({...GRIP,...w0,...NOGI_P(w0,this)}), sh=staw(base,root,'upper_arm_r'), D=new V(...obroc(-90,root,[0,1.215,.134+.016])), X=-.215, zg=sh.z+.03, gora=sh.y+Math.sqrt(.564**2-(X-sh.x)**2-(zg-sh.z)**2), bar=new V(0,mix(D.y,gora,1-Math.pow(1-u,1.35)),mix(D.z,zg,1-Math.pow(1-u,1.7)));
      return {...lap(base,root,new V(X,bar.y,bar.z),new V(-1,0,0),new V(mix(-.45,-.3,u),-1,mix(.25,.5,u)),prev||[-10,25,0,105,-150,0,0],[mix(-10,88,u),mix(25,8,u),0,mix(105,12,u),-150,0,0]),bar:bar.toArray()}},
    sprzet:()=>[...SZTANGA(),...LAWKA(),...STOJAKI(-.50,1.0)]},
  dipy:{czas:[1.3,.35,2.0,.3],kamera:[128,7,4.75,1.02,-.02],
    klatka(u,prev){u=hamuj(u); const w0={root:{flexion:mix(11,5,u)},scapula:{elevation:mix(3,-6,u),protraction:mix(-6,3,u)},neck_01:{flexion:-3},head:{flexion:-4},thigh:{flexion:mix(10,6,u),abduction:3},shin:{flexion:84},foot:{dorsiflexion:-35}}, b=both({...GRIP,...w0}), H=new V(-.285,1.16,0), s0=staw(b,[0,0,0],'upper_arm_r'), sh=new V(s0.x,1.16+mix(.385,.571,u),mix(.098,.012,u));
      return wBarku(2,[0,sh.y-s0.y,sh.z-s0.z],sh,(root,x0)=>lap(b,root,H,new V(0,0,-1),new V(-.12,.2,-1),x0||prev||[-55,10,0,90,-80,0,0],[mix(-55,-4,u),mix(10,6,u),0,mix(90,10,u),-80,0,0]))},
    sprzet:()=>spr('dipkl')},
  dipym:{czas:[1.2,.35,1.9,.3],kamera:[126,12,4.6,.78,-.22],
    klatka(u,prev){u=hamuj(u); const c=DIPM(), {w0,root,P,R}=c, L=noga(w0,root,[-.17,.085,.38],12,this.n); this.n=L.x; const base=both({...GRIP,...w0,...L.ang,scapula:{elevation:mix(2,-6,u),protraction:-5}}), a=mix(c.a0,c.a1,u), d=new V(0,Math.sin(a),Math.cos(a)), h=P.clone().addScaledVector(d,R);
      return {...lap(base,root,h,d.clone().negate(),new V(-.12,.2,-1),prev||[-45,10,0,95,-80,0,0],[mix(-45,-3,u),mix(10,8,u),0,mix(95,10,u),-80,0,0]),bar:[0,0,0],stos:.24*u,ram:[...P.toArray(),...os([1,0,0],-a/rad)]}},
    sprzet:()=>{const {P,R}=DIPM(), y=P.y, z=P.z; return [...SIEDZISKO(.02),{size:[.28,.62,.08],at:[0,.86,-.168],m:'skaj',zaokr:.03},{size:[.07,1.12,.07],at:[0,.58,-.31],m:'rama'},{r:.02,a:[0,0,0],b:[0,0,R-.075],m:'rama',z:'ram'},{r:.0175,a:[0,0,R-.078],b:[0,0,R+.085],m:'guma',z:'ram'},{r:.036,f:.005,a:[-.03,0,0],b:[.03,0,0],m:'guma',z:'ram'},{r:.02,a:[P.x-.03,y,z],b:[-P.x+.03,y,z],m:'stal'},{size:[.07,y,.07],at:[0,y/2,z],m:'rama'},{size:[.07,.05,.75],at:[0,.03,z/2-.10],m:'rama'},...KOLUMNA(z-.34,1.5)]}},
  tricm:{czas:[1.2,.35,1.9,.3],kamera:[108,7,4.4,.74,.24],
    klatka(u,prev){const {base,root}=siadM(this), f=mix(FM+116,FM+15,u), w=zgiecie(base,root,MR(),PR(f),CHW(f,90),prev||[63,0,0,115,-80,0,0],[63,0,0,f-FM,-80,0,0],0,{x:-.215}); return {...w,bar:[0,0,0],stos:.24*u,ram:[-.33,w.E.y,w.E.z,...os([1,0,0],-f)]}},
    sprzet:()=>MASZ_M([{r:.0165,a:[.115,-.303,-.066],b:[.115,-.303,.088],m:'guma',z:'ram'},{r:.012,a:[-.004,-.303,.082],b:[.118,-.303,.082],m:'stal',z:'ram'},{r:.019,a:[0,0,0],b:[0,-.303,.082],m:'rama',z:'ram'}],.46)},
  kickback:{czas:[1.1,.4,1.8,.35],kamera:[-118,16,4.2,.66,-.10],
    klatka(u,prev){const X=-.115, T=76, w0={root:{flexion:T},neck_01:{flexion:-10},head:{flexion:-12}}, r=biodro({root:{flexion:T}},[0,.868,-.30]), root=[X,r[1],r[2]], P=noga(w0,root,[-.325,.085,-.36],10,this.n,-.03); this.n=P.x;
      const base=both({...GRIP,...w0}); for(const [k,a] of Object.entries(P.ang))base[k+'_r']=a; for(const k in OTWARTA)base[k+'_l']=pompka.p[k]||OTWARTA[k];
      Object.assign(base,{thigh_l:{flexion:T+3,abduction:0,rotation:0},shin_l:{flexion:91},foot_l:{dorsiflexion:-42},scapula_r:{protraction:-10,elevation:-2},scapula_l:{protraction:4,elevation:0}});
      const f=mix(-2,-84,u), sl=staw(base,root,'upper_arm_l'), w=zgiecie(base,root,new V(-.20,.06,-.98),PR(f).add(new V(-.04,0,0)),CHW(f,90),prev||[-15,12,0,88,-80,0,0],[-15,12,0,mix(88,9,u),-80,0,0]);
      const B=.4275, le=reg(new V(sl.x+.03,(sl.y+B)/2+.03,sl.z-.03),{wy:9,podloga:[B+.030,B+.042],palce:new V(-.08,0,1)}), p=lewa(w,base,root,new V(sl.x-.03,B+.018,sl.z+.05),new V(1,0,0),le,this.l||[80,5,0,15,-150,-80,0],[80,5,0,15,-150,-80,0]); this.l=p.lx; return p},
    sprzet:()=>[...HANTEL(.045,.055).map(p=>({...p,strona:'r'})),...spr('wiosloh').filter(p=>p.z!=='rece')]},
  diament:{czas:[1.1,.3,1.7,.3],kamera:[52,11,4.1,.24,-.12],klatka(u,prev){/* przedramię jest już skręcone do końca, więc dłoń leży lekko pochylona: y podnosi ją tak, żeby mały palec nie wszedł w podłogę */ return pompka(u,prev,.006,3.6,18.1,.05,-7,{x:.10,kat:.85,k:[-1,.35,-1],y:.010,x0:[20,0,-40,100,-160,-40,-5]})},sprzet:[]},
});
/* siedząca maszyna do dipów: uchwyty na dźwigniach z osią za oparciem */
let _dip=null; function DIPM(){if(_dip)return _dip; const w0={scapula:{elevation:0,protraction:-5}}, root=biodro(w0,[0,.53,0]), sh=staw({...both({...w0,upper_arm:{abduction:6}})},root,'upper_arm_r'), X=-.285, z=-.62, h0=new V(X,sh.y-.392,sh.z+.012), h1=new V(X,sh.y-.560,sh.z+.028), y=((h0.y**2-h1.y**2)+(h0.z-z)**2-(h1.z-z)**2)/(2*(h0.y-h1.y)), P=new V(X,y,z), R=h0.distanceTo(P); return _dip={w0,root,P,R,a0:Math.asin((h0.y-y)/R),a1:Math.asin((h1.y-y)/R)}}
/* maszyna z podporą pod ramiona: oś dźwigni na wysokości łokci */
function MASZ_M(uchwyt,sz=.50){const {E,sh}=lokM(), q=[sh.y+PR(FM).y*.30-KC(FM).y*.15,sh.z+PR(FM).z*.30-KC(FM).z*.15]; return [...uchwyt,{r:.038,f:.005,a:[-.025,0,0],b:[.028,0,0],m:'guma',z:'ram'},...[-1,1].flatMap(s=>[{r:.018,a:[s*.375,E.y,E.z],b:[s*.375,q[0],q[1]],m:'rama'},{r:.016,a:[s*.385,E.y,E.z],b:[s*.335,E.y,E.z],m:'stal'}]),{r:.018,a:[-.375,q[0],q[1]],b:[.375,q[0],q[1]],m:'rama'},...PODPORA_M(sz),{size:[.07,.05,.72],at:[0,.03,.68],m:'rama'},...KOLUMNA(1.12,1.5)]}
/* ================= przedramiona, uda i łydki =================
   Założenia techniki (grudzień 2026), kąt tułowia od pionu: przysiad ze sztangą z tyłu – gryf nad środkiem stopy przez cały ruch, udo co najmniej poziomo, tułów ok. 40°; z przodu i z hantlem – tułów wyraźnie bardziej pionowo (ok. 20–25°);
   suwnica Smitha – gryf pionowo, stopy lekko z przodu; hack i wypychanie – prowadnice 45°, w kolanie ok. 90–110°, biodra cały czas na oparciu; maszyny na kolano – oś maszyny w osi kolana, wałek tuż nad kostką;
   rumuński – kolana stale ok. 15–20°, plecy proste, ciężar do połowy piszczeli; na jednej nodze – tułów i wolna noga w jednej linii, biodra równo; wykroki – oba kolana ok. 90°, tylne tuż nad podłogą, tułów prawie pionowo; bułgarski – ławka na wysokości kolana, lekki skłon;
   sumo – stopy szerzej niż barki, palce na zewnątrz, kolana w kierunku palców; krzesełko – udo poziomo, kolano nad kostką; nordic – od kolan do głowy jedna linia;
   łydki – pięta poniżej podestu, potem wysoko na palce, kolana proste (siedząc: zgięte 90°); nadgarstki – przedramiona nieruchomo na udach, dłonie za kolanami. */
const lag=x=>{x=clamp(x,0,1); return x*x*(3-2*x)};
/* gdzie jest kostka, gdy poduszka stopy stoi w punkcie b, a stopa jest pochylona o f (plus = pięta w górze) i skręcona o palce */
const zPalcow=(b,f,palce=10)=>{const v=new V(.012,.06,-.13).applyAxisAngle(new V(1,0,0),f*rad).applyAxisAngle(new V(0,1,0),(STOPA-palce)*rad); return [b[0]+v.x,b[1]+v.y,b[2]+v.z]};
/* nogi: q={k:kostka,palce,kol,f:pochylenie stopy,t:zgięcie palców}; obie tak samo albo każda osobno (lewa podana jak prawa, x ujemne) */
const jedna=(ang,root,q,c,n)=>{const L=noga(ang,root,q.k,q.palce??10,c[n]||q.x0,q.kol??-.02,q.f||0); c[n]=L.x; return {...L.ang,toes:{extension:q.t??0}}};
const stopy=(ang,root,q,c)=>jedna(ang,root,q,c,'n');
const dwie=(ang,root,p,l,c)=>{const a=jedna(ang,root,p,c,'np'), b=jedna(zamien(ang),root,l,c,'nl'); return Object.fromEntries([...Object.entries(a).map(([k,v])=>[k+'_r',v]),...Object.entries(b).map(([k,v])=>[k+'_l',v])])};
/* wyprostowana ręka wisi z ciężarem obok ciała */
const zwisa=(base,root,prev,o={})=>{const sh=staw(base,root,'upper_arm_r'), x=o.x??-.30, dz=o.dz||0, h=new V(x,sh.y-zasieg(sh,x,dz,o.l||.566),sh.z+dz), e=reg(sh.clone().lerp(h,.49).add(new V(-.012,0,-.016)),{wy:9,reg:.08});
  return {...chwyt(base,root,h,o.al||new V(0,0,-1),e,prev||[5,8,0,12,-80,0,0],[5,8,0,12,-80,0,0]),h}};
/* przysiad: punkt ciała pkt (gryf albo środek ciężaru) jedzie pionowo nad miejscem zb, tułów pochyla się od th[0] do th[1], biodra schodzą do hy[1] */
function kuc(c,u,o){
  const th=mix(o.th[0],o.th[1],1-Math.pow(1-u,o.tt||1.7)), b0={root:{flexion:th}}, r0=biodro(b0,[0,mix(o.hy[0],o.hy[1],Math.pow(u,1.18)),0]), root=[0,r0[1],r0[2]+o.zb-obroc(th,r0,o.pkt)[2]], w0={...b0,neck_01:{flexion:-th*.28},head:{flexion:-th*.30},...o.w0};
  return {th,root,w0,p:(x,y,z)=>new V(...obroc(th,root,[x,y,z])),base:both({...(o.dlon||GRIP),...w0,...stopy(w0,root,{k:[-o.st,.085,o.kz??-.055],palce:o.palce??18,kol:mix(-.02,o.kol??.03,u)},c)})}}
const GRYF_T=[0,1.44,-.150]; /* sztanga na górze pleców */
const naKarku=(k,prev,x=.40)=>{const h=k.p(-x,GRYF_T[1],GRYF_T[2]), e=reg(k.p(-x+.045,1.185,-.135),{wy:9,reg:.03,wn:.12}); return {...chwyt(k.base,k.root,h,new V(-1,0,0),e,prev||[-10,40,60,125,-150,-20,0],[-10,40,60,125,-150,-20,0]),bar:[0,h.y,h.z]}};
/* hantel trzymany pionowo oburącz za górny talerz (punkt h = tuż pod talerzem) */
const HANTEL_P=spr('pullover').filter(p=>p.z==='drazek');
/* ten sam hantel w większym rozmiarze */
const HANTEL_G=[{r:.0145,a:[0,-.13,0],b:[0,.02,0],m:'stal',z:'drazek'},{r:.066,f:.010,a:[0,.004,0],b:[0,.092,0],m:'guma',z:'drazek'},{r:.066,f:.010,a:[0,-.22,0],b:[0,-.128,0],m:'guma',z:'drazek'},...[[.092,.096],[-.224,-.22]].map(([a,b])=>({r:.022,a:[0,a,0],b:[0,b,0],m:'stal',z:'drazek'}))];
const PODEST=(h,z0,z1,w=.5)=>[{size:[w,h,z1-z0],at:[0,h/2,(z0+z1)/2],m:'plyta',zaokr:.008},{size:[w,.012,z1-z0-.01],at:[0,h-.004,(z0+z1)/2],m:'guma'}];
/* suwnica Smitha z prowadnicami w miejscu z */
const SMITH_=z=>SMITH(z,2.05);
/* wspięcia: poduszka stopy na podeście w (y,z), pięta od f0 poniżej do f1 wysoko; zwraca kostkę i nachylenie */
const wspiecie=(u,b,f0=-20,f1=42,palce=8)=>{const f=mix(f0,f1,u); return {k:zPalcow(b,f,palce),f,t:f,palce}};
/* siad na ławce bokiem do kamery, przedramiona oparte na udach; s = 1 podchwyt, -1 nachwyt: rusza się tylko nadgarstek, gryf jedzie po łuku wokół niego */
const LAWKA_SIAD=[{size:[1.0,.075,.32],at:[0,.39,-.05],m:'skaj',zaokr:.03},{size:[.9,.06,.07],at:[0,.325,-.05],m:'rama'},...[-.38,.38].flatMap(x=>[{size:[.06,.30,.06],at:[x,.165,-.05],m:'rama'},{size:[.07,.045,.40],at:[x,.0225,-.05],m:'rama'}])];
function nadgarstki(c,u,prev,s,ex=0,hx=.012,wp=12){
  const w0={root:{flexion:30},spine_03:{flexion:5},spine_04:{flexion:5},spine_05:{flexion:4},scapula:{protraction:14},neck_01:{flexion:2},head:{flexion:6}}, root=biodro(w0,[0,.53,-.02]), G=u=>s>0?mix(-46,52,u):mix(-52,40,u), g=G(u), luz=s>0?1-u:0;
  const palce_=Object.fromEntries(Object.entries(GRIP).map(([k,a])=>[k,/^thumb/.test(k)?a:{flexion:a.flexion*mix(1,.72,luz)}]));
  const base=both({...palce_,...w0,...stopy(w0,root,{k:[-.155,.085,.375],palce:9,kol:-.005},c)}), kn=staw(base,root,'shin_r'), hp=staw(base,root,'thigh_r'), k=uv(hp,kn), n=new V(0,k.z,-k.y).normalize();
  const W=kn.clone().addScaledVector(k,.055).addScaledVector(n,.098), E=W.clone().addScaledVector(k,-.232).addScaledVector(n,.012), f=uv(E,W), gora=new V(0,f.z,-f.y).normalize(), d=f.clone().multiplyScalar(Math.cos(g*rad)).addScaledVector(gora,Math.sin(g*rad)); /* d: dokąd wskazuje dłoń */
  const dl=new V(0,d.z,-d.y).multiplyScalar(s), h=W.clone().addScaledVector(d,.074).addScaledVector(dl,.020); h.x=W.x+hx; E.x+=ex; const e=reg(E,{wy:60,wx:60,palce:d,wp,reg:.05}); /* palce wzdłuż d: bez tego dłoń w połowie ruchu zostaje zgięta w dół i unosi się przedramię */
  const p=chwyt(base,root,h,new V(s,0,0),e,prev||[45,5,0,70,s>0?0:-150,s>0?-40:40,0],[45,5,0,70,s>0?0:-150,s*g,0]); return {...p,bar:[0,h.y,h.z]}}
/* chwyt końcami palców: talerz wisi między palcami a kciukiem */
const SZCZYPTA={index_01:{flexion:38},index_02:{flexion:12},index_03:{flexion:4},middle_01:{flexion:40},middle_02:{flexion:12},middle_03:{flexion:4},ring_01:{flexion:42},ring_02:{flexion:12},ring_03:{flexion:4},little_01:{flexion:44},little_02:{flexion:12},little_03:{flexion:4},thumb_01:{flexion:6,abduction:22,rotation:20},thumb_02:{flexion:8},thumb_03:{flexion:10}}, TAL=[.035,-.155,.0];
/* dźwignia maszyny do łydek siedząc: oś z przodu, podkładki nad kolanami */
const OSL=[0,.60,.93], PDL=.55;
/* oburącz za górny talerz hantla: z góry przy klatce (dol=0) albo na wyprostowanych rękach (dol=1) */
function dwieRece(k,t,prev,dol){
  if(dol){const h=new V(-.050,t.y+.020,t.z), al=new V(0,0,-1), e=reg(staw(k.base,k.root,'upper_arm_r').lerp(h,.49).add(new V(-.03,0,-.01)),{wy:9,palce:new V(.35,-.94,0).normalize(),wp:14,reg:.05}); return chwyt(k.base,k.root,h,al,e,prev||[25,-8,0,15,-60,0,0],[25,-8,0,15,-60,0,0])}
  const h=new V(-.052,t.y+.012,t.z), pl=new V(.10,.86,.50).normalize(), al=new V(0,-.50,.86).normalize(), e=reg(k.p(-.16,1.06,.08),{wy:18,wx:40,palce:pl,wp:10,reg:.02}); return chwyt(k.base,k.root,h,al,e,prev||[35,0,0,130,-40,-30,0],[35,0,0,130,-40,-30,0])}
/* chód w miejscu (pętla): podłoga cofa się pod stopami; krok = długość kroku; u = cały cykl, prawa noga zaczyna od postawienia pięty */
function chod(c,u,krok){
  const S=krok*2, st=.62, zp=krok*.60, faz=p=>{p=(p%1+1)%1; const b0=[-.115,.025,0], tor=q=>zp+.13-S*q; /* poduszka stopy na podłodze */
      if(p<.10){const f=mix(-14,0,lag(p/.10)), k=[-.115+.012,.085+.0,tor(p)-.13]; k[1]=.085+.012*(1-lag(p/.10)); return {k,f,t:0}}
      if(p<.40)return {k:[-.103,.085,tor(p)-.13],f:0,t:0};
      if(p<st){const f=mix(0,40,Math.pow((p-.40)/(st-.40),1.5)); return {k:zPalcow([b0[0],.025,tor(p)],f,9),f,t:f*.8}}
      const q=(p-st)/(1-st), a=zPalcow([b0[0],.025,tor(st)],40,9), e=lag(q), f=q<.35?mix(40,46,q/.35):mix(46,-14,lag((q-.35)/.65)); return {k:[-.103,mix(a[1],.097,e)+.055*Math.sin(Math.PI*Math.min(1,q*1.05)),mix(a[2],zp,e)],f,t:32*Math.max(0,1-q*2.5)}};
  const w0={root:{flexion:3},neck_01:{flexion:-1},head:{flexion:-1}}, hy=.880+.010*-Math.cos(4*Math.PI*(u-.0)), root=biodro(w0,[0,hy,.0]), a=faz(u), b=faz(u+.5);
  return {w0,root,nogi:dwie(w0,root,{...a,palce:9},{...b,palce:9},c)}}
Object.assign(CW,{
  /* ---- przedramiona ---- */
  bicn:{czas:[1.2,.35,1.9,.35],kamera:[32,8,4.1,.92,.06],
    klatka(u,prev){const f=mix(24,126,u), w=zgiecie(both({...GRIP,scapula:{protraction:-4,elevation:mix(0,1,u)}}),[0,0,0],new V(...RB_),PR(f),new V(-1,0,0),prev||[8,8,0,12,-150,0,0],[8,8,0,f-12,-150,0,0],1,{x:-.235}); return {...w,bar:[0,w.h.y,w.h.z]}},
    sprzet:()=>SZTANGA(.11,.42,.54)},
  nadgp:{czas:[1.1,.4,1.6,.35],kamera:[40,14,3.5,.66,.20],klatka(u,prev){return nadgarstki(this,u,prev,1)},sprzet:()=>[...SZTANGA(.085,.34,.44),...LAWKA_SIAD]},
  nadgn:{czas:[1.1,.4,1.6,.35],kamera:[40,14,3.5,.66,.20],klatka(u,prev){return nadgarstki(this,u,prev,-1,-.04,-.03)},sprzet:()=>[...SZTANGA(.07,.34,.44),...LAWKA_SIAD]},
  zwis:{czas:[2.2,.5,2.2,.4],kamera:[150,4,5.6,1.28,.06],
    klatka(u,prev){const w0={root:{flexion:mix(-2,2,u)},spine_03:{flexion:mix(1,-2,u)},spine_04:{flexion:mix(1,-2,u)},neck_01:{flexion:-6},head:{flexion:-6},scapula:{elevation:mix(12,8,u),protraction:4},thigh:{flexion:mix(4,2,u),abduction:1},shin:{flexion:mix(10,14,u)},foot:{dorsiflexion:-34}}, x=-.235, b=both({...GRIP,...w0});
      const s=bark(b,[0,0,0],155,25), sh=new V(s.x,PDR-zasieg(s,x,.02,.568),ZDR-.02), e=reg(new V((x+s.x)/2-.02,PDR-.27,sh.z),{wy:9,reg:.08}), w=[155,25,12,8,-150,0,0];
      return wBarku(3,[0,sh.y-s.y,sh.z-s.z],sh,(root,x0)=>chwyt(b,root,new V(x,PDR,ZDR),new V(-1,0,0),e,x0||prev||w,w))},sprzet:RAMA_DR},
  farmer:{petla:1,ile:24,klucze:9,obrazy:[0,.5],czas:[1.5,0,0,0],kamera:[42,8,4.3,.92,.02],
    klatka(u,prev){const N2=chod(this,u,.29), base=both({...GRIP,...N2.w0}); Object.assign(base,N2.nogi); const s=Math.sin(2*Math.PI*u)*.012; let p=zwisa(base,N2.root,prev,{x:-.315,dz:.012-s}); const l=zwisa(zamien(base),N2.root,this.l,{x:-.315,dz:.012+s}); this.l=l.x; return druga(p,l)},
    sprzet:()=>HANTEL(.075,.085)},
  talerze:{czas:[2.0,.6,2.0,.4],kamera:[-52,8,4.1,.92,.0],
    klatka(u,prev){const w0={spine_03:{flexion:mix(1,-1,u)},spine_04:{flexion:mix(1,-1,u)},scapula:{elevation:mix(0,1.5,u)},neck_01:{flexion:2},head:{flexion:3}}, base={...both({...SZCZYPTA,...w0})}; const sh=staw(base,[0,0,0],'upper_arm_r',1), x=-.335, h=new V(x,sh.y-zasieg(sh,x,.02,.560),sh.z+.02), e=reg(sh.clone().lerp(h,.49).add(new V(-.02,0,-.02)),{wy:9,reg:.08,palce:new V(.0,-1,.05).normalize(),wp:14});
      const p=chwyt(base,[0,0,0],h,new V(0,0,-1),e,prev||[5,12,0,10,-80,0,0],[5,12,0,10,-80,0,0],1); return wolna({...p,bar:[h.x,h.y,h.z]},{upper_arm_l:{abduction:5,flexion:3},forearm_l:{flexion:16},radius_l:{supination:-75}})},
    sprzet:()=>[{r:.115,f:.006,a:[TAL[0]-.012,TAL[1],TAL[2]],b:[TAL[0]+.012,TAL[1],TAL[2]],m:'guma',z:'drazek'},{r:.028,f:.002,a:[TAL[0]-.0135,TAL[1],TAL[2]],b:[TAL[0]+.0135,TAL[1],TAL[2]],m:'stal',z:'drazek'}]},

  /* ---- łydki ---- */
  lydc:{czas:[1.1,.5,1.7,.35],kamera:[142,8,4.4,.98,.0],
    klatka(u,prev){const b=[-.13,.189,.05], q=wspiecie(u,b), w0={neck_01:{flexion:1},head:{flexion:1}}, root=biodro(w0,[0,q.k[1]+.812,-.035]); return {root,ang:both({...w0,...stopy(w0,root,{...q,kol:-.024},this),upper_arm:{abduction:4,flexion:mix(2,5,u)},forearm:{flexion:16},radius:{supination:-60}})}},
    sprzet:()=>PODEST(.16,.046,.42)},
  lydsm:{czas:[1.1,.5,1.7,.35],kamera:[140,9,5.0,1.05,-.02],
    klatka(u,prev){const b=[-.13,.148,.05], q=wspiecie(u,b,-17), w0={root:{flexion:4},neck_01:{flexion:-2},head:{flexion:-2}}, r=biodro({root:{flexion:4}},[0,q.k[1]+.803,0]), root=[0,r[1],r[2]-.03-obroc(4,r,GRYF_T)[2]], base=both({...GRIP,...w0,...stopy(w0,root,{...q,kol:-.024},this)}); return naKarku({base,root,p:(x,y,z)=>new V(...obroc(4,root,[x,y,z]))},prev)},
    sprzet:()=>[...SZTANGA(.18,.68,.86),...SMITH_(-.03),...PODEST(.12,.046,.40)]},
  lydh:{czas:[1.1,.5,1.7,.35],kamera:[-138,9,4.7,1.0,.02],
    klatka(u,prev){const b=[-.055,.189,.05], q=wspiecie(u,b), w0={neck_01:{flexion:1},head:{flexion:1}}, root=biodro(w0,[0,q.k[1]+.812,-.035]), nogi=dwie(w0,root,{...q,kol:-.03},{k:[-.11,q.k[1]+.24,-.36],palce:8,f:74,kol:-.0,x0:[8,5,5,75,-10,0,0]},this), base={...both({...GRIP,...w0}),...nogi};
      let p=zwisa(base,root,prev,{x:-.315}); p=lewa(p,base,root,new V(.30,1.30,.40),new V(0,-1,0),reg(new V(.36,1.12,.17),{wy:9}),this.l||[50,20,0,60,-80,0,0],[50,20,0,60,-80,0,0]); this.l=p.lx; return p},
    sprzet:()=>[...HANTEL(.055,.08).map(p=>({...p,strona:'r'})),...PODEST(.16,.046,.42),{r:.019,a:[.30,0,.40],b:[.30,1.62,.40],m:'rama'},{size:[.30,.03,.30],at:[.42,.015,.40],m:'rama'}]},
  lydst:{czas:[1.1,.5,1.7,.35],kamera:[140,9,5.0,1.02,.16],
    klatka(u,prev){const b=[-.13,.148,.05], q=wspiecie(u,b), w0={neck_01:{flexion:0},head:{flexion:0},scapula:{elevation:-3}}, root=biodro(w0,[0,q.k[1]+.812,-.03]), base=both({...GRIP,...w0,...stopy(w0,root,{...q,kol:-.024},this)}); if(!u)this.y0=root[1]; const d=root[1]-this.y0, h=new V(-.255,this.y0+1.40+d,.235), e=reg(new V(-.30,this.y0+1.12+d,.13),{wy:9});
      return {...chwyt(base,root,h,new V(0,0,1),e,prev||[25,10,0,120,-80,0,0],[25,10,0,120,-80,0,0]),bar:[0,this.y0+d,0],stos:d}},
    sprzet:()=>[...[-1,1].flatMap(s=>[{size:[.12,.075,.24],at:[s*.150,1.497,-.02],m:'skaj',zaokr:.03,z:'drazek'},{size:[.05,.05,.60],at:[s*.150,1.555,.17],m:'rama',z:'drazek'},{r:.0165,a:[s*.255,1.40,.16],b:[s*.255,1.40,.31],m:'guma',z:'drazek'},{r:.013,a:[s*.255,1.40,.31],b:[s*.150,1.55,.31],m:'rama',z:'drazek'}]),{size:[.36,.07,.06],at:[0,1.555,.46],m:'rama',z:'drazek',przod:1},{size:[.10,.10,.20],at:[0,1.555,.56],m:'rama',z:'drazek',przod:1},...PODEST(.12,.046,.34),{size:[.07,.05,.60],at:[0,.025,.45],m:'rama'},...KOLUMNA(.72,2.1)]},
  lydsi:{czas:[1.1,.5,1.7,.35],kamera:[52,10,4.0,.60,.24],
    klatka(u,prev){const b=[-.13,.165,.50], q=wspiecie(u,b,-20,34), w0={root:{flexion:4},neck_01:{flexion:-1},head:{flexion:4}}, root=biodro(w0,[0,.53,0]), base=both({...GRIP,...w0,...stopy(w0,root,{...q,kol:-.0},this)}), kn=staw(base,root,'shin_r'), P=OSL, a=Math.asin((kn.y+.098-P[1]-0)/PDL)/rad, h=new V(-.125,kn.y+.155,kn.z+.015), e=reg(new V(-.27,.92,.17),{wy:9});
      return {...chwyt(base,root,h,new V(-1,0,0),e,prev||[45,10,0,40,-150,0,0],[45,10,0,40,-150,0,0]),bar:[0,0,0],ram:[...P,...os([1,0,0],a)]}},
    sprzet:()=>[...SIEDZISKO(-.02),{size:[.13,.07,.13],at:[-.105,0,-PDL],m:'skaj',zaokr:.03,z:'ram'},{r:.0165,a:[-.20,.057,-PDL+.015],b:[0,.057,-PDL+.015],m:'guma',z:'ram'},{size:[.05,.05,.62],at:[0,.02,-PDL+.31],m:'rama',z:'ram',strona:'r'},{r:.12,f:.007,a:[-.055,.02,-.20],b:[-.095,.02,-.20],m:'guma',z:'ram'},{r:.018,a:[-.13,.02,-.20],b:[0,.02,-.20],m:'stal',z:'ram'},{r:.02,a:[-.075,0,0],b:[0,0,0],m:'stal',z:'ram'},...[-1,1].map(s=>({size:[.03,.62,.06],at:[s*.06,.31,OSL[2]],m:'rama'})),{size:[.40,.045,.07],at:[0,.0225,OSL[2]],m:'rama'},...PODEST(.14,.496,.72,.44),{size:[.07,.05,.95],at:[0,.025,.45],m:'rama'}]},

  /* ---- przysiady ---- */
  przysiad:{czas:[1.6,.3,1.4,.4],kamera:[48,10,4.9,.90,-.02],klatka(u,prev){return naKarku(kuc(this,u,{th:[4,40],hy:[.882,.47],pkt:GRYF_T,zb:.012,st:.19,palce:19}),prev)},sprzet:()=>SZTANGA(.21,.62,.86)},
  przysiadp:{czas:[1.6,.3,1.4,.4],kamera:[48,10,4.9,.90,-.02],klatka(u,prev){const k=kuc(this,u,{th:[2,21],hy:[.886,.47],pkt:[0,1.434,.078],zb:.022,st:.19,palce:19,w0:{scapula:{protraction:18,elevation:9}}}), h=k.p(-.262,1.440,.097), b=k.p(0,1.438,.095), e=reg(k.p(-.252,1.42,.25),{wy:18,wx:20,reg:.02,wn:.012}); return {...chwyt(k.base,k.root,h,new V(-1,0,0),e,prev||[85,5,0,145,-150,-85,0],[85,2,30,140,-140,-85,0]),bar:b.toArray()}},sprzet:()=>SZTANGA(.19,.62,.86)},
  goblet:{czas:[1.6,.3,1.4,.4],kamera:[40,10,4.5,.86,.02],klatka(u,prev){const k=kuc(this,u,{th:[2,27],hy:[.886,.465],pkt:[0,1.25,.05],zb:.0,st:.215,palce:10,kol:.05,dlon:OTWARTA}), t=k.p(0,1.31,.205); return {...dwieRece(k,t,prev),bar:t.toArray()}},sprzet:()=>HANTEL_G},
  przysiadsm:{czas:[1.6,.3,1.4,.4],kamera:[46,10,5.0,.96,.0],klatka(u,prev){return naKarku(kuc(this,u,{th:[3,16],hy:[.878,.47],pkt:GRYF_T,zb:-.10,st:.18,kz:.07,palce:16}),prev)},sprzet:()=>[...SZTANGA(.19,.68,.86),...SMITH_(-.10)]},
  przysiadc:{czas:[1.5,.3,1.3,.4],kamera:[48,9,4.4,.86,.06],klatka(u){const k=kuc(this,u,{th:[2,37],hy:[.886,.47],pkt:[0,1.30,0],zb:.055,st:.19,palce:18,dlon:OTWARTA}), a=lag(u*1.1); return {root:k.root,ang:{...k.base,...both({upper_arm:{flexion:mix(4,84,a)+k.th*a,abduction:mix(6,3,a)},forearm:{flexion:mix(14,8,a)},radius:{supination:mix(-70,-140,a)}})}}},sprzet:[]},
  sumo:{czas:[1.6,.3,1.4,.4],kamera:[22,9,4.5,.84,.04],klatka(u,prev){const k=kuc(this,u,{th:[2,17],hy:[.835,.51],pkt:[0,1.25,.02],zb:.005,st:.36,palce:36,kol:.0,dlon:OTWARTA}), sh=staw(k.base,k.root,'upper_arm_r'), t=new V(0,sh.y-.505,mix(sh.z+.235,sh.z+.16,u)); return {...dwieRece(k,t,prev,1),bar:t.toArray()}},sprzet:()=>HANTEL_G},
  krzeselko:{czas:[1.5,2.6,1.5,.4],kamera:[58,9,4.4,.82,.14],klatka(u){const w0={neck_01:{flexion:1},head:{flexion:2}}, root=biodro(w0,[0,mix(.80,.518,u),0]); return {root,ang:both({...w0,...stopy(w0,root,{k:[-.13,.085,.385],palce:8,kol:-.01},this),upper_arm:{abduction:7,flexion:2},forearm:{flexion:14},radius:{supination:-70}})}},
    sprzet:()=>[{size:[1.15,1.9,.05],at:[0,.95,-.186],m:'guma',zaokr:.01,tyl:1}]}
});
/* ---- skłon w biodrach (rumuński): goleń prawie pionowo, kolano lekko ugięte, gryf po skórze nóg ---- */
function zawias(c,u,o={}){
  const th=mix(2,o.th??76,u), kf=mix(o.kf0??9,o.kf??24,u)*rad, be=mix(5,o.be??-1,u)*rad, st=o.st??.125, an=new V(-st,.085,-.05), kn=new V(-st,an.y+.431*Math.cos(be),an.z+.431*Math.sin(be)), hp=new V(-.095,kn.y+.390*Math.cos(kf-be),kn.z-.390*Math.sin(kf-be));
  const w0={root:{flexion:th},neck_01:{flexion:-th*.14},head:{flexion:-th*.12},scapula:{protraction:mix(0,5,u),elevation:-2}}, root=biodro(w0,[0,hp.y,hp.z]);
  const przed=y=>{if(y>kn.y){const t=clamp((y-kn.y)/(hp.y-kn.y),0,1); return mix(kn.z,hp.z,t)+mix(.070,.128,Math.pow(t,.6))/Math.cos(kf-be)} const t=clamp((kn.y-y)/.431,0,1); return mix(kn.z,an.z,t)+mix(.070,.036,clamp(t*2.4,0,1))}; /* przód nogi na danej wysokości */
  return {th,w0,root,an,kn,hp,przed}}
const przyNogach=(k,base,x,zap,prev,l=.566)=>{const sh=staw(base,k.root,'upper_arm_r'); let y=.7,z=0; for(let i=0;i<30;i++){z=k.przed(y)+zap; y=.5*y+.5*(sh.y-zasieg(sh,x,z-sh.z,l))} const h=new V(x,y,z), e=reg(sh.clone().lerp(h,.49).add(new V(-.015,0,-.012)),{wy:9,reg:.05});
  return {...chwyt(base,k.root,h,new V(-1,0,0),e,prev||[20,5,0,10,-150,0,0],[10,6,0,10,-150,0,0]),bar:[0,y,z]}};
/* ---- wykroki: gdzie są biodra (hz, hy) i obie stopy; hy samo się obniża, gdy noga nie sięga ---- */
const nizko=(hz,hy,...k)=>Math.min(hy,...k.map(q=>q[1]+Math.sqrt(Math.max(.01,.811**2-(q[2]-hz)**2))));
const garb=(u,a,b)=>u<=a||u>=b?0:Math.sin(Math.PI*(u-a)/(b-a))**2;
const WYK={hy:u=>.883-.352*Math.pow(u,1.7),f:65,x:.10};
/* w przód: prawa stopa z tyłu do przodu, lewa zostaje na palcach; w tył: prawa stoi, lewa jedzie do tyłu. Dół obu jest taki sam. */
const krokP=u=>{const zt=-.45, zs=zt-.13, zf=.44, a=lag(u/.56), f=WYK.f*lag(u/.78), b=[-WYK.x,.025,zt]; return {hz:mix(zs+.047,zf-.36,lag(u/.68)),u,p:{k:[-WYK.x,.085+.07*Math.sin(Math.PI*a)+.13*Math.sin(20*rad*garb(u,0,.30)),mix(zs,zf,a)],f:20*garb(u,0,.30)-12*garb(u,.28,.58),t:0},l:{k:zPalcow(b,f,9),f,t:f*.95}}};
const krokT=u=>{const zf=.44, a=lag(u/.58), f=WYK.f*lag(u/.52), b=[-WYK.x,.025+.06*Math.sin(Math.PI*a),mix(zf+.13,zf-.89,a)]; return {hz:mix(zf+.047,zf-.36,lag(u/.76)),u,p:{k:[-WYK.x,.085,zf],f:0,t:0},l:{k:zPalcow(b,f,9),f,t:f*.95}}};
function wyk(c,q,dz,prev,zam,o={}){
  const m=r=>({...r,k:[r.k[0],r.k[1],r.k[2]+dz],palce:9,kol:-.0}), p=m(q.p), l=m(q.l), hz=q.hz+dz, w0={root:{flexion:o.th??mix(1,7,q.u)},neck_01:{flexion:-1},head:{flexion:-1}}, root=biodro(w0,[0,nizko(hz,o.hy??WYK.hy(q.u),p.k,l.k),hz]);
  const base={...both({...GRIP,...w0}),...(zam?dwie(w0,root,l,p,c):dwie(w0,root,p,l,c))}; return zwisa(base,root,prev,{x:-.325,dz:o.dz??-.01})}
/* ---- fotel maszyny: biodra na wysokości hy, oparcie odchylone o st, siedzisko do zp ---- */
const FOTEL=(hy,st,zp,w=.40,zf=.38)=>{const r=biodro({root:{flexion:-st}},[0,hy,0]), p=(y,z)=>obroc(-st,r,[0,y,z]); return [{size:[w,.075,zp+.20],at:[0,hy-.145,(zp-.20)/2],m:'skaj',zaokr:.03},{size:[.32,.66,.08],at:p(1.21,-.183),obrot:[-st,0,0],m:'skaj',zaokr:.03},{size:[.07,.62,.05],at:p(1.18,-.248),obrot:[-st,0,0],m:'rama'},
  {size:[.08,hy-.19,.08],at:[0,(hy-.19)/2,-.02],m:'rama'},{size:[.07,.055,.36],at:[0,hy-.21,-.10],m:'rama'},{r:.025,a:p(1.02,-.27),b:[0,.05,-.62],m:'rama'},{size:[.08,.05,zf+.97],at:[0,.03,(zf-.97)/2],m:'rama'},{size:[.52,.045,.07],at:[0,.0225,zf],m:'rama'}]};
const UCHWYTY=(x,y,z)=>[-1,1].flatMap(s=>[{r:.0165,a:[s*x,y,z-.065],b:[s*x,y,z+.065],m:'guma'},{r:.012,a:[s*x,y,z-.06],b:[s*(x-.10),y-.09,z-.06],m:'rama'}]);
const trzymaSie=(base,root,x,y,z,prev)=>{const h=new V(-x,y,z), sh=staw(base,root,'upper_arm_r'); return lap(base,root,h,new V(0,0,-1),new V(-.45,0,-1),prev||[-5,10,0,30,-80,0,0],[-5,10,0,30,-80,0,0])};
/* ramię z wałkiem na goleniach; oś w kolanie; części podane jak w pozie stojącej, względem kolana; tyl = wałek za kostką */
const WALEK=(tyl,x=.27)=>{const z=tyl?-.158:.052, y=-.345; return [{r:.05,f:.012,a:[-.235,y,z],b:[.235,y,z],m:'skaj'},{r:.014,a:[-x,y,z],b:[.24,y,z],m:'stal'},{r:.021,a:[-x,0,0],b:[-x,y,z],m:'rama'},{r:.055,f:.005,a:[-x-.035,0,0],b:[-x+.01,0,0],m:'guma'}].map(p=>({...p,z:'ram',strona:'r'}))};
/* wspornik osi maszyny z boku siedziska: k = wysokość i przód kolana */
const BOK=(y,z)=>[{size:[.045,.06,z-.04],at:[-.33,y,(z+.08)/2],m:'rama'},{size:[.045,y,.06],at:[-.33,y/2,.09],m:'rama'},{size:[.36,.045,.06],at:[-.17,.0225,.09],m:'rama'}], S45=Math.SQRT1_2;
/* ---- suwnica do nóg: szyny 45°, D = kierunek wypychania, G = w górę platformy; H = biodra ---- */
const LP={H:[0,.40,-.20],st:58,D:new V(0,S45,S45),G:new V(0,S45,-S45)};
const lpP=(d,g,x=0)=>new V(x,LP.H[1],LP.H[2]).addScaledVector(LP.D,d).addScaledVector(LP.G,g);
const lpSiad=()=>{const w0={root:{flexion:-LP.st},neck_01:{flexion:7},head:{flexion:8}}; return {w0,root:biodro({root:{flexion:-LP.st}},LP.H)}};
const SUWNICA=(d0,g0)=>{const r=lpSiad().root, p=(y,z,x=0)=>obroc(-LP.st,r,[x,y,z]), q=(d,g,x)=>lpP(d,g,x).toArray(), dr={z:'drazek'}, P1=q(1.55,-.24), P0=q(.32,-.24); return [
  {size:[.34,.70,.08],at:p(1.20,-.186),obrot:[-LP.st,0,0],m:'skaj',zaokr:.03},{size:[.07,.66,.05],at:p(1.18,-.25),obrot:[-LP.st,0,0],m:'rama'},{size:[.34,.075,.27],at:[0,LP.H[1]-.150,LP.H[2]+.03],m:'skaj',zaokr:.03},{size:[.08,.20,.08],at:[0,.12,LP.H[2]+.03],m:'rama'},{r:.026,a:p(1.35,-.26),b:[0,.04,p(1.35,-.26)[2]-.02],m:'rama'},
  {size:[.60,.035,.50],at:q(d0+.0175,g0),obrot:[45,0,0],m:'plyta',zaokr:.01,...dr},{size:[.62,.05,.05],at:q(d0+.06,-.10),obrot:[45,0,0],m:'rama',...dr},...[-.17,.17].map(x=>({size:[.05,.045,g0+.24],at:q(d0+.056,(g0+.04)/2,x),obrot:[45,0,0],m:'rama',...dr})),
  ...[-1,1].flatMap(s=>[{r:.024,a:q(d0+.04,-.10,s*.30),b:q(d0+.38,-.10,s*.30),m:'rama',...dr},{r:.022,a:q(d0+.10,-.10,s*.30),b:q(d0+.10,-.20,s*.30),m:'rama',...dr},{r:.022,a:q(d0+.34,-.10,s*.30),b:q(d0+.34,-.20,s*.30),m:'rama',...dr},{r:.018,a:q(d0+.24,-.10,s*.28),b:q(d0+.24,-.10,s*.50),m:'stal',...dr},{r:.19,f:.007,a:q(d0+.24,-.10,s*.36),b:q(d0+.24,-.10,s*.40),m:'guma',...dr},{r:.19,f:.007,a:q(d0+.24,-.10,s*.41),b:q(d0+.24,-.10,s*.45),m:'guma',...dr},
    {r:.022,a:q(.32,-.24,s*.30),b:q(1.60,-.24,s*.30),m:'stal'},{size:[.06,P1[1],.06],at:[s*.30,P1[1]/2,P1[2]],m:'rama'},{size:[.06,P0[1],.06],at:[s*.30,P0[1]/2,P0[2]],m:'rama'},{size:[.06,.05,1.95],at:[s*.30,.025,.22],m:'rama'}]),
  {size:[.60,.05,.06],at:[0,.025,P1[2]],m:'rama'},{size:[.60,.05,.06],at:[0,.025,LP.H[2]+.03],m:'rama'},{size:[.60,.05,.06],at:[0,.025,-.72],m:'rama'},{size:[.56,.05,.05],at:[0,P1[1]-.03,P1[2]],m:'rama'},...UCHWYTY(.26,LP.H[1]-.03,LP.H[2]-.06)]};
/* wspięcia na suwnicy: poduszka stopy na dole platformy, noga cały czas prosta; gdzie jest platforma i kostka przy pochyleniu stopy f */
const lydsuP=f=>{const {w0,root}=lpSiad(), hp=staw(both(w0),root,'thigh_r'), pal=s=>zPalcow(lpP(s,.13,-.115).toArray(),-135+f,7); let lo=.5,hi=1.1; for(let i=0;i<40;i++){const m=(lo+hi)/2; new V(...pal(m)).distanceTo(hp)<.812?lo=m:hi=m} return {w0,root,s:lo,k:pal(lo)}};
/* ---- hack: wózek na szynach 45°; miejsca podane jak dla stojącej postaci, potem całość odchylona o 45° ---- */
const HK={Y:.24,Z:.55}, hkP=(y,z,x=0)=>[x,(y+z)*S45+HK.Y,(z-y)*S45+HK.Z], HKF=14, HKS=[.085,.175];
Object.assign(CW,{
  /* ---- skłony ---- */
  rdl:{czas:[1.7,.35,1.5,.4],kamera:[122,10,4.8,.80,-.02],klatka(u,prev){const k=zawias(this,u), base=both({...GRIP,...k.w0,...stopy(k.w0,k.root,{k:k.an.toArray(),palce:9,kol:-.01},this)}); return przyNogach(k,base,-.255,.029,prev)},sprzet:()=>SZTANGA(.19,.58,.80)},
  rdlh:{czas:[1.7,.35,1.5,.4],kamera:[122,10,4.5,.82,-.02],klatka(u,prev){const k=zawias(this,u,{th:74}), base=both({...GRIP,...k.w0,...stopy(k.w0,k.root,{k:k.an.toArray(),palce:9,kol:-.01},this)}); return przyNogach(k,base,-.20,.066,prev,.560)},sprzet:()=>HANTEL(.055,.075)},
  rdlj:{czas:[1.8,.35,1.6,.4],kamera:[-118,9,4.9,.84,-.10],
    klatka(u,prev){const k=zawias(this,u,{th:77,kf0:10,kf:22,st:.055}), P=jedna(k.w0,k.root,{k:[-.055,.085,-.05],palce:7,kol:-.02},this,'np'), base={...both({...GRIP,...k.w0})}; for(const [j,a] of Object.entries(P))base[j+'_r']=a; Object.assign(base,{thigh_l:{flexion:mix(5,-1,u),abduction:1},shin_l:{flexion:mix(40,6,u)},foot_l:{dorsiflexion:mix(8,2,u)}}); for(const j in OTWARTA)base[j+'_r']=OTWARTA[j]; return zwisa(base,k.root,prev,{x:mix(-.31,-.24,u),dz:mix(-.01,.03,u)})},
    sprzet:()=>HANTEL(.060,.08).map(p=>({...p,strona:'l'}))},
  nordic:{czas:[2.4,.35,1.6,.4],kamera:[112,10,4.6,.62,.36],
    klatka(u,prev){const th=mix(2,75,Math.pow(u,1.15)), w0={root:{flexion:th},neck_01:{flexion:-th*.10},head:{flexion:-th*.08},scapula:{protraction:mix(0,10,u)},thigh:{flexion:2,abduction:3,rotation:-2},shin:{flexion:91-th},foot:{dorsiflexion:-32},upper_arm:{flexion:mix(30,62,u),abduction:mix(14,20,u)},forearm:{flexion:mix(112,72,u)},radius:{supination:-125},hand:{flexion:mix(-25,-62,u)}}, a=both({...OTWARTA,...w0}), k=staw(a,[0,0,0],'shin_r'); return {root:[0,.162-k.y,-k.z],ang:a}},
    sprzet:()=>[{size:[.52,.07,.42],at:[0,.045,-.02],m:'skaj',zaokr:.025},{r:.046,f:.01,a:[-.24,.255,-.385],b:[.24,.255,-.385],m:'skaj'},{r:.014,a:[-.30,.255,-.385],b:[.30,.255,-.385],m:'stal'},...[-1,1].map(s=>({size:[.05,.28,.05],at:[s*.30,.14,-.385],m:'rama'})),{size:[.66,.04,.08],at:[0,.02,-.385],m:'rama'},{size:[.07,.03,.60],at:[0,.015,-.12],m:'rama'}]},

  /* ---- na jedną nogę ---- */
  wykroki:{czas:[1.9,.3,1.8,.4],kamera:[-52,9,5.1,.84,.0],klatka(u,prev){return wyk(this,krokP(u),.0,prev)},sprzet:()=>HANTEL(.060,.08)},
  wykrokit:{czas:[1.9,.3,1.7,.4],kamera:[-52,9,5.0,.84,.0],klatka(u,prev){return wyk(this,krokT(u),-.10,prev)},sprzet:()=>HANTEL(.060,.08)},
  wykrokic:{petla:1,ile:32,klucze:9,obrazy:[0,.25],czas:[4.4,0,0,0],kamera:[-50,9,5.0,.84,-.02],
    klatka(u,prev){const s=(u*2)%1, dr=u>=.5&&u<1, A=s<.5, q=A?krokP(lag(s*2)):krokT(1-lag(s*2-1)), hw=q.hz, dev=.22*(hw-(-.533+1.02*s)); return wyk(this,q,dev-hw,prev,dr)},sprzet:()=>HANTEL(.060,.08)},
  bulgar:{czas:[1.7,.3,1.4,.4],kamera:[-56,9,4.8,.80,-.08],
    klatka(u,prev){const f=mix(138,156,u), b=[-.10,.468,-.60], l={k:zPalcow(b,f,4),f,palce:4,t:0,kol:-.0,x0:[-15,2,0,95,-40,0,0]}, hz=mix(.02,-.02,u), w0={root:{flexion:mix(5,15,u)},neck_01:{flexion:-2},head:{flexion:-2}}, root=biodro(w0,[0,mix(.835,.545,u),hz]), base={...both({...GRIP,...w0}),...dwie(w0,root,{k:[-.10,.085,.30],palce:9,kol:-.0},l,this)}; return zwisa(base,root,prev,{x:-.325,dz:-.01})},
    sprzet:()=>[...HANTEL(.060,.08),...przesun(LAWKA_SIAD,0,-.57)]},
  stepup:{czas:[1.7,.35,1.8,.4],kamera:[-66,9,5.6,1.02,.05],
    klatka(u,prev){const H=.36, a=lag((u-.10)/.86), f=30*garb(u,0,.80), y=.085+H*lag((u-.04)/.62)+.030*garb(u,.1,1)+.13*Math.sin(f*rad), z=mix(-.27,.15,lag((u-.30)/.68)), hz=mix(-.10,.196,lag(u/.92)), hy=mix(.838,H+.883,Math.pow(lag(u),1.02)), l={k:[-.10,y,z],f,t:0,palce:9,kol:-.0}, w0={root:{flexion:mix(13,1,lag(u*1.1))},neck_01:{flexion:-2},head:{flexion:-2}}, root=biodro(w0,[0,nizko(hz,hy,l.k),hz]), base={...both({...GRIP,...w0}),...dwie(w0,root,{k:[-.10,.085+H,.15],palce:9,kol:-.0},l,this)}; return zwisa(base,root,prev,{x:-.325,dz:-.01})},
    sprzet:()=>[...HANTEL(.060,.08),...PODEST(.36,.04,.52,.62)]},

  /* ---- maszyny na uda ---- */
  prostnog:{czas:[1.3,.5,1.9,.35],kamera:[46,10,4.7,.78,.0],
    klatka(u,prev){const hy=.60, f=mix(102,7,u), w0={root:{flexion:-12},neck_01:{flexion:5},head:{flexion:5},thigh:{flexion:79,abduction:1},shin:{flexion:f},foot:{dorsiflexion:mix(-4,8,u)}}, root=biodro(w0,[0,hy,0]), base=both({...GRIP,...w0}), k=staw(base,root,'shin_r'); return {...trzymaSie(base,root,.26,hy-.03,-.06,prev),bar:[0,0,0],stos:.30*u,ram:[0,k.y,k.z,...os([1,0,0],f-91)]}},
    sprzet:()=>[...FOTEL(.60,12,.24),...UCHWYTY(.26,.57,-.06),...WALEK(0),...BOK(.607,.393),...KOLUMNA(-.98,1.75)]},
  zgins:{czas:[1.3,.5,1.9,.35],kamera:[72,3,4.7,.78,.04],
    klatka(u,prev){const hy=.60, f=mix(10,106,u), w0={root:{flexion:-8},neck_01:{flexion:3},head:{flexion:5},scapula:{protraction:8},thigh:{flexion:83,abduction:1},shin:{flexion:f},foot:{dorsiflexion:mix(4,-8,u)}}, root=biodro(w0,[0,hy,0]), base=both({...GRIP,...w0}), k=staw(base,root,'shin_r'); return {...lap(base,root,new V(-.13,.803,.285),new V(-1,0,0),new V(-1,-.7,0),prev||[45,10,0,40,-150,0,0],[45,10,0,40,-150,0,0]),bar:[0,0,0],stos:.30*u,ram:[0,k.y,k.z,...os([1,0,0],f-91)]}},
    sprzet:()=>[...FOTEL(.60,8,.22),...WALEK(1),...BOK(.607,.393),{r:.05,f:.012,a:[-.22,.715,.300],b:[.22,.715,.300],m:'skaj'},{r:.015,a:[-.345,.715,.300],b:[.23,.715,.300],m:'stal'},{r:.019,a:[-.335,.725,.300],b:[-.335,.61,.300],m:'rama'},{r:.0165,a:[-.20,.803,.285],b:[.20,.803,.285],m:'guma'},...[-.03,.03].map(x=>({r:.012,a:[x,.803,.285],b:[x,.72,.300],m:'rama'})),...KOLUMNA(-.98,1.75)]},
  zginl:{czas:[1.3,.5,1.9,.35],kamera:[126,20,4.9,.62,.06],
    klatka(u,prev){const hy=.66, f=mix(6,116,u), w0={root:{flexion:90},neck_01:{flexion:-8},head:{flexion:-8},scapula:{protraction:4,elevation:4},thigh:{flexion:0,abduction:1},shin:{flexion:f},foot:{dorsiflexion:mix(-4,-10,u)}}, root=biodro(w0,[0,hy,0]), base=both({...GRIP,...w0}), k=staw(base,root,'shin_r'), h=new V(-.27,.385,.60); return {...lap(base,root,h,new V(0,0,1),new V(-1,.35,-.6),prev||[60,20,0,80,-80,0,0],[60,20,0,80,-80,0,0]),bar:[0,0,0],stos:.30*u,ram:[0,k.y,k.z,...os([1,0,0],90+f)]}},
    sprzet:()=>[{size:[.36,.08,.96],at:[0,.495,.17],m:'skaj',zaokr:.03},{size:[.08,.06,.90],at:[0,.425,.17],m:'rama'},...[.52,-.18].flatMap(z=>[{size:[.07,.40,.07],at:[0,.21,z],m:'rama'}]),{size:[.08,.05,1.62],at:[0,.03,.42],m:'rama'},{size:[.52,.045,.07],at:[0,.0225,.62],m:'rama'},...WALEK(1),{size:[.045,.68,.05],at:[-.335,.34,-.393],m:'rama'},{size:[.40,.05,.06],at:[-.16,.025,-.393],m:'rama'},...[-1,1].flatMap(s=>[{r:.0165,a:[s*.27,.385,.53],b:[s*.27,.385,.67],m:'guma'},{r:.013,a:[s*.27,.385,.54],b:[0,.40,.54],m:'rama'}]),...KOLUMNA(1.20,1.45)]},
  przywodz:{czas:[1.4,.45,2.0,.35],kamera:[14,15,4.8,.72,.02],
    klatka(u,prev){const hy=.56, a=mix(43,3,u), s=Math.sin(a*rad), c=Math.cos(a*rad), w0={root:{flexion:-12},neck_01:{flexion:6},head:{flexion:6}}, root=biodro(w0,[0,hy,0]), an=[-.095-.393*s-.012*c,.112,.393*c-.012*s+.01], L=noga(w0,root,an,a+4,this.n||[88,a,0,90,0,0,0],.0); this.n=L.x; const base=both({...GRIP,...w0,...L.ang}); return {...trzymaSie(base,root,.275,hy-.03,-.10,prev),bar:[0,0,0],stos:.24*u,ram:[-.095,0,0,...os([0,1,0],-a)]}},
    sprzet:()=>[...FOTEL(.56,12,.10,.36,-.20),...UCHWYTY(.275,.53,-.10),{size:[.045,.15,.20],at:[.071,.565,.30],m:'skaj',zaokr:.02,z:'ram'},{r:.019,a:[0,.325,0],b:[.078,.325,.225],m:'rama',z:'ram'},{r:.017,a:[.078,.325,.225],b:[.078,.52,.29],m:'rama',z:'ram'},{r:.015,a:[.078,.325,.225],b:[.070,.02,.30],m:'rama',z:'ram'},{size:[.16,.018,.30],at:[-.012,.015,.43],m:'guma',z:'ram'},{r:.034,f:.005,a:[0,.295,0],b:[0,.355,0],m:'guma',z:'ram'},...[-1,1].map(s=>({r:.022,a:[s*.095,.05,0],b:[s*.095,.30,0],m:'rama'})),{size:[.30,.05,.08],at:[0,.03,0],m:'rama'},...KOLUMNA(-.98,1.5)]},
  hack:{czas:[1.6,.3,1.4,.4],kamera:[60,9,5.0,.86,-.06],
    klatka(u,prev){const hy=mix(.868,.515,Math.pow(u,1.12)), w0={root:{flexion:-45},neck_01:{flexion:6},head:{flexion:6}}, root=biodro(w0,hkP(hy,0)), k=hkP(HKS[0],HKS[1],-.15), base=both({...GRIP,...w0,...stopy(w0,root,{k,palce:12,kol:mix(-.02,.02,u),f:-45+HKF,x0:[20,5,0,30,0,0,0]},this)}); if(!u)this.r0=root;
      const p=(y,z,x)=>new V(...obroc(-45,root,[x,y,z])), al=new V(0,S45,S45); return {...chwyt(base,root,p(1.40,.235,-.255),al,reg(p(1.12,.13,-.30),{wy:9}),prev||[25,10,0,120,-80,0,0],[25,10,0,120,-80,0,0]),bar:root.map((v,i)=>v-this.r0[i])}},
    sprzet:()=>{const r=biodro({root:{flexion:-45}},hkP(.868,0)), p=(y,z,x=0)=>obroc(-45,r,[x,y,z]), dr={z:'drazek'}, o={obrot:[-45,0,0]}, a=new V(...hkP(...HKS)), q=(y,z,x=0)=>new V(x,y,z).applyAxisAngle(new V(1,0,0),(-45+HKF)*rad).add(a).toArray(), T=hkP(1.98,-.30), B=hkP(.12,-.30); return [
      {size:[.36,.86,.08],at:p(1.13,-.186),...o,m:'skaj',zaokr:.03,...dr},{size:[.10,.80,.05],at:p(1.13,-.25),...o,m:'rama',...dr},...[-1,1].flatMap(s=>[{size:[.12,.085,.20],at:p(1.535,-.03,s*.150),...o,m:'skaj',zaokr:.03,...dr},{size:[.05,.05,.26],at:p(1.60,-.12,s*.150),...o,m:'rama',...dr},{r:.0165,a:p(1.40,.16,s*.255),b:p(1.40,.31,s*.255),m:'guma',...dr},{r:.013,a:p(1.40,.16,s*.255),b:p(1.575,-.02,s*.19),m:'rama',...dr},{r:.018,a:p(1.35,-.27,s*.20),b:p(1.35,-.27,s*.47),m:'stal',...dr},{r:.18,f:.007,a:p(1.35,-.27,s*.36),b:p(1.35,-.27,s*.40),m:'guma',...dr},
        {r:.022,a:hkP(.10,-.30,s*.27),b:hkP(2.0,-.30,s*.27),m:'stal'},{size:[.06,T[1],.06],at:[s*.27,T[1]/2,T[2]],m:'rama'},{size:[.06,.05,2.10],at:[s*.27,.025,-.20],m:'rama'}]),{size:[.62,.05,.05],at:p(1.50,-.285),...o,m:'rama',...dr},{size:[.62,.05,.05],at:p(.78,-.285),...o,m:'rama',...dr},{size:[.48,.05,.05],at:p(1.60,-.25),...o,m:'rama',...dr},
      {size:[.62,.035,.44],at:q(-.1035,.055),obrot:[-45+HKF,0,0],m:'plyta',zaokr:.01},{size:[.08,q(-.12,.05)[1],.08],at:[0,q(-.12,.05)[1]/2,q(-.12,.05)[2]],m:'rama'},{size:[.60,.05,.06],at:[0,.025,q(-.12,.05)[2]],m:'rama'},{size:[.60,.05,.06],at:[0,.025,T[2]],m:'rama'},{size:[.54,.05,.05],at:[0,T[1]-.03,T[2]],m:'rama'},{size:[.54,.05,.05],at:[0,B[1],B[2]],m:'rama'}]}},
  suwnica:{czas:[1.6,.3,1.4,.4],kamera:[104,14,5.0,.74,.10],
    klatka(u,prev){const {w0,root}=lpSiad(), L=mix(.800,.545,u), k=lpP(L,.07,-.125), base=both({...GRIP,...w0,...stopy(w0,root,{k:k.toArray(),palce:9,kol:mix(-.015,.025,u),f:-135,x0:[78,3,0,15,0,0,0]},this)}); return {...trzymaSie(base,root,.26,LP.H[1]-.03,LP.H[2]-.06,prev),bar:LP.D.clone().multiplyScalar(L-.800).toArray()}},
    sprzet:()=>SUWNICA(.887,.14)},
  lydsu:{czas:[1.1,.5,1.7,.35],kamera:[86,6,5.0,.74,.12],
    klatka(u,prev){const f=mix(-20,36,u), {w0,root,s,k}=lydsuP(f), base=both({...GRIP,...w0,...stopy(w0,root,{k,palce:7,kol:-.022,f:-135+f,t:f,x0:[80,3,0,3,0,0,0]},this)}); if(!u)this.s0=s; return {...trzymaSie(base,root,.26,LP.H[1]-.03,LP.H[2]-.06,prev),bar:LP.D.clone().multiplyScalar(s-this.s0).toArray()}},
    sprzet:()=>SUWNICA(lydsuP(-20).s+.027,.13+.246)}
});
/* ================= pośladki =================
   Założenia techniki (grudzień 2026): wznosy bioder i mostek – łopatki na ławce albo na podłodze, na górze tułów i udo w jednej linii, goleń pionowo, broda lekko schowana, bez wyginania dolnych pleców; na jednej nodze biodra równo, druga noga w linii uda;
   odwodzenie do tyłu – tułów stale pochylony ok. 25°, noga najwyżej 10–15° za linię tułowia; na maszynie tułów na podporze pod kątem 45°, stopa cały czas płasko na platformie; w bok – do ok. 35°, bez przechylania tułowia; maszyna siedząc – od kolan razem do ok. 40° na stronę;
   linka między nogami i wymachy – skłon w biodrach, nie przysiad: kolana ok. 25–40°, plecy proste, ręce proste; kettlebell nad kolanami między udami, potem do wysokości barków; martwy sumo – palce ok. 35–40° na zewnątrz, golenie prawie pionowo, chwyt między kolanami, gryf pionowo przy nogach. */
/* punkt i kierunek podany jak w pozie stojącej -> tam, gdzie jest teraz (razem ze stawem n) */
const rama=(ang,root,n)=>{const w=swiat2(solve(Object.keys(ang).some(k=>/_r$/.test(k))?ang:both(ang)),root), i=ix.get(n); return {w,q:w.r[i],s:w.p[i],p:(x,y,z)=>new V(x,y,z).sub(P2[i]).applyQuaternion(w.r[i]).add(w.p[i]),d:(x,y,z)=>new V(x,y,z).normalize().applyQuaternion(w.r[i])}};
const MT=.012, MATA=(z0,z1,w=.86)=>[{size:[w,MT,z1-z0],at:[0,MT/2,(z0+z1)/2],m:'guma',zaokr:.004}];
/* leżenie na plecach: najniższy punkt pleców albo pośladków na macie, górna część pleców w miejscu z */
const PLECY=[['spine_05',1.42,-.133],['spine_05',1.40,-.145],['spine_05',1.35,-.156],['spine_05',1.30,-.158],['spine_04',1.25,-.150],['pelvis',.95,-.129],['pelvis',.90,-.133],['pelvis',.86,-.130]];
const naMacie=(ang,z,kto=PLECY)=>{const w=swiat2(solve(both(ang)),[0,0,0]), y=Math.min(...kto.map(([n,a,b])=>{const i=ix.get(n); return new V(0,a,b).sub(P2[i]).applyQuaternion(w.r[i]).add(w.p[i]).y})); return [0,MT-y,z-w.p[ix.get('spine_05')].z]};
/* ręka leży na macie wzdłuż ciała, dłoń płasko w dół */
const rekaMata=(base,root,prev,x=-.315,l=.535)=>{const sh=staw(base,root,'upper_arm_r'), h=new V(x,MT,sh.z+l), e=new V((x+sh.x)/2-.03,.062+MT,sh.z+.27); e.wy=60; e.wx=30; e.palce=new V(-.08,0,1).normalize(); e.podloga=[.030+MT,.044+MT]; const p=chwyt(base,root,h,new V(-1,0,0),e,prev||[-8,12,0,14,-150,0,0],[-8,12,0,14,-150,0,0]); return {...p,ang:{...p.ang,...both(pompka.p)}}};
/* mostek: obrót wokół górnej części pleców, stopy w miejscu */
function mostek(c,u,prev,jednaNoga){
  const th=-mix(86.5,115,u), w0={root:{flexion:th},neck_01:{flexion:mix(-4,10,u)},neck_02:{flexion:mix(-3,10,u)},head:{flexion:mix(-3,9,u)}}, root=naMacie(w0,-.55), q={k:[-.13,.085+MT,.185],palce:8,kol:-.01,x0:[55,3,0,130,0,0,0]};
  let base=both({...OTWARTA,...w0}); if(jednaNoga){const P=jedna(w0,root,q,c,'np'); for(const [k,a] of Object.entries(P))base[k+'_r']=a; Object.assign(base,{thigh_l:{flexion:P.thigh.flexion,abduction:1},shin_l:{flexion:3},foot_l:{dorsiflexion:2}})} else base={...base,...both(stopy(w0,root,q,c))};
  return rekaMata(base,root,prev)}
/* wznosy bioder: obrót wokół krawędzi ławki pod łopatkami; P = to miejsce, ciężar w zgięciu bioder */
const HT={y:1.235,z:-.150}, wPachwinie=(fi,r=.046)=>{const zb=.134+r, a=Math.max(2,fi)*rad; return [Math.max(.925,.905+(.128+r-(zb+.01)*Math.cos(a))/Math.sin(a)),zb]}; /* sztanga leży i na brzuchu, i na udach: im mocniej zgięte biodra, tym wyżej na tułowiu */
function hipy(c,u,prev,o){
  const th=-mix(38,90.5,u), w0={root:{flexion:th},neck_01:{flexion:mix(4,12,u)},neck_02:{flexion:mix(2,11,u)},head:{flexion:mix(1,9,u)},scapula:{protraction:3,elevation:-2}}, p=obroc(th,[0,0,0],[0,HT.y,HT.z]), root=[0,o.P[0]-p[1],o.P[1]-p[2]];
  const nogi=stopy(w0,root,{k:[-.155,.085+o.sy,o.kz],palce:12,kol:mix(.03,.0,u),x0:[60,5,0,110,0,0,0]},c), base=both({...GRIP,...w0,...nogi}), f=(x,y,z)=>new V(...obroc(th,root,[x,y,z])), h=o.tor?o.tor(u):f(-o.x,...wPachwinie(nogi.thigh.flexion,o.r)); h.x=-o.x; const e=reg(f(-o.x-.075,1.15,-.03),{wy:9,reg:.03});
  return {...chwyt(base,root,h,new V(-1,0,0),e,prev||[10,20,0,50,-150,0,0],[10,20,0,50,-150,0,0]),bar:[0,h.y,h.z],th}}
/* maszyna do wznosów: oś ramienia dobrana tak, by podkładka przez cały ruch leżała w zgięciu bioder (największa różnica 2,5 cm w połowie) */
const HTM={P:[.43,-.03],sy:.04,kz:.70,x:.345,r:.055}, osHTM=()=>{if(HTM.o)return HTM.o; const A=[.61,-.03], p=[0,.5,1].map(v=>hipy({},v,null,HTM).bar.slice(1)), r=p.map(q=>Math.hypot(q[0]-A[0],q[1]-A[1])), f=q=>Math.atan2(q[0]-A[0],q[1]-A[1])/rad; return HTM.o={A,R:(Math.min(...r)+Math.max(...r))/2+.004,f:[f(p[0]),f(p[2])]}};
const LAWKA_HT=(y,z)=>[{size:[1.0,.075,.32],at:[0,y-.0375,z-.13],m:'skaj',zaokr:.03},{size:[.9,.06,.07],at:[0,y-.10,z-.13],m:'rama'},...[-.38,.38].flatMap(x=>[{size:[.06,y-.12,.06],at:[x,(y-.12)/2,z-.13],m:'rama'},{size:[.07,.045,.40],at:[x,.0225,z-.13],m:'rama'}])];
/* opaska na kostce prawej nogi i linka do niej: opaska jedzie z golenią (ram), hak = z której strony zaczepiona linka */
const opaska=(p,root,hak)=>{const w=swiat2(solve(p.ang),root), i=ix.get('shin_r'), q=w.r[i], k=w.p[ix.get('foot_r')], b=new V(...hak).applyQuaternion(q).add(k); return {...p,ram:[...k.toArray(),q.x,q.y,q.z,q.w],bar:b.toArray()}};
const OPASKA=[{r:.055,f:.006,a:[.003,.063,-.011],b:[.006,.115,-.010],m:'skaj',z:'ram',strona:'r'}];
const naJednej=(c,w0,root,q,noga2)=>{const L=jedna(w0,root,q,c,'nl'), b=both({...GRIP,...w0}); for(const [k,a] of Object.entries(L))b[k+'_l']=a; return Object.assign(b,noga2)};
/* maszyna do odwodzenia w tył: platforma wisi na ramieniu z osią za biodrem */
const KM={A:[1.17,-.3755],R:.899,f0:33.4,f1:-5.3,hy:.93,th:45,sy:.07}, kmS=f=>[KM.A[0]-KM.R*Math.cos(f*rad),KM.A[1]+KM.R*Math.sin(f*rad)];
/* kettlebell: uchwyt w (0,0), kula poniżej */
const KETTLE=[{r:.0165,f:.004,a:[-.072,0,0],b:[.072,0,0],m:'stal'},...[-1,1].map(s=>({r:.0155,f:.004,a:[s*.066,.004,0],b:[s*.056,-.085,0],m:'stal'})),{size:[.196,.186,.196],at:[0,-.158,0],m:'guma',zaokr:.092},{r:.052,f:.004,a:[0,-.252,0],b:[0,-.243,0],m:'guma'}].map(p=>({...p,z:'ram',strona:'r'}));
Object.assign(CW,{
  hipth:{czas:[1.2,.6,1.7,.35],kamera:[62,10,4.6,.46,.16],klatka(u,prev){return hipy(this,u,prev,{P:[.39,-.03],sy:0,kz:.70,x:.345})},
    sprzet:()=>[...SZTANGA(.21,.60,.82),{r:.046,f:.01,a:[-.19,0,0],b:[.19,0,0],m:'skaj',z:'drazek'},...LAWKA_HT(.39,-.03)]},
  hipthm:{czas:[1.2,.6,1.7,.35],kamera:[62,13,4.7,.46,.18],
    klatka(u,prev){const {A,R,f}=osHTM(), g=mix(...f,u); return {...hipy(this,u,prev,{...HTM,tor:()=>new V(0,A[0]+R*Math.sin(g*rad),A[1]+R*Math.cos(g*rad))}),bar:[0,0,0],ram:[0,...A,...os([1,0,0],-g)]}},
    sprzet:()=>{const {A:[ay,az],R}=osHTM(), r={z:'ram',strona:'r'}; return [{r:.055,f:.012,a:[-.20,0,R],b:[.20,0,R],m:'skaj',...r},{r:.016,a:[-.545,0,R],b:[.545,0,R],m:'stal',...r},...[-1,1].flatMap(s=>[{r:.0185,a:[s*.42,0,R],b:[s*.27,0,R],m:'guma',...r},{size:[.05,.05,R],at:[s*.53,0,R/2],m:'rama',...r},{r:.018,a:[s*.53,0,R*.72],b:[s*.69,0,R*.72],m:'stal',...r},{r:.16,f:.007,a:[s*.57,0,R*.72],b:[s*.61,0,R*.72],m:'guma',...r},{r:.16,f:.007,a:[s*.615,0,R*.72],b:[s*.655,0,R*.72],m:'guma',...r},{r:.036,f:.005,a:[s*.495,0,0],b:[s*.565,0,0],m:'guma',...r},{r:.017,a:[s*.53,ay,az],b:[s*.61,ay,az],m:'stal'},{size:[.05,ay+.03,.06],at:[s*.61,(ay+.03)/2,az-.0],m:'rama'},{size:[.05,.05,.40],at:[s*.61,.025,az+.10],m:'rama'},{size:[.20,.05,.06],at:[s*.505,.025,az-.05],m:'rama'}]),
      {size:[.66,.10,.20],at:[0,.38,-.07],m:'skaj',zaokr:.035},{size:[.62,.05,.12],at:[0,.31,-.07],m:'rama'},...[-1,1].flatMap(s=>[{size:[.06,.33,.06],at:[s*.28,.165,-.07],m:'rama'},{size:[.06,.05,1.25],at:[s*.40,.025,.415],m:'rama'}]),{size:[.86,.05,.06],at:[0,.025,-.18],m:'rama'},{size:[.74,.05,.06],at:[0,.025,-.07],m:'rama'},{size:[.74,.04,.46],at:[0,.02,.80],m:'plyta',zaokr:.008}]}},
  mostek:{czas:[1.1,.6,1.6,.35],kamera:[66,13,4.0,.28,-.22],klatka(u,prev){return mostek(this,u,prev)},sprzet:()=>MATA(-1.12,.42)},
  mostekj:{czas:[1.1,.6,1.6,.35],kamera:[-62,13,4.4,.34,-.14],klatka(u,prev){return mostek(this,u,prev,1)},sprzet:()=>MATA(-1.12,.42)},
  kopniak:{czas:[1.2,.5,1.7,.35],kamera:[-122,10,5.0,.92,.18],
    klatka(u,prev){const th=mix(23,27,u), w0={root:{flexion:th},neck_01:{flexion:-6},head:{flexion:-7},scapula:{protraction:4}}, root=biodro({root:{flexion:th}},[0,.885,0]), t=mix(30,-39,u), k=mix(44,9,u)+30*Math.pow(Math.sin(Math.PI*u),1.2);
      const base=naJednej(this,w0,root,{k:[-.055,.085,-.03],palce:7,kol:-.02},{thigh_r:{flexion:th+t,abduction:2},shin_r:{flexion:k},foot_r:{dorsiflexion:mix(12,-4,u)+10*Math.sin(Math.PI*u)}}), P=[0,.16,.72];
      const p=opaska(chwyt(base,root,new V(-.20,1.13,.60),new V(-1,0,0),reg(new V(-.31,1.05,.30),{wy:9}),prev||[45,10,0,50,-150,0,0],[45,10,0,50,-150,0,0]),root,[.006,.089,.047]); return {...p,stos:wznios(P,null,new V(...p.bar),this)}},
    sprzet:()=>[...OPASKA,{r:.0165,a:[-.27,1.13,.60],b:[.27,1.13,.60],m:'guma'},...[-1,1].map(s=>({r:.013,a:[s*.20,1.13,.60],b:[s*.20,1.13,1.08],m:'rama'})),...DOLNY(.72)]},
  kopniakm:{czas:[1.2,.5,1.7,.35],kamera:[-118,11,5.0,.84,.10],
    klatka(u,prev){const th=KM.th, f=mix(KM.f0,KM.f1,u), [ay,az]=kmS(f), w0={root:{flexion:th},neck_01:{flexion:-10},head:{flexion:-12},scapula:{protraction:8}}, root=biodro({root:{flexion:th}},[0,KM.hy,0]);
      const pr=jedna(w0,root,{k:[-.140,ay,az],palce:5,kol:-.01,f:3+KM.f0-f,x0:[80,3,0,95,20,0,0]},this,'np'), base=naJednej(this,w0,root,{k:[-.075,.085+KM.sy,-.02],palce:7,kol:-.02},Object.fromEntries(Object.entries(pr).map(([k,a])=>[k+'_r',a])));
      return {...chwyt(base,root,new V(-.235,1.05,.63),new V(0,-1,0),reg(new V(-.33,.93,.40),{wy:9}),prev||[60,10,0,60,-80,0,0],[60,10,0,60,-80,0,0]),bar:[0,0,0],stos:.26*u,ram:[0,...KM.A,...os([1,0,0],-f)]}},
    sprzet:()=>{const r={z:'ram',strona:'r'}, root=biodro({root:{flexion:KM.th}},[0,KM.hy,0]), p=(y,z)=>obroc(KM.th,root,[0,y,z]), [sy,sz]=kmS(KM.f0), loc=(dy,dz)=>{const v=new V(0,sy+dy-KM.A[0],sz+dz-KM.A[1]).applyAxisAngle(new V(1,0,0),KM.f0*rad); return [v.y,v.z]}, a=loc(-.103,.07), k=loc(-.12,.05), q=p(1.22,.24); return [
      {size:[.17,.03,.34],at:[-.142,...a],obrot:[3+KM.f0,0,0],m:'plyta',zaokr:.008,...r},{r:.021,a:[-.27,0,0],b:[-.27,...k],m:'rama',...r},{r:.019,a:[-.27,...k],b:[-.12,...k],m:'rama',...r},{r:.036,f:.005,a:[-.30,0,0],b:[-.24,0,0],m:'guma',...r},
      {r:.018,a:[-.36,...KM.A],b:[-.27,...KM.A],m:'stal'},{size:[.06,1.23,.06],at:[-.37,.615,KM.A[1]],m:'rama'},{size:[.20,KM.sy,.36],at:[.085,KM.sy/2,.02],m:'plyta',zaokr:.008},{size:[.24,.05,.10],at:[.25,.025,.02],m:'rama'},{size:[.06,.05,1.93],at:[-.37,.025,.24],m:'rama'},{size:[.06,.05,1.93],at:[.37,.025,.24],m:'rama'},{size:[.80,.05,.06],at:[0,.025,-.72],m:'rama'},{size:[.80,.05,.06],at:[0,.025,.70],m:'rama'},
      {size:[.30,.30,.07],at:p(1.24,.176),obrot:[KM.th,0,0],m:'skaj',zaokr:.03},{size:[.10,.22,.05],at:q,obrot:[KM.th,0,0],m:'rama'},{size:[.08,q[1],.08],at:[0,q[1]/2,q[2]+.01],m:'rama'},...[-1,1].flatMap(s=>[{r:.0165,a:[s*.235,.985,.63],b:[s*.235,1.115,.63],m:'guma'},{r:.013,a:[s*.235,.99,.63],b:[0,.92,.62],m:'rama'}]),{size:[.07,.05,.55],at:[0,.03,.84],m:'rama'},...KOLUMNA(1.12,1.6)]}},
  odwodz:{czas:[1.3,.5,1.9,.35],kamera:[-68,16,5.1,.72,-.12],
    klatka(u,prev){const hy=.56, a=mix(4,41,u), s=Math.sin(a*rad), c=Math.cos(a*rad), w0={root:{flexion:-12},neck_01:{flexion:6},head:{flexion:6}}, root=biodro(w0,[0,hy,0]), an=[-.095-.393*s-.012*c,.112,.393*c-.012*s+.01], L=noga(w0,root,an,a+4,this.n||[88,a,0,90,0,0,0],.0); this.n=L.x; const base=both({...GRIP,...w0,...L.ang}); return {...trzymaSie(base,root,.275,hy-.03,-.10,prev),bar:[0,0,0],stos:.24*u,ram:[-.095,0,0,...os([0,1,0],-a)]}},
    sprzet:()=>{const x=-.108; return [...FOTEL(.56,12,.10,.36,-.20),...UCHWYTY(.275,.53,-.10),{size:[.045,.15,.20],at:[x,.565,.30],m:'skaj',zaokr:.02,z:'ram'},{r:.019,a:[0,.325,0],b:[x-.02,.325,.225],m:'rama',z:'ram'},{r:.017,a:[x-.02,.325,.225],b:[x-.02,.52,.29],m:'rama',z:'ram'},{r:.015,a:[x-.02,.325,.225],b:[-.085,.02,.34],m:'rama',z:'ram'},{size:[.16,.018,.30],at:[-.012,.015,.43],m:'guma',z:'ram'},{r:.034,f:.005,a:[0,.295,0],b:[0,.355,0],m:'guma',z:'ram'},...[-1,1].map(s=>({r:.022,a:[s*.095,.05,0],b:[s*.095,.30,0],m:'rama'})),{size:[.30,.05,.08],at:[0,.03,0],m:'rama'},...KOLUMNA(-.98,1.5)]}},
  odwodzl:{czas:[1.2,.5,1.7,.35],kamera:[-26,8,4.9,.92,.02],
    klatka(u,prev){const w0={neck_01:{flexion:1},head:{flexion:1}}, root=biodro(w0,[0,.897,0]), base=naJednej(this,w0,root,{k:[-.055,.085,-.05],palce:6,kol:-.03},{thigh_r:{flexion:mix(15,3,u),abduction:mix(-3,35,u)},shin_r:{flexion:mix(25,5,u)},foot_r:{dorsiflexion:mix(14,4,u)}}); for(const j in OTWARTA)base[j+'_r']={...OTWARTA[j],flexion:(OTWARTA[j].flexion||0)+(/^thumb/.test(j)?0:8)};
      const e=reg(new V(-.43,1.16,-.085),{wy:12,palce:new V(.30,-.35,.88).normalize(),wp:10}); let p=chwyt(base,root,new V(-.200,1.035,.035),new V(0,-.93,-.37).normalize(),e,prev||[-20,45,0,95,-80,0,0],[-20,45,0,95,-80,0,0]); p=lewa(p,base,root,new V(.60,1.16,.20),new V(0,-1,0),reg(new V(.42,1.12,.01),{wy:9}),this.l||[25,30,0,50,-80,0,0],[25,30,0,50,-80,0,0]); this.l=p.lx;
      const P=[.92,.12,.26]; p=opaska(p,root,[.053,.089,-.006]); return {...p,stos:wznios(P,null,new V(...p.bar),this)}},
    sprzet:()=>[...OPASKA,{r:.0035,a:[.92,.12,.26],b:[0,0,0],m:'linka',z:'linka'},...SLUP(1,1.0,.12,.42).filter(p=>p.z!=='brama'),{r:.0165,a:[.60,1.07,.20],b:[.60,1.25,.20],m:'guma'},...[1.08,1.24].map(y=>({r:.012,a:[.60,y,.20],b:[.98,y,.19],m:'rama'}))]},
  pullth:{czas:[1.5,.3,1.3,.45],kamera:[116,9,4.9,.86,-.30],
    klatka(u,prev){const k=zawias(this,u,{th:70,kf0:13,kf:28,st:.20}), base=both({...GRIP,...k.w0,...stopy(k.w0,k.root,{k:k.an.toArray(),palce:14,kol:.0},this)}), sh=staw(base,k.root,'upper_arm_r'), X=-.050, zh=mix(.150,-.115,lag(u)), h=new V(X,sh.y-zasieg(sh,X,zh-sh.z,.560),zh), P=[0,.12,-.92];
      const al=new V(.06,mix(-.35,.10,u),mix(-.93,-1,u)).normalize(), e=reg(sh.clone().lerp(h,.49).add(new V(-.03,0,.0)),{wy:9,reg:.05}), w=chwyt(base,k.root,h,al,Object.assign(e,{wiele:!prev}),prev||[15,-10,0,14,-80,0,0],[mix(15,20,u),-10,0,14,-80,0,0]), b=karabin(h,al,.05,P,.30); return {...w,bar:b.toArray(),stos:wznios(P,null,b,this)}},
    sprzet:()=>[...LINA_K,{r:.016,f:.005,a:[0,0,-.035],b:[0,0,.012],m:'stal',z:'drazek'},{r:.004,a:[0,.12,-.92],b:[0,0,-.03],m:'linka',z:'linka'},{r:.05,a:[-.015,.08,-.93],b:[.015,.08,-.93],m:'guma'},{size:[.08,.045,.40],at:[0,.045,-1.09],m:'rama'},...KOLUMNA(-1.30,1.85)]},
  swing:{czas:[.62,.06,.70,.05],kamera:[112,9,4.9,.90,.14],
    klatka(u,prev){const g=1-u, k=zawias(this,g,{th:60,kf0:4,kf:46,be:4,st:.19}), th=mix(-1,60,g); const w0={...k.w0,root:{flexion:th},scapula:{protraction:mix(12,6,g),elevation:-2}}, root=biodro(w0,[0,k.hp.y,k.hp.z]), base=both({...GRIP,...w0,...stopy(w0,root,{k:k.an.toArray(),palce:14,kol:mix(-.02,.01,g)},this)});
      const f=mix(-31,83,Math.pow(u,1.12)), d=PR(f), X=-.040; let sh=staw(base,root,'upper_arm_r'), w, h; for(let n=0;n<3;n++){const l=Math.sqrt(.560**2-(X-sh.x)**2); h=new V(X,sh.y+d.y*l,sh.z+d.z*l); const e=reg(sh.clone().lerp(h,.49).add(new V(-.035,0,0)),{wy:9,reg:.05}); w=chwyt(base,root,h,new V(-1,0,0),e,w?w.x:prev||[30,-10,0,14,-140,0,0],[mix(30,84,u),-10,0,14,-140,0,0]); sh=staw(w.ang,root,'upper_arm_r')}
      return {...w,bar:[0,0,0],ram:[0,h.y,h.z,...os([1,0,0],-f)]}},
    sprzet:()=>KETTLE},
  martwysumo:{czas:[1.6,.4,1.9,.4],kamera:[38,11,4.7,.80,.0],
    klatka(u,prev){const X=-.165, ZB=mix(.062,.107,lag(u*1.6)), A0=[-.37,.085,-.035], th=mix(47,0,Math.pow(u,1.5)), w0={root:{flexion:th},scapula:{protraction:mix(8,-3,u),elevation:-3},neck_01:{flexion:-th*.16},head:{flexion:-th*.16}}, r0=biodro({root:{flexion:th}},[0,0,0]), s0=staw(both(w0),r0,'upper_arm_r');
      const zr=mix(ZB+.035,-.098,Math.pow(u,1.3))-s0.z, gryf=hy=>{const s=staw(both(w0),[0,r0[1]+hy,r0[2]+zr],'upper_arm_r'); return s.y-zasieg(s,X,ZB-s.z,.566)};
      if(!u){let lo=.3,hi=.8; for(let i=0;i<40;i++){const m=(lo+hi)/2; gryf(m)>.225?hi=m:lo=m} this.h0=lo; if(process.env.DBG)console.log('  sumo: biodra na dole',lo.toFixed(3))}
      const hy=mix(this.h0,.838,1-Math.pow(1-u,1.25)), root=[0,r0[1]+hy,r0[2]+zr], base=both({...GRIP,...w0,...stopy(w0,root,{k:A0,palce:37,kol:mix(.0,.0,u),x0:[80,35,0,80,0,0,0]},this)}), sh=staw(base,root,'upper_arm_r'), bar=[0,gryf(hy),ZB];
      return {...chwyt(base,root,new V(X,bar[1],ZB),new V(-1,0,0),reg(new V((X+sh.x)/2-.018,(bar[1]+sh.y)/2+.01,(ZB+sh.z)/2-.015),{wy:9,reg:.03}),prev||[45,0,0,10,-150,0,0],[mix(45,8,u),0,0,10,-150,0,0]),bar}},
    sprzet:()=>SZTANGA(.225,.62,.82)}
});
/* ================= brzuch =================
   Założenia techniki (grudzień 2026): spięcia – unoszą się tylko łopatki (zgięcie kręgosłupa ok. 35–40°), biodra i dolne plecy leżą, dłonie przy skroniach bez ciągnięcia głowy; na wyciągu – biodra nieruchomo, zgina się sam tułów, łokcie do połowy ud, dłonie cały czas przy głowie;
   unoszenie nóg – na końcu podwija się miednica (zaokrąglają się dolne plecy); w zwisie nogi do poziomu lub trochę wyżej, w podporze kolana do klatki; leżąc nogi od kilku cm nad podłogą do pionu, dolne plecy cały czas przy podłodze; odwrotne spięcia – kolana nad biodrami, potem miednica odrywa się od podłogi;
   deska – łokcie pod barkami, od głowy do pięt jedna linia; bokiem tak samo, stopa na stopie; kółko – biodra i barki jadą razem, plecy lekko zaokrąglone, ręce proste; wypychanie linki – tułów i biodra nieruchomo, linka z boku na wysokości klatki; drwal – od wysokości nad barkiem do przeciwnego biodra, obraca się tułów razem z biodrami, ręce prawie proste;
   skręty siedząc – tułów odchylony ok. 45°, stopy nad podłogą, obraca się klatka, a nie same ręce; robak – udo pionowo i kolano 90°, prostuje się przeciwna ręka i noga; wspinaczka – barki nad dłońmi, biodra nisko, kolano pod klatkę. */
const SPINA=(...a)=>Object.fromEntries(a.map((f,i)=>['spine_0'+(i+1),{flexion:f}])), SKRET_T=(r,s={})=>Object.fromEntries([1,2,3,4,5].map(i=>['spine_0'+i,{...(s['spine_0'+i]||{}),rotation:r/5}]));
/* dłoń przy skroni, palce do tyłu i w górę, łokieć na bok (wszystko względem głowy) */
const przyGlowie=(base,root,prev,o={})=>{const g=rama(base,root,'head'), pl=g.d(...(o.pl||[.10,.62,-.78])), dx=new V(1,0,0).applyQuaternion(g.q), al=new V().crossVectors(pl,dx).normalize().negate(), sh=staw(base,root,'upper_arm_r'), h=g.p(...(o.h||[-.112,1.625,-.005])), e=reg(miedzy(sh,h,g.d(...(o.k||[-1,.2,.10])),.277,.295),{wy:9,palce:pl,wp:8,reg:.02}); return chwyt(base,root,h,al,e,prev||o.w||[60,70,40,130,-60,0,0],o.w||[60,70,40,130,-60,0,0])};
/* klęk na macie: kolano w (MT+.058, zk), udo pochylone o fi do przodu, palce stóp podwinięte */
const klek=(c,w0,zk,fi,x=-.115)=>{const ky=MT+.060, root=biodro(w0,[0,ky+.393*Math.cos(fi*rad),zk+.393*Math.sin(fi*rad)]), a=zPalcow([0,0,0],80,4), ay=.025+MT+a[1], zb=zk-Math.sqrt(.4312**2-(ay-ky)**2)-a[2]; return {root,nogi:stopy(w0,root,{k:[x+a[0],ay,zb+a[2]],palce:4,f:80,t:72,kol:-.0,x0:[60,3,0,90,-10,0,0]},c)}};
/* dwie okręgi: punkt odległy o a od A i o b od B, po stronie wyższej (s=1) albo niższej (-1); w płaszczyźnie y–z, [y,z] */
const kolo=(A,B,a,b,s=1)=>{const dy=B[0]-A[0], dz=B[1]-A[1], l=Math.min(Math.hypot(dy,dz),a+b-1e-6), t=(a*a-b*b+l*l)/(2*l), h=Math.sqrt(Math.max(0,a*a-t*t)), u=[dy/l,dz/l], n=u[1]>0?[u[1],-u[0]]:[-u[1],u[0]]; return [A[0]+u[0]*t+s*n[0]*h,A[1]+u[1]*t+s*n[1]*h]};
/* przodem do podłogi: bark w S [y,z], palce stóp w zb; kolana na wysokości ky (null = w jednej linii); f = kąt stopy */
const TB=.4604, UD=.3934, GO=.4312;
function deska(c,S0,zb,f,w,kol){ /* kol: zgięcie kolan w stopniach; biodra wychodzą z długości ud i tułowia */
  const p0={root:{flexion:80}}, d=staw({...p0,...w},[0,0,0],'upper_arm_r').sub(staw(p0,[0,0,0],'upper_arm_r')), S=[S0[0]-d.y,S0[1]-d.z], a=zPalcow([-.115,.025+MT,zb],f,6), A=[a[1],a[2]], H=kolo(A,S,Math.sqrt(UD*UD+GO*GO+2*UD*GO*Math.cos(kol*rad)),TB,1);
  const d0=[1.365-.905,-.027+.008], th=(Math.atan2(S[1]-H[1],S[0]-H[0])-Math.atan2(d0[1],d0[0]))/rad, w0={root:{flexion:th},...w}, root=biodro({root:{flexion:th}},[0,H[0],H[1]]);
  return {w0,root,H,A,S,th,nogi:stopy(w0,root,{k:a,palce:6,f,t:Math.min(76,f),kol:-.0,x0:[5,2,0,8,0,0,0]},c)}}
const LP_=(S,A)=>Math.sqrt((TB+UD+GO-.0010)**2-(S[0]-A)**2); /* poziomy odstęp barku od kostki przy ciele w jednej linii */
/* przedramiona na podłodze: łokieć w E, dłoń płasko przed nim */
const naLokciach=(base,root,prev,E,x=-.165)=>{const h=new V(x,MT,E.z+.295), e=E.clone(); e.wy=60; e.wx=60; e.palce=new V((x-E.x)*-.3+.05,0,1).normalize(); e.podloga=[.030+MT,.044+MT]; const p=chwyt(base,root,h,new V(-1,0,0),e,prev||[70,5,0,85,-150,0,0],[70,5,0,85,-150,0,0]); return {...p,ang:{...p.ang,...both(pompka.p)}}};
/* zwis na drążku do podciągania z dowolnym ułożeniem tułowia; dz = jak daleko barki są za drążkiem */
const wisi=(b,prev,x,dz)=>{const s=bark(b,[0,0,0],155,25), sh=new V(s.x,PDR-zasieg(s,x,dz,.568),ZDR-dz), e=reg(new V((x+s.x)/2-.02,(PDR+sh.y)/2,(ZDR+sh.z)/2),{wy:9,reg:.08}), w=[155,25,12,8,-150,0,0]; return wBarku(3,[0,sh.y-s.y,sh.z-s.z],sh,(root,x0)=>chwyt(b,root,new V(x,PDR,ZDR),new V(-1,0,0),e,x0||prev||w,w))};
/* podpora do unoszenia kolan: podłokietniki na wysokości PK */
const PK=1.235, PKX=.275;
/* obie dłonie na jednym pionowym uchwycie: prawa wyżej, lewa niżej; os = oś uchwytu (w górę), c0 = środek */
function dwaNaJednym(c,base,root,c0,osu,kp,kl,prev,wp,wl){const u_=osu.clone().normalize(), sr=staw(base,root,'upper_arm_r'), sl=staw(base,root,'upper_arm_l'), hp=c0.clone().addScaledVector(u_,.046), hl=c0.clone().addScaledVector(u_,-.046), al=u_.clone().negate();
  let p=chwyt(base,root,hp,al,reg(miedzy(sr,hp,kp),{wy:12,reg:.03,wiele:!prev}),prev||wp,wp); p=lewa(p,base,root,hl,al,reg(miedzy(sl,hl,kl),{wy:12,reg:.03,wiele:!c.l}),c.l||wl,wl); c.l=p.lx; return p}
const UCHWYT_2=[{r:.0135,a:[0,-.105,0],b:[0,.105,0],m:'guma'},...[-1,1].map(s=>({r:.017,f:.004,a:[0,s*.103,0],b:[0,s*.112,0],m:'stal'}))].map(p=>({...p,z:'ram',strona:'r'}));
/* talerz trzymany z dwóch stron za brzeg; oś talerza = kierunek od klatki (lokalne z) */
const SZCZYPTA_T=GRIP, TALERZ_T=[{r:.125,f:.006,a:[0,0,-.0145],b:[0,0,.0145],m:'guma'},{r:.082,f:.003,a:[0,0,-.017],b:[0,0,.017],m:'guma'},{r:.030,f:.002,a:[0,0,-.018],b:[0,0,.018],m:'stal'}].map(p=>({...p,z:'ram',strona:'r'}));
Object.assign(CW,{
  spiecia:{czas:[1.1,.5,1.6,.35],kamera:[64,14,3.9,.24,-.30],
    klatka(u,prev){const s=SPINA(0,mix(0,6,u),mix(0,9,u),mix(0,11,u),mix(0,11,u)), w0={root:{flexion:-87},...s,neck_01:{flexion:mix(-2,4,u)},neck_02:{flexion:mix(-1,4,u)},head:{flexion:mix(-1,3,u)},scapula:{protraction:mix(-8,2,u)}}, r1=naMacie({root:{flexion:-87}},-.55), root=r1, base=both({...OTWARTA,...w0,...stopy(w0,root,{k:[-.13,.085+MT,.215],palce:8,kol:-.01,x0:[55,3,0,120,0,0,0]},this)}); return przyGlowie(base,root,prev)},
    sprzet:()=>MATA(-1.12,.45)},
  allahy:{czas:[1.3,.5,1.8,.35],kamera:[74,9,5.2,.98,.34],
    klatka(u,prev){const s=SPINA(mix(0,10,u),mix(1,14,u),mix(2,15,u),mix(2,15,u),mix(2,13,u)), w0={root:{flexion:mix(24,34,u)},...s,neck_01:{flexion:mix(2,8,u)},neck_02:{flexion:mix(2,8,u)},head:{flexion:mix(2,6,u)},scapula:{protraction:6}}, {root,nogi}=klek(this,w0,.06,mix(-10,-15,u)), base=both({...GRIP,...w0,...nogi});
      const g=rama(base,root,'head'), sh=staw(base,root,'upper_arm_r'), h=g.p(-.112,1.60,.045), al=g.d(.05,.88,.45), e=reg(miedzy(sh,h,g.d(-.40,-.45,.85)),{wy:12,reg:.03,wiele:!prev}), P=[0,2.16,.52], w=chwyt(base,root,h,al,e,prev||[95,5,0,130,-80,0,0],[95,5,0,130,-80,0,0]), b=karabin(h,al,.05,P,.32); return {...w,bar:b.toArray(),stos:wznios(P,null,b,this)}},
    sprzet:()=>[...LINA_K,{r:.016,f:.005,a:[0,-.012,0],b:[0,.035,0],m:'stal',z:'drazek'},...KOLUMNA(1.04),...GORA(1.04,.52).map(p=>p.z==='linka'?{...p,b:[0,.03,0]}:p),...MATA(-.62,.32,.60)]},
  brzuchm:{czas:[1.3,.5,1.8,.35],kamera:[62,9,4.7,.80,.02],
    klatka(u,prev){const s=SPINA(mix(-1,9,u),mix(-1,12,u),mix(0,13,u),mix(0,13,u),mix(0,11,u)), w0={root:{flexion:mix(-7,2,u)},...s,neck_01:{flexion:mix(0,5,u)},neck_02:{flexion:mix(0,4,u)},head:{flexion:mix(0,4,u)},scapula:{elevation:3}}, root=biodro(w0,[0,.55,0]), base=both({...GRIP,...w0,...stopy(w0,root,{k:[-.125,.20,.36],palce:6,kol:-.0,f:0,x0:[85,3,0,85,0,0,0]},this)});
      const A=[.80,-.02], f=mix(0,50,u), r=(y,z)=>new V(0,y-A[0],z-A[1]).applyAxisAngle(new V(1,0,0),f*rad).add(new V(0,...A)), h=r(1.215,.085); h.x=-.245; const e=r(.925,.115); e.x=-.262; return {...chwyt(base,root,h,r(0,1).sub(r(0,0)).normalize(),reg(e,{wy:9,reg:.03,wiele:!prev}),prev||[40,10,0,125,-80,0,0],[40,10,0,125,-80,0,0]),bar:[0,0,0],stos:.24*u,ram:[0,...A,...os([1,0,0],f)]}},
    sprzet:()=>{const A=[.80,-.02], l=(y,z)=>[y-A[0],z-A[1]], r={z:'ram',strona:'r'}; return [{size:[.40,.075,.44],at:[0,.405,.06],m:'skaj',zaokr:.03},{size:[.08,.36,.08],at:[0,.19,.02],m:'rama'},{size:[.30,.26,.08],at:[0,.66,-.165],m:'skaj',zaokr:.03},{size:[.07,.60,.05],at:[0,.50,-.225],m:'rama'},
      ...[-1,1].flatMap(s=>[{r:.0165,a:[s*.245,...l(1.215,.005)],b:[s*.245,...l(1.215,.165)],m:'guma',...r},{r:.013,a:[s*.245,...l(1.215,.165)],b:[s*.385,...l(1.215,.165)],m:'rama',...r},{r:.013,a:[s*.385,...l(1.215,.165)],b:[s*.385,...l(1.215,-.10)],m:'rama',...r},{size:[.05,.80,.05],at:[s*.385,...l(1.18,-.10)],m:'rama',...r},{r:.036,f:.005,a:[s*.35,0,0],b:[s*.42,0,0],m:'guma',...r},{size:[.05,.05,.13],at:[s*.385,...l(.80,-.06)],m:'rama',...r},{size:[.06,.80,.06],at:[s*.47,.40,-.02],m:'rama'},{r:.018,a:[s*.47,.80,-.02],b:[s*.42,.80,-.02],m:'stal'}]),{r:.020,a:[-.385,...l(1.56,-.10)],b:[.385,...l(1.56,-.10)],m:'rama',...r},
      {r:.05,f:.012,a:[-.22,.285,.415],b:[.22,.285,.415],m:'skaj'},{r:.015,a:[-.23,.285,.415],b:[.23,.285,.415],m:'stal'},...[-1,1].map(s=>({r:.014,a:[s*.225,.285,.415],b:[s*.225,.07,.52],m:'rama'})),{size:[.48,.03,.24],at:[0,.100,.40],m:'guma'},{size:[.07,.09,.07],at:[0,.055,.42],m:'rama'},{size:[1.00,.05,.06],at:[0,.025,-.02],m:'rama'},{size:[.07,.05,1.50],at:[0,.03,-.18],m:'rama'},...KOLUMNA(-.88,1.6)]}},
  nogizw:{czas:[1.5,.4,1.9,.4],kamera:[58,4,5.5,1.30,.16],
    klatka(u,prev){const k=lag(clamp((u-.35)/.65,0,1)), w0={root:{flexion:-2-14*u-20*k},...SPINA(1+6*k,1+7*k,1+7*k,1+2*k,1),neck_01:{flexion:mix(-3,4,u)},head:{flexion:mix(-4,4,u)},scapula:{elevation:6,protraction:4},thigh:{flexion:mix(1,80,Math.pow(u,.95)),abduction:0},shin:{flexion:mix(4,7,u)},foot:{dorsiflexion:mix(-28,-22,u)}}; return wisi(both({...GRIP,...w0}),prev,-.255,mix(.02,.13,u))},sprzet:()=>RAMA_DR},
  kolanazw:{czas:[1.3,.4,1.7,.35],kamera:[52,7,4.9,1.10,.02],
    klatka(u,prev){const k=lag(clamp((u-.3)/.7,0,1)), w0={root:{flexion:-2-12*k},...SPINA(5*k,5*k,3*k),neck_01:{flexion:mix(-1,5,u)},head:{flexion:mix(-1,5,u)},scapula:{elevation:mix(3,1,u),upward:0},thigh:{flexion:mix(4,112,u),abduction:1},shin:{flexion:mix(10,104,Math.pow(u,.85))},foot:{dorsiflexion:mix(-26,-14,u)}}, b=both({...GRIP,...w0}), E=new V(-PKX,PK+.040,-.02), h=new V(-PKX+.01,PK+.062,.282), s0=staw(b,[0,0,0],'upper_arm_r'), sh=new V(s0.x,E.y+Math.sqrt(.277**2-(E.x-s0.x)**2),E.z);
      return wBarku(2,[0,sh.y-s0.y,sh.z-s0.z],sh,(root,x0)=>chwyt(b,root,h,new V(0,-1,0),reg(E.clone(),{wy:45,wx:45,reg:.03}),x0||prev||[5,8,0,88,-80,0,0],[5,8,0,88,-80,0,0]))},
    sprzet:()=>[...[-1,1].flatMap(s=>[{size:[.115,.065,.40],at:[s*PKX,PK-.033,.04],m:'skaj',zaokr:.028},{size:[.05,.045,.62],at:[s*PKX,PK-.088,-.05],m:'rama'},{r:.0165,a:[s*(PKX-.01),PK-.02,.282],b:[s*(PKX-.01),PK+.125,.282],m:'guma'},{r:.013,a:[s*(PKX-.01),PK-.02,.282],b:[s*PKX,PK-.088,.24],m:'rama'},{size:[.06,1.62,.06],at:[s*.31,.81,-.36],m:'rama'},{size:[.06,.05,1.10],at:[s*.31,.025,-.02],m:'rama'},{r:.02,a:[s*.31,.45,-.34],b:[s*.31,.05,.30],m:'rama'}]),{size:[.62,.06,.06],at:[0,1.59,-.36],m:'rama'},{size:[.62,.05,.06],at:[0,.025,-.52],m:'rama'},{size:[.62,.06,.05],at:[0,1.14,-.36],m:'rama'},{size:[.30,.60,.075],at:[0,1.36,-.215],m:'skaj',zaokr:.03},{size:[.07,.50,.09],at:[0,1.36,-.29],m:'rama'}]},
  nogil:{czas:[1.5,.35,2.1,.4],kamera:[66,13,4.7,.40,-.02],
    klatka(u,prev){const w0={root:{flexion:-88},...SPINA(1,1),neck_01:{flexion:-2},head:{flexion:-2},thigh:{flexion:mix(9,88,u),abduction:0},shin:{flexion:mix(3,6,u)},foot:{dorsiflexion:-24}}, root=naMacie({root:{flexion:-88}},-.55); return rekaMata(both({...OTWARTA,...w0}),root,prev)},sprzet:()=>MATA(-1.12,.55)},
  odwrspiec:{czas:[1.1,.4,1.6,.35],kamera:[64,14,4.0,.30,-.32],
    klatka(u,prev){const w0={root:{flexion:-88-36*u},...SPINA(9*u,11*u,9*u,5*u,2*u),neck_01:{flexion:-2},head:{flexion:-2},thigh:{flexion:mix(88,104,u),abduction:1},shin:{flexion:mix(92,106,u)},foot:{dorsiflexion:-18}}, root=naMacie(w0,-.55); return rekaMata(both({...OTWARTA,...w0}),root,prev)},sprzet:()=>MATA(-1.12,.42)},
  plank:{czas:[1.4,2.6,1.4,.5],kamera:[58,10,4.2,.28,-.10],
    klatka(u,prev){const E=new V(-.215,.046+MT,.42), dz=-.045*(1-u)**2, y=E.y+Math.sqrt(.277**2-dz*dz), f1=68, a1=zPalcow([0,.025+MT,0],f1,6), S1=[E.y+.277,E.z], zb=E.z-LP_(S1,a1[1])-a1[2], w={neck_01:{flexion:-6},head:{flexion:-7},scapula:{protraction:mix(4,10,u)}}, kn=()=>{const z=zb+a1[2], K=[MT+.060,z+Math.sqrt(GO**2-(MT+.060-a1[1])**2)], h=kolo(K,[S1[0]-.02,E.z-.05],UD,TB,1), r=Math.hypot(h[0]-a1[1],h[1]-z); return Math.acos((r*r-GO*GO-UD*UD)/(2*GO*UD))/rad}, d=deska(this,[y,E.z+dz],zb,f1,w,mix(this.k0??(this.k0=kn()),2.6,u)); return naLokciach(both({...OTWARTA,...d.w0,...d.nogi}),d.root,prev,E)},sprzet:()=>MATA(-1.05,.80)},
  plankb:{czas:[1.3,2.6,1.3,.5],kamera:[14,9,4.4,.36,.05],
    klatka(u,prev){
      const XS=-.62, yS=.056+MT+.277, poz=x=>{const [r,b,h,,,ck]=x; return {root:{side_bend:r},...Object.fromEntries([1,2,3,4,5].map(i=>['spine_0'+i,{side_bend:b/5}])),thigh_r:{flexion:0,abduction:-ck+h},thigh_l:{flexion:0,abduction:-ck-h},shin_r:{flexion:2},shin_l:{flexion:2},foot_r:{dorsiflexion:4},foot_l:{dorsiflexion:4},neck_01:{side_bend:-b*.2},head:{side_bend:-b*.2}}};
      const E=new V(XS,.056+MT,.0), h=new V(XS+.02,MT,.295), e=E.clone(); e.wy=60; e.wx=60; e.palce=new V(.03,0,1).normalize(); e.podloga=[.030+MT,.044+MT];
      const licz=(cel,x0,reka,ile)=>{let x=x0, p, root, a=reka; for(let n=0;n<ile;n++){x=lm(x=>{const w=swiat2(solve({...both(OTWARTA),...poz(x),...a}),[x[3],x[4],0]), p=n=>w.p[ix.get(n)], S=p('upper_arm_r'), ar=p('foot_r'), al=p('foot_l'); return [(S.x-XS)*400,(S.y-yS)*400,(ar.y-.099-MT)*400,(al.y-ar.y-.086)*300,...(cel===null?[x[1]*2,x[2]*2]:[((p('thigh_r').y+p('thigh_l').y)/2-cel)*400,(x[1]*.42-x[2])*.6]),Math.max(0,Math.abs(x[1])-42)*3]},x); root=[x[3],x[4],0];
        const base={...both({...OTWARTA}),...poz(x),scapula_r:{elevation:-2}}; p=chwyt(base,root,h,new V(-1,0,0),e,p?p.x:prev||[0,80,0,90,-150,0,0],[0,80,0,90,-150,0,0]); a={upper_arm_r:p.ang.upper_arm_r,scapula_r:{elevation:-2}}} return {x,p,root,a}};
      const pol=x=>{const w=swiat2(solve({...both(OTWARTA),...poz(x)}),[x[3],x[4],0]); return (w.p[ix.get('thigh_r')].y+w.p[ix.get('thigh_l')].y)/2};
      if(!u){const k=licz(null,[-75,0,0,.5,.3,4],{},5); this.c1=pol(k.x); if(process.env.DBG)console.log('  bokiem koniec',k.x.map(v=>v.toFixed(2)).join(' '),this.c1.toFixed(3))}
      const g=licz(mix(.258,this.c1-.007,u),this.n||[-90,40,12,.8,.3,4],this.a||{},prev?2:5); this.n=g.x; this.a=g.a; if(process.env.DBG)console.log('  bokiem',g.x.map(v=>v.toFixed(2)).join(' ')); const p=g.p, fin=both(pompka.p), ang={...p.ang}; for(const k of Object.keys(fin))if(/_r$/.test(k))ang[k]=fin[k];
      return {...p,ang:{...ang,upper_arm_l:{abduction:6,flexion:-2},forearm_l:{flexion:12},radius_l:{supination:-70},hand_l:{}}}},
    sprzet:()=>[{size:[1.75,MT,.62],at:[0,MT/2,.10],m:'guma',zaokr:.004}]},
  kolko:{czas:[1.7,.35,1.7,.4],kamera:[66,11,4.7,.36,.42],
    klatka(u,prev){const fi=mix(-6,58,u), tr=mix(72,86,u), s=SPINA(mix(3,1,u),mix(4,2,u),mix(4,2,u),mix(3,1,u),mix(2,0,u)), w0={root:{flexion:tr-mix(8,3,u)},...s,neck_01:{flexion:mix(-2,-8,u)},head:{flexion:mix(-2,-8,u)},scapula:{protraction:mix(12,4,u),elevation:mix(0,4,u)}}, {root,nogi}=klek(this,w0,-.10,fi), base=both({...GRIP,...w0,...nogi}), Y=.095, X=-.135;
      let sh=staw(base,root,'upper_arm_r'), w, h; for(let n=0;n<4;n++){const l=.562, dz=Math.sqrt(Math.max(.0004,l*l-(sh.y-Y)**2-(X-sh.x)**2)); h=new V(X,Y,sh.z+dz); const e=reg(sh.clone().lerp(h,.49).add(new V(-.03,0,0)),{wy:9,reg:.05}); w=chwyt(base,root,h,new V(-1,0,0),e,w?w.x:prev||[80,0,0,12,-150,0,0],[mix(80,150,u),0,0,12,-150,0,0]); sh=staw(w.ang,root,'upper_arm_r')}
      return {...w,bar:[0,Y,h.z]}},
    sprzet:()=>[{r:.011,a:[-.21,0,0],b:[.21,0,0],m:'stal',z:'drazek'},...[-1,1].map(s=>({r:.0165,f:.003,a:[s*.205,0,0],b:[s*.065,0,0],m:'guma',z:'drazek'})),...[-1,1].flatMap(s=>[{r:.095,f:.010,a:[s*.010,0,0],b:[s*.052,0,0],m:'guma',z:'drazek'},{r:.060,f:.002,a:[s*.050,0,0],b:[s*.0545,0,0],m:'rama',z:'drazek'}]),...MATA(-.80,.12,.60)]},
  pallof:{czas:[1.1,.9,1.3,.35],kamera:[34,9,4.9,1.0,.14],
    klatka(u,prev){const w0={root:{flexion:3},neck_01:{flexion:-1},head:{flexion:-1},scapula:{protraction:mix(-4,10,u)}}, root=biodro(w0,[0,.868,-.02]), base=both({...GRIP,...w0,...stopy(w0,root,{k:[-.185,.085,-.045],palce:9,kol:-.0},this)}), k=hamuj(u,1.35), c0=new V(0,mix(1.225,1.26,u),mix(.215,.520,k)), p=dwaNaJednym(this,base,root,c0,new V(0,1,0),new V(-1,-.45,-.2),new V(1,-.65,-.2),prev,[20,20,0,125,-80,0,0],[20,20,0,125,-80,0,0]); return {...p,bar:c0.toArray(),stos:Math.max(0,c0.distanceTo(new V(.92,1.25,.38))-.92)*.6+.03,ram:[...c0.toArray(),0,0,0,1]}},
    sprzet:()=>[...UCHWYT_2,{r:.011,f:.003,a:[0,0,0],b:[.045,0,0],m:'stal',z:'ram',strona:'r'},{r:.0035,a:[.92,1.25,.38],b:[.045,0,0],m:'linka',z:'linka'},...SLUP(1,1.0,1.25,.54).filter(p=>p.z!=='brama')]},
  drwal:{czas:[1.3,.35,1.9,.4],kamera:[14,8,5.4,1.02,.10],
    klatka(u,prev){const r=mix(42,-42,lag(u)), w0={root:{flexion:mix(2,18,u)},pelvis:{rotation:r*.42},...SKRET_T(r*.62,SPINA(0,mix(0,2,u),mix(0,2,u),mix(0,2,u))),neck_01:{rotation:r*.05,flexion:-2},head:{rotation:r*.05,flexion:mix(-3,3,u)},scapula:{protraction:4}}, root=biodro({root:{flexion:mix(2,18,u)}},[0,mix(.862,.835,u),-.02]);
      const nogi=dwie(w0,root,{k:[-.21,.085,-.045],palce:12,kol:.0},{k:[-.21,.085,-.045],palce:12,kol:.0},this), base={...both({...GRIP,...w0}),...nogi}, c0=tor3([.30,1.50,.36],[.05,1.20,.47],[-.185,.89,.325],u), g=rama(base,root,'spine_05'), sr=g.p(0,1.365,-.03), d=c0.clone().sub(sr).normalize(), osu=new V(0,1,0).addScaledVector(d,-d.y).normalize();
      const p=dwaNaJednym(this,base,root,c0,osu,g.d(-1,-.7,-.2),g.d(1,-.7,-.2),prev,[70,-10,0,30,-80,0,0],[70,-10,0,30,-80,0,0]), q=new Q().setFromUnitVectors(new V(0,1,0),osu), P=[.92,1.86,.30]; return {...p,bar:c0.toArray(),stos:wznios(P,null,c0,this),ram:[...c0.toArray(),q.x,q.y,q.z,q.w]}},
    sprzet:()=>[...UCHWYT_2,{r:.0035,a:[.92,1.86,.30],b:[0,0,0],m:'linka',z:'linka'},...SLUP(1,1.0,1.86,.46,2.15).filter(p=>p.z!=='brama')]},
  rosyjskie:{czas:[1.3,.15,1.3,.15],kamera:[32,14,3.9,.42,.12],
    klatka(u,prev){const r=mix(38,-38,lag(u)), w0={root:{flexion:-42},pelvis:{rotation:r*.10},...SKRET_T(r,SPINA(2,3,3,3,2)),neck_01:{flexion:4,rotation:-r*.12},head:{flexion:5,rotation:-r*.12},scapula:{protraction:8},thigh:{flexion:86,abduction:3},shin:{flexion:72},foot:{dorsiflexion:-4}}, root=biodro({root:{flexion:-42}},[0,MT+.128,-.06]), base=both({...SZCZYPTA_T,...w0}), g=rama(base,root,'spine_05'), c0=g.p(0,1.235-.095*Math.pow(Math.abs(r)/38,1.5),.345), rx=g.d(1,0,0), up=g.d(0,1,.12), sr=staw(base,root,'upper_arm_r'), sl=staw(base,root,'upper_arm_l'), R=.128, al=up.clone().negate();
      const kk=(s)=>g.d(s,-.55,-.3), hp=c0.clone().addScaledVector(rx,-R), hl=c0.clone().addScaledVector(rx,R); let p=chwyt(base,root,hp,al,reg(miedzy(sr,hp,kk(-1)),{wy:12,reg:.03,wiele:!prev}),prev||[40,5,0,60,-80,0,0],[40,5,0,60,-80,0,0]); p=lewa(p,base,root,hl,al,reg(miedzy(sl,hl,kk(1)),{wy:12,reg:.03,wiele:!this.l}),this.l||[40,5,0,60,-80,0,0],[40,5,0,60,-80,0,0]); this.l=p.lx;
      const z=g.d(0,-.12,1), q=new Q().setFromRotationMatrix(new M4().makeBasis(rx,z.clone().cross(rx).normalize(),z)); return {...p,bar:[0,0,0],ram:[...c0.toArray(),q.x,q.y,q.z,q.w]}},
    sprzet:()=>[...TALERZ_T,...MATA(-.70,.30,.60)]},
  robak:{petla:1,ile:32,klucze:9,obrazy:[0,.25],czas:[5.2,0,0,0],kamera:[62,15,4.8,.36,-.18],
    klatka(u){const f=v=>{v=(v%1+1)%1; return v<.5?lag(Math.sin(Math.PI*v*2)):0}, a=f(u), b=f(u+.5), reka=e=>({upper_arm:{flexion:mix(88,163,e),abduction:mix(3,6,e)},forearm:{flexion:8},radius:{supination:-80}}), noga_=e=>({thigh:{flexion:mix(90,14,e),abduction:1},shin:{flexion:mix(90,6,e)},foot:{dorsiflexion:mix(0,4,e)}}), s=(o,k)=>Object.fromEntries(Object.entries(o).map(([n,v])=>[n+k,v]));
      const w0={root:{flexion:-88},...SPINA(1,1),neck_01:{flexion:-1},head:{flexion:-1}}, root=naMacie({root:{flexion:-88}},-.45); return {root,ang:{...both({...OTWARTA,...w0}),...s(reka(a),'_r'),...s(noga_(a),'_l'),...s(reka(b),'_l'),...s(noga_(b),'_r')}}},sprzet:()=>MATA(-1.02,.60)},
  wspinaczka:{petla:1,ile:32,klucze:9,obrazy:[0,.25],czas:[2.2,0,0,0],kamera:[58,10,4.4,.34,-.14],
    klatka(u,prev){const f=v=>{v=(v%1+1)%1; return v<.5?Math.sin(Math.PI*v*2)**1.3:0}, w={neck_01:{flexion:-7},head:{flexion:-8},scapula:{protraction:10}}, p0={root:{flexion:80}}, d=staw({...p0,...w},[0,0,0],'upper_arm_r').sub(staw(p0,[0,0,0],'upper_arm_r')), S=[.528-d.y,.46-d.z], H=[.478,S[1]-Math.sqrt(TB**2-(S[0]-.478)**2)], d0=[1.365-.905,-.027+.008], th=(Math.atan2(S[1]-H[1],S[0]-H[0])-Math.atan2(d0[1],d0[0]))/rad, w0={root:{flexion:th},...w}, root=biodro({root:{flexion:th}},[0,...H]), fs=66, a0=zPalcow([0,.025,0],fs,6), zA=H[1]-Math.sqrt((UD+GO-.004)**2-(H[0]-a0[1])**2);
      const n=(e,k)=>jedna(w0,root,{k:[mix(-.115,-.105,e),a0[1]+.060*lag(e*2.2)+.022*Math.sin(Math.PI*e),mix(zA,H[1]-.105,e)],palce:6,f:fs,t:fs*(1-lag(e*3)*.8),kol:0,x0:[10,2,0,8,0,0,0]},this,k), s=(o,k)=>Object.fromEntries(Object.entries(o).map(([n,v])=>[n+k,v]));
      const base={...both({...OTWARTA,...w0}),...s(n(f(u),'np'),'_r'),...s(n(f(u+.5),'nl'),'_l')}, KT=.25, X=-.255, h=new V(X,0,.475), e=new V(-.262,.29,.425); e.wy=9; e.palce=new V(Math.sin(KT),0,Math.cos(KT)); e.podloga=[.030,.042]; const r=chwyt(base,root,h,new V(-Math.cos(KT),0,Math.sin(KT)),e,prev||[70,14,-6,2,-167,-88,-11],[70,14,-6,2,-167,-88,-11]); return {...r,ang:{...r.ang,...both(pompka.p)}}},sprzet:[]}
});
/*DALEJ*/
for(const c of Object.values(CW))if(typeof c.sprzet==='function')c.sprzet=c.sprzet();

const r4=x=>Math.round(x*1e4)/1e4, wynik={};
for(const [id,c] of Object.entries(CW)){
  const fr=[]; let prev=null, miss=0, tilt=0, poza=[];
  const n_=c.ile||N; for(let i=0;i<=n_;i++){const k=c.klatka(i/n_,prev); prev=k.x||null; miss=Math.max(miss,k.miss||0); tilt=Math.max(tilt,k.tilt||0);
    for(const [j,a] of Object.entries(k.ang))for(const [d,x] of Object.entries(a)){const l=J[ix.get(j)].limits[d]; if(l&&(x<l.limit[0]-.5||x>l.limit[1]+.5))poza.push(j+'.'+d+' '+x.toFixed(0))}
    fr.push({q:lokalne(swiat2(solve(k.ang),k.root,k.stoi).r),root:k.root,bar:k.bar,x:k.x,stos:k.stos,ram:k.ram,w:swiat2(solve(k.ang),k.root,k.stoi)})}
  const stale={}, ruch={};
  J.forEach((j,i)=>{const a=fr.map(f=>f.q[i]); for(let n=1;n<a.length;n++)if(a[n].dot(a[n-1])<0)a[n].set(-a[n].x,-a[n].y,-a[n].z,-a[n].w);
    const same=a.every(q=>Math.abs(q.dot(a[0]))>1-1e-7), arr=q=>[q.x,q.y,q.z,q.w].map(r4);
    if(same){if(Math.abs(a[0].w)<1-1e-7)stale[j.name]=arr(a[0])}else ruch[j.name]=a.flatMap(arr)});
  wynik[id]={czas:c.czas,kamera:c.kamera,...(c.podloga?{podloga:c.podloga}:{}),klatki:n_+1,...(c.petla?{petla:1}:{}),...(c.klucze?{klucze:c.klucze}:{}),...(c.obrazy?{obrazy:c.obrazy}:{}),stale,ruch,root:fr.flatMap(f=>f.root.map(r4)),...(fr[0].bar?{drazek:fr.flatMap(f=>f.bar.map(r4))}:{}),...(fr[0].stos!==undefined?{stos:fr.map(f=>r4(f.stos))}:{}),...(fr[0].ram?{ram:fr.flatMap(f=>f.ram.map(r4))}:{}),sprzet:c.sprzet};
  console.log(id,'ruchomych stawów '+Object.keys(ruch).length,'dłoń od drążka maks. '+miss.toFixed(1)+' mm, '+tilt.toFixed(1)+'°',poza.length?'POZA ZAKRESEM '+[...new Set(poza)].join(', '):'');
  if((process.env.MIARY||'').split(',').includes(id))for(const i of [0,4,8,12,16].map(q=>Math.round(q*n_/16))){ /* kontrola techniki: łokieć, odchylenie ramienia od tułowia, przedramię od pionu, położenie dłoni względem barku */
    const w=fr[i].w, p=n=>w.p[ix.get(n)], S=p('upper_arm_r'), E=p('forearm_r'), W=p('hand_r'), deg=(a,b)=>Math.acos(clamp(a.dot(b),-1,1))/rad, dol=new V(0,-1,0).applyQuaternion(w.r[ix.get('spine_04')]), P=palm(w).at, f=v=>v.toFixed(2);
    const st_=(a,b,c)=>180-deg(uv(p(b),p(a)),uv(p(b),p(c))), pi_=a=>deg(a,new V(0,1,0)), no_=s=>[st_('thigh'+s,'shin'+s,'foot'+s).toFixed(0),(Math.asin(uv(p('thigh'+s),p('shin'+s)).y)/rad).toFixed(0),pi_(uv(p('foot'+s),p('shin'+s))).toFixed(0)].join('/'); console.log(' ',(i/n_).toFixed(2),'łokieć',deg(uv(E,S).negate(),uv(E,W)).toFixed(0),'| ramię–tułów',deg(uv(S,E),dol).toFixed(0),'| ramię od poziomu',(Math.asin(uv(S,E).y)/rad).toFixed(0),'| przedramię od pionu',Math.min(deg(uv(E,W),new V(0,1,0)),deg(uv(E,W),new V(0,-1,0))).toFixed(0),'| dłoń',f(P.x),f(P.y),f(P.z),'| bark',f(S.x),f(S.y),f(S.z),'\n         tułów od pionu',pi_(uv(p('pelvis'),p('spine_05'))).toFixed(0),'| kolano/udo od poziomu/goleń od pionu: P',no_('_r'),'L',no_('_l'),'| biodro',f((p('thigh_r').y)),'kolana',f(p('shin_r').x),f(p('shin_r').y),f(p('shin_r').z))}
  {let m=0,s=0,gdzie=''; for(let i=1;i<fr.length;i++){const ds=fr[i].q.map((q,j)=>2*Math.acos(Math.min(1,Math.abs(q.dot(fr[i-1].q[j]))))/rad), d=Math.max(...ds); if(d>m){m=d;gdzie=[...ix.keys()][ds.indexOf(d)]+' kl. '+i} s+=d/n_} if(m>2.2*s+1)console.log('  SKOK w ruchu: klatka maks.',m.toFixed(1)+'°, średnio',s.toFixed(1)+'°,',gdzie)}
  if((process.env.DBG||'').split(',').includes(id)&&fr[0].x)fr.forEach((f,i)=>console.log(i,f.x.map(v=>v.toFixed(0)).join(' ')));
}
fs.writeFileSync(new URL('ruchy.json',out),JSON.stringify({kosci:J.map((j,i)=>[j.name,j.parent,...O2[i].toArray().map(r4)]),dlon:{offset:PALM.offset,os:PALM.along},cwiczenia:wynik}));

