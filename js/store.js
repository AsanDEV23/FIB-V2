// Orga-Portal · lokaler Browser-Speicher + Google-Sheet-Sync
const STORE_KEYS = {
  kl:[null,null,[]], maOrder:[null,null,[]], extraTrainings:[null,'td',{}],
  tpls:['hr*','hr:tpl',{}], fc:['fibco','fibco',[]], cid:['cid','cid',[]],
  cirgEvents:['cirg','cirg',[]], cirgLogs:['cirg','cirg',[]], lawCases:['law','law',[]],
  reports:['rep','rep',[]], reminders:['hr*|rep','hr*|rep',[]],
  news:[null,'news',[]], duty:[null,null,{open:{},log:[]}], absences:[null,null,[]],
  apps:['hr*','hr:ein',[]], hrlog:['hr*','hr*',[]], hist:[null,null,[]],
  events:[null,null,[]], exams:[null,'exam|td',[]], examRes:[null,null,[]], votes:['hr*','hr*',[]], equip:[null,'equip',[]], notes:['hr*','hr*',[]]
};
const DB={}; const STORE_HOOKS={}; const _activity={};
const _LOCAL_DATA_KEY=`${ORG_PREFIX}_local_data_v1`;
Object.keys(STORE_KEYS).forEach(k=>{DB[k]=clone(STORE_KEYS[k][2]);});
function onStore(key,fn){(STORE_HOOKS[key]=STORE_HOOKS[key]||[]).push(fn);}
function canReadKey(k){const r=STORE_KEYS[k][0];return !r||hasRole(r);}
function canWriteKey(k){const r=STORE_KEYS[k][1];return !r||hasRole(r);}
function storeActivity(){return Object.values(_activity).sort((a,b)=>b.at-a.at);}
// Bereiche von Abteilungen, die es in dieser Orga nicht gibt, werden nicht gezeichnet
function _deptMissing(key){if(key==='reports'&&!ORG.reports)return true;const d=STORE_KEYS[key][1];return !!(d&&DEPT_MODULES[d]&&!DEPTS[d]);}
function _publish(key){if(typeof renderActivity==='function')renderActivity();if(_deptMissing(key))return;(STORE_HOOKS[key]||[]).forEach(fn=>{try{fn(DB[key]);}catch(e){console.error('Render-Fehler',key,e);}});}
function stopStore(){_fbUnsubs.forEach(f=>{try{f();}catch(e){}});_fbUnsubs=[];Object.keys(STORE_KEYS).forEach(k=>{DB[k]=clone(STORE_KEYS[k][2]);});}
// ---------- Online-Modus: jeder Bereich ist ein eigenes Dokument, live abonniert ----------
let _fbUnsubs=[],_fbRulesHint=false;
function _fbParse(k,d){try{return d&&typeof d.v==='string'?JSON.parse(d.v):clone(STORE_KEYS[k][2]);}catch(e){console.error('Daten beschädigt',k,e);return clone(STORE_KEYS[k][2]);}}
function _fbStartStore(){
  setLocalStatus('loading');
  stopStore();
  const keys=Object.keys(STORE_KEYS).filter(k=>canReadKey(k)&&!_deptMissing(k));
  Object.keys(STORE_KEYS).filter(k=>!keys.includes(k)).forEach(_publish);
  const first=new Set(keys);if(!first.size)setLocalStatus('ok');
  keys.forEach(k=>{
    _fbUnsubs.push(FBX.fs.onSnapshot(fbDoc(fbp.data(k)),snap=>{
      const d=snap.exists()?snap.data():null;
      const next=_fbParse(k,d);
      if(d&&d.at)_activity[k]={key:k,at:d.at,by:d.by||''};else delete _activity[k];
      const changed=first.has(k)||JSON.stringify(next)!==JSON.stringify(DB[k]);
      DB[k]=next;
      if(changed)_publish(k);
      if(first.delete(k)&&!first.size)setLocalStatus('ok');
    },err=>{console.error('Live-Daten',k,err);setLocalStatus('err');
      if(fbIsPermission(err)&&hasRole('admin')&&!_fbRulesHint){_fbRulesHint=true;showToast('Ein Bereich ist gesperrt – bitte die aktuellen Firestore-Regeln veröffentlichen (Startseite → Report-Bot → „Firestore-Regeln kopieren“).',{type:'err'});}}));
  });
}
async function _fbMutate(key,fn){
  const ref=fbDoc(fbp.data(key)),at=Date.now();let next,cancelled=false;
  await FBX.fs.runTransaction(FBX.db,async tx=>{
    const s=await tx.get(ref);
    next=fn(clone(_fbParse(key,s.exists()?s.data():null)));
    cancelled=next===undefined;
    if(!cancelled)tx.set(ref,{v:JSON.stringify(next),at,by:currentUser||''});
  });
  if(cancelled)return undefined;
  DB[key]=next;_activity[key]={key,at,by:currentUser||''};
  return next;
}
// Wirft bei beschädigten Daten absichtlich einen Fehler, damit nie ein „leerer“
// Stand über vorhandene Daten geschrieben wird.
function _readLocalData(){
  return JSON.parse(localStorage.getItem(_LOCAL_DATA_KEY)||'{}')||{};
}
// Übernimmt den gespeicherten Stand in DB; ruft Render-Hooks nur für geänderte Bereiche auf
// (bzw. für alle, wenn force gesetzt ist).
function _applyLocalData(stored,force){
  Object.keys(STORE_KEYS).forEach(k=>{
    const next=stored.data&&Object.prototype.hasOwnProperty.call(stored.data,k)?stored.data[k]:clone(STORE_KEYS[k][2]);
    const changed=force||JSON.stringify(next)!==JSON.stringify(DB[k]);
    DB[k]=next;
    if(stored.activity&&stored.activity[k])_activity[k]=stored.activity[k];else delete _activity[k];
    if(changed)_publish(k);
  });
}
async function startStore(){
  if(FBMODE)return _fbStartStore();
  setLocalStatus('loading');
  try{
    _applyLocalData(_readLocalData(),true);
    setLocalStatus('ok');
  }catch(e){console.error('Lokale Daten konnten nicht geladen werden',e);setLocalStatus('err');}
}
async function localMutate(key,fn,auditText){
  if(!STORE_KEYS[key])throw new Error('unknown-store-key');
  if(!canWriteKey(key)){showToast('Keine Berechtigung für diesen Bereich',{type:'err'});throw new Error('no-permission');}
  setLocalStatus('saving');
  if(FBMODE){
    try{
      const next=await _fbMutate(key,fn);
      setLocalStatus('ok');
      if(next===undefined)return clone(DB[key]);
      _publish(key);_auditMutation(key,auditText);return next;
    }catch(e){
      console.error('Speichern',key,e);setLocalStatus('err');
      showToast(fbIsPermission(e)?'Keine Berechtigung – die Datenbank hat das Speichern abgelehnt':'Speichern fehlgeschlagen – Verbindung prüfen',{type:'err'});
      throw e;
    }
  }
  try{
    // Immer vom aktuell gespeicherten Stand ausgehen – ein anderer Tab kann
    // inzwischen etwas geändert haben. Sonst würden dessen Änderungen überschrieben.
    const stored=_readLocalData();
    _applyLocalData(stored,false);
    const next=fn(clone(DB[key]));
    if(next===undefined){setLocalStatus('ok');return clone(DB[key]);}
    DB[key]=next;
    _activity[key]={key,at:Date.now(),by:currentUser||''};
    const data={...(stored.data||{})};Object.keys(STORE_KEYS).forEach(k=>data[k]=DB[k]);
    localStorage.setItem(_LOCAL_DATA_KEY,JSON.stringify({data,activity:_activity}));
    _publish(key);setLocalStatus('ok');
    _auditMutation(key,auditText);
    return next;
  }catch(e){
    console.error('localMutate',key,e);setLocalStatus('err');
    const full=e&&(e.name==='QuotaExceededError'||e.code===22);
    showToast(full?'Browser-Speicher ist voll – bitte Backup exportieren und aufräumen':'Speichern im Browser fehlgeschlagen',{type:'err'});
    // Speicher und Anzeige wieder auf den gespeicherten Stand bringen
    try{_applyLocalData(_readLocalData(),false);}catch(_){}
    throw e;
  }
}
function _auditMutation(key,auditText){
  if(typeof auditLog!=='function'||auditText===false)return;
  const lbl=(typeof AREA_LABELS!=='undefined'&&AREA_LABELS[key]||[key])[0];
  auditLog(key==='reports'?'report':key==='reminders'?'reminder':'data',auditText||`${lbl} geändert`);
}
// Änderungen aus anderen Tabs desselben Browsers übernehmen
window.addEventListener('storage',e=>{
  if(FBMODE||e.storageArea!==localStorage)return;
  if(e.key===_LOCAL_DATA_KEY||e.key===null){
    if(typeof currentUser==='undefined'||!currentUser)return;
    try{_applyLocalData(_readLocalData(),false);}catch(err){console.error('Daten aus anderem Tab nicht lesbar',err);setLocalStatus('err');}
  }
});
async function removeWithUndo(key,itemK,label){
  let removed=null,index=-1;
  await localMutate(key,list=>{index=list.findIndex(e=>itemKey(e)===itemK);if(index<0)return undefined;removed=list.splice(index,1)[0];return list;});
  if(!removed){showToast('Eintrag nicht mehr vorhanden',{type:'info'});return;}
  showToast((label||'Eintrag')+' gelöscht',{action:{label:'Rückgängig',fn:()=>{
    localMutate(key,list=>{if(list.some(e=>itemKey(e)===itemKey(removed)))return undefined;list.splice(Math.min(index,list.length),0,removed);return list;}).then(()=>showToast('Wiederhergestellt')).catch(()=>{});
  }}});
}
function setLocalStatus(s){
  const map={ok:['var(--gr)',FBMODE?'ONLINE':'LOKAL',4],err:['var(--re)','SPEICHERFEHLER',1],loading:['var(--wa)','Lade …',2],saving:['var(--wa)','Speichert …',3],off:['var(--mu)','LOKAL',0]};
  const [col,txt,bars]=map[s]||['var(--mu)',s,0];
  ['local-status','local-status-cfg'].forEach(id=>{const el=$(id);if(el){el.style.color=col;el.textContent=txt;}});
  const pill=$('local-pill');if(pill){pill.hidden=s!=='err';pill.classList.toggle('err',s==='err');}
  const dot=$('local-dot');if(dot)dot.querySelectorAll('span').forEach((b,i)=>{b.style.background=i<bars?col:'var(--bd2)';});
}
// ===================== GOOGLE SHEETS LIVE SYNC =====================
// Jede Orga kann ein eigenes Sheet haben (js/orgs.js oder Einstellungen → Organisation)
const SHEET_ID=ORG.sheet?ORG.sheet.id:'';
const SHEET_GID=ORG.sheet?ORG.sheet.gid:'0';
const SHEET_URL=SHEET_ID?`https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`:'';
let sheetSyncInterval=null;

