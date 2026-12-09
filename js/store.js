// FIB Personalabteilung · lokaler Browser-Speicher + Google-Sheet-Sync
const STORE_KEYS = {
  kl:[null,null,[]], maOrder:[null,null,[]], extraTrainings:[null,'td',{}],
  tpls:['hr','hr',{}], fc:['fibco','fibco',[]], cid:['cid','cid',[]],
  cirgEvents:['cirg','cirg',[]], cirgLogs:['cirg','cirg',[]], lawCases:['law','law',[]]
};
const DB={}; const STORE_HOOKS={}; const _activity={};
const _LOCAL_DATA_KEY='fib_local_data_v1';
Object.keys(STORE_KEYS).forEach(k=>{DB[k]=clone(STORE_KEYS[k][2]);});
function onStore(key,fn){(STORE_HOOKS[key]=STORE_HOOKS[key]||[]).push(fn);}
function canReadKey(k){const r=STORE_KEYS[k][0];return !r||hasRole(r);}
function canWriteKey(k){const r=STORE_KEYS[k][1];return !r||hasRole(r);}
function storeActivity(){return Object.values(_activity).sort((a,b)=>b.at-a.at);}
function _publish(key){if(typeof renderActivity==='function')renderActivity();(STORE_HOOKS[key]||[]).forEach(fn=>{try{fn(DB[key]);}catch(e){console.error('Render-Fehler',key,e);}});}
function stopStore(){Object.keys(STORE_KEYS).forEach(k=>{DB[k]=clone(STORE_KEYS[k][2]);});}
async function startStore(){
  setLocalStatus('loading');
  try{
    const stored=JSON.parse(localStorage.getItem(_LOCAL_DATA_KEY)||'{}');
    Object.keys(STORE_KEYS).forEach(k=>{
      DB[k]=stored.data&&Object.prototype.hasOwnProperty.call(stored.data,k)?stored.data[k]:clone(STORE_KEYS[k][2]);
      if(stored.activity&&stored.activity[k])_activity[k]=stored.activity[k];else delete _activity[k];
      _publish(k);
    });
    setLocalStatus('ok');
  }catch(e){console.error('Lokale Daten konnten nicht geladen werden',e);setLocalStatus('err');}
}
async function localMutate(key,fn){
  if(!STORE_KEYS[key])throw new Error('unknown-store-key');
  if(!canWriteKey(key)){showToast('Keine Berechtigung für diesen Bereich',{type:'err'});throw new Error('no-permission');}
  setLocalStatus('saving');
  try{
    const next=fn(clone(DB[key]));
    if(next===undefined){setLocalStatus('ok');return clone(DB[key]);}
    DB[key]=next;
    _activity[key]={key,at:Date.now(),by:currentUser||''};
    const data={};Object.keys(STORE_KEYS).forEach(k=>data[k]=DB[k]);
    localStorage.setItem(_LOCAL_DATA_KEY,JSON.stringify({data,activity:_activity}));
    _publish(key);setLocalStatus('ok');return next;
  }catch(e){console.error('localMutate',key,e);setLocalStatus('err');showToast('Speichern im Browser fehlgeschlagen',{type:'err'});throw e;}
}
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
  const dot=$('local-dot');if(dot)dot.querySelectorAll('span').forEach((b,i)=>{b.style.background=i<bars?col:'var(--bd2)';});
}
// ===================== GOOGLE SHEETS LIVE SYNC =====================
const SHEET_ID='1uzAA-_O2JtDBs3bpRG9Mqbva67dqh45LPDjPEf8-njQ';
const SHEET_GID='1591796957';
const SHEET_URL=`https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`;
let sheetSyncInterval=null;

function parseCSV(text){
  // Robuster CSV-Parser (Anführungszeichen, Kommas und Zeilenumbrüche in Zellen)
  const rows=[];let row=[],cur='',inQ=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(inQ){
      if(c==='"'){ if(text[i+1]==='"'){cur+='"';i++;} else inQ=false; }
      else cur+=c;
    }else if(c==='"') inQ=true;
    else if(c===','){row.push(cur.trim());cur='';}
    else if(c==='\n'||c==='\r'){
      if(c==='\r'&&text[i+1]==='\n')i++;
      row.push(cur.trim());rows.push(row);row=[];cur='';
    }else cur+=c;
  }
  if(cur||row.length){row.push(cur.trim());rows.push(row);}
  return rows;
}

// Spalten im Sheet (0-basiert): B=ID(1) C=Name(2) D=Rang(3) F=DN(5) I=Division(8) K=Strike(10)
// M=Eintritt(12) N=Letzte Beförderung(13) Q/R=Abteilungen(16/17)
// Schulungs-Häkchen: T=GA U=EVS W=AKS X=TST Y=VHF/EL Z=JUR AA=UC AB=FTK (V ist ausgeblendet)
const TRAIN_COLS=[[19,'GA'],[20,'EVS'],[22,'AKS'],[23,'TST'],[24,'VHF/EL'],[25,'JUR'],[26,'UC'],[27,'FTK']];
function _checked(v){v=(v||'').trim().toUpperCase();return v==='TRUE'||v==='WAHR'||v==='JA'||v==='X'||v==='1';}

async function syncFromSheet(){
  const ss=$('sheet-status');
  try{
    if(ss){ss.textContent='Sheet: Lade …';ss.style.color='var(--wa)';}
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
        ss.textContent='Sheet: ✓ '+t;ss.style.color='var(--gr)';
      }
    }
  }catch(e){
    console.warn('Sheet sync error:',e);
    if(ss){ss.textContent='Sheet: ✗ Fehler';ss.style.color='var(--re)';}
  }
}
function startSheetSync(){
  syncFromSheet();
  clearInterval(sheetSyncInterval);
  sheetSyncInterval=setInterval(syncFromSheet,30000);
}
function stopSheetSync(){ clearInterval(sheetSyncInterval); sheetSyncInterval=null; }

Object.assign(ACTIONS,{
  'reload-data':()=>{ startStore(); syncFromSheet(); showToast('Daten werden neu geladen …',{type:'info'}); }
});









