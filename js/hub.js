// =====================================================================
// Startseite – Erweiterungen: öffentliche Orga-Infos & Rekrutierung,
// Bewerben ohne Login, Neuigkeiten je Orga, „Mein Überblick“, Favoriten,
// Fahndungs-Ticker, Wartungsmodus, Neustart-Countdown.
//
// Gespeichert: orgs/<orga>/meta/public (lokal <orga>_public_v1),
// orgs/<orga>/pubapps/* (lokal <orga>_pubapps_v1), Wartung/Neustarts in portal/hub.
// =====================================================================

const HUBX={pub:{},sum:{},wanted:null,loading:false};
const DISCORD_INVITE_RE=/^https:\/\/(discord\.gg|(www\.)?discord(app)?\.com\/invite)\/[\w-]{2,40}$/;
function _hx(k,f){try{const v=JSON.parse(localStorage.getItem(k)||'null');return v==null?f:v;}catch(e){return f;}}

// ===================== FAVORITEN =====================
function hubFavs(){const l=_hx('portal_favs',[]);return Array.isArray(l)?l:[];}
function toggleFav(id){
  const s=new Set(hubFavs());if(s.has(id))s.delete(id);else s.add(id);
  try{localStorage.setItem('portal_favs',JSON.stringify([...s]));}catch(e){}
  renderOrgPicker();showToast(s.has(id)?`${ORG_BY_ID[id].short} als Favorit oben angeheftet`:'Favorit entfernt');
}

// ===================== WARTUNGSMODUS =====================
function maintOf(id){const m=(hubRead().maint||{})[id];if(!m||!m.on)return null;if(m.until&&m.until<Date.now())return null;return m;}
let _maintId='';
function pickMaint(id){
  const o=ORG_BY_ID[id];if(!o||!PICK.admin)return;_maintId=id;
  const m=maintOf(id)||{};
  setOb('maint-org',`${o.name} (${o.short})`);
  sv2('maint-text',m.text||'Die Organisation wird gerade überarbeitet. Bitte später erneut versuchen.');
  sv2('maint-until',m.until?_dtLocal(m.until):'');
  show('maint-off',!!maintOf(id));
  openModal('maint-modal');
}
async function maintSave(on){
  const id=_maintId;if(!id)return;
  const until=gv('maint-until')?new Date(gv('maint-until')).getTime():0;
  if(on&&until&&until<Date.now()){fieldError('maint-until','Der Zeitpunkt liegt in der Vergangenheit');return;}
  const all={...(hubRead().maint||{})};
  if(on)all[id]={on:true,text:gv('maint-text').trim().slice(0,300),until,at:Date.now(),by:PICK.me||''};else delete all[id];
  try{await hubSave({maint:all});}catch(e){showToast('Speichern fehlgeschlagen: '+(e.code||e.message),{type:'err'});return;}
  closeModalById('maint-modal');renderOrgPicker();
  showToast(on?`${ORG_BY_ID[id].short} ist im Wartungsmodus – nur Admins kommen hinein`:`Wartung für ${ORG_BY_ID[id].short} beendet`);
}
// In der Orga: während der Wartung kommen nur Admins hinein
const _completeLoginHub=completeLogin;
completeLogin=async function(){
  if(FBMODE){try{await hubFetch();}catch(e){}}
  const m=maintOf(ORG.id);
  if(m&&!hasRole('admin')){
    await doLogout();
    loginError(`${ORG.short} ist gerade im Wartungsmodus. ${m.text||''}${m.until?` Voraussichtlich bis ${fmtDateTime(m.until)}.`:''}`);
    return;
  }
  await _completeLoginHub();
  if(m)setTimeout(()=>showToast(`Wartungsmodus aktiv – nur Admins sehen ${ORG.short} gerade`,{type:'info'}),800);
};

