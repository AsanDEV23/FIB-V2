// Orga-Portal · Gemeinsame Datenbank (optional) über Firebase Firestore
//
// Ohne Einrichtung bleibt alles wie bisher im Browser. Ist eine Firebase-Konfiguration
// hinterlegt (Einstellungen → Gemeinsame Datenbank oder Verbindungslink), werden die
// Speicherstände aller Orgas (Konten, App-Daten, Einstellungen, Audit-Log) mit einem
// Firestore-„Datenraum“ abgeglichen – live, auf allen verbundenen Geräten.
//
// Der Datenraum-Schlüssel ist geheim (wie ein Passwort): Die Firestore-Regeln
// (firestore.rules) erlauben nur Zugriff auf einzeln adressierte Dokumente, keine
// Auflistung. Wer den Schlüssel nicht kennt, kommt nicht an die Daten.

const CLOUD_LS='portal_cloud_v1';          // {cfg:{…firebaseConfig}, space:'…'}
const CLOUD_META_LS='portal_cloud_meta_v1'; // {schlüssel: zeitpunkt der letzten lokalen Änderung}
const CLOUD_SUFFIXES=['local_db_v1','local_auth_v1','local_data_v1','org_cfg_v1','audit_v1'];
const CLOUD_FB_VERSION='10.12.0';
const CLOUD_KEY_RE=new RegExp('^('+ORG_LIST.map(o=>o.id).join('|')+')_('+CLOUD_SUFFIXES.join('|')+')$');
const CLOUD={on:false,ok:false,status:'off',err:'',fs:null,db:null,space:'',project:'',dev:'',seen:{},pending:new Set(),timer:null,applying:0,unsub:[]};

function cloudConf(){
  try{const c=JSON.parse(localStorage.getItem(CLOUD_LS)||'null');return c&&c.cfg&&c.cfg.projectId&&c.cfg.apiKey&&c.space?c:null;}catch(e){return null;}
}
function _cloudMeta(){try{return JSON.parse(localStorage.getItem(CLOUD_META_LS)||'{}')||{};}catch(e){return{};}}
function _cloudSetMeta(k,at){const m=_cloudMeta();m[k]=at;_cloudRawSet(CLOUD_META_LS,JSON.stringify(m));}
function _cloudDevice(){
  let d=localStorage.getItem('portal_device_id');
  if(!d){d=Array.from(crypto.getRandomValues(new Uint8Array(8)),b=>b.toString(16).padStart(2,'0')).join('');_cloudRawSet('portal_device_id',d);}
  return d;
}

// ---------- Schreibzugriffe auf localStorage mitbekommen ----------
const _cloudOrigSet=Storage.prototype.setItem,_cloudOrigRemove=Storage.prototype.removeItem;
function _cloudRawSet(k,v){CLOUD.applying++;try{if(v==null)_cloudOrigRemove.call(localStorage,k);else _cloudOrigSet.call(localStorage,k,v);}finally{CLOUD.applying--;}}
function _cloudTouched(k){
  if(!CLOUD_KEY_RE.test(k))return;
  _cloudSetMeta(k,Date.now());
  CLOUD.pending.add(k);
  clearTimeout(CLOUD.timer);CLOUD.timer=setTimeout(()=>cloudFlush(),400);
}
if(cloudConf()){
  Storage.prototype.setItem=function(k,v){_cloudOrigSet.call(this,k,v);if(this===localStorage&&!CLOUD.applying)_cloudTouched(String(k));};
  Storage.prototype.removeItem=function(k){_cloudOrigRemove.call(this,k);if(this===localStorage&&!CLOUD.applying)_cloudTouched(String(k));};
}

function _cloudRef(k){return CLOUD.fs.doc(CLOUD.db,'portal_spaces',CLOUD.space,'kv',k);}
function _cloudStatus(s,err){
  CLOUD.status=s;if(err!==undefined)CLOUD.err=err;
  if(typeof renderCloudSettings==='function')renderCloudSettings();
  if(typeof setLocalStatus==='function'&&$('local-status')&&!/Speichert|Lade/.test($('local-status').textContent))setLocalStatus(s==='err'?'cloud-err':'ok');
}
function _withTimeout(p,ms,what){
  return Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(new Error(what+': keine Antwort')),ms))]);
}

