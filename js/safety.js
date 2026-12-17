// =====================================================================
// Sicherheit & Daten: automatische Sicherung, Papierkorb, Rechteübersicht,
// Sitzungen aller Accounts (Admin), „Nur mit Discord anmelden“.
// =====================================================================

// Zusätzliche Einträge für „Meine Aufgaben“ (von allen Modulen befüllt)
const TASK_SOURCES=[];
function extraTasks(){const out=[];TASK_SOURCES.forEach(f=>{try{out.push(...(f()||[]));}catch(e){console.warn('Aufgaben',e);}});return out;}

// ===================== (1) AUTOMATISCHE DATENSICHERUNG =====================
const AB_LOCAL_KEY=`${ORG_PREFIX}_autobackups_v1`,AB_LAST_KEY=`${ORG_PREFIX}_autobackup_last`;
const AB_KEEP_ONLINE=14,AB_KEEP_LOCAL=7;
function _abPath(day){return `orgs/${ORG_PREFIX}/backups${day?'/'+day:''}`;}
function _abData(){const d={};Object.keys(STORE_KEYS).forEach(k=>{if(canReadKey(k)&&!_deptMissing(k))d[k]=DB[k];});return d;}
async function _gz(str){
  if(typeof CompressionStream==='undefined')return null;
  const buf=new Uint8Array(await new Response(new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  let bin='';for(let i=0;i<buf.length;i+=0x8000)bin+=String.fromCharCode.apply(null,buf.subarray(i,i+0x8000));
  return btoa(bin);
}
async function _ungz(b64){
  const bin=atob(b64),buf=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)buf[i]=bin.charCodeAt(i);
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
function _abLocal(){try{return JSON.parse(localStorage.getItem(AB_LOCAL_KEY)||'[]')||[];}catch(e){return[];}}
async function abList(){
  if(FBMODE){
    const l=[];(await FBX.fs.getDocs(fbCol(_abPath()))).forEach(d=>{const x=d.data()||{};l.push({day:d.id,at:x.at,by:x.by,size:String(x.v||'').length});});
    return l.sort((a,b)=>b.day.localeCompare(a.day));
  }
  return _abLocal().map(x=>({day:x.day,at:x.at,by:x.by,size:JSON.stringify(x.data||{}).length})).sort((a,b)=>b.day.localeCompare(a.day));
}
async function abCreate(manual){
  if(!hasRole('leader'))return;
  const day=_isoDay(new Date()),data=_abData(),json=JSON.stringify(data);
  if(FBMODE){
    const z=await _gz(json).catch(()=>null),v=z||json;
    if(v.length>900000)throw new Error('Die Daten sind für eine Online-Sicherung zu groß – bitte „Backup herunterladen“ nutzen.');
    await FBX.fs.setDoc(fbDoc(_abPath(day)),{v,z:z?1:0,at:Date.now(),by:_me()});
    const l=await abList();
    for(const x of l.slice(AB_KEEP_ONLINE))await FBX.fs.deleteDoc(fbDoc(_abPath(x.day))).catch(()=>{});
  }else{
    let l=_abLocal().filter(x=>x.day!==day);l.unshift({day,at:Date.now(),by:_me(),data});l=l.slice(0,AB_KEEP_LOCAL);
    for(;;){try{localStorage.setItem(AB_LOCAL_KEY,JSON.stringify(l));break;}catch(e){if(l.length<=1)throw e;l.pop();}}
  }
  try{localStorage.setItem(AB_LAST_KEY,day);}catch(e){}
  if(manual)auditLog('settings','Datensicherung erstellt');
}
async function abAuto(){
  if(!_me()||!hasRole('leader'))return;
  const day=_isoDay(new Date());
  if(localStorage.getItem(AB_LAST_KEY)===day)return;
  try{
    if(FBMODE){const s=await FBX.fs.getDoc(fbDoc(_abPath(day)));if(s.exists()){localStorage.setItem(AB_LAST_KEY,day);return;}}
    await abCreate(false);
    if($('v-sec')&&$('v-sec').classList.contains('act'))renderBackups();
  }catch(e){console.warn('Automatische Sicherung',e.code||e.message||e);}
}
async function _abGet(day){
  if(FBMODE){
    const s=await FBX.fs.getDoc(fbDoc(_abPath(day)));if(!s.exists())return null;
    const x=s.data();return JSON.parse(x.z?await _ungz(x.v):x.v);
  }
  const b=_abLocal().find(x=>x.day===day);return b?b.data:null;
}
function _abFile(day,data){return{app:'fib-v2',version:2,mode:'online',org:ORG.id,exportedAt:new Date().toISOString(),exportedBy:_me(),data};}
async function abDownload(day){
  try{const d=await _abGet(day);if(!d){showToast('Sicherung nicht gefunden',{type:'err'});return;}
    _download(`${ORG.id}-sicherung-${day}.json`,_abFile(day,d));}catch(e){showToast('Sicherung nicht lesbar',{type:'err'});}
}
async function abRestore(day){
  if(!hasRole('leader'))return;
  if(!await uiConfirm(`Alle App-Daten (Klassifizierung, Berichte, Dienstzeiten, Termine …) auf den Stand vom ${_fmtDay(_parseDeDate(day))} zurücksetzen?\n\nDer aktuelle Stand wird vorher als Datei heruntergeladen. Konten und Einstellungen bleiben unverändert.`,{title:'Sicherung wiederherstellen',okText:'Wiederherstellen',danger:true}))return;
  let data;try{data=await _abGet(day);}catch(e){data=null;}
  if(!data){showToast('Sicherung nicht lesbar',{type:'err'});return;}
  _download(`${ORG.id}-vor-wiederherstellung-${_isoDay(new Date())}.json`,_abFile('',_abData()));
  const keys=Object.keys(data).filter(k=>STORE_KEYS[k]&&canWriteKey(k));
  try{
    if(FBMODE){const b=FBX.fs.writeBatch(FBX.db);keys.forEach(k=>b.set(fbDoc(fbp.data(k)),{v:JSON.stringify(data[k]),at:Date.now(),by:_me()}));await b.commit();keys.forEach(k=>{DB[k]=data[k];_publish(k);});}
    else{const st=_readLocalData(),d={...(st.data||{})};keys.forEach(k=>d[k]=data[k]);localStorage.setItem(_LOCAL_DATA_KEY,JSON.stringify({data:d,activity:st.activity||{}}));_applyLocalData(_readLocalData(),true);}
  }catch(e){console.error(e);showToast('Wiederherstellen fehlgeschlagen'+(e.code?` (${e.code})`:''),{type:'err'});return;}
  auditLog('settings',`Datensicherung vom ${day} wiederhergestellt (${keys.length} Bereiche)`);
  showToast(`Stand vom ${_fmtDay(_parseDeDate(day))} wiederhergestellt`);
}
async function abDelete(day){
  if(!await uiConfirm(`Sicherung vom ${_fmtDay(_parseDeDate(day))} löschen?`,{okText:'Löschen',danger:true}))return;
  if(FBMODE)await FBX.fs.deleteDoc(fbDoc(_abPath(day)));
  else localStorage.setItem(AB_LOCAL_KEY,JSON.stringify(_abLocal().filter(x=>x.day!==day)));
  renderBackups();
}
async function renderBackups(){
  const box=$('sec-backups');if(!box)return;
  let l;try{l=await abList();}catch(e){box.innerHTML='<li class="empty">Sicherungen nicht lesbar – Firestore-Regeln aktualisiert?</li>';return;}
  box.innerHTML=l.length?l.map(b=>`<li><span class="activity-icon"><i class="ti ti-database"></i></span>
    <span class="activity-text"><span class="strong">${esc(_fmtDay(_parseDeDate(b.day)))}</span><span class="muted small">${esc(fmtDateTime(b.at))} · ${esc(b.by||'')} · ${Math.max(1,Math.round(b.size/1024))} KB</span></span>
    <span class="brow"><button class="btn sm ghost" data-action="ab-dl" data-arg="${esc(b.day)}" title="Herunterladen" aria-label="Herunterladen"><i class="ti ti-download"></i></button>
    <button class="btn sm" data-action="ab-restore" data-arg="${esc(b.day)}"><i class="ti ti-restore"></i> Wiederherstellen</button>
    <button class="btn sm ghost" data-action="ab-del" data-arg="${esc(b.day)}" title="Löschen" aria-label="Sicherung löschen"><i class="ti ti-trash"></i></button></span></li>`).join('')
    :'<li class="empty">Noch keine Sicherung – die erste entsteht automatisch beim nächsten Login der Leaderschaft.</li>';
}

// ===================== (2) PAPIERKORB =====================
const TRASH_KEY=`${ORG_PREFIX}_trash_v1`,TRASH_DAYS=30;
const TRASH_SKIP=new Set(['hist','maOrder','examRes','hrlog']);
function _trashName(it){return String(it.title||(it.name&&it.text?`${it.name} – ${it.text}`:it.name)||it.label||it.text||it.q||(it.nr?'#'+it.nr:'')||it.id||'').replace(/\s+/g,' ').slice(0,80);}
function _trashLocal(){try{return JSON.parse(localStorage.getItem(TRASH_KEY)||'[]')||[];}catch(e){return[];}}
async function trashAdd(key,item){
  const lbl=((typeof AREA_LABELS!=='undefined'&&AREA_LABELS[key])||[key])[0];
  const e={key,label:`${lbl}: ${_trashName(item)}`.slice(0,200),v:JSON.stringify(item),at:Date.now(),by:_me()};
  try{
    if(FBMODE){if(e.v.length<=100000)await FBX.fs.addDoc(fbCol(`orgs/${ORG_PREFIX}/trash`),e);}
    else{const l=_trashLocal();l.unshift({id:_uid('t'),...e});localStorage.setItem(TRASH_KEY,JSON.stringify(l.filter(x=>x.at>Date.now()-TRASH_DAYS*_DAY).slice(0,300)));}
  }catch(err){console.warn('Papierkorb',err.code||err);}
}
// Jede Änderung prüfen: Einträge mit ID, die dabei verschwinden, landen im Papierkorb
const _localMutateBase=localMutate;
localMutate=async function(key,fn,auditText){
  const watch=!TRASH_SKIP.has(key)&&Array.isArray(DB[key]);
  const before=watch?DB[key].filter(x=>x&&typeof x==='object'&&x.id!=null):null;
  const res=await _localMutateBase(key,fn,auditText);
  if(before&&before.length&&Array.isArray(res)){
    const now=new Set(res.map(x=>x&&x.id));
    const gone=before.filter(x=>!now.has(x.id));
    if(gone.length&&gone.length<=5)gone.forEach(it=>trashAdd(key,it));
  }
  return res;
};
async function trashList(){
  const lim=Date.now()-TRASH_DAYS*_DAY;
  if(FBMODE){
    const l=[];(await FBX.fs.getDocs(fbCol(`orgs/${ORG_PREFIX}/trash`))).forEach(d=>l.push({id:d.id,...d.data()}));
    l.filter(x=>x.at<lim).forEach(x=>FBX.fs.deleteDoc(fbDoc(`orgs/${ORG_PREFIX}/trash/${x.id}`)).catch(()=>{}));
    return l.filter(x=>x.at>=lim).sort((a,b)=>b.at-a.at);
  }
  return _trashLocal().filter(x=>x.at>=lim).sort((a,b)=>b.at-a.at);
}
async function trashDelete(id,silent){
  if(!silent&&!await uiConfirm('Diesen Eintrag endgültig löschen?',{okText:'Endgültig löschen',danger:true}))return;
  if(FBMODE)await FBX.fs.deleteDoc(fbDoc(`orgs/${ORG_PREFIX}/trash/${id}`));
  else localStorage.setItem(TRASH_KEY,JSON.stringify(_trashLocal().filter(x=>x.id!==id)));
  renderTrash();
}
async function trashRestore(id){
  const e=(await trashList()).find(x=>x.id===id);if(!e)return;
  if(!STORE_KEYS[e.key]||!canWriteKey(e.key)){showToast('Keine Berechtigung für diesen Bereich',{type:'err'});return;}
  let item;try{item=JSON.parse(e.v);}catch(_){showToast('Eintrag beschädigt',{type:'err'});return;}
  let added=false;
  await _localMutateBase(e.key,l=>{l=Array.isArray(l)?l:[];if(l.some(x=>x&&x.id===item.id))return undefined;l.push(item);added=true;return l;},`Aus dem Papierkorb wiederhergestellt: ${e.label}`);
  await trashDelete(id,true);
  showToast(added?'Wiederhergestellt':'War schon wieder vorhanden',{type:added?'ok':'info'});
}
async function trashEmpty(){
  const l=await trashList();if(!l.length)return;
  if(!await uiConfirm(`Alle ${l.length} Einträge im Papierkorb endgültig löschen?`,{okText:'Papierkorb leeren',danger:true}))return;
  if(FBMODE)await Promise.all(l.map(x=>FBX.fs.deleteDoc(fbDoc(`orgs/${ORG_PREFIX}/trash/${x.id}`)).catch(()=>{})));
  else localStorage.removeItem(TRASH_KEY);
  auditLog('settings',`Papierkorb geleert (${l.length} Einträge)`);renderTrash();
}
async function renderTrash(){
  const box=$('sec-trash');if(!box)return;
  let l;try{l=await trashList();}catch(e){box.innerHTML='<li class="empty">Papierkorb nicht lesbar – Firestore-Regeln aktualisiert?</li>';return;}
  setOb('sec-trash-count',l.length?String(l.length):'');
  box.innerHTML=l.length?l.map(t=>{const [,icon]=((typeof AREA_LABELS!=='undefined'&&AREA_LABELS[t.key])||['','ti-point']);
    return`<li><span class="activity-icon"><i class="ti ${icon}"></i></span><span class="activity-text"><span class="strong">${esc(t.label)}</span>
    <span class="muted small">gelöscht ${esc(timeAgo(t.at))} von ${esc(t.by||'?')} · noch ${Math.max(0,Math.ceil((t.at+TRASH_DAYS*_DAY-Date.now())/_DAY))} Tage</span></span>
    <span class="brow"><button class="btn sm" data-action="trash-restore" data-arg="${esc(t.id)}"><i class="ti ti-restore"></i> Wiederherstellen</button>
    <button class="btn sm ghost" data-action="trash-del" data-arg="${esc(t.id)}" title="Endgültig löschen" aria-label="Endgültig löschen"><i class="ti ti-trash-x"></i></button></span></li>`;}).join('')
    :'<li class="empty">Der Papierkorb ist leer.</li>';
}

// ===================== (3) RECHTEÜBERSICHT + (4) SITZUNGEN ALLER ACCOUNTS =====================
let _secAcc=[],_secSess={};
async function _secLoad(){
  await initLocalMode();
  const us=await LOCAL.storeApi.getDocs(LOCAL.storeApi.collection(LOCAL.db,'fib_users'));
  _secAcc=[];us.forEach(d=>_secAcc.push({username:d.id,...d.data()}));
  _secAcc.sort((a,b)=>a.username.localeCompare(b.username));
  _secSess={};
  await Promise.all(_secAcc.map(async a=>{try{_secSess[a.username]=await _sessGet(a.username);}catch(e){_secSess[a.username]=null;}}));
}
function _lastSeen(u){const d=_secSess[u];return d&&(d.list||[]).length?Math.max(...d.list.map(x=>x.last||0)):0;}
function secWarnings(){
  const w=[],known=new Set(orgRoles().map(r=>r[0]).concat(typeof HR_PERMS!=='undefined'?HR_PERMS.map(p=>p[0]):[]));
  const admins=_secAcc.filter(a=>(a.roles||[]).includes('admin')),leaders=_secAcc.filter(a=>(a.roles||[]).includes('leader'));
  if(admins.length>3)w.push(['warn',`${admins.length} Accounts haben Admin-Rechte – möglichst wenige Admins vergeben.`]);
  if(!leaders.length)w.push(['info','Niemand hat die Rolle „Leaderschaft“. Ohne sie kann nur ein Admin Sicherungen und den Papierkorb nutzen.']);
  _secAcc.forEach(a=>{
    const r=a.roles||[],u=a.username;
    if(a.disabled&&r.length)w.push(['warn',`„${u}“ ist gesperrt, hat aber noch Rollen (${r.join(', ')}).`]);
    const unk=r.filter(x=>!known.has(x));if(unk.length)w.push(['warn',`„${u}“ hat unbekannte Rollen: ${unk.join(', ')} (z. B. Abteilung entfernt).`]);
    if(r.includes('hr')&&r.some(x=>x.startsWith('hr:')))w.push(['info',`„${u}“ hat „HR (alles)“ und zusätzlich einzelne HR-Rechte – die einzelnen sind überflüssig.`]);
    if((r.includes('admin')||r.includes('leader'))){const ls=_lastSeen(u);if(!ls||ls<Date.now()-30*_DAY)w.push(['warn',`„${u}“ hat ${r.includes('admin')?'Admin':'Leaderschaft'}-Rechte, war aber ${ls?'seit '+timeAgo(ls).replace(/^vor /,''):'noch nie (laut Sitzungen)'} nicht aktiv.`]);}
    if(a.mustChange)w.push(['info',`„${u}“ hat noch ein temporäres Passwort.`]);
  });
  return w;
}
function _permLabel(r){return(orgRoles().find(x=>x[0]===r)||[])[1]||r;}
function renderRightsMatrix(){
  const box=$('sec-matrix'),wb=$('sec-warn');if(!box)return;
  const roles=orgRoles();
  const cell=(a,r)=>{const my=a.roles||[];
    if(my.includes(r))return'<td class="center ok-text" title="hat die Rolle"><i class="ti ti-check"></i></td>';
    if(r==='hr'&&my.some(x=>x.startsWith('hr:')))return`<td class="center warn-text small" title="${esc(my.filter(x=>x.startsWith('hr:')).join(', '))}">teilw.</td>`;
    if(r!=='admin'&&(my.includes('leader')||my.includes('admin')))return'<td class="center muted" title="über Leaderschaft/Admin"><i class="ti ti-point"></i></td>';
    return'<td></td>';};
  box.innerHTML=`<table class="tbl matrix"><thead><tr><th>Account</th>${roles.map(([k,l])=>`<th class="center" title="${esc(l)}"><span class="vlabel">${esc(l)}</span></th>`).join('')}</tr></thead>
    <tbody>${_secAcc.map(a=>`<tr${a.disabled?' class="muted"':''}><td class="strong">${esc(a.username)}${a.disabled?' <span class="role-tag">gesperrt</span>':''}</td>${roles.map(([k])=>cell(a,k)).join('')}</tr>`).join('')}</tbody></table>`;
  const w=secWarnings();
  if(wb)wb.innerHTML=w.length?w.map(([t,x])=>`<li class="${t==='warn'?'rem late':''}"><span class="activity-icon"><i class="ti ti-${t==='warn'?'alert-triangle':'info-circle'}"></i></span><span class="activity-text"><span>${esc(x)}</span></span></li>`).join(''):'<li class="empty"><i class="ti ti-circle-check"></i> Keine Auffälligkeiten.</li>';
}
function _sessListHtml(u,d,withAll){
  const list=((d&&d.list)||[]).slice().sort((a,b)=>b.last-a.last);
  if(!list.length)return'<li class="empty small">Keine aktiven Sitzungen.</li>';
  return list.map(s=>`<li><span class="activity-icon"><i class="ti ti-${/Android|iOS/.test(s.dev)?'device-mobile':'device-laptop'}"></i></span>
    <span class="activity-text"><span class="strong">${withAll?esc(u)+' · ':''}${esc(s.dev)}${s.id===_sid()&&u===_me()?' <span class="role-tag ok">dieses Gerät</span>':''}</span><span class="muted small">${esc(s.org||'')} · aktiv ${esc(timeAgo(s.last))} · seit ${esc(fmtDateTime(s.at))}</span></span>
    ${s.id===_sid()&&u===_me()?'':`<button class="btn sm ghost" data-action="adm-sess-revoke" data-arg="${esc(u)}|${esc(s.id)}">Abmelden</button>`}</li>`).join('');
}
function renderAllSessions(){
  const box=$('sec-sessions');if(!box)return;
  const rows=_secAcc.filter(a=>((_secSess[a.username]||{}).list||[]).length);
  box.innerHTML=rows.length?rows.map(a=>`<div class="sess-acc"><div class="sess-acc-h"><span class="strong">${esc(a.username)}</span><span class="muted small">${(_secSess[a.username].list||[]).length} Sitzung(en)</span><span class="grow"></span>
    <button class="btn sm danger" data-action="adm-sess-all" data-arg="${esc(a.username)}"><i class="ti ti-logout"></i> Überall abmelden</button></div>
    <ul class="activity">${_sessListHtml(a.username,_secSess[a.username],false)}</ul></div>`).join(''):'<div class="empty">Keine aktiven Sitzungen gefunden.</div>';
}
async function admSessRevoke(u,ids,all){
  if(!hasRole('admin'))return;
  if(!ids){const d=await _sessGet(u);ids=(d.list||[]).map(x=>x.id).filter(x=>!(u===_me()&&x===_sid()));}
  if(!ids.length){showToast('Keine Sitzungen',{type:'info'});return;}
  if(!await uiConfirm(all?`„${u}“ auf allen Geräten abmelden (${ids.length} Sitzung${ids.length>1?'en':''})?`:`Diese Sitzung von „${u}“ beenden?`,{okText:'Abmelden',danger:true}))return;
  try{const d=await _sessGet(u);d.revoked=[...new Set([...(d.revoked||[]),...ids])];d.list=(d.list||[]).filter(x=>!ids.includes(x.id));await _sessPut(u,d);_secSess[u]=d;}
  catch(e){showToast('Abmelden fehlgeschlagen'+(e.code?` (${e.code})`:''),{type:'err'});return;}
  auditLog('login',`${ids.length} Sitzung(en) von „${u}“ beendet (Admin)`);
  showToast('Abgemeldet – wirkt spätestens in wenigen Minuten');
  renderAllSessions();renderPmSessions(u);
}
async function renderPmSessions(u){
  const box=$('pm-sessions');if(!box||!hasRole('admin'))return;
  if(u&&_pmUser&&_pmUser.username!==u)return;
  u=u||(_pmUser&&_pmUser.username);if(!u)return;
  box.innerHTML='<li class="empty small">Lade …</li>';
  let d;try{d=await _sessGet(u);}catch(e){box.innerHTML='<li class="empty small">Nicht lesbar.</li>';return;}
  box.innerHTML=_sessListHtml(u,d,false);
  show('pm-sess-all',!!(d.list||[]).length);
}
const _openProfileModalBase=openProfileModal;
openProfileModal=function(username){_openProfileModalBase(username);renderPmSessions(username);};

async function renderSec(){
  renderBackups();renderTrash();
  if(!hasRole('admin'))return;
  const m=$('sec-matrix');if(m)m.innerHTML='<div class="empty">Lade Accounts …</div>';
  try{await _secLoad();}catch(e){console.warn(e);if(m)m.innerHTML='<div class="empty err-text">Accounts konnten nicht geladen werden.</div>';return;}
  renderRightsMatrix();renderAllSessions();
}

// ===================== (5) NUR MIT DISCORD ANMELDEN =====================
let _dcNeedLink=false;
const _completeLoginBase=completeLogin;
completeLogin=async function(){
  _dcNeedLink=false;
  if(ORG.discordOnly&&!hasRole('admin')&&typeof dcLinksOf==='function'){
    const via=localStorage.getItem('portal_login_via')||'';
    let links=[];try{links=await dcLinksOf(currentUser);}catch(e){links=[];}
    if(links.length&&via!=='discord'){
      auditLog('login',`Passwort-Anmeldung abgelehnt (nur Discord erlaubt)`);
      await doLogout();
      loginError(`In ${ORG.short} ist nur die Anmeldung mit Discord erlaubt. Bitte „Mit Discord anmelden“ verwenden.`);
      return;
    }
    _dcNeedLink=!links.length;
  }
  await _completeLoginBase();
  if(_dcNeedLink)setTimeout(()=>showToast(`${ORG.short} nutzt die Anmeldung mit Discord – bitte unter „Mein Profil“ Discord verknüpfen.`,{type:'info'}),1200);
};
TASK_SOURCES.push(()=>_dcNeedLink?[{icon:'ti-brand-discord',text:'Discord verknüpfen',sub:`${ORG.short} erlaubt bald nur noch die Anmeldung mit Discord`,late:true,action:'dc-link',btn:'Verknüpfen'}]:[]);

function safetyAfterLogin(){setTimeout(abAuto,15000);}

Object.assign(VIEW_ENTER,{sec:renderSec});
Object.assign(VIEW_TITLES,{sec:'Sicherheit & Daten'});
Object.assign(ACTIONS,{
  'ab-now':async()=>{try{await abCreate(true);showToast('Sicherung erstellt');}catch(e){showToast(e.message||'Sicherung fehlgeschlagen',{type:'err'});}renderBackups();},
  'ab-dl':d=>abDownload(d),'ab-restore':d=>abRestore(d),'ab-del':d=>abDelete(d),
  'trash-restore':id=>trashRestore(id),'trash-del':id=>trashDelete(id),'trash-empty':trashEmpty,
  'sec-refresh':renderSec,
  'adm-sess-revoke':arg=>{const i=arg.indexOf('|');admSessRevoke(arg.slice(0,i),[arg.slice(i+1)],false);},
  'adm-sess-all':u=>admSessRevoke(u,null,true),
  'pm-sess-all':()=>{if(_pmUser)admSessRevoke(_pmUser.username,null,true);}
});