// ===================== NEUSTART-COUNTDOWN =====================
function parseRestarts(txt){
  const parts=String(txt||'').split(/[,;\s]+/).map(x=>x.trim()).filter(Boolean),out=[];
  for(const p of parts){const m=p.match(/^(\d{1,2})[:.](\d{2})$/)||p.match(/^(\d{1,2})$/);if(!m)return null;
    const h=+m[1],mi=+(m[2]||0);if(h>23||mi>59)return null;out.push(`${String(h).padStart(2,'0')}:${String(mi).padStart(2,'0')}`);}
  return [...new Set(out)].sort().slice(0,12);
}
function nextRestart(){
  const l=parseRestarts(hubRead().restarts)||[];if(!l.length)return null;
  const now=new Date();let best=null;
  l.forEach(t=>{const [h,m]=t.split(':').map(Number);const d=new Date(now);d.setHours(h,m,0,0);if(d<=now)d.setDate(d.getDate()+1);if(!best||d<best.at)best={at:d,t};});
  return best;
}
function renderRestart(){
  const el=$('org-restart');if(!el)return;
  const n=nextRestart();if(!n){el.hidden=true;return;}
  const min=Math.max(0,Math.round((n.at-Date.now())/60000)),h=Math.floor(min/60),mm=min%60;
  el.hidden=false;el.classList.toggle('soon',min<=15);
  el.innerHTML=`<i class="ti ti-refresh"></i> <span>Server-Neustart ${min<1?'jetzt':`in ${h?h+' Std. ':''}${mm} Min.`} <span class="muted">(${esc(n.t)} Uhr)</span></span>`;
}
setInterval(()=>{const s=$('org-screen');if(s&&!s.hidden)renderRestart();},30000);

// ===================== ÖFFENTLICHE INFOS & REKRUTIERUNG =====================
async function pubLoad(){
  if(FBMODE){
    await initFirebaseMode();
    await Promise.all(ORG_LIST.map(async o=>{try{const s=await FBX.fs.getDoc(fbDoc(`orgs/${o.id}/meta/public`));HUBX.pub[o.id]=s.exists()?s.data():null;}catch(e){HUBX.pub[o.id]=null;}}));
  }else ORG_LIST.forEach(o=>{HUBX.pub[o.id]=_hx(`${o.id}_public_v1`,null);});
}
function pubOf(id){return HUBX.pub[id]||{};}
function pubCanEdit(id){return PICK.admin||(PICK.roles[id]||[]).includes('leader');}
function _recruitChip(id){const r=pubOf(id).recruit;
  return r==='open'?'<span class="org-chip ok"><i class="ti ti-user-plus"></i> Bewerbungen offen</span>':r==='closed'?'<span class="org-chip"><i class="ti ti-user-off"></i> Bewerbungsstopp</span>':'';}