// Zwei Stände der App-Daten zusammenführen: pro Bereich gewinnt die neuere Änderung
function _mergeAppData(aRaw,bRaw){
  let a,b;try{a=JSON.parse(aRaw||'{}')||{};b=JSON.parse(bRaw||'{}')||{};}catch(e){return aRaw;}
  const out={data:{...(b.data||{})},activity:{...(b.activity||{})}};
  Object.keys(a.data||{}).forEach(k=>{
    const ta=((a.activity||{})[k]||{}).at||0,tb=((b.activity||{})[k]||{}).at||0;
    if(ta>=tb||!(k in (b.data||{}))){out.data[k]=a.data[k];if((a.activity||{})[k])out.activity[k]=a.activity[k];}
  });
  return JSON.stringify(out);
}
// Audit-Logs vereinigen (nur anhängen, nichts geht verloren)
function _mergeAudit(aRaw,bRaw){
  let a,b;try{a=JSON.parse(aRaw||'[]')||[];b=JSON.parse(bRaw||'[]')||[];}catch(e){return aRaw;}
  const seen=new Set(),out=[];
  [...b,...a].sort((x,y)=>x.at-y.at).forEach(e=>{const id=e.at+'|'+e.by+'|'+e.text;if(!seen.has(id)){seen.add(id);out.push(e);}});
  return JSON.stringify(out.slice(-3000));
}
function _cloudMerge(k,localRaw,remoteRaw){
  if(localRaw==null||remoteRaw==null)return localRaw;
  if(k.endsWith('_local_data_v1'))return _mergeAppData(localRaw,remoteRaw);
  if(k.endsWith('_audit_v1'))return _mergeAudit(localRaw,remoteRaw);
  return localRaw; // Konten/Einstellungen: neueste Fassung gewinnt
}
function _cloudApplyLocal(k,v){
  if(localStorage.getItem(k)===v)return false;
  _cloudRawSet(k,v);
  // Andere Programmteile reagieren wie auf eine Änderung aus einem anderen Tab
  try{window.dispatchEvent(new StorageEvent('storage',{key:k,newValue:v,storageArea:localStorage}));}catch(e){}
  return true;
}

async function _cloudPush(k){
  const ref=_cloudRef(k),at=_cloudMeta()[k]||Date.now();
  const mergeable=k.endsWith('_local_data_v1')||k.endsWith('_audit_v1');
  await CLOUD.fs.runTransaction(CLOUD.db,async tx=>{
    const snap=await tx.get(ref);
    let v=localStorage.getItem(k);
    if(mergeable&&snap.exists()){
      const r=snap.data();
      // Ein anderes Gerät hat seit unserem letzten Stand geschrieben -> zusammenführen
      if(r.dev!==CLOUD.dev&&r.at>(CLOUD.seen[k]||0)){const m=_cloudMerge(k,v,r.v);if(m!==v){v=m;_cloudApplyLocal(k,v);}}
    }
    tx.set(ref,{v:v==null?null:v,at,dev:CLOUD.dev,by:(typeof currentUser!=='undefined'&&currentUser)||''});
  });
  CLOUD.seen[k]=at;
}
async function cloudFlush(){
  if(!CLOUD.ok||!CLOUD.pending.size)return;
  const keys=[...CLOUD.pending];CLOUD.pending.clear();
  _cloudStatus('saving');
  try{
    for(const k of keys)await _withTimeout(_cloudPush(k),15000,'Speichern');
    _cloudStatus('ok','');
  }catch(e){
    keys.forEach(k=>CLOUD.pending.add(k));
    console.error('Gemeinsame Datenbank: Speichern fehlgeschlagen',e);
    _cloudStatus('err',e.message||String(e));
    clearTimeout(CLOUD.timer);CLOUD.timer=setTimeout(()=>cloudFlush(),10000);
  }
}
function _cloudOnRemote(k,snap){
  if(!snap.exists())return;
  const r=snap.data();
  if(r.dev===CLOUD.dev||r.at<=(CLOUD.seen[k]||0)){CLOUD.seen[k]=Math.max(CLOUD.seen[k]||0,r.at||0);return;}
  if(CLOUD.pending.has(k))return; // eigener ungespeicherter Stand – wird beim Speichern zusammengeführt
  CLOUD.seen[k]=r.at;_cloudSetMeta(k,r.at);
  const changed=_cloudApplyLocal(k,r.v);
  if(changed&&k===ORG_CFG_KEY&&typeof showToast==='function')
    showToast('Die Organisationseinstellungen wurden auf einem anderen Gerät geändert',{type:'info',action:{label:'Neu laden',fn:()=>location.reload()}});
}

