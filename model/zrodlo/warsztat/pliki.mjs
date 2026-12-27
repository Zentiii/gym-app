/* Spis plików modelu dla aplikacji: model/pliki.js = {"nazwa":["skrót",rozmiar,rozmiar po spakowaniu przez serwer]}.
   Aplikacja dokleja skrót do adresu (?h=…), więc po aktualizacji telefon pobiera tylko pliki, które się zmieniły, a ekran ładowania zna ich rozmiar.
   Uruchom po każdej zmianie w model/ (robi to też podepnij.mjs):  node pliki.mjs        sprawdzenie bez zapisu:  node pliki.mjs --sprawdz */
import fs from 'node:fs'; import {createHash} from 'node:crypto'; import {gzipSync} from 'node:zlib';
const M=new URL('../../',import.meta.url), o={}, skrot=d=>createHash('sha256').update(d).digest('hex').slice(0,8);
for(const f of fs.readdirSync(M).filter(f=>/\.(bin|webp|json)$|^three\.min\.js$/.test(f)).sort()){const d=fs.readFileSync(new URL(f,M)); o[f]=[skrot(d),d.length]; if(/\.js(on)?$/.test(f))o[f].push(gzipSync(d).length)}
const js='/* Generowane przez zrodlo/warsztat/pliki.mjs, nie edytować ręcznie. */\nconst PLIKI={\n'+Object.entries(o).map(([f,v])=>JSON.stringify(f)+':'+JSON.stringify(v)).join(',\n')+'\n};\n';
const M3=new URL('model3d.js',M), stary=fs.readFileSync(M3,'utf8'), nowy=stary.replace(/\.\/three\.min\.js(\?h=\w+)?/,'./three.min.js?h='+o['three.min.js'][0]), P=new URL('pliki.js',M);
const zgodne=stary===nowy&&fs.existsSync(P)&&fs.readFileSync(P,'utf8')===js;
if(process.argv[2]==='--sprawdz'){console.log(zgodne?'OK   spis plików aktualny':'ZLE  model/pliki.js nieaktualny: uruchom node model/zrodlo/warsztat/pliki.mjs'); process.exit(zgodne?0:1)}
fs.writeFileSync(P,js); if(stary!==nowy)fs.writeFileSync(M3,nowy); console.log('pliki.js:',Object.keys(o).length,'plików',zgodne?'(bez zmian)':'(zapisany)');