function hubRowChips(o){
  const s=HUBX.sum[o.id],n=s?s.badge:0,m=maintOf(o.id);
  return `${m?'<span class="org-chip warn"><i class="ti ti-tool"></i> Wartung</span>':''}${_recruitChip(o.id)}${n?`<span class="org-badge" title="${esc(s.badgeTitle)}">${n} neu</span>`:''}`;
}
function hubRowActs(o){
  const fav=hubFavs().includes(o.id);
  return `<button type="button" class="btn sm icon ghost org-fav${fav?' on':''}" data-action="pick-fav" data-arg="${o.id}" title="${fav?'Favorit entfernen':'Als Favorit oben anheften'}" aria-label="${esc(o.short)} ${fav?'nicht mehr als Favorit':'als Favorit'}" aria-pressed="${fav}"><i class="ti ti-star${fav?'-filled':''}"></i></button>
    <button type="button" class="btn sm icon ghost" data-action="pick-info" data-arg="${o.id}" title="Infos &amp; Bewerbung" aria-label="Infos zu ${esc(o.short)}"><i class="ti ti-info-circle"></i></button>`;
}
let _infoId='';
function orgInfoOpen(id){
  const o=ORG_BY_ID[id];if(!o)return;_infoId=id;
  const p=pubOf(id),m=maintOf(id),body=$('orginfo-body');if(!body)return;
  const has=p.desc||p.lead||p.req||p.discord;
  body.innerHTML=`<div class="oi-head" style="--c:${o.color}"><span class="org-mark${o.logo?' has-logo':''}">${o.logo?`<img class="org-logo" src="${esc(o.logo)}" alt="">`:`<i class="ti ${o.icon}"></i>`}</span>
      <div><h2 id="orginfo-h">${esc(o.name)}</h2><div class="oi-chips">${_recruitChip(id)}${m?'<span class="org-chip warn"><i class="ti ti-tool"></i> Wartung</span>':''}<span class="muted small">${o.ranks.length} Ränge · ${(o.dashDepts||[]).length} Abteilungen</span></div></div></div>
    ${p.desc?`<p class="oi-desc">${esc(p.desc).replace(/\n/g,'<br>')}</p>`:''}
    ${p.lead?`<div class="oi-row"><span class="fl">Leitung</span><span>${esc(p.lead)}</span></div>`:''}
    ${p.req?`<div class="oi-row"><span class="fl">Voraussetzungen</span><span>${esc(p.req).replace(/\n/g,'<br>')}</span></div>`:''}
    ${!has?`<p class="muted small">Für diese Organisation sind noch keine Infos hinterlegt.</p>`:''}
    ${(o.dashDepts||[]).length?`<div class="oi-row"><span class="fl">Abteilungen</span><span class="oi-tags">${o.dashDepts.map(d=>`<span class="role-tag">${esc(d[1])}</span>`).join('')}</span></div>`:''}`;
  const dc=$('orginfo-dc');if(dc){dc.hidden=!(p.discord&&DISCORD_INVITE_RE.test(p.discord));if(!dc.hidden)dc.href=p.discord;}
  show('orginfo-apply',p.recruit==='open'&&!m);
  show('orginfo-edit',pubCanEdit(id));
  openModal('orginfo-modal');
}
function orgPubEdit(){
  const id=_infoId,o=ORG_BY_ID[id];if(!o||!pubCanEdit(id))return;const p=pubOf(id);
  setOb('orgpub-org',o.name);
  sv2('op-recruit',p.recruit||'');sv2('op-desc',p.desc||'');sv2('op-lead',p.lead||'');sv2('op-req',p.req||'');sv2('op-discord',p.discord||'');
  closeModalById('orginfo-modal');openModal('orgpub-modal');
}
async function orgPubSave(){
  const id=_infoId;if(!id||!pubCanEdit(id))return;
  const d={recruit:['open','closed'].includes(gv('op-recruit'))?gv('op-recruit'):'',desc:gv('op-desc').trim().slice(0,1500),lead:gv('op-lead').trim().slice(0,200),
    req:gv('op-req').trim().slice(0,800),discord:gv('op-discord').trim(),at:Date.now(),by:PICK.me||''};
  if(d.discord&&!DISCORD_INVITE_RE.test(d.discord)){fieldError('op-discord','Einladungslink wie https://discord.gg/abc123');return;}
  try{
    if(FBMODE){await initFirebaseMode();await FBX.fs.setDoc(fbDoc(`orgs/${id}/meta/public`),d);}
    else localStorage.setItem(`${id}_public_v1`,JSON.stringify(d));
  }catch(e){showToast('Speichern fehlgeschlagen'+(e.code?` (${e.code})`:''),{type:'err'});return;}
  HUBX.pub[id]=d;closeModalById('orgpub-modal');renderOrgPicker();showToast('Infos gespeichert');
}