// Beim Start: Verbindung aufbauen und alle Speicherstände abgleichen
async function cloudBoot(){
  const c=cloudConf();if(!c)return;
  CLOUD.on=true;CLOUD.space=c.space;CLOUD.project=c.cfg.projectId;CLOUD.dev=_cloudDevice();
  _cloudStatus('connecting');
  try{
    const base=`https://www.gstatic.com/firebasejs/${CLOUD_FB_VERSION}`;
    const [appMod,fsMod]=await _withTimeout(Promise.all([import(`${base}/firebase-app.js`),import(`${base}/firebase-firestore.js`)]),15000,'Firebase laden');
    const app=appMod.initializeApp(c.cfg,'portal-cloud');
    CLOUD.fs=fsMod;CLOUD.db=fsMod.getFirestore(app);
    const meta=_cloudMeta();
    let cfgChanged=false;
    const keys=ORG_LIST.flatMap(o=>CLOUD_SUFFIXES.map(s=>`${o.id}_${s}`));
    await _withTimeout(Promise.all(keys.map(async k=>{
      const snap=await fsMod.getDoc(_cloudRef(k));
      const local=localStorage.getItem(k),lat=meta[k]||0;
      if(snap.exists()){
        const r=snap.data();
        CLOUD.seen[k]=r.at||0;
        if((r.at||0)>=lat){
          if(r.v!==local){_cloudRawSet(k,r.v);if(k===ORG_CFG_KEY)cfgChanged=true;}
          _cloudSetMeta(k,r.at||0);
        }else CLOUD.pending.add(k);   // hier offline geändert -> hochladen (mit Zusammenführen)
      }else if(local!=null)CLOUD.pending.add(k); // noch nicht in der Datenbank -> hochladen
    })),20000,'Datenbank');
    CLOUD.ok=true;
    // Geänderte Orga-Einstellungen gelten erst nach dem Neuladen
    if(cfgChanged&&!sessionStorage.getItem('portal_cloud_cfg_reload')){sessionStorage.setItem('portal_cloud_cfg_reload','1');location.reload();return new Promise(()=>{});}
    sessionStorage.removeItem('portal_cloud_cfg_reload');
    await cloudFlush();
    if(ORG_CHOSEN)CLOUD_SUFFIXES.forEach(s=>{
      const k=`${ORG_PREFIX}_${s}`;
      CLOUD.unsub.push(fsMod.onSnapshot(_cloudRef(k),snap=>_cloudOnRemote(k,snap),err=>{console.error('Live-Abgleich',err);_cloudStatus('err',err.message||String(err));}));
    });
    if(CLOUD.status!=='err')_cloudStatus('ok','');
  }catch(e){
    console.error('Gemeinsame Datenbank nicht erreichbar',e);
    CLOUD.ok=false;
    _cloudStatus('err',(e&&e.message)||String(e));
    if(typeof showToast==='function')showToast('Gemeinsame Datenbank nicht erreichbar – es wird mit dem Stand dieses Browsers gearbeitet',{type:'err'});
  }
}
window.addEventListener('beforeunload',()=>{if(CLOUD.ok&&CLOUD.pending.size)cloudFlush();});

