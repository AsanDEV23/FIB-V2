// Orga-Portal · lokaler Browser-Speicher + Google-Sheet-Sync
const STORE_KEYS = {
  kl:[null,null,[]], maOrder:[null,null,[]], extraTrainings:[null,'td',{}],
  tpls:['hr','hr',{}], fc:['fibco','fibco',[]], cid:['cid','cid',[]],
  cirgEvents:['cirg','cirg',[]], cirgLogs:['cirg','cirg',[]], lawCases:['law','law',[]]
};
const DB={}; const STORE_HOOKS={}; const _activity={};
const _LOCAL_DATA_KEY=`${ORG_PREFIX}_local_data_v1`;
Object.keys(STORE_KEYS).forEach(k=>{DB[k]=clone(STORE_KEYS[k][2]);});
function onStore(key,fn){(STORE_HOOKS[key]=STORE_HOOKS[key]||[]).push(fn);}
function canReadKey(k){const r=STORE_KEYS[k][0];return !r||hasRole(r);}
function canWriteKey(k){const r=STORE_KEYS[k][1];return !r||hasRole(r);}
function storeActivity(){return Object.values(_activity).sort((a,b)=>b.at-a.at);}
// Bereiche von Abteilungen, die es in dieser Orga nicht gibt, werden nicht gezeichnet
function _deptMissing(key){const d=STORE_KEYS[key][1];return !!(d&&DEPT_MODULES[d]&&!DEPTS[d]);}
function _publish(key){if(typeof renderActivity==='function')renderActivity();if(_deptMissing(key))return;(STORE_HOOKS[key]||[]).forEach(fn=>{try{fn(DB[key]);}catch(e){console.error('Render-Fehler',key,e);}});}
function stopStore(){Object.keys(STORE_KEYS).forEach(k=>{DB[k]=clone(STORE_KEYS[k][2]);});}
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
  setLocalStatus('loading');
  try{
    _applyLocalData(_readLocalData(),true);
    setLocalStatus('ok');
  }catch(e){console.error('Lokale Daten konnten nicht geladen werden',e);setLocalStatus('err');}
}
async function localMutate(key,fn){
  if(!STORE_KEYS[key])throw new Error('unknown-store-key');
  if(!canWriteKey(key)){showToast('Keine Berechtigung für diesen Bereich',{type:'err'});throw new Error('no-permission');}
  setLocalStatus('saving');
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
    _publish(key);setLocalStatus('ok');return next;
  }catch(e){
    console.error('localMutate',key,e);setLocalStatus('err');
    const full=e&&(e.name==='QuotaExceededError'||e.code===22);
    showToast(full?'Browser-Speicher ist voll – bitte Backup exportieren und aufräumen':'Speichern im Browser fehlgeschlagen',{type:'err'});
    // Speicher und Anzeige wieder auf den gespeicherten Stand bringen
    try{_applyLocalData(_readLocalData(),false);}catch(_){}
    throw e;
  }
}
// Änderungen aus anderen Tabs desselben Browsers übernehmen
window.addEventListener('storage',e=>{
  if(e.storageArea!==localStorage)return;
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
  const map={ok:['var(--gr)','LOKAL',4],err:['var(--re)','SPEICHERFEHLER',1],loading:['var(--wa)','Lade …',2],saving:['var(--wa)','Speichert …',3],off:['var(--mu)','LOKAL',0]};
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

// Spalten im Sheet (0-basiert): B=ID(1) C=Name(2) D=Rang(3) F=DN(5) I=Division(8) K=Strike(10)
// M=Eintritt(12) N=Letzte Beförderung(13) Q/R=Abteilungen(16/17)
// Schulungs-Häkchen: T=GA U=EVS W=AKS X=TST Y=VHF/EL Z=JUR AA=UC AB=FTK (V ist ausgeblendet)
const TRAIN_COLS=ORG.trainCols||[];
function _checked(v){v=(v||'').trim().toUpperCase();return v==='TRUE'||v==='WAHR'||v==='JA'||v==='X'||v==='1';}

async function syncFromSheet(){
  const ss=$('sheet-status');
  if(!SHEET_ID){if(ss){ss.textContent='Kein Sheet verbunden';ss.style.color='var(--mu)';}return;}
  try{
    if(ss){ss.textContent='Lade …';ss.style.color='var(--wa)';}
    const res=await fetch(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${SHEET_GID}`);
    if(!res.ok) throw new Error('Sheet nicht erreichbar');
    const rows=parseCSV(await res.text());
    let start=9;
    for(let i=0;i<Math.min(rows.length,15);i++){
      const r=rows[i].map(c=>c.toUpperCase());
      if(r.includes('ID')&&r.includes('NAME')){start=i+1;break;}
    }
    const list=[];
    for(let i=start;i<rows.length;i++){
      const r=rows[i];
      const id=(r[1]||'').trim(), name=(r[2]||'').trim();
      if(!id&&!name) continue;
      list.push({
        id, name,
        rank:(r[3]||'').trim(), dn:(r[5]||'').trim(), div:(r[8]||'').trim(),
        strike:(r[10]||'0/3').trim()||'0/3',
        date:(r[12]||'').trim(), lastPromo:(r[13]||'').trim(),
        abt:[r[16],r[17]].map(x=>(x||'').trim()).filter(Boolean).join(' | '),
        trainings:TRAIN_COLS.map(([idx,n])=>({name:n,passed:_checked(r[idx])}))
      });
    }
    if(list.length){
      MA=list;
      applyMaOrder();
      refreshDirectory();
      if(ss){
        const t=new Date().toTimeString().slice(0,8);
        ss.textContent='✓ aktualisiert '+t;ss.style.color='var(--gr)';
      }
    }
  }catch(e){
    console.warn('Sheet sync error:',e);
    if(ss){ss.textContent='✗ nicht erreichbar';ss.style.color='var(--re)';}
  }
}
// Abgleich läuft nur, solange der Tab sichtbar ist. Beim Zurückkehren wird sofort
// neu geladen, danach wieder alle 30 Sekunden.
let _sheetSyncWanted=false;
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
const _BACKUP_OPTIONAL=[ORG_CFG_KEY];
function backupExport(){
  if(!hasRole('admin')){showToast('Nur für Admins',{type:'err'});return;}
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
  showToast('Backup heruntergeladen – enthält Passwort-Hashes, sicher aufbewahren');
}
async function backupImport(_,input){
  const file=input.files&&input.files[0];input.value='';
  if(!file)return;
  if(!hasRole('admin')){showToast('Nur für Admins',{type:'err'});return;}
  let payload;
  try{payload=JSON.parse(await file.text());}catch(_){showToast('Datei ist kein gültiges JSON',{type:'err'});return;}
  if(!payload||payload.app!=='fib-v2'||!payload.keys||typeof payload.keys!=='object'||!_BACKUP_KEYS.every(k=>k in payload.keys)){
    showToast('Das ist keine gültige Backup-Datei',{type:'err'});return;
  }
  const bOrg=payload.org||'fib';
  if(bOrg!==ORG.id){showToast(`Dieses Backup gehört zur Orga ${(ORG_BY_ID[bOrg]||{}).short||bOrg} – bitte dort wiederherstellen`,{type:'err'});return;}
  const users=Object.keys((payload.keys[LOCAL_DB_KEY]||{}).fib_users||{});
  const when=payload.exportedAt?new Date(payload.exportedAt).toLocaleString('de-DE'):'unbekannt';
  const ok=await uiConfirm(`Backup vom ${when} (${users.length} Accounts) wiederherstellen? Alle aktuellen Daten und Konten in diesem Browser werden dabei ersetzt. Danach lädt die Seite neu und du musst dich ggf. erneut anmelden.`,{title:'Backup wiederherstellen',okText:'Ersetzen',danger:true});
  if(!ok)return;
  try{
    _BACKUP_KEYS.concat(_BACKUP_OPTIONAL.filter(k=>k in payload.keys)).forEach(k=>{const v=payload.keys[k];if(v==null)localStorage.removeItem(k);else localStorage.setItem(k,JSON.stringify(v));});
  }catch(e){showToast('Wiederherstellen fehlgeschlagen: '+(e.message||e),{type:'err'});throw e;}
  location.reload();
}
Object.assign(CHANGES,{'backup-import':backupImport});

Object.assign(ACTIONS,{
  'backup-export':backupExport,
  'reload-data':()=>{ startStore(); syncFromSheet(); showToast('Daten werden neu geladen …',{type:'info'}); }
});