// ===================== BEWERBEN OHNE LOGIN =====================
function applyOpen(id){
  id=id||_infoId;const o=ORG_BY_ID[id];if(!o)return;_infoId=id;
  if(pubOf(id).recruit!=='open'){showToast('Diese Organisation nimmt gerade keine Bewerbungen an',{type:'info'});return;}
  const last=+(localStorage.getItem('portal_apply_'+id)||0);
  if(Date.now()-last<30*60000){closeModalById('orginfo-modal');uiAlert('Du hast dich gerade erst beworben. Die Personalabteilung meldet sich bei dir – bitte etwas Geduld.',{title:'Bewerbung schon abgeschickt'});return;}
  setOb('apply-org',o.name);
  ['ap-name','ap-pass','ap-phone','ap-discord','ap-note','ap-web'].forEach(k=>sv2(k,''));
  closeModalById('orginfo-modal');openModal('apply-modal');setTimeout(()=>$('ap-name').focus(),50);
}
async function applySend(){
  const id=_infoId;if(!id)return;
  if(!requireFields([['ap-name','Vor- und Nachname (im Spiel) eingeben'],['ap-discord','Discord-Name eingeben, damit man dich erreicht']]))return;
  if(gv('ap-web')){closeModalById('apply-modal');return;}   // Spam-Falle
  const a={name:gv('ap-name').trim().slice(0,60),pass:gv('ap-pass').trim().slice(0,20),phone:gv('ap-phone').trim().slice(0,30),
    discord:gv('ap-discord').trim().slice(0,60),note:gv('ap-note').trim().slice(0,1500),at:Date.now()};
  try{
    if(FBMODE){await initFirebaseMode();await FBX.fs.addDoc(fbCol(`orgs/${id}/pubapps`),a);}
    else{const l=_hx(`${id}_pubapps_v1`,[]);l.push({id:'pa'+Date.now().toString(36),...a});localStorage.setItem(`${id}_pubapps_v1`,JSON.stringify(l.slice(-200)));}
  }catch(e){console.warn('Bewerbung',e);showToast('Senden fehlgeschlagen'+(e.code==='permission-denied'?' – Bewerbungen sind gerade geschlossen':''),{type:'err'});return;}
  try{localStorage.setItem('portal_apply_'+id,String(Date.now()));}catch(e){}
  closeModalById('apply-modal');
  uiAlert(`Danke, ${a.name}! Deine Bewerbung bei ${ORG_BY_ID[id].short} ist eingegangen. Die Personalabteilung meldet sich über Discord (${a.discord}).`,{title:'Bewerbung abgeschickt'});
}
// --- In der Orga: Online-Bewerbungen bei „Bewerbungen“ ---
let PUBAPPS=[];
async function pubAppsLoad(){
  if(!hasRole('hr:ein')){PUBAPPS=[];return;}
  if(FBMODE){const l=[];(await FBX.fs.getDocs(fbCol(`orgs/${ORG_PREFIX}/pubapps`))).forEach(d=>l.push({id:d.id,...d.data()}));PUBAPPS=l;}
  else PUBAPPS=_hx(`${ORG_PREFIX}_pubapps_v1`,[]);
  PUBAPPS.sort((a,b)=>b.at-a.at);
}
async function _pubAppRemove(id){
  if(FBMODE)await FBX.fs.deleteDoc(fbDoc(`orgs/${ORG_PREFIX}/pubapps/${id}`));
  else localStorage.setItem(`${ORG_PREFIX}_pubapps_v1`,JSON.stringify(_hx(`${ORG_PREFIX}_pubapps_v1`,[]).filter(x=>x.id!==id)));
  PUBAPPS=PUBAPPS.filter(x=>x.id!==id);
}
async function renderPubApps(reload){
  const pan=$('app-pub'),box=$('app-pub-list');if(!pan||!box)return;
  if(reload!==false){try{await pubAppsLoad();}catch(e){console.warn('Online-Bewerbungen',e.code||e);PUBAPPS=[];}}
  pan.hidden=!PUBAPPS.length;
  box.innerHTML=PUBAPPS.map(a=>`<li><span class="activity-icon"><i class="ti ti-mail-opened"></i></span><span class="activity-text"><span class="strong">${esc(a.name)}</span>
    <span class="muted small">${[a.pass&&'Pass '+esc(a.pass),a.phone&&'Tel. '+esc(a.phone),a.discord&&'Discord '+esc(a.discord)].filter(Boolean).join(' · ')} · ${esc(timeAgo(a.at))}</span>
    ${a.note?`<span class="small">${esc(a.note).replace(/\n/g,'<br>')}</span>`:''}</span>
    <span class="ev-tools"><button class="btn sm ok" data-action="pubapp-take" data-arg="${esc(a.id)}"><i class="ti ti-check"></i> Übernehmen</button><button class="btn sm ghost" data-action="pubapp-drop" data-arg="${esc(a.id)}">Verwerfen</button></span></li>`).join('');
  if(typeof renderTasks==='function')renderTasks();
}
async function pubAppTake(id){
  const a=PUBAPPS.find(x=>x.id===id);if(!a)return;
  await localMutate('apps',l=>{l.unshift({id:_uid('b'),at:a.at||Date.now(),by:'online',status:APP_STATUS[0],hist:[{at:Date.now(),by:_me(),s:APP_STATUS[0]}],
    name:a.name,pass:a.pass||'',phone:a.phone||'',discord:a.discord||'',note:`[Online-Bewerbung] ${a.note||''}`.trim()});return l;},`Online-Bewerbung übernommen: ${a.name}`);
  try{await _pubAppRemove(id);}catch(e){console.warn(e);}
  renderPubApps(false);showToast('Bewerbung übernommen');
}
async function pubAppDrop(id){
  const a=PUBAPPS.find(x=>x.id===id);if(!a)return;
  if(!await uiConfirm(`Online-Bewerbung von „${a.name}“ verwerfen?`,{okText:'Verwerfen',danger:true}))return;
  try{await _pubAppRemove(id);}catch(e){showToast('Fehlgeschlagen',{type:'err'});return;}
  auditLog('data',`Online-Bewerbung verworfen: ${a.name}`);renderPubApps(false);
}
TASK_SOURCES.push(()=>PUBAPPS.length&&hasRole('hr:ein')?[{icon:'ti-mail-opened',text:`${PUBAPPS.length} neue Online-Bewerbung${PUBAPPS.length>1?'en':''}`,sub:'Über die Startseite eingegangen',action:'nav',arg:'apps',btn:'Ansehen'}]:[]);