// Spalten werden per Buchstabe angegeben (A, B, …, AA), siehe ORG.sheetCols.
function colIndex(letter){
  const l=String(letter||'').trim().toUpperCase();if(!/^[A-Z]{1,3}$/.test(l))return -1;
  let n=0;for(const ch of l)n=n*26+(ch.charCodeAt(0)-64);return n-1;
}
function colList(v){return String(v||'').split(/[,;\s]+/).map(colIndex).filter(i=>i>=0);}
// "T=GA, U=EVS" -> [[19,'GA'],[20,'EVS']]
function trainColList(v){
  return String(v||'').split(/[,;]+/).map(x=>x.split('=')).filter(x=>x.length===2&&colIndex(x[0])>=0&&x[1].trim())
    .map(([c,n])=>[colIndex(c),n.trim()]);
}
function _checked(v){v=(v||'').trim().toUpperCase();return v==='TRUE'||v==='WAHR'||v==='JA'||v==='X'||v==='1'||v==='✓'||v==='✔';}
// Rang aus dem Sheet der Rangliste zuordnen: "Captain" -> "5. Captain"
function normalizeRank(r){
  r=String(r||'').trim();if(!r||/^\d+\./.test(r))return r;
  const hit=RANKS.find(x=>x.replace(/^\d+\.\s*/,'').toLowerCase()===r.toLowerCase());
  return hit||r;
}
// Zeilen eines Sheets (CSV) in Mitarbeiter umwandeln
function parseSheetRows(rows,cols){
  const c={};SHEET_COL_FIELDS.forEach(([k])=>{c[k]=colList(cols[k]);});
  const trains=trainColList(cols.trainings);
  const nameIdx=c.name[0],idIdx=c.id[0];
  const cell=(r,list)=>list.map(i=>(r[i]||'').trim()).filter(Boolean).join(' | ');
  // Kopfzeile suchen: erste Zeile, in der die Namensspalte "Name" heißt
  let start=-1;
  for(let i=0;i<Math.min(rows.length,25);i++){
    const v=String((rows[i]||[])[nameIdx]||'').trim().toUpperCase();
    const up=(rows[i]||[]).map(x=>String(x).trim().toUpperCase());
    if(v==='NAME'||v==='NAMEN'||v.startsWith('NAME ')||(up.includes('ID')&&up.includes('NAME'))){start=i+1;break;}
  }
  if(start<0)start=0;
  const list=[];
  for(let i=start;i<rows.length;i++){
    const r=rows[i];
    const id=(r[idIdx]||'').trim(),name=(r[nameIdx]||'').trim();
    if(!name||(!id&&c.id.length))continue;
    list.push({
      id:id||name,name,
      rank:normalizeRank(cell(r,c.rank)),dn:cell(r,c.dn),div:cell(r,c.div),
      strike:cell(r,c.strike)||'0/3',date:cell(r,c.date),lastPromo:cell(r,c.lastPromo),abt:cell(r,c.abt),
      trainings:trains.map(([idx,n])=>({name:n,passed:_checked(r[idx])}))
    });
  }
  return list;
}
async function fetchSheet(id,gid){
  const res=await fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=${gid||0}`);
  if(!res.ok)throw new Error(res.status===404?'Sheet nicht gefunden':'Sheet nicht freigegeben ('+res.status+')');
  const text=await res.text();
  if(/^\s*<!DOCTYPE html/i.test(text))throw new Error('Sheet ist nicht „für alle mit dem Link“ freigegeben');
  return parseCSV(text);
}

async function syncFromSheet(){
  const ss=$('sheet-status');
  if(!SHEET_ID){if(ss){ss.textContent='Kein Sheet verbunden';ss.style.color='var(--mu)';}if(typeof orgPulse==='function')orgPulse({sheet:'none'});return;}
  try{
    if(ss){ss.textContent='Lade …';ss.style.color='var(--wa)';}
    const list=parseSheetRows(await fetchSheet(SHEET_ID,SHEET_GID),ORG.sheetCols);
    if(list.length){
      MA=list;_sheetOk=true;
      if(typeof orgPulse==='function')orgPulse({sheet:'ok'});
      applyMaOrder();
      refreshDirectory();
      if(typeof saveOrgStats==='function'){saveOrgStats();renderReminders();notifyDueReminders();}
      if(ss){
        const t=new Date().toTimeString().slice(0,8);
        ss.textContent='✓ aktualisiert '+t;ss.style.color='var(--gr)';
      }
    }
  }catch(e){
    console.warn('Sheet sync error:',e);
    if(typeof orgPulse==='function')orgPulse({sheet:'err'});
    if(ss){ss.textContent='✗ nicht erreichbar';ss.style.color='var(--re)';}
  }
}
// Abgleich läuft nur, solange der Tab sichtbar ist. Beim Zurückkehren wird sofort
// neu geladen, danach wieder alle 30 Sekunden.
let _sheetSyncWanted=false;
var _sheetOk=false;   // Verzeichnis mindestens einmal aus dem Sheet geladen
function _sheetTimerStart(){
  clearInterval(sheetSyncInterval);
  sheetSyncInterval=setInterval(syncFromSheet,30000);
}
function startSheetSync(){
  _sheetSyncWanted=!!SHEET_ID;
  syncFromSheet();
  if(!SHEET_ID)return;
  if(!document.hidden)_sheetTimerStart();
}
function stopSheetSync(){ _sheetSyncWanted=false; clearInterval(sheetSyncInterval); sheetSyncInterval=null; }
document.addEventListener('visibilitychange',()=>{
  if(!_sheetSyncWanted)return;
  if(document.hidden){ clearInterval(sheetSyncInterval); sheetSyncInterval=null; }
  else { syncFromSheet(); _sheetTimerStart(); }
});

// ===================== BACKUP (Admin) =====================
// Sichert alles, was dieser Browser lokal hält: Konten (inkl. Passwort-Hashes),
// Profile und App-Daten. Wiederherstellen ersetzt den kompletten lokalen Stand.
const _BACKUP_KEYS=[LOCAL_DB_KEY,LOCAL_AUTH_KEY,_LOCAL_DATA_KEY];
const _BACKUP_OPTIONAL=[ORG_CFG_KEY,`${ORG_PREFIX}_audit_v1`];
function _download(name,obj){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));
  a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function backupExport(){
  if(!hasRole('admin')){showToast('Nur für Admins',{type:'err'});return;}
  if(FBMODE){
    const data={};Object.keys(STORE_KEYS).forEach(k=>{data[k]=DB[k];});
    let cfg=null;try{cfg=JSON.parse(localStorage.getItem(ORG_CFG_KEY)||'null');}catch(e){}
    _download(`${ORG.id}-daten-${new Date().toISOString().slice(0,10)}.json`,{app:'fib-v2',version:2,mode:'online',org:ORG.id,exportedAt:new Date().toISOString(),exportedBy:currentUser||'',data,cfg});
    auditLog('settings','Daten-Backup heruntergeladen');
    showToast('Backup heruntergeladen (App-Daten und Einstellungen, ohne Konten)');
    return;
  }
  const keys={};
  try{_BACKUP_KEYS.concat(_BACKUP_OPTIONAL).forEach(k=>{const raw=localStorage.getItem(k);keys[k]=raw==null?null:JSON.parse(raw);});}
  catch(e){showToast('Lokale Daten sind beschädigt und konnten nicht gesichert werden',{type:'err'});throw e;}
  const payload={app:'fib-v2',version:1,org:ORG.id,exportedAt:new Date().toISOString(),exportedBy:currentUser||'',keys};
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=`${ORG.id}-backup-${new Date().toISOString().slice(0,10)}.json`;
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  auditLog('settings','Backup heruntergeladen');
  showToast('Backup heruntergeladen – enthält Passwort-Hashes, sicher aufbewahren');
}
async function backupImport(_,input){
  const file=input.files&&input.files[0];input.value='';
  if(!file)return;
  if(!hasRole('admin')){showToast('Nur für Admins',{type:'err'});return;}
  let payload;
  try{payload=JSON.parse(await file.text());}catch(_){showToast('Datei ist kein gültiges JSON',{type:'err'});return;}
  if(!payload||payload.app!=='fib-v2'||(!FBMODE&&(!payload.keys||typeof payload.keys!=='object'||!_BACKUP_KEYS.every(k=>k in payload.keys)))){
    showToast('Das ist keine gültige Backup-Datei',{type:'err'});return;
  }
  const bOrg0=payload.org||'fib';
  if(FBMODE){
    if(bOrg0!==ORG.id){showToast(`Dieses Backup gehört zur Orga ${(ORG_BY_ID[bOrg0]||{}).short||bOrg0}`,{type:'err'});return;}
    // Online-Backup (data) oder Backup aus dem lokalen Modus (keys[…_local_data_v1].data)
    const data=payload.data||((payload.keys||{})[_LOCAL_DATA_KEY]||{}).data;
    if(!data){showToast('Das Backup enthält keine App-Daten',{type:'err'});return;}
    const ok2=await uiConfirm('App-Daten aus dem Backup in die Online-Datenbank übernehmen? Gleichnamige Bereiche werden ersetzt. Konten sind nicht enthalten.',{title:'Backup wiederherstellen',okText:'Übernehmen',danger:true});
    if(!ok2)return;
    try{const n=await fbWriteSections(ORG.id,data);auditLog('settings',`Backup eingespielt (${n} Bereiche)`);showToast(`${n} Bereiche wiederhergestellt`);}
    catch(e){showToast('Wiederherstellen fehlgeschlagen: '+(e.code||e.message),{type:'err'});}
    return;
  }
  const bOrg=bOrg0;
  if(bOrg!==ORG.id){showToast(`Dieses Backup gehört zur Orga ${(ORG_BY_ID[bOrg]||{}).short||bOrg} – bitte dort wiederherstellen`,{type:'err'});return;}
  const users=Object.keys((payload.keys[LOCAL_DB_KEY]||{}).fib_users||{});
  const when=payload.exportedAt?new Date(payload.exportedAt).toLocaleString('de-DE'):'unbekannt';
  const ok=await uiConfirm(`Backup vom ${when} (${users.length} Accounts) wiederherstellen? Alle aktuellen Daten und Konten in diesem Browser werden dabei ersetzt. Danach lädt die Seite neu und du musst dich ggf. erneut anmelden.`,{title:'Backup wiederherstellen',okText:'Ersetzen',danger:true});
  if(!ok)return;
  try{
    _BACKUP_KEYS.concat(_BACKUP_OPTIONAL.filter(k=>k in payload.keys)).forEach(k=>{const v=payload.keys[k];if(v==null)localStorage.removeItem(k);else localStorage.setItem(k,JSON.stringify(v));});
  }catch(e){showToast('Wiederherstellen fehlgeschlagen: '+(e.message||e),{type:'err'});throw e;}
  auditLog('settings',`Backup vom ${when} wiederhergestellt`);
  location.reload();
}
Object.assign(CHANGES,{'backup-import':backupImport});

Object.assign(ACTIONS,{
  'backup-export':backupExport,
  'reload-data':()=>{ startStore(); syncFromSheet(); showToast('Daten werden neu geladen …',{type:'info'}); }
});









