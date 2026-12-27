/* Zwykłe obrazki zamiast modelu 3D (Ustawienia → Model 3D wyłączony): początek i koniec ruchu, wycięte z tej samej postaci.
   Robi model/obraz_<id>_start.webp i model/obraz_<id>_koniec.webp dla każdego ćwiczenia z ruchy.json.
   Potrzebny playwright-core, Chrome i działająca aplikacja: node obrazki.mjs [http://localhost:8765/] [id,id,…] (bez listy robi wszystkie). Po podmianie istniejących podbij MODEL w sw.js. */
import fs from 'node:fs';
import {createRequire} from 'node:module';
const {chromium}=createRequire(process.cwd()+'/')('playwright-core');
const adres=process.argv[2]||'http://localhost:8765/', M=new URL('../../',import.meta.url), W=1200, H=1600;
const cw=JSON.parse(fs.readFileSync(new URL('ruchy.json',M),'utf8')).cwiczenia;
const b=await chromium.launch({channel:'chrome',args:['--use-angle=metal']}), p=await (await b.newContext({viewport:{width:1300,height:1700},deviceScaleFactor:2,serviceWorkers:'block'})).newPage();
await p.goto(adres);
for(const id of process.argv[3]?process.argv[3].split(','):Object.keys(cw)){
  const o=await p.evaluate(async([id,az,W,H,fazy])=>{
    const m=await import('./model/model3d.js'), x=libEx(id), box=document.createElement('div'); box.style.cssText=`position:fixed;left:0;top:0;width:${W}px;height:${H}px;z-index:999`; document.body.append(box);
    await m.mount(box,id,x.main,x.help,false); const c=document.createElement('canvas'); c.width=W; c.height=H; const g=c.getContext('2d'); g.imageSmoothingQuality='high';
    const o=fazy.map(u=>{m.podglad(u,az); g.drawImage(box.querySelector('canvas'),0,0,W,H); return c.toDataURL('image/webp',.88).split(',')[1]}); m.stop(); box.remove(); return o;
  },[id,cw[id].kamera[0],W,H,cw[id].obrazy||[0,1]]);
  ['start','koniec'].forEach((n,i)=>{const f=`obraz_${id}_${n}.webp`, d=Buffer.from(o[i],'base64'); fs.writeFileSync(new URL(f,M),d); console.log(f,Math.round(d.length/1024)+' kB')});
}
await b.close();