// ===================== NEUIGKEITEN JE ORGA & MEIN ÜBERBLICK =====================
async function _orgData(id,keys){
  if(!FBMODE){const d=(_hx(`${id}_local_data_v1`,{}).data)||{};const o={};keys.forEach(k=>o[k]=d[k]);return o;}
  const o={};
  await Promise.all(keys.map(async k=>{try{const s=await FBX.fs.getDoc(fbDoc(`orgs/${id}/data/${k}`));o[k]=s.exists()?JSON.parse(s.data().v):undefined;}catch(e){o[k]=undefined;}}));
  return o;
}
function _evTsOf(e){const m=String(e.date||'').match(/^(\d{4})-(\d{2})-(\d{2})/);if(!m)return 0;const [h,mi]=String(e.time||'00:00').split(':');return new Date(+m[1],+m[2]-1,+m[3],+h||0,+mi||0).getTime();}
async function memberLoad(){
  const me=PICK.me;HUBX.sum={};if(!me)return;
  const ids=[...PICK.mine].filter(id=>PICK.sessions[id]);
  const today=new Date();today.setHours(0,0,0,0);const t0=today.getTime(),wk=t0+8*864e5;
  const ws=new Date(t0);ws.setDate(ws.getDate()-((ws.getDay()+6)%7));const wst=ws.getTime(),now=Date.now();
  await Promise.all(ids.map(async id=>{
    const roles=PICK.roles[id]||[],hr=PICK.admin||roles.some(r=>r==='hr'||r.startsWith('hr:')||r==='leader'||r==='admin');
    const d=await _orgData(id,['news','events','duty'].concat(hr?['votes']:[]));
    const seen=+(localStorage.getItem(`${id}_news_seen_${me}`)||0);
    const news=(d.news||[]).filter(n=>n.at>seen&&n.by!==me).length;
    const evs=(d.events||[]).map(e=>({...e,ts:_evTsOf(e)})).filter(e=>e.ts>=t0).sort((a,b)=>a.ts-b.ts);
    const evOpen=evs.filter(e=>e.ts<wk&&!(e.rsvp||{})[me]).length;
    const votes=(d.votes||[]).filter(v=>v.status==='offen'&&!(v.votes||{})[me]).length;
    const du=d.duty||{};let ms=0;
    (du.log||[]).filter(x=>x.u===me).forEach(x=>{ms+=Math.max(0,Math.min(x.b,now)-Math.max(x.a,wst));});
    const op=(du.open||{})[me];if(op)ms+=Math.max(0,now-Math.max(op.at,wst));
    const parts=[];if(news)parts.push(`${news} neue Ankündigung${news>1?'en':''}`);if(evOpen)parts.push(`${evOpen} Termin${evOpen>1?'e':''} ohne Rückmeldung`);if(votes)parts.push(`${votes} Abstimmung${votes>1?'en':''}`);
    HUBX.sum[id]={badge:news+evOpen+votes,badgeTitle:parts.join(' · '),hours:ms,onDuty:!!op,next:evs[0]||null,parts};
  }));
}
function _fmtHours(ms){const h=ms/36e5;return h<10?h.toFixed(1).replace('.',','):String(Math.round(h));}
function renderOverview(){
  const box=$('org-overview');if(!box)return;
  const ids=Object.keys(HUBX.sum).filter(id=>ORG_BY_ID[id]);
  const rows=ids.map(id=>({o:ORG_BY_ID[id],s:HUBX.sum[id]})).filter(r=>PICK.admin?(r.s.badge||r.s.hours||r.s.next):true)
    .sort((a,b)=>(b.s.badge-a.s.badge)||(b.s.hours-a.s.hours));
  if(!PICK.me||!rows.length){box.hidden=true;return;}
  const tot=rows.reduce((x,r)=>x+r.s.hours,0),badges=rows.reduce((x,r)=>x+r.s.badge,0);
  box.hidden=false;
  box.innerHTML=`<div class="org-sec-h"><h3><i class="ti ti-layout-dashboard"></i> Mein Überblick</h3><span class="muted small">${_fmtHours(tot)} Std. Dienst diese Woche${badges?` · ${badges} neu`:''}</span></div>
    <div class="ov-rows">${rows.slice(0,8).map(({o,s})=>`<button type="button" class="ov-row" data-action="pick-org" data-arg="${o.id}" style="--c:${o.color}">
      <span class="ov-o">${o.logo?`<img class="org-logo" src="${esc(o.logo)}" alt="">`:''}<b>${esc(o.short)}</b></span>
      <span class="ov-c"><i class="ti ti-clock-play"></i> ${_fmtHours(s.hours)} Std.${s.onDuty?' <span class="ok-text">· im Dienst</span>':''}</span>
      <span class="ov-c ov-next">${s.next?`<i class="ti ti-calendar"></i> ${esc(s.next.title)} · ${esc(new Date(s.next.ts).toLocaleDateString('de-DE',{weekday:'short',day:'2-digit',month:'2-digit'}))}${s.next.time?' '+esc(s.next.time):''}`:'<span class="muted">kein Termin</span>'}</span>
      <span class="ov-c">${s.badge?`<span class="org-badge" title="${esc(s.badgeTitle)}">${s.badge} neu</span>`:'<span class="muted small">alles gelesen</span>'}</span></button>`).join('')}</div>`;
}