// ---------- Verbinden / Trennen (Einstellungen) ----------
function parseFirebaseConfig(text){
  text=String(text||'').trim();
  const a=text.indexOf('{'),b=text.lastIndexOf('}');
  if(a<0||b<a)return null;
  let body=text.slice(a,b+1);
  try{
    body=body.replace(/\/\/[^\n]*/g,'').replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g,'$1"$2":').replace(/'([^'\\]*)'/g,'"$1"').replace(/,\s*}/g,'}');
    const o=JSON.parse(body);
    const cfg={};['apiKey','authDomain','projectId','storageBucket','messagingSenderId','appId'].forEach(k=>{if(typeof o[k]==='string')cfg[k]=o[k];});
    return cfg.apiKey&&cfg.projectId&&cfg.appId?cfg:null;
  }catch(e){return null;}
}
function _b64url(s){return btoa(unescape(encodeURIComponent(s))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
function _unb64url(s){s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';return decodeURIComponent(escape(atob(s)));}
function cloudLink(){
  const c=cloudConf();if(!c)return'';
  return location.origin+location.pathname+'#connect='+_b64url(JSON.stringify({c:c.cfg,s:c.space}));
}
// Verbindungslink (#connect=…) beim Start übernehmen
async function cloudHandleLink(){
  const m=location.hash.match(/^#connect=([\w-]+)/);if(!m)return;
  history.replaceState(null,'',location.pathname+location.search);
  let p=null;try{p=JSON.parse(_unb64url(m[1]));}catch(e){}
  if(!p||!p.c||!p.c.projectId||!p.s||String(p.s).length<32){showToast('Ungültiger Verbindungslink',{type:'err'});return;}
  const cur=cloudConf();
  if(cur&&cur.space===p.s&&cur.cfg.projectId===p.c.projectId)return;
  const ok=await uiConfirm(`Diesen Browser mit der gemeinsamen Datenbank „${p.c.projectId}“ verbinden?\n\nKonten und Daten kommen danach von dort – der bisherige Stand in diesem Browser wird ersetzt, sobald die Datenbank schon Daten enthält.`,{title:'Gemeinsame Datenbank',okText:'Verbinden'});
  if(!ok)return;
  _cloudRawSet(CLOUD_LS,JSON.stringify({cfg:p.c,space:String(p.s)}));
  _cloudRawSet(CLOUD_META_LS,null);
  location.reload();
  return new Promise(()=>{});
}
function renderCloudSettings(){
  if(!$('cloud-pan'))return;
  const c=cloudConf();
  show('cloud-off',!c);show('cloud-on',!!c);
  const map={off:['aus','var(--mu)'],connecting:['verbindet …','var(--wa)'],saving:['speichert …','var(--wa)'],ok:['verbunden · live','var(--gr)'],err:['Fehler','var(--re)']};
  const [txt,col]=c?(map[CLOUD.status]||map.off):map.off;
  const st=$('cloud-state');if(st){st.textContent=txt;st.style.color=col;}
  if(c){
    setOb('cloud-project',c.cfg.projectId);
    const s=$('cloud-status');if(s){s.textContent=txt+(CLOUD.err&&CLOUD.status==='err'?' – '+CLOUD.err:'');s.style.color=col;}
  }
}
async function cloudConnect(){
  if(!hasRole('admin'))return;
  const cfg=parseFirebaseConfig(gv('cloud-cfg'));
  if(!cfg){fieldError('cloud-cfg','Konfiguration nicht erkannt – den ganzen Block „firebaseConfig = {…}“ einfügen');return;}
  let space=gv('cloud-space').trim();
  if(space&&!/^[A-Za-z0-9_-]{32,128}$/.test(space)){fieldError('cloud-space','Mindestens 32 Zeichen (Buchstaben, Ziffern, - und _)');return;}
  const fresh=!space;
  if(fresh)space=Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
  const ok=await uiConfirm(fresh
    ?`Neuen Datenraum in „${cfg.projectId}“ anlegen und die Konten und Daten aller Orgas aus diesem Browser hochladen?`
    :`Mit dem bestehenden Datenraum in „${cfg.projectId}“ verbinden? Der Stand in diesem Browser wird durch den gemeinsamen ersetzt.`,
    {title:'Gemeinsame Datenbank',okText:'Verbinden'});
  if(!ok)return;
  auditLog('settings',`Gemeinsame Datenbank verbunden (${cfg.projectId})`);
  _cloudRawSet(CLOUD_LS,JSON.stringify({cfg,space}));
  // Neuer Datenraum: alle vorhandenen Stände gelten als neuer als die (leere) Datenbank
  const meta={};
  if(fresh)ORG_LIST.forEach(o=>CLOUD_SUFFIXES.forEach(s=>{const k=`${o.id}_${s}`;if(localStorage.getItem(k)!=null)meta[k]=Date.now();}));
  _cloudRawSet(CLOUD_META_LS,JSON.stringify(meta));
  location.reload();
}
async function cloudDisconnect(){
  const ok=await uiConfirm('Diesen Browser von der gemeinsamen Datenbank trennen? Der aktuelle Stand bleibt als Kopie im Browser, wird aber nicht mehr abgeglichen. Die Daten in der Datenbank bleiben erhalten.',{title:'Trennen',okText:'Trennen',danger:true});
  if(!ok)return;
  auditLog('settings','Gemeinsame Datenbank getrennt (nur dieser Browser)');
  await cloudFlush();
  _cloudRawSet(CLOUD_LS,null);_cloudRawSet(CLOUD_META_LS,null);
  location.reload();
}
Object.assign(ACTIONS,{
  'cloud-connect':cloudConnect,
  'cloud-disconnect':cloudDisconnect,
  'cloud-link':()=>copyText(cloudLink(),'Verbindungslink kopiert – nur an Vertrauenspersonen weitergeben')
});
