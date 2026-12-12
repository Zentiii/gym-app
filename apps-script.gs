// Synchronizacja aplikacji Siłka — wklej całość w Rozszerzenia → Apps Script.
// Ten sam kod pokazuje aplikacja w Ustawieniach (stała GAS w index.html) — trzymaj je identyczne.
var PLIK = 'silownia.json';

function doGet(e){
  var f = znajdz();
  if (!f) return out({ok:true, data:null});
  try { return out({ok:true, data: JSON.parse(f.getBlob().getDataAsString())}); }
  catch (err) { return out({ok:false, error:'Plik silownia.json jest uszkodzony'}); }
}

function doPost(e){
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var body = JSON.parse(e.postData.contents);
    if (body.action !== 'save' || !body.data || !Array.isArray(body.data.workouts) || !body.data.ex)
      return out({ok:false, error:'Nieprawidłowe dane'});
    var json = JSON.stringify(body.data);
    var f = znajdz();
    if (f) f.setContent(json);
    else DriveApp.createFile(PLIK, json, MimeType.PLAIN_TEXT);
    mirror(body.data);
    return out({ok:true});
  } catch (err) {
    return out({ok:false, error:String(err)});
  } finally {
    lock.releaseLock();
  }
}

function znajdz(){
  var it = DriveApp.getFilesByName(PLIK);
  while (it.hasNext()) { var f = it.next(); if (!f.isTrashed()) return f; }
  return null;
}

function mirror(d){
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) return;
  var byDate = function(a,b){ return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; };
  var ex = d.ex || {}, dni = {};
  (d.days || []).forEach(function(x){ dni[x.id] = x.name; });
  var serie = [['Data','Dzień','Ćwiczenie','Seria','Ciężar','Jednostka','Powtórzenia']];
  (d.workouts || []).slice().sort(byDate).forEach(function(w){
    (w.entries || []).forEach(function(en){
      var e = ex[en.ex] || {name: en.ex, unit: 'kg'};
      (en.sets || []).forEach(function(s, i){
        serie.push([w.date, dni[w.day] || w.day, e.name, i + 1, s.w,
          e.unit === 'kaf' ? 'kafelki' : 'kg', s.r == null ? '' : s.r]);
      });
    });
  });
  tabela(ss, 'Serie', serie);
  var pola = [['weight','Waga (kg)'],['waist','Pas (cm)'],['chest','Klatka (cm)'],['arm','Ramię (cm)'],
    ['hips','Biodra (cm)'],['thigh','Udo (cm)'],['calf','Łydka (cm)']];
  var cialo = [['Data'].concat(pola.map(function(p){ return p[1]; }))];
  (d.body || []).slice().sort(byDate).forEach(function(b){
    cialo.push([b.date].concat(pola.map(function(p){ return b[p[0]] == null ? '' : b[p[0]]; })));
  });
  tabela(ss, 'Ciało', cialo);
  var akt = [['Data','Aktywność']];
  (d.marks || []).slice().sort(byDate).forEach(function(m){ akt.push([m.date, m.type || ('Trening ' + (dni[m.day] || m.day))]); });
  tabela(ss, 'Aktywności', akt);
}

function tabela(ss, nazwa, rows){
  var sh = ss.getSheetByName(nazwa) || ss.insertSheet(nazwa);
  sh.clear();
  sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
  sh.getRange(1, 1, 1, rows[0].length).setFontWeight('bold');
  sh.setFrozenRows(1);
}

function out(o){
  return ContentService.createTextOutput(JSON.stringify(o))
    .setMimeType(ContentService.MimeType.JSON);
}