// ===================== FAHNDUNGS-TICKER =====================
function _regOrgs(){return typeof REG_ORGS!=='undefined'?REG_ORGS:['fib','lspd','sahp','ng','gov'];}
async function wantedLoad(){
  HUBX.wanted=null;if(!PICK.me)return;
  const myReg=[...PICK.mine].find(id=>_regOrgs().includes(id)&&PICK.sessions[id]&&!(PICK.roles[id]||[]).includes('admin'))||(PICK.admin?'fib':'');
  if(!myReg&&!PICK.admin)return;
  let l=[];
  if(FBMODE){
    if(!PICK.admin){try{await FBX.fs.setDoc(fbDoc('regaccess/'+PICK.me),{org:myReg,at:Date.now()});}catch(e){return;}}
    try{(await FBX.fs.getDocs(fbCol('registry'))).forEach(d=>{try{l.push(JSON.parse(d.data().v));}catch(e){}});}catch(e){return;}
  }else l=_hx('portal_registry_v1',[]);
  HUBX.wanted={org:myReg||'fib',list:l.filter(e=>e.kind==='wanted'&&e.status!=='erledigt').sort((a,b)=>(+b.danger||0)-(+a.danger||0)||(b.upd||b.at)-(a.upd||a.at))};
}
function renderTicker(){
  const el=$('org-ticker');if(!el)return;
  const w=HUBX.wanted;if(!w||!w.list.length){el.hidden=true;return;}
  const col=d=>+d===3?'var(--re)':+d===2?'var(--wa)':'var(--gr)';
  el.hidden=false;
  el.innerHTML=`<span class="tk-l"><i class="ti ti-urgent"></i> Aktive Fahndungen <b>${w.list.length}</b></span>
    <span class="tk-items">${w.list.slice(0,6).map(e=>`<button type="button" class="tk-w" data-action="pick-wanted" data-arg="${esc(w.org)}" style="--c:${col(e.danger)}" title="${esc(e.desc||'')}"><i class="ti ti-point-filled"></i> ${esc(e.name)}${e.alias?` <span class="muted">„${esc(e.alias)}“</span>`:''}</button>`).join('')}${w.list.length>6?`<span class="muted small">+${w.list.length-6}</span>`:''}</span>`;
}

