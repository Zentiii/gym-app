/* Szuka części maszyn, które przenikają się w ruchu. node nowa/przenika.mjs [id,id]  (po ruchy.mjs, czyta nowa/ruchy.json) */
import fs from 'fs'; import {Vector3 as V, Quaternion as Q} from '../../../three.min.js';
const d=JSON.parse(fs.readFileSync(new URL('ruchy.json',import.meta.url))).cwiczenia, tylko=process.argv[2]?.split(',');
const opis=p=>`${p.m}${p.z?'/'+p.z:''} ${p.size?`klocek ${p.size}`:`pręt r${p.r}`} @ ${(p.at||p.a).map(v=>+v.toFixed(2))}`;
const obr=p=>(p.obrot||[0,0,0]).reduce((q,v,i)=>q.multiply(new Q().setFromAxisAngle(new V(+(i===0),+(i===1),+(i===2)),v*Math.PI/180)),new Q());
/* punkty na powierzchni i w środku części */
function punkty(p){const o=[]; if(p.size){const q=obr(p), n=p.size.map(s=>Math.max(2,Math.ceil(s/.012))); for(let i=0;i<=n[0];i++)for(let j=0;j<=n[1];j++)for(let k=0;k<=n[2];k++)if([i%n[0],j%n[1],k%n[2]].some(v=>!v))o.push(new V((i/n[0]-.5)*p.size[0],(j/n[1]-.5)*p.size[1],(k/n[2]-.5)*p.size[2]).applyQuaternion(q).add(new V(...p.at)))}
  else{const a=new V(...p.a), b=new V(...p.b), w=b.clone().sub(a), l=w.length(), u=w.clone().normalize(), e=new V(1,0,0).cross(u); if(e.length()<.1)e.set(0,1,0).cross(u); e.normalize(); const f=u.clone().cross(e), n=Math.max(1,Math.ceil(l/.012));
    for(let i=0;i<=n;i++)for(let k=0;k<12;k++){const t=k*Math.PI/6; o.push(a.clone().addScaledVector(w,i/n).addScaledVector(e,Math.cos(t)*p.r).addScaledVector(f,Math.sin(t)*p.r))}} return o}
/* jak głęboko punkt siedzi w części (m) */
function wnetrze(p){if(p.size){const q=obr(p).invert(), c=new V(...p.at), h=p.size.map(v=>v/2); return x=>{const y=x.clone().sub(c).applyQuaternion(q); return Math.min(h[0]-Math.abs(y.x),h[1]-Math.abs(y.y),h[2]-Math.abs(y.z))}}
  const a=new V(...p.a), w=new V(...p.b).sub(a), l=w.length(); w.normalize(); return x=>{const y=x.clone().sub(a), t=y.dot(w); return Math.min(p.r-y.addScaledVector(w,-t).length(),t,l-t)}}
let ile=0;
for(const [id,c] of Object.entries(d)){if(tylko&&!tylko.includes(id))continue; const S=c.sprzet||[], N=c.klatki, r=new Map();
  const st=S.filter(p=>!p.z), ruch=S.filter(p=>['stos','drazek','ram'].includes(p.z)), li=S.filter(p=>p.z==='linka');
  const odbij=p=>({...p,...(p.at?{at:[-p.at[0],p.at[1],p.at[2]],obrot:p.obrot&&[p.obrot[0],-p.obrot[1],-p.obrot[2]]}:{a:[-p.a[0],p.a[1],p.a[2]],b:[-p.b[0],p.b[1],p.b[2]]})});
  const cz=ruch.flatMap(p=>p.z==='ram'?(p.strona?[[p,1]]:[[p,1],[odbij(p),-1]]):[[p,0]]).map(([p,s])=>({p,s,pk:punkty(p),w:wnetrze(p)}));
  const ust=(o,i)=>{if(o.p.z==='stos'){const y=c.stos?c.stos[i]:0; return x=>x.setY(x.y+y)} if(o.p.z==='drazek'){const b=c.drazek.slice(i*3,i*3+3); return x=>x.add(new V(...b))}
    const m=c.ram.slice(i*7,i*7+7), P=new V(m[0]*o.s,m[1],m[2]), q=o.s>0?new Q(m[3],m[4],m[5],m[6]):new Q(m[3],-m[4],-m[5],m[6]); return x=>x.applyQuaternion(q).add(P)};
  const zapisz=(k,g,i)=>{if(g>.004&&(!r.has(k)||r.get(k)[0]<g))r.set(k,[g,i])};
  const stw=st.map(p=>({p,w:wnetrze(p),pk:punkty(p)}));
  for(let i=0;i<N;i+=2){
    for(const o of cz){const u=ust(o,i), pk=o.pk.map(x=>u(x.clone())); for(const s of stw){ if(o.p.z==='stos'&&s.p.m==='stal'&&s.p.r<.012)continue; /* prowadnice stosu */
        let g=0; for(const x of pk)g=Math.max(g,s.w(x)); zapisz(opis(o.p)+'  ><  '+opis(s.p),g,i)}
      for(const l of li){const a=new V(...l.a), b=new V(...c.drazek.slice(i*3,i*3+3)); if(o.p.z==='stos'){const inv=y=>y.setY(y.y-(c.stos?c.stos[i]:0)); let g=0; for(let t=0;t<=1;t+=.01)g=Math.max(g,o.w(inv(a.clone().lerp(b,t)))); zapisz(opis(o.p)+'  ><  linka',g,i)}}}
    for(const l of li){const a=new V(...l.a), b=new V(...c.drazek.slice(i*3,i*3+3)); for(const s of stw){if(s.p.m==='guma')continue; let g=0; for(let t=.06;t<=1;t+=.01)g=Math.max(g,s.w(a.clone().lerp(b,t))); zapisz('linka  ><  '+opis(s.p),g,i)}}}
  if(r.size){ile++; console.log('== '+id); for(const [k,[g,i]] of [...r].sort((a,b)=>b[1][0]-a[1][0]))console.log(`  ${(g*1000).toFixed(0)} mm, klatka ${i}: ${k}`)}}
console.log('ćwiczeń z przenikaniem:',ile);
