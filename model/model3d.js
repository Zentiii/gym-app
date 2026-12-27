/* Postać 3D w opisie ćwiczenia: wczytuje się dopiero przy pierwszym otwarciu opisu z animacją.
   Jeden canvas i jeden kontekst WebGL na całą aplikację; index.html po każdym przerysowaniu wkłada go z powrotem do okienka (mount).
   Pliki (.bin = gzip, rozpakowuje przeglądarka): postac.bin (model glb), kolor/rzezba/cienie.webp, miesnie.bin + miesnie.json (pole każdego
   mięśnia: 0 na brzegu, 1 w środku), ruchy.json (kąty stawów), zg_<id>.bin + kor.json (poprawki zginania skóry, osobno na ćwiczenie).
   Wszystkie generowane, źródła w zrodlo/warsztat. */
import * as T from './three.min.js?h=80ebc39c';

const url=f=>new URL(f,import.meta.url), RAD=Math.PI/180, mix=(a,b,t)=>a+(b-a)*t;
/* pliki daje aplikacja (modelPlik w index.html: z pamięci telefonu albo z sieci) */
const pobierz=f=>window.modelPlik?modelPlik(f):fetch(url(f)).then(r=>{if(!r.ok)throw Error(f+' '+r.status); return r});
const json=f=>pobierz(f).then(r=>r.json()), gz=async f=>new Response((await pobierz(f)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();

/* Które pole świeci: środek pleców to jedna plama z dolnym czworobocznym, a boczny i przedni bark razem dają jedną poświatę.
   Głębokie mięśnie brzucha są pod mięśniem prostym i nie mają własnego pola: gdy to one pracują najmocniej, świeci prosty. */
function pola(main,help){
  if(main.includes('gleb')){main=[...new Set([...main,'brzuch'])]; help=help.filter(k=>k!=='brzuch')}
  const razem=main.includes('barkb')&&help.includes('barkp'), n=k=>k==='srodek'?'plecy':razem&&k==='barkb'?'barkbs':razem&&k==='barkp'?'barkpb':k;
  return [main.map(n),help.map(n)];
}

const MAT={stal:{color:0xb9bec6,roughness:.34,metalness:.9},rama:{color:0xaab0ba,roughness:.5,metalness:.05},guma:{color:0x17181b,roughness:.7,metalness:0},skaj:{color:0x1b1d21,roughness:.6,metalness:0},linka:{color:0x4a4e56,roughness:.5,metalness:.3},plyta:{color:0x202328,roughness:.5,metalness:.35}};
/* walec ze scietymi brzegami */
const walec=(R,f=.0,n=56)=>{const v=(x,y)=>new T.Vector2(x,y);return f?new T.LatheGeometry([v(0,-.5),v(R-f,-.5),v(R-f*.3,-.5+f*.3/.065),v(R,-.5+f/.065),v(R,.5-f/.065),v(R-f*.3,.5-f*.3/.065),v(R-f,.5),v(0,.5)],n):new T.CylinderGeometry(R,R,1,n)};
const GORA=new T.Vector3(0,1,0),_a=new T.Vector3(),_b=new T.Vector3(),_d=new T.Vector3();
const roz=(m,a,b)=>{_d.subVectors(b,a);const l=_d.length();m.position.addVectors(a,b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(GORA,_d.divideScalar(l||1));m.scale.set(1,l,1)};
/* ================= scena (raz na całą aplikację) ================= */
let sc=null, scP=null;
function scena(){
  if(sc)return Promise.resolve(sc);
  if(!scP)scP=zbuduj().then(z=>sc=z).finally(()=>{scP=null});
  return scP;
}
async function zbuduj(){
  const tl=new T.TextureLoader(), tex=async(f,kolor)=>{const u=URL.createObjectURL(await (await pobierz(f)).blob()); return tl.loadAsync(u).finally(()=>URL.revokeObjectURL(u)).then(x=>{x.flipY=false;x.colorSpace=kolor?T.SRGBColorSpace:T.NoColorSpace;x.anisotropy=8;return x})};
  const [glb,ruchy,MN,mb,LK,tk,tn,ta]=await Promise.all([gz('postac.bin'),json('ruchy.json'),json('miesnie.json'),gz('miesnie.bin'),json('kor.json'),tex('kolor.webp',1),tex('rzezba.webp'),tex('cienie.webp')]);
  const r=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'}); r.setPixelRatio(Math.min(2,devicePixelRatio||1)); r.setClearColor(0,1);
  r.toneMapping=T.AgXToneMapping; r.toneMappingExposure=.74; r.shadowMap.enabled=true; r.shadowMap.type=T.VSMShadowMap; r.autoClear=false;
  r.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();stop();sc=null});
  const s=new T.Scene(), cam=new T.PerspectiveCamera(24,1,.1,30);
  /* światło: cztery miękkie lampy jako otoczenie, główna dodatkowo rzuca cień; obraca się razem z kamerą */
  {const st=new T.Scene(), lam=(x,y,z,moc,roz,c)=>{const m=new T.Mesh(new T.PlaneGeometry(roz,roz),new T.MeshBasicMaterial({color:new T.Color(...c).multiplyScalar(moc/Math.PI/roz/roz),side:2}));m.position.set(x,z,-y);m.lookAt(0,1,0);st.add(m)};
 st.background=new T.Color(.24,.256,.28); lam(1.8,-2.6,3.0,110*.25,1.6,[1,.98,.95]); lam(-2.8,-1.8,1.6,35,2.2,[.93,.96,1]); lam(-2,1.4,2.4,70,1,[.88,.93,1]); lam(2.2,1.4,2.2,55,1,[.92,.95,1]);
 const pd=new T.Mesh(new T.CircleGeometry(6,40),new T.MeshBasicMaterial({color:new T.Color(.17,.18,.20)}));pd.rotation.x=-Math.PI/2;pd.position.y=-.02;st.add(pd);
 const pm=new T.PMREMGenerator(r); s.environment=pm.fromScene(st,.02,.05,50,{size:256,position:new T.Vector3(0,1.1,0)}).texture; s.environmentIntensity=1}
  const sw=new T.Group(), key=new T.DirectionalLight(new T.Color(1,.98,.95),2.52*.75); key.position.set(1.8,3.0,2.6); key.target.position.set(0,1,0); sw.add(key,key.target); s.add(sw);
key.castShadow=true; key.shadow.mapSize.set(1024,1024); Object.assign(key.shadow.camera,{left:-1.3,right:1.3,top:1.4,bottom:-1.4,near:.5,far:7}); key.shadow.bias=-.0003; key.shadow.normalBias=.012; key.shadow.radius=6;key.shadow.blurSamples=14;
  const g=(await new T.GLTFLoader().parseAsync(glb,'')).scene, K={}, cialo=[]; g.traverse(o=>{if(o.isSkinnedMesh)cialo.push(o); if(o.isBone)K[o.name]=o}); s.add(g);
  const geo=cialo[0].geometry, nv=geo.attributes.position.count, SX=(m=>-m[12]/m[0])(cialo[0].skeleton.boneInverses[0].elements);
  const MB=new Uint8Array(mb), aM=new T.BufferAttribute(new Uint8Array(nv*4),4,true); geo.setAttribute('aM',aM); const aS=new T.BufferAttribute(new Uint8Array(nv*4),4,true); geo.setAttribute('aS',aS); /* pośladki: jedyne mięśnie, które świecą przez spodenki */
  const uP={value:0}, uOn={value:1}, uSl={value:.82}, uT={value:0}, uK={value:0}, uKq={value:new T.Vector2(LK.kx,LK.kn)}, uR={value:new T.Vector2()}, uNg={value:0};
  const T_AO=`vec2 aoT=texture2D(aoMap,vAoMapUv).rg; float ao=mix(aoT.r,aoT.g,vR); ao=mix(ao,max(ao,.85),uNg*(1.-smoothstep(.88,1.02,vP.y))); /* cień w kroczu policzony dla stania: przy rozstawionych nogach znika */ reflectedLight.indirectDiffuse*=ao; reflectedLight.indirectSpecular*=ao;`;
  /* 8 kości na punkt i poprawka zginania: shader miesza dwie sąsiednie fazy ruchu */
  const vs=sh=>{sh.uniforms.uK=uK;sh.uniforms.uKq=uKq;sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 joints_1,weights_1,kA,kB,nA,nB;uniform float uK;uniform vec2 uKq;')
  .replace('#include <skinnormal_vertex>',`mat4 m8=getBoneMatrix(joints_1.x)*weights_1.x+getBoneMatrix(joints_1.y)*weights_1.y+getBoneMatrix(joints_1.z)*weights_1.z+getBoneMatrix(joints_1.w)*weights_1.w; vec4 w4=skinWeight*(1.-dot(weights_1,vec4(1.))); mat4 mS=w4.x*boneMatX+w4.y*boneMatY+w4.z*boneMatZ+w4.w*boneMatW+m8; objectNormal=normalize((bindMatrixInverse*mS*bindMatrix*vec4(objectNormal,0.)).xyz);objectNormal=normalize(objectNormal+mix(nA,nB,uK).xyz*uKq.y);`)
  .replace('#include <skinning_vertex>',`mat4 n8=getBoneMatrix(joints_1.x)*weights_1.x+getBoneMatrix(joints_1.y)*weights_1.y+getBoneMatrix(joints_1.z)*weights_1.z+getBoneMatrix(joints_1.w)*weights_1.w; vec4 v4=skinWeight*(1.-dot(weights_1,vec4(1.))); transformed=(bindMatrixInverse*((v4.x*boneMatX+v4.y*boneMatY+v4.z*boneMatZ+v4.w*boneMatW+n8)*(bindMatrix*vec4(transformed,1.)))).xyz;transformed+=mix(kA,kB,uK).xyz*uKq.x;`)};
  /* Świecenie nakładane po filtrze AgX, żeby go nie odbarwiał. gM = główny (żar: brzeg czerwonawy, środek bursztynowy), gH = pomocniczy (matowy). */
  const mat=new T.MeshStandardMaterial({map:tk,normalMap:tn,aoMap:ta,roughness:.9,metalness:0});
  mat.onBeforeCompile=sh=>{vs(sh);sh.uniforms.uR=uR;Object.assign(sh.uniforms,{uOn,uP,uSl,uT,uNg});sh.uniforms.uSx={value:SX};sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform vec2 uR;uniform float uSx;varying float vR;attribute vec4 aM,aS;varying vec4 vM;varying vec2 vS;varying vec3 vP;').replace('#include <begin_vertex>','#include <begin_vertex>\nvM=aM;vS=aS.xy;vP=position;vR=mix(uR.y,uR.x,smoothstep(.0,.04,position.x-uSx));');
 sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying float vR;varying vec4 vM;varying vec2 vS;uniform float uOn,uP,uSl,uNg;uniform float uT;varying vec3 vP;const vec3 e0=vec3(.95,.16,.0),e1=vec3(1.,.27,.0),e2=vec3(1.,.45,.04),e3=vec3(1.,.79,.24);').replace('#include <map_fragment>',`#include <map_fragment>
diffuseColor.rgb=mix(diffuseColor.rgb*(1.+4.*vM.w),mix(mix(vec3(.39,.39,.38),vec3(.43,.43,.42),smoothstep(.8,1.,vP.y)),vec3(.06),step(.5,vM.z)),smoothstep(.25,.75,vM.w)*.9); /* cień namalowany na postaci (cien.py): rozjaśniony, a w najciemniejszych miejscach zastąpiony równym kolorem skóry */
float sp=step(.5,vM.z), sk=1., gM=clamp(mix(vM.x,vS.x,sp),0.,1.), gH=clamp(mix(vM.y,vS.y,sp),0.,1.), jas=clamp(diffuseColor.g/.50,.35,1.15), aG=smoothstep(.0,.66,gM)*uOn*sk, aH=smoothstep(.0,.80,gH)*uOn*sk, sw=max(aG,aH*uSl);
 `).replace('#include <colorspace_fragment>',`#include <colorspace_fragment>
{float L=dot(gl_FragColor.rgb,vec3(.3,.6,.1))*mix(1.,1.9,step(.5,vM.z)) /* ciemne spodenki: ten sam żar co na skórze */, rz=smoothstep(.16,.80,L), przod=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
 vec3 dn=normal-nonPerturbedNormal; float wl=clamp(dot(dn,vec3(.35,.75,.55))*2.6-length(dn)*.7,-.6,.4), rel=clamp(mix(.25,1.,rz)*mix(.38,1.,smoothstep(.15,.92,przod))*mix(.8,1.,ao)+wl,0.,1.15);
 float fala=.5+.5*sin(vP.y*46.+sin(vP.x*31.)*1.6+sin(vP.z*27.)*1.4-uT*3.2), moc=mix(.80,1.06,uP);
 float h=(gM*1.10+.10*fala*aG)*moc;
 vec3 e=mix(e0,e1,smoothstep(.0,.42,h)); e=mix(e,e2,smoothstep(.18,.72,h)); e=mix(e,e3,smoothstep(.34,1.02,h));
 e*=mix(vec3(.84,.38,.14),vec3(1.),min(rel,1.)); e+=vec3(.0,.20,.17)*smoothstep(.62,1.05,rel)*smoothstep(.30,1.,h);
 float brz=smoothstep(.0,.75,gM)*uOn*sk; gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(1.,.43,.17)*(.20+.88*L)*mix(.92,1.06,uP),aH*.58); gl_FragColor.rgb*=mix(vec3(1.),vec3(1.10,.62,.36),brz); gl_FragColor.rgb=mix(gl_FragColor.rgb,e,aG);}`).replace('#include <aomap_fragment>',T_AO)};
  const at={}; for(const k of ['kA','kB','nA','nB']){at[k]=new T.BufferAttribute(new Int16Array(nv*4),4,false);geo.setAttribute(k,at[k])}
  const dm=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}); dm.onBeforeCompile=vs;
  cialo.forEach(o=>{o.frustumCulled=false;o.material=mat;o.customDepthMaterial=dm;o.castShadow=o.receiveShadow=true});
  const pod=new T.Mesh(new T.CircleGeometry(3,64),new T.ShadowMaterial({opacity:.05})); pod.rotation.x=-Math.PI/2; pod.receiveShadow=true; s.add(pod);
  /* miękki cień przy stopach, a w pompkach też przy dłoniach (y = siła: znika, gdy są wysoko nad podłogą) */
  const uF={value:[0,1,2,3].map(()=>new T.Vector3())}, sm=new T.MeshBasicMaterial({color:0x0b0d10,transparent:true,depthWrite:false}); sm.onBeforeCompile=sh=>{sh.uniforms.uF=uF;sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vW;uniform vec3 uF[4];').replace('#include <map_fragment>','float cs=0.;for(int i=0;i<4;i++){vec2 d=(vW.xz-uF[i].xz)/vec2(.075,.15);cs+=exp(-dot(d,d))*.55*uF[i].y;d=(vW.xz-uF[i].xz)/vec2(.24,.30);cs+=exp(-dot(d,d))*.20*uF[i].y;} diffuseColor.a=min(cs,.8);')};
const st_=new T.Mesh(new T.CircleGeometry(1.5,48),sm); st_.rotation.x=-Math.PI/2; st_.position.y=.001; s.add(st_);
  /* tło w obrazie i blask: scena jest szara, więc rozmywa się tylko to, co pomarańczowe */
  const QG=new T.PlaneGeometry(2,2), oc=new T.OrthographicCamera(-1,1,1,-1,0,1), qs=new T.Scene(), qm=new T.Mesh(QG); qm.frustumCulled=false; qs.add(qm);
const VQ='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', pas=(f,u,o)=>new T.ShaderMaterial({vertexShader:VQ,fragmentShader:'varying vec2 v;'+f,uniforms:u,depthTest:false,depthWrite:false,toneMapped:false,...o});
const mT=pas('uniform float as;void main(){vec2 d=(v-vec2(.5,.56))*vec2(as,1.);float k=exp(-dot(d,d)*3.4);vec3 c=mix(vec3(.030,.032,.040),vec3(.150,.160,.185),k);c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)-.5)/255.;gl_FragColor=vec4(c,1.);}',{as:{value:1}});
const mJ=pas('uniform sampler2D t;uniform vec2 p;vec3 s(vec2 o){vec3 c=texture2D(t,v+o*p).rgb;return c*smoothstep(.22,.75,c.r-c.b);}void main(){gl_FragColor=vec4((s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*.25,1.);}',{t:{value:null},p:{value:new T.Vector2()}});
const mR=pas('uniform sampler2D t;uniform vec2 p;void main(){vec3 c=texture2D(t,v).rgb*.227;c+=(texture2D(t,v+p*1.385).rgb+texture2D(t,v-p*1.385).rgb)*.316;c+=(texture2D(t,v+p*3.231).rgb+texture2D(t,v-p*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}',{t:{value:null},p:{value:new T.Vector2()}});
const uB={value:1}, mZ=pas('uniform sampler2D a,b,c,o;uniform float m;void main(){vec3 w=texture2D(o,v).rgb;vec3 g=texture2D(a,v).rgb*.20+texture2D(b,v).rgb*.34+texture2D(c,v).rgb*.55;gl_FragColor=vec4(g*vec3(1.,.64,.34)*m*(1.-.72*smoothstep(.25,.85,w.r-w.b)),0.);}',{o:{value:null},a:{value:null},b:{value:null},c:{value:null},m:uB},{transparent:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor});
  let fb,RT=[]; const WR=new T.Vector2();
  const kopia=()=>{r.getDrawingBufferSize(WR);if(fb&&fb.image.width===WR.x&&fb.image.height===WR.y)return;fb?.dispose();RT.flat().forEach(x=>x.dispose());fb=new T.FramebufferTexture(WR.x,WR.y);fb.minFilter=fb.magFilter=T.LinearFilter;RT=[4,8,20].map(k=>[0,1].map(()=>new T.WebGLRenderTarget(Math.max(4,WR.x/k|0),Math.max(4,WR.y/k|0),{depthBuffer:false})))};
const q2=(m,c)=>{qm.material=m;r.setRenderTarget(c||null);r.render(qs,oc)};
function obraz(){kopia();mT.uniforms.as.value=cam.aspect;r.setRenderTarget(null);r.clear();q2(mT);r.render(s,cam);if(!uB.value||!uOn.value)return;r.copyFramebufferToTexture(fb);
  let z=fb;RT.forEach(([a,b],i)=>{const w=a.width,h=a.height;mJ.uniforms.t.value=z;if(i===0){mJ.uniforms.p.value.set(1/WR.x,1/WR.y);q2(mJ,a)}else{mR.uniforms.t.value=z;mR.uniforms.p.value.set(.6/w,0);q2(mR,a)}
    for(let n=0;n<2;n++){mR.uniforms.t.value=a.texture;mR.uniforms.p.value.set(1/w,0);q2(mR,b);mR.uniforms.t.value=b.texture;mR.uniforms.p.value.set(0,1/h);q2(mR,a)} z=a.texture});
  mZ.uniforms.o.value=fb;mZ.uniforms.a.value=RT[0][0].texture;mZ.uniforms.b.value=RT[1][0].texture;mZ.uniforms.c.value=RT[2][0].texture;q2(mZ)}
  const sprzet=new T.Group(); s.add(sprzet);
  return {geo,r,s,cam,sw,K,ruchy,MN,MB,nv,aM,LK,KB:{},at,uP,uT,uK,uR,uNg,uB,uF,aS,pod,st_,obraz,sprzet,wRece:[],kNr:'',
    spocz:Object.fromEntries(Object.entries(K).map(([n,b])=>[n,b.position.clone()])),mats:Object.fromEntries(Object.entries(MAT).map(([k,m])=>[k,new T.MeshStandardMaterial(m)]))};
}

function maluj(z,main,help){
  const {MN,MB,nv,aM,aS}=z, a=aM.array, b=aS.array, dodaj=(k,c)=>{const q=MN.indexOf(k)*nv; if(q<0)return; /* mięsień głęboki, z wierzchu go nie widać */ for(let i=0;i<nv;i++)a[i*4+c]=Math.max(a[i*4+c],MB[q+i]); if(k==='posl'||k==='odw'){const X=z.geo.attributes.position; for(let i=0;i<nv;i++){const x=Math.min(1,Math.abs(X.getX(i))/.055); b[i*4+c]=Math.max(b[i*4+c],MB[q+i]*(k==="posl"?.2+.8*x*x*(3-2*x):1))}}}; /* dwa pośladki, nie jedna plama */
  a.fill(0); b.fill(0); const [m,h]=pola(main,help); m.forEach(k=>dodaj(k,0)); h.forEach(k=>dodaj(k,1)); dodaj('spodenki',2); dodaj('cien',3); aM.needsUpdate=aS.needsUpdate=true;
}

/* Poprawki zginania: kroki całkowite, zapisane jako różnica od średniej sąsiadów na siatce i od poprzedniej fazy (pakuj.py). */
function sasiedzi(z){
  if(z.sas)return z.sas; const n=z.nv, p=z.geo.attributes.position, I=z.geo.index.array, wz=new Int32Array(n).fill(-1), M=new Map();
  for(let i=0;i<n;i++){const k=p.getX(i)+','+p.getY(i)+','+p.getZ(i), j=M.get(k); if(j===undefined)M.set(k,i); else wz[i]=j}
  const L=Array.from({length:n},()=>[]), e=(a,b)=>{if(a<b)[a,b]=[b,a]; if(a!==b&&!L[a].includes(b))L[a].push(b)}; for(let i=0;i<I.length;i+=3){e(I[i],I[i+1]);e(I[i+1],I[i+2]);e(I[i+2],I[i])}
  const od=new Int32Array(n+1), nb=[]; for(let i=0;i<n;i++){if(wz[i]>=0)nb.push(wz[i]); else if(L[i].length)nb.push(...L[i]); else if(i)nb.push(i-1); od[i+1]=nb.length}
  return z.sas={od,nb:Int32Array.from(nb)};
}
async function korekty(z,id){
  if(z.KB[id]||!z.LK[id])return; const b=new Uint8Array(await gz('zg_'+id+'.bin')), n=z.nv, F=z.LK[id].u.length*2, h=b.length/2, o=Array.from({length:F},()=>new Int16Array(n*4));
  const {od,nb}=sasiedzi(z), v=new Int32Array(n);
  let i=0; for(let j=0;j<F;j++)for(let c=0;c<3;c++){const a=o[j], p=j%(F/2)?o[j-1]:null;
    for(let k=0;k<n;k++,i++){let s=0; const x=od[k], y=od[k+1], m=y-x; for(let q=x;q<y;q++)s+=v[nb[q]]; v[k]=(m?Math.floor((2*s+m)/(2*m)):0)+((b[i]|b[i+h]<<8)<<16>>16); a[k*4+c]=v[k]+(p?p[k*4+c]:0)}}
  z.KB[id]=o;
}
function korekta(z,id,u){
  const o=z.KB[id]; if(!o)return; const k=z.LK[id].u, m=k.length; let i=0; while(i<m-2&&u>k[i+1])i++;
  if(z.kNr!==id+i){z.kNr=id+i; [['kA',i],['kB',i+1],['nA',m+i],['nB',m+i+1]].forEach(([n,j])=>{z.at[n].array.set(o[j]);z.at[n].needsUpdate=true})}
  z.uK.value=Math.min(1,Math.max(0,(u-k[i])/(k[i+1]-k[i])));
}

function ustawSprzet(z,cw){
  z.wRece.forEach(m=>{m.removeFromParent();m.geometry.dispose()}); z.wRece=[];
  z.sprzet.traverse(o=>{if(o.geometry)o.geometry.dispose()}); z.sprzet.clear();
  const jazda={drazek:new T.Group(),stos:new T.Group(),ram_r:new T.Group(),ram_l:new T.Group()}; z.sprzet.add(...Object.values(jazda)); z.linki=[]; z.liny=[]; z.bramy=[]; z.przod=[]; z.tyl=[]; z.jazda=jazda;
  for(const p of cw.sprzet){
    const m=new T.Mesh(p.size?new T.RoundedBoxGeometry(...p.size,3,p.zaokr||Math.min(.012,Math.min(...p.size)*.25)):walec(p.r,p.f),z.mats[p.m]); m.castShadow=m.receiveShadow=true;
    if(p.z==='rece'){for(const s of ['r','l']){if(p.strona&&p.strona!==s)continue; const k=m.clone(), f=s==='r'?1:-1, o=z.ruchy.dlon.offset, w=z.ruchy.dlon.os, at=(v,t)=>v.set((o[0]+w[0]*t)*f,o[1]+w[1]*t,o[2]+w[2]*t); roz(k,at(_a,p.a),at(_b,p.b)); z.K['hand_'+s].add(k); z.wRece.push(k)} continue}
    if(p.z==='ram'){for(const f of p.strona?[1]:[1,-1]){const k=m.clone(); if(p.size){k.position.set(p.at[0]*f,p.at[1],p.at[2]); if(p.obrot)k.rotation.set(p.obrot[0]*RAD,p.obrot[1]*RAD*f,p.obrot[2]*RAD*f)} else roz(k,_a.set(p.a[0]*f,p.a[1],p.a[2]),_b.set(p.b[0]*f,p.b[1],p.b[2])); if(p.przod)z.przod.push(k); jazda[f>0?'ram_r':'ram_l'].add(k)} continue}
    if(p.z==='brama'){for(const s of ['r','l']){if(p.strona&&p.strona!==s)continue; const k=[m.clone(),m.clone(),m.clone()]; z.sprzet.add(...k); z.bramy.push({k,s,a:new T.Vector3(p.a[0]*(s==='r'?1:-1),p.a[1],p.a[2])})} continue}
    if(p.z==='lina'){for(const s of ['r','l']){const k=m.clone(); z.sprzet.add(k); z.liny.push({m:k,s,t:p.t})} continue}
    if(p.size){m.position.set(...p.at); if(p.obrot)m.rotation.set(...p.obrot.map(x=>x*RAD))} else roz(m,_a.set(...p.a),_b.set(...p.b));
    if(p.z==='linka'||p.z==='linkaStosu')z.linki.push({m,a:new T.Vector3(...p.a),b:p.z==='linka'?null:new T.Vector3(...p.b),z:new T.Vector3(...p.b)}); /* z: zaczep linki względem drążka */
    if(p.przod)z.przod.push(m); if(p.tyl)z.tyl.push(m); (jazda[p.z]||z.sprzet).add(m);
  }
}
function przygotuj(z,id){
  const cw=z.ruchy.cwiczenia[id];
  if(!cw.q){cw.q={}; for(const [k,a] of Object.entries(cw.ruch)){cw.q[k]=[]; for(let i=0;i<a.length;i+=4)cw.q[k].push(new T.Quaternion(a[i],a[i+1],a[i+2],a[i+3]).normalize())}}
  for(const [n,b] of Object.entries(z.K)){b.position.copy(z.spocz[n]);b.quaternion.identity()}
  for(const [n,q] of Object.entries(cw.stale))z.K[n].quaternion.set(...q).normalize();
  z.pod.position.y=cw.podloga||0; z.st_.position.y=z.pod.position.y+.002; ustawSprzet(z,cw); return cw;
}
function poza(z,cw,id,u){
  const f=Math.min(.9999,Math.max(0,u))*(cw.klatki-1), i=Math.floor(f), e=f-i, n=cw.klatki, v=(a,o)=>o.set(...[0,1,2].map(k=>mix(a[i*3+k],a[Math.min(n-1,i+1)*3+k],e)));
  for(const [k,q] of Object.entries(cw.q))z.K[k].quaternion.slerpQuaternions(q[i],q[Math.min(n-1,i+1)],e);
  z.K.root.position.copy(z.spocz.root).add(v(cw.root,_a)); const nap=cw.petla?.6:u; z.uP.value=nap; z.uB.value=.70+.55*nap; korekta(z,id,u);
  ['foot_l','foot_r','hand_l','hand_r'].forEach((k,j)=>{const p=z.uF.value[j]; z.K[k].getWorldPosition(p); p.z+=.05; p.y=Math.min(1,Math.max(0,1-(p.y-z.pod.position.y-.12)/.3))});
  for(const [k,s] of [['x','l'],['y','r']]){const b=z.K['upper_arm_'+s]; b.updateWorldMatrix(true,false); _d.set(s==='l'?.45:-.45,-.89,0).transformDirection(b.matrixWorld); z.uR.value[k]=Math.min(1,Math.max(0,(_d.y+.8)/.75))}
  z.uNg.value=Math.min(1,Math.max(0,(2*Math.acos(Math.min(1,Math.abs(z.K.thigh_l.quaternion.w)))/RAD-15)/30));
  if(cw.drazek){v(cw.drazek,_b); z.jazda.drazek.position.copy(_b); z.jazda.stos.position.y=cw.stos?mix(cw.stos[i],cw.stos[Math.min(n-1,i+1)],e):cw.drazek[1]-_b.y; z.linki.forEach(l=>roz(l.m,l.a,l.b?_a.copy(l.b).setY(l.b.y+z.jazda.stos.position.y):_a.copy(l.z).add(_b)));
    for(const l of z.liny){const h=z.K['hand_'+l.s], g=l.s==='r'?1:-1, o=z.ruchy.dlon.offset, w=z.ruchy.dlon.os; h.updateWorldMatrix(true,false); roz(l.m,_b,_a.set((o[0]+w[0]*l.t)*g,o[1]+w[1]*l.t,o[2]+w[2]*l.t).applyMatrix4(h.matrixWorld))}}
  for(const l of z.bramy){ /* linka z bramy: kółko -> zaczep przed dłonią -> oba końce uchwytu */
    const h=z.K['hand_'+l.s], g=l.s==='r'?1:-1, o=z.ruchy.dlon.offset, w=z.ruchy.dlon.os, k=t=>new T.Vector3((o[0]+w[0]*t)*g,o[1]+w[1]*t,o[2]+w[2]*t).applyMatrix4(h.matrixWorld); h.updateWorldMatrix(true,false);
    const d=k(0), c=l.a.clone().sub(d).normalize().multiplyScalar(.16).add(d); roz(l.k[0],l.a,c); roz(l.k[1],c,k(-.072)); roz(l.k[2],c,k(.072))}
  if(cw.ram){const j=Math.min(n-1,i+1), qa=new T.Quaternion(...cw.ram.slice(i*7+3,i*7+7)), qb=new T.Quaternion(...cw.ram.slice(j*7+3,j*7+7)), p=[0,1,2].map(k=>mix(cw.ram[i*7+k],cw.ram[j*7+k],e)); qa.slerp(qb,e);
    z.jazda.ram_r.position.set(...p); z.jazda.ram_r.quaternion.copy(qa); z.jazda.ram_l.position.set(-p[0],p[1],p[2]); z.jazda.ram_l.quaternion.set(qa.x,-qa.y,-qa.z,qa.w)}
}

/* ruch, zatrzymanie, powrót, przerwa → faza 0–1 z łagodnym startem i końcem; pętla (chodzenie): cały cykl równym tempem w kółko */
const lagodnie=x=>x*x*(3-2*x);
function faza(cw,t){const [a,b,c,d]=cw.czas; t%=a+b+c+d; if(cw.petla)return t/a; return t<a?lagodnie(t/a):t<a+b?1:t<a+b+c?1-lagodnie((t-a-b)/c):0}

/* ================= to, co widzi index.html ================= */
/* az/el: obrót w bok i góra–dół (°), v/ve: rozpęd po puszczeniu, zoom: powiększenie, cel: punkt, na który patrzy kamera, do: dokąd ma dopłynąć powiększenie po puszczeniu palców */
const st={id:null,box:null,cw:null,t:0,gra:true,az:0,el:0,v:0,ve:0,zoom:1,cel:new T.Vector3(),do:null,raf:0,ost:0,nr:0,wolne:0,ile:0};
const ELMIN=-4, ELMAX=86, ZMAX=5, POL=Math.tan(12*RAD), ogr=(x,a,b)=>Math.min(b,Math.max(a,x));
const dal=()=>st.cw.kamera[2]*1.16*Math.max(1,1/sc.cam.aspect); /* węższe okienko: dalej, żeby ręce się mieściły */
const srodek=()=>_d.set(0,st.cw.kamera[3],st.cw.kamera[4]);
/* wektor w płaszczyźnie ekranu: x w prawo, y w górę */
const ekran=(x,y)=>{const a=st.az*RAD, e=st.el*RAD; return new T.Vector3(x*Math.cos(a)-y*Math.sin(a)*Math.sin(e),y*Math.cos(e),-x*Math.sin(a)-y*Math.cos(a)*Math.sin(e))};
const skala=()=>2*dal()*POL/st.zoom/sc.h; /* ile metrów ma jeden piksel */
/* powiększony obraz daje się przesunąć tylko do brzegu kadru; bez powiększenia wraca na środek */
function wKadrze(cel,zoom){const c=srodek(), o=cel.clone().sub(c), m=Math.max(0,dal()*POL*1.15*(1-1/zoom)), l=o.length(); return l>m?c.clone().addScaledVector(o,l?m/l:0):cel}
/* zmiana powiększenia tak, żeby punkt pod palcami (piksele od środka, y w górę) został na miejscu */
const przybliz=(zoom,x,y)=>{const k=skala(), n=k*st.zoom/zoom; return st.cel.clone().add(ekran(x*(k-n),y*(k-n)))};
function rysuj(){
  const z=sc; if(!z||!st.cw)return; const d=dal(), a=st.az*RAD, e=st.el*RAD, c=st.cel;
  poza(z,st.cw,st.id,faza(st.cw,st.t));
  z.cam.position.set(c.x+Math.sin(a)*Math.cos(e)*d,c.y+Math.sin(e)*d,c.z+Math.cos(a)*Math.cos(e)*d); z.cam.lookAt(c); if(z.cam.zoom!==st.zoom){z.cam.zoom=st.zoom;z.cam.updateProjectionMatrix()}
  const zPrzodu=Math.cos(a)*Math.cos(e); z.przod.forEach(m=>{m.visible=zPrzodu<=.74}); z.tyl.forEach(m=>{m.visible=zPrzodu>=-.2}); /* części zasłaniające postać znikają, gdy patrzy się przez nie */
  z.sw.rotation.y=a; z.s.environmentRotation.y=a; z.obraz();
}
/* Słabszy telefon: gdy przez ok. 1,5 s ruch idzie wolniej niż 40 klatek/s, obraz schodzi o stopień ostrości (2 → 1,5 → 1). */
function tempo(dt){
  if(!st.gra||dt<=0)return; st.ile++; if(dt>.025)st.wolne++; if(st.ile<60)return;
  const p=sc.r.getPixelRatio(); if(st.wolne>36&&p>1){sc.r.setPixelRatio(p>1.5?1.5:1);sc.w=0;rozmiar()} st.ile=st.wolne=0;
}
function klatka(teraz){
  st.raf=0; if(!sc||!st.box||!st.box.isConnected||document.hidden)return;
  const dt=Math.min(.05,(teraz-st.ost)/1000||0); st.ost=teraz; tempo(dt);
  if(st.gra){st.t+=dt;sc.uT.value+=dt}
  if(!st.trzyma){const h=Math.pow(.92,dt*60); st.az+=st.v*dt*60; st.el=ogr(st.el+st.ve*dt*60,ELMIN,ELMAX); st.v=Math.abs(st.v)>.02?st.v*h:0; st.ve=Math.abs(st.ve)>.02?st.ve*h:0}
  if(st.do&&st.cw){const k=RUCH_MNIEJ.matches?1:1-Math.exp(-dt*13); st.zoom*=Math.pow(st.do.zoom/st.zoom,k); st.cel.lerp(st.do.cel,k); if(Math.abs(st.zoom/st.do.zoom-1)<.002&&st.cel.distanceTo(st.do.cel)<.001){st.zoom=st.do.zoom;st.cel.copy(st.do.cel);st.do=null}}
  rysuj(); if(st.gra||st.trzyma||st.v||st.ve||st.do)puls(1);
}
function puls(dalej){if(!st.raf){if(!dalej)st.ost=performance.now();st.raf=requestAnimationFrame(klatka)}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&st.box)puls()});

function rozmiar(){const z=sc, w=st.box.clientWidth, h=st.box.clientHeight; if(!w||!h)return; if(z.w!==w||z.h!==h){z.w=w;z.h=h;z.r.setSize(w,h,false);z.cam.aspect=w/h;z.cam.updateProjectionMatrix()}}
const RUCH_MNIEJ=matchMedia('(prefers-reduced-motion: reduce)');
/* Jeden palec obraca (w bok i góra–dół), dwa przybliżają i przesuwają, podwójne dotknięcie przybliża albo wraca do całości. */
function palec(el){
  if(el._palec)return; el._palec=true; const P=new Map(); let m=null, droga=0, dwa=false, tap=null, kiedy=0;
  const srod=()=>{const a=[...P.values()], b=el.getBoundingClientRect(); return {x:a.reduce((s,q)=>s+q.x,0)/a.length-b.left-b.width/2,y:b.top+b.height/2-a.reduce((s,q)=>s+q.y,0)/a.length,d:a.length>1?Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y):0}};
  const wroc=(zoom,cel)=>{zoom=ogr(zoom,1,ZMAX); if(zoom<1.04)zoom=1; st.do={zoom,cel:wKadrze(cel,zoom).clone()}};
  el.addEventListener('pointerdown',e=>{if(P.size>1||!st.cw)return; try{el.setPointerCapture(e.pointerId)}catch(_){} if(P.size)dwa=true;else{droga=0;dwa=false} P.set(e.pointerId,{x:e.clientX,y:e.clientY}); m=srod(); st.trzyma=true; st.v=st.ve=0; st.do=null; puls()});
  el.addEventListener('pointermove',e=>{if(!P.has(e.pointerId)||!st.cw)return; P.set(e.pointerId,{x:e.clientX,y:e.clientY}); const n=srod(), dx=n.x-m.x, dy=n.y-m.y; kiedy=performance.now(); droga+=Math.hypot(dx,dy);
    if(n.d&&m.d){const zoom=ogr(st.zoom*n.d/m.d,.8,ZMAX*1.15); st.cel.copy(przybliz(zoom,m.x,m.y)); st.zoom=zoom; const k=skala(); st.cel.sub(ekran(dx*k,dy*k)); st.cel.copy(wKadrze(st.cel,Math.max(1,zoom)))}
    else{const w=1/Math.sqrt(st.zoom); st.v=-dx*.55*w; st.ve=-dy*.45*w; st.az+=st.v; st.el=ogr(st.el+st.ve,ELMIN,ELMAX)} m=n});
  const koniec=e=>{if(!P.delete(e.pointerId))return; if(P.size){m=srod();st.v=st.ve=0;return} st.trzyma=false; if(!st.cw)return; if(performance.now()-kiedy>60)st.v=st.ve=0;else st.ve*=.5; /* palec zatrzymany przed puszczeniem: bez rozpędu */
    if(dwa){st.v=st.ve=0;wroc(st.zoom,st.cel);tap=null}
    else if(droga<8&&e.type==='pointerup'){const q=tap, t=performance.now(); st.v=st.ve=0; if(q&&t-q.t<320&&Math.hypot(q.x-e.clientX,q.y-e.clientY)<40){tap=null; if(st.zoom>1)wroc(1,st.cel);else wroc(2.4,przybliz(2.4,m.x,m.y))}else tap={t,x:e.clientX,y:e.clientY}}
    puls()};
  ['pointerup','pointercancel','lostpointercapture'].forEach(n=>el.addEventListener(n,koniec));
  el.addEventListener('wheel',e=>{if(!e.ctrlKey||!st.cw)return; e.preventDefault(); const b=el.getBoundingClientRect(), zoom=ogr(st.zoom*Math.exp(-e.deltaY*.01),1,ZMAX), c=przybliz(zoom,e.clientX-b.left-b.width/2,b.top+b.height/2-e.clientY); st.do=null; st.zoom=zoom; st.cel.copy(wKadrze(c,zoom)); puls()},{passive:false}); /* rozsuwanie palców na gładziku */
}
export function stop(){cancelAnimationFrame(st.raf);st.raf=0;st.box=null;st.id=null;st.cw=null;st.trzyma=false;st.v=st.ve=0;st.do=null;st.nr++}
/* Wkłada model do pudełka. To samo ćwiczenie po przerysowaniu okienka: ruch i obrót zostają. */
export async function mount(box,id,main,help,gra){
  const nowe=st.id!==id, nr=nowe?++st.nr:st.nr; st.box=box; st.id=id;
  if(nowe){st.cw=null;st.gra=gra}
  const z=await scena(); await korekty(z,id); if(nr!==st.nr||st.box!==box)return false;
  if(nowe||!st.cw){maluj(z,main,help); st.cw=przygotuj(z,id); st.az=st.cw.kamera[0]; st.el=st.cw.kamera[1]; st.zoom=1; st.cel.copy(srodek()); st.do=null; st.t=st.gra?0:st.cw.czas[0]*(st.cw.petla?(st.cw.obrazy||[0,1])[1]:1); st.v=st.ve=0}
  box.prepend(z.r.domElement); palec(z.r.domElement); rozmiar(); rysuj(); puls(); return true;
}
export const graj=on=>{st.gra=on;puls()};
export const rozmiarZmieniony=()=>{if(st.box&&sc){rozmiar();puls()}};
/* do podglądu przy ustawianiu ruchów: dowolna faza, kąt, wysokość i powiększenie */
export const podglad=(u,az,el,zoom=1)=>{st.gra=false;const c=st.cw.czas;let lo=0,hi=1;for(let i=0;i<30;i++){const m=(lo+hi)/2;(st.cw.petla?m:lagodnie(m))<u?lo=m:hi=m}st.t=Math.min(lo*c[0],c[0]-1e-4);st.az=az;st.el=el??st.cw.kamera[1];st.zoom=zoom;st.cel.copy(srodek());rysuj()};
/* do testów: skąd teraz patrzy kamera */
export const widok=()=>({az:st.az,el:st.el,zoom:st.zoom,cel:st.cel.toArray(),spokoj:!st.do&&!st.v&&!st.ve});