// ===================== AUFBAU =====================
function hubAfterRender(){renderOverview();renderTicker();renderRestart();}
let _hubSeq=0;
async function hubRefresh(){
  const seq=++_hubSeq;
  try{await Promise.all([pubLoad(),memberLoad(),wantedLoad()]);}catch(e){console.warn('Startseite (Erweiterungen)',e.code||e);}
  if(seq!==_hubSeq)return;
  renderOrgPicker();
}
// Nach dem Öffnen einer Orga direkt eine bestimmte Seite zeigen
function openAfterLogin(view){try{sessionStorage.setItem('portal_open_view',view);}catch(e){}}
function hubAfterLogin(){
  const v=sessionStorage.getItem('portal_open_view');
  if(v){sessionStorage.removeItem('portal_open_view');setTimeout(()=>{if($('v-'+v))sv(v);},400);}
  if(hasRole('hr:ein'))setTimeout(()=>renderPubApps(),1800);
}
const _extrasAfterLoginHub=extrasAfterLogin;
extrasAfterLogin=function(){_extrasAfterLoginHub();hubAfterLogin();};

Object.assign(VIEW_ENTER,{apps:(()=>{const b=VIEW_ENTER.apps;return()=>{b();renderPubApps();};})()});
Object.assign(ACTIONS,{
  'pick-fav':id=>toggleFav(id),'pick-info':id=>orgInfoOpen(id),'pick-maint':id=>pickMaint(id),
  'maint-save':()=>maintSave(true),'maint-off':()=>maintSave(false),
  'orginfo-open':()=>{closeModalById('orginfo-modal');pickGo(_infoId);},'orginfo-edit':orgPubEdit,'orgpub-save':orgPubSave,
  'apply-open':()=>applyOpen(),'apply-send':applySend,
  'pubapp-take':id=>pubAppTake(id),'pubapp-drop':id=>pubAppDrop(id),
  'pick-wanted':id=>{openAfterLogin('reg');pickGo(id);}
});
