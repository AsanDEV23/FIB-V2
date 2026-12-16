// Orga-Portal · Meldungen & Support (Ticketsystem mit Discord) – auf der Startseite
//
// Angemeldete Mitglieder melden auf der Startseite Beschwerden, Fehler im Portal,
// Lob/Vorschläge oder stellen Support-Anfragen – an jede Orga, in der sie angemeldet
// sind. Bearbeiter (Rolle „Meldungen bearbeiten“, Leaderschaft, Admins) sehen dort alle
// Meldungen ihrer Orgas, ändern den Status, übernehmen und antworten.
// Neue Meldungen und Status-Änderungen gehen als Embed an Discord (Webhook der Orga,
// optional mit Rollen-Ping). In der App selbst gibt es nur Zähler und Hinweise.
//
// Speicher: online orgs/<orga>/tickets/<id> (je Meldung ein Dokument – Mitglieder
// lesen nur ihre eigenen), lokal <orga>_tickets_v1.

const TK_CATS={
  beschwerde:{l:'Beschwerde / Meldung',icon:'ti-alert-octagon',c:'#ff453a',dc:0xff453a},
  bug:{l:'Fehler im Portal',icon:'ti-bug',c:'#ff9f0a',dc:0xff9f0a},
  lob:{l:'Lob / Vorschlag',icon:'ti-bulb',c:'#30d158',dc:0x30d158},
  support:{l:'Support-Anfrage',icon:'ti-lifebuoy',c:'#0a84ff',dc:0x0a84ff}
};
const TK_STATUS=['Offen','In Bearbeitung','Erledigt','Abgelehnt'];
const TK_COLORS={'Offen':'var(--bl)','In Bearbeitung':'var(--wa)','Erledigt':'var(--gr)','Abgelehnt':'var(--mu)'};
const TK_DC_COLORS={'Offen':0x0a84ff,'In Bearbeitung':0xff9f0a,'Erledigt':0x30d158,'Abgelehnt':0x8e8e93};
// ctx: [{org, handler, leader}] – Orgas, deren Meldungen geladen werden
const TKX={ctx:[],me:'',name:'',where:'',unsubs:[],loaded:false};
let TK=[],_tkOpen=null,_tkKnown=new Map();

const _tkKey=t=>t.org+'/'+t.id;
const tkNo=t=>'#'+(t.nr||String(t.id).slice(-5).toUpperCase());
const _tkC=o=>TKX.ctx.find(c=>c.org===o);
const tkIsHandler=o=>!!(_tkC(o)&&_tkC(o).handler);
const tkIsLeader=o=>!!(_tkC(o)&&_tkC(o).leader);
const tkAnyHandler=()=>TKX.ctx.some(c=>c.handler);
const _rolesHandler=r=>(r||[]).some(x=>x==='admin'||x==='leader'||x==='tickets');
const _rolesLeader=r=>(r||[]).some(x=>x==='admin'||x==='leader');
const _tkOrg=o=>ORG_BY_ID[o]||{id:o,short:o,name:o,color:'#8e8e93'};
function _tkLocalRead(o){try{const l=JSON.parse(localStorage.getItem(`${o}_tickets_v1`)||'[]');return Array.isArray(l)?l:[];}catch(e){return[];}}
function _tkLocalWrite(o,l){localStorage.setItem(`${o}_tickets_v1`,JSON.stringify(l));}

// ===================== LADEN =====================
function tkStartFor(ctx,me,name,where){
  tkStop();
  Object.assign(TKX,{ctx:ctx||[],me:me||'',name:name||me||'',where,loaded:false});
  if(!TKX.me||!TKX.ctx.length){_tkSet([]);return;}
  if(FBMODE){
    if(!FBX.ready)return;
    const parts={},fs=FBX.fs;
    const done=()=>{if(TKX.loaded||Object.keys(parts).length>=TKX.ctx.length)_tkSet(Object.values(parts).flat());};
    TKX.ctx.forEach(c=>{
      const col=fbCol(`orgs/${c.org}/tickets`);
      const q=c.handler?fs.query(col,fs.orderBy('at','desc'),fs.limit(300)):fs.query(col,fs.where('by','==',TKX.me));
      TKX.unsubs.push(fs.onSnapshot(q,snap=>{const l=[];snap.forEach(d=>l.push({...d.data(),id:d.id,org:c.org}));parts[c.org]=l;done();},
        e=>{console.warn('Meldungen',c.org,e.code||e);parts[c.org]=[];done();}));
    });
  }else{
    _tkLocalLoad();
    window.addEventListener('storage',_tkStorage);
  }
}
// In der App: nur die aktuelle Orga (für Zähler und „Meine Aufgaben“)
function tkStart(){tkStartFor([{org:ORG.id,handler:hasRole('tickets'),leader:hasRole('leader')}],currentUser,currentName,'app');}
// Auf der Startseite: alle Orgas, in denen man angemeldet ist
function tkPickerStart(){
  const ctx=Object.keys(PICK.sessions||{}).filter(o=>ORG_BY_ID[o]&&PICK.sessions[o]===PICK.me).map(o=>({org:o,handler:PICK.admin||_rolesHandler(PICK.roles[o]),leader:PICK.admin||_rolesLeader(PICK.roles[o])}));
  _tkBot=null;
  tkStartFor(ctx,PICK.me,PICK.me,'picker');
  // Aus der App über „Meldungen & Support“ gekommen → zum Bereich springen
  let f='';try{f=sessionStorage.getItem('portal_tk_focus')||'';sessionStorage.removeItem('portal_tk_focus');}catch(e){}
  if(f){tkPanel(true);if(TK_CATS[f])tkNewOpen(f);}
  tkBotResume();
}
// Seitenleiste „Meldungen & Support“ (Knopf unten rechts)
function tkPanel(open){
  const d=$('org-tk'),bg=$('tk-drawer-bg'),fab=$('tk-fab');if(!d)return;
  if(open===undefined)open=d.hidden;
  if(open){
    d.hidden=false;bg.hidden=false;void d.offsetWidth;
    d.classList.add('show');bg.classList.add('show');
    if(fab){fab.classList.add('is-open');fab.setAttribute('aria-expanded','true');}
    tkRender();setTimeout(()=>{const b=d.querySelector('.tk-q');if(b)b.focus({preventScroll:true});},60);
  }else{
    d.classList.remove('show');bg.classList.remove('show');
    if(fab){fab.classList.remove('is-open');fab.setAttribute('aria-expanded','false');}
    setTimeout(()=>{if(!d.classList.contains('show')){d.hidden=true;bg.hidden=true;}},320);
  }
}
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape')return;
  const d=$('org-tk');if(!d||d.hidden||document.querySelector('.modal-bg.show')||$('dlg')&&$('dlg').classList.contains('show'))return;
  e.preventDefault();tkPanel(false);if($('tk-fab'))$('tk-fab').focus();
});
function tkStop(){
  TKX.unsubs.forEach(u=>{try{u();}catch(e){}});TKX.unsubs=[];
  window.removeEventListener('storage',_tkStorage);
  TK=[];_tkKnown=new Map();
}
function _tkLocalLoad(){
  const all=[];
  TKX.ctx.forEach(c=>_tkLocalRead(c.org).forEach(t=>{if(c.handler||t.by===TKX.me)all.push({...t,org:c.org});}));
  _tkSet(all);
}
function _tkStorage(e){if(e.key&&/_tickets_v1$/.test(e.key))_tkLocalLoad();}
function _tkSet(list){
  TK=list.slice().sort((a,b)=>(b.upd||b.at)-(a.upd||a.at));
  // Benachrichtigungen für Neues, das nach dem ersten Laden eintrifft
  if(TKX.loaded&&typeof notify==='function')TK.forEach(t=>{
    const prev=_tkKnown.get(_tkKey(t)),cur=t.upd||t.at;
    if(t.updBy===TKX.me)return;
    if(prev===undefined){if(tkIsHandler(t.org)&&t.by!==TKX.me)notify(`Neue Meldung ${tkNo(t)} (${_tkOrg(t.org).short})`,t.title,'tk-'+t.id);}
    else if(cur>prev&&(t.by===TKX.me||t.assignee===TKX.me))notify(`Meldung ${tkNo(t)} aktualisiert`,t.title,'tk-'+t.id);
  });
  _tkKnown=new Map(TK.map(t=>[_tkKey(t),t.upd||t.at]));
  TKX.loaded=true;
  tkChanged();
}
function tkChanged(){
  renderTkNav();
  tkRender();
  if(_tkOpen&&$('tk-modal')&&$('tk-modal').classList.contains('show'))tkRenderDetail(_tkOpen.org,_tkOpen.id);
  if(TKX.where==='app'&&typeof renderTasks==='function')renderTasks();
}

// ===================== GELESEN / UNGELESEN =====================
const _tkSeenKey=()=>`portal_tk_seen_${TKX.me}`;
function _tkSeen(){try{return JSON.parse(localStorage.getItem(_tkSeenKey())||'{}')||{};}catch(e){return{};}}
function tkUnread(t){return (t.upd||t.at)>(_tkSeen()[_tkKey(t)]||0)&&t.updBy!==TKX.me;}
function tkMarkSeen(t){const s=_tkSeen();s[_tkKey(t)]=t.upd||t.at;try{localStorage.setItem(_tkSeenKey(),JSON.stringify(s));}catch(e){}}
function renderTkNav(){
  const n=TK.filter(tkUnread).length;
  ['tk-nav-count','tk-pick-count'].forEach(id=>{const el=$(id);if(el){el.textContent=n?String(n):'';el.hidden=!n;}});
}
// Für „Meine Aufgaben“ im Dashboard (App)
function tkTasks(){
  const out=[];if(!TKX.me||TKX.where!=='app')return out;
  if(tkAnyHandler()){
    const open=TK.filter(t=>t.status==='Offen'&&!t.assignee).length;
    if(open)out.push({icon:'ti-message-report',text:`${open} neue Meldung${open>1?'en':''}`,sub:'Noch niemandem zugewiesen',action:'tk-goto',btn:'Öffnen'});
    const mine=TK.filter(t=>t.assignee===TKX.me&&(t.status==='Offen'||t.status==='In Bearbeitung')).length;
    if(mine)out.push({icon:'ti-user-check',text:`${mine} Meldung${mine>1?'en':''} bei dir`,sub:'Dir zugewiesen',action:'tk-goto',btn:'Öffnen'});
  }
  const ans=TK.filter(t=>t.by===TKX.me&&tkUnread(t)&&t.updBy).length;
  if(ans)out.push({icon:'ti-message-reply',text:`${ans} Antwort${ans>1?'en':''} auf deine Meldungen`,sub:'Neue Rückmeldung',action:'tk-goto',btn:'Ansehen'});
  return out;
}
// Aus der App zur Startseite mit den Meldungen
function tkGoto(cat){try{sessionStorage.setItem('portal_tk_focus',cat||'1');}catch(e){}switchOrg('');}

// ===================== SPEICHERN =====================
const _tkStrip=t=>{const d={...t};delete d.id;delete d.org;return d;};
async function _tkCreate(o,t){
  if(FBMODE){await FBX.fs.setDoc(fbDoc(`orgs/${o}/tickets/${t.id}`),_tkStrip(t));return;}
  const l=_tkLocalRead(o);l.push({..._tkStrip(t),id:t.id});_tkLocalWrite(o,l);_tkLocalLoad();
}
async function _tkPatch(o,id,patch){
  if(FBMODE){await FBX.fs.setDoc(fbDoc(`orgs/${o}/tickets/${id}`),patch,{merge:true});return;}
  const l=_tkLocalRead(o),t=l.find(x=>x.id===id);if(!t)throw new Error('Meldung nicht gefunden');
  Object.assign(t,patch);_tkLocalWrite(o,l);_tkLocalLoad();
}
async function _tkRemove(o,id){
  if(FBMODE){await FBX.fs.deleteDoc(fbDoc(`orgs/${o}/tickets/${id}`));return;}
  _tkLocalWrite(o,_tkLocalRead(o).filter(x=>x.id!==id));_tkLocalLoad();
}
// Protokoll in der Orga der Meldung
function tkAudit(o,text){
  if(TKX.where==='app'&&o===ORG.id){auditLog('tickets',text);return;}
  const e={at:Date.now(),by:TKX.me,type:'tickets',text:String(text||'').slice(0,500)};
  if(FBMODE){if(FBX.ready)FBX.fs.addDoc(fbCol(fbp.audit(o)),e).catch(err=>console.warn('Audit',err.code||err));return;}
  try{const k=`${o}_audit_v1`,l=JSON.parse(localStorage.getItem(k)||'[]');l.push(e);if(l.length>AUDIT_MAX)l.splice(0,l.length-AUDIT_MAX);localStorage.setItem(k,JSON.stringify(l));}catch(err){}
}

// ===================== DISCORD: REPORT-BOT =====================
// Ein gemeinsamer Discord-Server für alle Orgas. Der Admin stellt auf der Startseite ein:
// Name/Bild des Bots, Standard-Kanal (Webhook) und Rolle sowie optional je Orga einen
// eigenen Kanal/eine eigene Rolle. Gespeichert lokal in portal_reportbot_v1, online in portal/reportbot.
const TKB_KEY='portal_reportbot_v1';
let _tkBot=null;
function _tkBotNorm(c){
  c=c&&typeof c==='object'?c:{};
  const orgs={};Object.entries(c.orgs&&typeof c.orgs==='object'?c.orgs:{}).forEach(([k,v])=>{if(v&&(v.hook||v.ping))orgs[k]={hook:String(v.hook||''),ping:String(v.ping||'')};});
  const guild=c.guild&&typeof c.guild==='object'&&/^\d{17,20}$/.test(String(c.guild.id||''))?{id:String(c.guild.id),name:String(c.guild.name||'').slice(0,100)}:null;
  return{name:String(c.name||'Orga-Portal Meldungen').slice(0,80),avatar:String(c.avatar||''),hook:String(c.hook||''),ping:String(c.ping||''),status:c.status!==false,orgs,guild};
}
async function tkBotLoad(force){
  if(_tkBot&&!force)return _tkBot;
  let c=null;
  if(FBMODE){try{await initFirebaseMode();const d=await _fbTry(_fbGet('portal/reportbot'));if(d&&typeof d.v==='string')c=JSON.parse(d.v);}catch(e){console.warn('Report-Bot',e.code||e);}}
  else{try{c=JSON.parse(localStorage.getItem(TKB_KEY)||'null');}catch(e){}}
  _tkBot=_tkBotNorm(c);return _tkBot;
}
async function tkBotSave(c){
  c=_tkBotNorm(c);
  if(FBMODE){await initFirebaseMode();await FBX.fs.setDoc(fbDoc('portal/reportbot'),{v:JSON.stringify(c),at:Date.now(),by:TKX.me||PICK.me||''});}
  else localStorage.setItem(TKB_KEY,JSON.stringify(c));
  _tkBot=c;return c;
}
// Kanal und Rolle für eine Orga (eigene Einstellung vor Standard)
async function tkOrgCfg(o){
  const b=await tkBotLoad(),x=b.orgs[o]||{};
  return{hook:x.hook||b.hook||'',ping:x.ping||b.ping||'',status:b.status,name:b.name,avatar:b.avatar};
}
function _tkLogoUrl(o){try{const l=_tkOrg(o).logo;if(l&&!/^data:/.test(l)){const u=new URL(l,location.href).href;if(/^https:/.test(u))return u;}}catch(e){}return'';}
async function _tkPost(hook,body){
  const r=await fetch(hook+(hook.includes('?')?'&':'?')+'wait=true',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!r.ok){let m='';try{m=(await r.json()).message||'';}catch(e){}throw new Error(`Discord antwortet mit ${r.status}${m?' – '+m:''}`);}
}
async function tkDiscord(o,embed,ping,isStatus){
  const cfg=await tkOrgCfg(o);
  if(!cfg.hook||!WEBHOOK_RE.test(cfg.hook))return false;
  if(isStatus&&!cfg.status)return false;
  const role=ping&&/^\d{17,20}$/.test(cfg.ping)?cfg.ping:'',logo=_tkLogoUrl(o);
  embed.author={name:_cut(_tkOrg(o).name,256),...(logo?{icon_url:logo}:{})};
  await _tkPost(cfg.hook,{username:_cut(cfg.name,80),embeds:[embed],allowed_mentions:{parse:[],roles:role?[role]:[]},
    ...(role?{content:`<@&${role}>`}:{}),...(/^https:\/\//.test(cfg.avatar)?{avatar_url:cfg.avatar}:{})});
  return true;
}

// ----- Einstellungen des Report-Bots (nur Admins, Startseite) -----
// Aktuellen Code des Login-Dienstes für Cloudflare bereitstellen (vorab geladen, damit das Kopieren sicher klappt)
let _tkWorkerCode='',_tkRulesCode='';
function _tkWorkerLoad(){
  if(!_tkWorkerCode)fetch('worker/discord-login.js',{cache:'no-cache'}).then(r=>r.ok?r.text():'').then(t=>{if(/export default/.test(t))_tkWorkerCode=t;}).catch(()=>{});
  if(!_tkRulesCode)fetch('firestore.rules',{cache:'no-cache'}).then(r=>r.ok?r.text():'').then(t=>{if(/service cloud\.firestore/.test(t))_tkRulesCode=t;}).catch(()=>{});
}
function tkBotCode(){
  if(!_tkWorkerCode){_tkWorkerLoad();showToast('Code wird geladen – bitte gleich noch einmal tippen',{type:'err'});return;}
  copyText(_tkWorkerCode,`Code kopiert (${_tkWorkerCode.split('\n').length} Zeilen) – im Cloudflare-Editor in worker.js alles markieren und ersetzen, dann „Bereitstellen“`);
}
function tkRulesCode(){
  if(!_tkRulesCode){_tkWorkerLoad();showToast('Regeln werden geladen – bitte gleich noch einmal tippen',{type:'err'});return;}
  copyText(_tkRulesCode,`Firestore-Regeln kopiert (${_tkRulesCode.split('\n').length} Zeilen) – in Firebase unter Firestore → Regeln alles ersetzen und „Veröffentlichen“`);
}
async function tkBotOpen(){
  if(!PICK.admin)return;
  _tkWorkerLoad();
  const b=await tkBotLoad(true);
  sv2('tkb-name',b.name);sv2('tkb-avatar',b.avatar);sv2('tkb-hook',b.hook);sv2('tkb-ping',b.ping);
  $('tkb-status').checked=b.status;
  _tkBotGuildUi(b);
  $('tkb-orgs').innerHTML=ORG_LIST.map(o=>{const x=b.orgs[o.id]||{};return`<tr data-tkb-org="${esc(o.id)}"><td><span class="tk-org" style="--c:${o.color}">${o.logo?`<img src="${esc(o.logo)}" alt="">`:''}${esc(o.short)}</span></td>
    <td><input class="fi mono sm tkb-hook" value="${esc(x.hook||'')}" placeholder="Standard-Kanal" spellcheck="false" autocomplete="off" aria-label="Webhook ${esc(o.short)}"></td>
    <td><input class="fi mono sm tkb-ping" value="${esc(x.ping||'')}" placeholder="Standard-Rolle" inputmode="numeric" autocomplete="off" aria-label="Rolle ${esc(o.short)}"></td></tr>`;}).join('');
  openModal('tkbot-modal');
}
function _tkBotForm(){
  const clean=v=>String(v||'').trim().replace(/^<@&|>$/g,'');
  const c={name:gv('tkb-name').trim()||'Orga-Portal Meldungen',avatar:gv('tkb-avatar').trim(),hook:gv('tkb-hook').trim(),ping:clean(gv('tkb-ping')),status:$('tkb-status').checked,orgs:{},guild:(_tkBot&&_tkBot.guild)||null};
  if(c.hook&&!WEBHOOK_RE.test(c.hook)){fieldError('tkb-hook','Kein gültiger Discord-Webhook');return null;}
  if(c.ping&&!/^\d{17,20}$/.test(c.ping)){fieldError('tkb-ping','Rollen-ID: 17–20 Ziffern');return null;}
  if(c.avatar&&!/^https:\/\/\S+$/.test(c.avatar)){fieldError('tkb-avatar','Bild-Link muss mit https:// beginnen');return null;}
  for(const tr of document.querySelectorAll('#tkb-orgs tr[data-tkb-org]')){
    const id=tr.dataset.tkbOrg,h=tr.querySelector('.tkb-hook').value.trim(),pg=clean(tr.querySelector('.tkb-ping').value);
    if(h&&!WEBHOOK_RE.test(h)){uiAlert(`${_tkOrg(id).short}: kein gültiger Discord-Webhook.`);return null;}
    if(pg&&!/^\d{17,20}$/.test(pg)){uiAlert(`${_tkOrg(id).short}: Rollen-ID muss 17–20 Ziffern haben.`);return null;}
    if(h||pg)c.orgs[id]={hook:h,ping:pg};
  }
  return c;
}
// ----- Bot mit einem Klick einrichten -----
// Der Admin fügt den Bot über Discord zu seinem Report-Server hinzu. Danach legt der
// Login-Dienst (worker/discord-login.js, mit Bot-Token) dort automatisch die Kategorie
// „Meldungen“, je Orga einen Kanal samt Webhook und die Rolle „Meldungen-Team“ an.
const TKB_PERMS='805456912';   // Kanäle, Rollen, Webhooks verwalten; Nachrichten/Embeds senden; Rollen erwähnen
const TKB_STATE='portal_tkb_state';
let _tkBotPending=null;
function tkBotAvailable(){return typeof DISCORD_CONFIG!=='undefined'&&!!(DISCORD_CONFIG.clientId&&DISCORD_CONFIG.loginUrl);}
function _tkBotGuildUi(b){
  const g=b&&b.guild;
  setOb('tkb-guild',g?`Verbunden mit <b>${esc(g.name||g.id)}</b> – Kanäle und Webhooks wurden automatisch angelegt.`:'Noch kein Server verbunden.');
  const st=$('tkb-guild');if(st)st.classList.toggle('ok',!!g);
  const btn=$('tkb-connect-btn');if(btn)btn.innerHTML=g?'<i class="ti ti-refresh"></i> Neu verbinden / Kanäle ergänzen':'<i class="ti ti-brand-discord"></i> Bot zu Discord-Server hinzufügen';
  show('tkb-noworker',!tkBotAvailable());
}
function tkBotConnect(){
  if(!PICK.admin)return;
  if(!tkBotAvailable()){uiAlert('Dafür wird der Discord-Login-Dienst gebraucht (discord-config.js → clientId und loginUrl). Bis dahin kannst du die Webhooks unten manuell eintragen.');return;}
  const state=Math.random().toString(36).slice(2)+Date.now().toString(36);
  try{sessionStorage.setItem(TKB_STATE,JSON.stringify({state,at:Date.now()}));}catch(e){}
  const q=new URLSearchParams({client_id:DISCORD_CONFIG.clientId,scope:'bot',permissions:TKB_PERMS,response_type:'code',redirect_uri:discordRedirectUri(),state});
  location.href='https://discord.com/oauth2/authorize?'+q.toString();
}
// Rückkehr von Discord (?code=…&state=…&guild_id=…) sofort aus der Adresse entfernen
(function tkBotTakeRedirect(){
  let p;try{p=new URLSearchParams(location.search);}catch(e){return;}
  if(!p.has('state')||!(p.has('code')||p.has('error')))return;
  let saved=null;try{saved=JSON.parse(sessionStorage.getItem(TKB_STATE)||'null');}catch(e){}
  if(!saved||saved.state!==p.get('state'))return;   // gehört nicht zum Report-Bot
  try{sessionStorage.removeItem(TKB_STATE);}catch(e){}
  const code=p.get('code')||'',err=p.get('error')||'';
  ['code','state','guild_id','permissions','error','error_description','iss'].forEach(k=>p.delete(k));
  const rest=p.toString();history.replaceState(null,'',location.pathname+(rest?'?'+rest:''));
  if(err)_tkBotPending={error:err==='access_denied'?'Hinzufügen des Bots abgebrochen.':'Discord meldet einen Fehler: '+err};
  else if(Date.now()-saved.at>15*60*1000)_tkBotPending={error:'Die Discord-Verbindung ist abgelaufen. Bitte erneut versuchen.'};
  else _tkBotPending={code};
})();
const TKB_ERRORS={'bot-not-configured':'Im Login-Dienst (Cloudflare) fehlen noch DISCORD_CLIENT_SECRET und DISCORD_BOT_TOKEN – siehe SETUP.md, Abschnitt „Report-Bot“.',
  'invalid-code':'Discord hat die Freigabe nicht bestätigt (abgelaufen oder Redirect-Adresse passt nicht). Bitte erneut versuchen.',
  'no-guild':'Es wurde kein Server ausgewählt.','discord':'Der Bot konnte auf dem Server nichts anlegen. Hat er die Rechte (Kanäle/Rollen/Webhooks verwalten)?',
  'origin':'Der Login-Dienst erlaubt diese Seite nicht (ALLOWED_ORIGIN).',
  'invalid-token':'Beim Cloudflare-Worker läuft noch die alte Version ohne Report-Bot. Bitte den Worker neu bereitstellen (Einstellungen → Build mit GitHub verbinden, Stammverzeichnis „worker“) und es dann erneut versuchen. Prüfen: Worker-Adresse im Browser öffnen – dort muss „version“ stehen.','method':'Der Login-Dienst ist veraltet – bitte worker/discord-login.js neu einspielen.'};
// Nach der Rückkehr: Kanäle und Webhooks anlegen lassen und speichern (nur Admins)
async function tkBotResume(){
  const pend=_tkBotPending;if(!pend)return;_tkBotPending=null;
  if(!PICK.admin){uiAlert('Nur Admins können den Report-Bot einrichten. Melde dich als Admin an und versuche es erneut.');return;}
  if(pend.error){uiAlert(pend.error,{title:'Report-Bot'});return;}
  const cur=await tkBotLoad(true);
  showToast('Report-Bot wird eingerichtet …');
  let res;
  try{
    const r=await fetch(DISCORD_CONFIG.loginUrl,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'bot-setup',code:pend.code,redirectUri:discordRedirectUri(),name:cur.name,orgs:ORG_LIST.map(o=>({id:o.id,short:o.short,name:o.name}))})});
    res=await r.json().catch(()=>({error:'server'}));
    if(!r.ok||res.error)throw new Error(TKB_ERRORS[res.error]||('Fehler im Login-Dienst ('+(res.error||r.status)+')'+(res.detail?': '+res.detail:'')));
  }catch(e){console.warn('Report-Bot',e);uiAlert('Einrichtung fehlgeschlagen: '+(e.message||e),{title:'Report-Bot'});return;}
  const orgs={...cur.orgs};
  Object.entries(res.orgs||{}).forEach(([id,url])=>{if(WEBHOOK_RE.test(url))orgs[id]={hook:url,ping:(cur.orgs[id]||{}).ping||''};});
  try{
    await tkBotSave({...cur,hook:WEBHOOK_RE.test(res.hook||'')?res.hook:cur.hook,ping:/^\d{17,20}$/.test(res.role||'')?res.role:cur.ping,orgs,guild:res.guild||null});
  }catch(e){uiAlert('Eingerichtet, aber Speichern fehlgeschlagen: '+(e.code||e.message));return;}
  showToast(`Report-Bot verbunden mit ${res.guild&&res.guild.name||'Discord'}`);
  tkBotOpen();
}

async function tkBotSaveForm(){
  const c=_tkBotForm();if(!c)return;
  try{await tkBotSave(c);closeModalById('tkbot-modal');showToast('Report-Bot gespeichert');}
  catch(e){console.error(e);uiAlert('Speichern fehlgeschlagen: '+(e.code||e.message));}
}
async function tkBotTest(){
  const c=_tkBotForm();if(!c)return;
  const hooks=new Map();
  if(c.hook)hooks.set(c.hook,'Standard-Kanal');
  Object.entries(c.orgs).forEach(([id,x])=>{if(x.hook&&!hooks.has(x.hook))hooks.set(x.hook,_tkOrg(id).short);});
  if(!hooks.size){uiAlert('Noch kein Webhook eingetragen.');return;}
  const ok=[],bad=[];
  for(const [h,label] of hooks){
    try{await _tkPost(h,{username:_cut(c.name,80),allowed_mentions:{parse:[]},...(/^https:\/\//.test(c.avatar)?{avatar_url:c.avatar}:{}),
      embeds:[{title:'Testnachricht',description:`Der Report-Bot des Orga-Portals ist eingerichtet (${label}).`,color:0x0a84ff,timestamp:new Date().toISOString()}]});ok.push(label);}
    catch(e){bad.push(`${label}: ${e.message}`);}
  }
  if(bad.length)uiAlert(`Fehlgeschlagen:\n${bad.join('\n')}${ok.length?`\n\nErfolgreich: ${ok.join(', ')}`:''}`,{title:'Test'});
  else showToast(`Testnachricht gesendet (${ok.join(', ')})`);
}
const _cut=(s,n)=>{s=String(s||'');return s.length>n?s.slice(0,n-1)+'…':s;};
function tkEmbedNew(t){
  const c=TK_CATS[t.cat]||TK_CATS.support;
  const fields=[{name:'Gemeldet von',value:t.anon?'Anonym':_cut(t.byName&&t.byName!==t.by?`${t.byName} (${t.by})`:t.by,1024),inline:true}];
  if(t.about)fields.push({name:'Betrifft',value:_cut(t.about,1024),inline:true});
  fields.push({name:'Status',value:t.status,inline:true});
  return{title:_cut(`${c.l} ${tkNo(t)}: ${t.title}`,256),description:_cut(t.text,4000),color:c.dc,fields,
    footer:{text:'Orga-Portal · Meldungen & Support'},timestamp:new Date(t.at).toISOString()};
}
function tkEmbedStatus(t,status,note){
  return{title:_cut(`${tkNo(t)} · ${status}`,256),description:_cut(`**${t.title}**${note?'\n\n'+note:''}`,4000),color:TK_DC_COLORS[status]||0x8e8e93,
    fields:[{name:'Bearbeitet von',value:_cut(TKX.name||TKX.me,1024),inline:true},{name:'Kategorie',value:(TK_CATS[t.cat]||{}).l||'–',inline:true}],
    footer:{text:'Orga-Portal · Meldungen & Support'},timestamp:new Date().toISOString()};
}

// ===================== NEUE MELDUNG =====================
function tkNewOpen(cat){
  if(!TKX.me||!TKX.ctx.length){
    uiAlert('Melde dich zuerst an: Organisation oben auswählen und anmelden (oder „Mit Discord anmelden“). Danach kannst du hier Meldungen abgeben und deine Meldungen verfolgen.',{title:'Anmeldung nötig'});
    return;
  }
  const sel=$('tk-org');
  if(sel){
    const last=localStorage.getItem('portal_last_org')||'';
    sel.innerHTML=TKX.ctx.map(c=>`<option value="${esc(c.org)}">${esc(_tkOrg(c.org).name)}</option>`).join('');
    sel.value=TKX.ctx.some(c=>c.org===last)?last:TKX.ctx[0].org;
  }
  show('tk-org-row',TKX.ctx.length>1);
  sv2('tk-cat',TK_CATS[cat]?cat:'beschwerde');['tk-title','tk-text','tk-about'].forEach(k=>sv2(k,''));
  const a=$('tk-anon');if(a)a.checked=false;
  tkCatChanged();tkOrgChanged();
  openModal('tk-new-modal');setTimeout(()=>$('tk-title').focus(),50);
}
async function tkOrgChanged(){
  const o=gv('tk-org')||(TKX.ctx[0]||{}).org;if(!o)return;
  setOb('tk-dc-note','');
  const cfg=await tkOrgCfg(o);
  if(gv('tk-org')&&gv('tk-org')!==o)return;
  setOb('tk-dc-note',cfg.hook?`Die Meldung geht an die Bearbeiter von ${_tkOrg(o).short} und zusätzlich an den Report-Bot im Discord.`:`Die Meldung geht an die Bearbeiter von ${_tkOrg(o).short}.`);
}
function tkCatChanged(){
  const c=gv('tk-cat');
  show('tk-about-row',c==='beschwerde'||c==='lob');
  show('tk-anon-row',c==='beschwerde');
  const ph={beschwerde:'Was ist passiert? Wann und wo? Gibt es Zeugen oder Beweise (Clip, Screenshot)?',bug:'Was hast du gemacht, was ist passiert, was hättest du erwartet? Welches Gerät/welcher Browser?',
    lob:'Wofür möchtest du jemanden loben oder was schlägst du vor?',support:'Wobei brauchst du Hilfe?'}[c];
  const t=$('tk-text');if(t)t.placeholder=ph||'';
}
async function tkSubmit(){
  const o=gv('tk-org')||(TKX.ctx[0]||{}).org,cat=gv('tk-cat'),title=gv('tk-title').trim(),text=gv('tk-text').trim();
  if(!o||!_tkC(o)||!TK_CATS[cat])return;
  if(!requireFields([['tk-title','Kurzen Betreff eingeben'],['tk-text','Beschreibung eingeben']]))return;
  if(title.length>120){fieldError('tk-title','Höchstens 120 Zeichen');return;}
  if(text.length>3000){fieldError('tk-text','Höchstens 3000 Zeichen');return;}
  const now=Date.now();
  const t={id:now.toString(36)+Math.random().toString(36).slice(2,6),org:o,nr:'T-'+now.toString(36).toUpperCase().slice(-5),cat,title,text,
    about:(cat==='beschwerde'||cat==='lob')?gv('tk-about').trim().slice(0,120):'',anon:cat==='beschwerde'&&!!($('tk-anon')&&$('tk-anon').checked),
    by:TKX.me,byName:TKX.name||TKX.me,at:now,upd:now,updBy:TKX.me,status:'Offen',assignee:'',msgs:[]};
  const btn=$('tk-submit');if(btn)btn.disabled=true;
  try{
    await _tkCreate(o,t);
    tkAudit(o,`Meldung ${tkNo(t)} erstellt (${TK_CATS[cat].l})`);
    closeModalById('tk-new-modal');
    let dcOk=false;
    try{dcOk=await tkDiscord(o,tkEmbedNew(t),true);}catch(e){console.warn('Discord',e);showToast('Gespeichert, aber Discord: '+e.message,{type:'err'});}
    showToast(`Meldung ${tkNo(t)} an ${_tkOrg(o).short} gesendet${dcOk?' – auch in Discord':''}`);
  }catch(e){console.error('Meldung',e);
    uiAlert(e.code==='permission-denied'?'Meldung konnte nicht gespeichert werden: Die Datenbank lehnt sie ab. Meist sind die Firestore-Regeln noch nicht aktuell – ein Admin muss sie in Firebase neu veröffentlichen (Report-Bot-Fenster → „Firestore-Regeln kopieren“).':'Meldung konnte nicht gespeichert werden: '+(e.code||e.message));}
  finally{if(btn)btn.disabled=false;}
}

// ===================== BEARBEITEN =====================
const _tkFind=(o,id)=>TK.find(x=>x.org===o&&x.id===id);
function _tkRef(ref){const i=String(ref||'').indexOf('/');return i<0?[null,null]:[ref.slice(0,i),ref.slice(i+1)];}
async function tkSetStatus(ref,status){
  const [o,id]=_tkRef(ref),t=_tkFind(o,id);if(!t||!tkIsHandler(o)||!TK_STATUS.includes(status)||t.status===status)return;
  let note='';
  if(status==='Erledigt'||status==='Abgelehnt'){
    const cfg=await tkOrgCfg(o);
    const v=await uiPrompt(`Kurze Rückmeldung an den Melder (optional). Sie erscheint im Verlauf${cfg.hook&&cfg.status?' und in Discord':''}.`,{title:`${tkNo(t)} · ${status}`,okText:status==='Erledigt'?'Erledigt':'Ablehnen'});
    if(v===null){tkRenderDetail(o,id);return;}
    note=v.trim().slice(0,1000);
  }
  const now=Date.now(),msgs=(t.msgs||[]).slice();
  msgs.push({by:TKX.me,name:TKX.name||TKX.me,at:now,sys:true,text:`Status: ${status}`});
  if(note)msgs.push({by:TKX.me,name:TKX.name||TKX.me,at:now,text:note});
  const patch={status,upd:now,updBy:TKX.me,msgs};
  if(!t.assignee&&status==='In Bearbeitung')patch.assignee=TKX.me;
  try{
    await _tkPatch(o,id,patch);
    tkAudit(o,`Meldung ${tkNo(t)}: Status ${status}`);
    tkDiscord(o,tkEmbedStatus(t,status,note),false,true).catch(e=>showToast('Discord: '+e.message,{type:'err'}));
    showToast(`${tkNo(t)}: ${status}`);
  }catch(e){console.error(e);showToast('Speichern fehlgeschlagen: '+(e.code||e.message),{type:'err'});}
}
async function tkAssign(ref,take){
  const [o,id]=_tkRef(ref),t=_tkFind(o,id);if(!t||!tkIsHandler(o))return;
  const now=Date.now(),msgs=(t.msgs||[]).slice();
  msgs.push({by:TKX.me,name:TKX.name||TKX.me,at:now,sys:true,text:take?`Übernommen von ${TKX.name||TKX.me}`:'Zuweisung aufgehoben'});
  try{await _tkPatch(o,id,{assignee:take?TKX.me:'',upd:now,updBy:TKX.me,msgs});tkAudit(o,`Meldung ${tkNo(t)} ${take?'übernommen':'freigegeben'}`);}
  catch(e){showToast('Speichern fehlgeschlagen: '+(e.code||e.message),{type:'err'});}
}
async function tkReply(ref){
  const [o,id]=_tkRef(ref),t=_tkFind(o,id);if(!t)return;
  const text=gv('tk-reply').trim();
  if(!text){fieldError('tk-reply','Nachricht eingeben');return;}
  if(text.length>2000){fieldError('tk-reply','Höchstens 2000 Zeichen');return;}
  if((t.msgs||[]).length>=150){uiAlert('Der Verlauf ist voll. Bitte eine neue Meldung anlegen.');return;}
  const now=Date.now(),msgs=(t.msgs||[]).concat([{by:TKX.me,name:TKX.name||TKX.me,at:now,text}]);
  try{await _tkPatch(o,id,{msgs,upd:now,updBy:TKX.me});sv2('tk-reply','');tkAudit(o,`Antwort auf Meldung ${tkNo(t)}`);}
  catch(e){console.error(e);showToast('Senden fehlgeschlagen: '+(e.code||e.message),{type:'err'});}
}
async function tkDelete(ref){
  const [o,id]=_tkRef(ref),t=_tkFind(o,id);if(!t||!tkIsLeader(o))return;
  if(!await uiConfirm(`Meldung ${tkNo(t)} „${t.title}“ endgültig löschen?`,{title:'Meldung löschen',okText:'Löschen',danger:true}))return;
  try{await _tkRemove(o,id);closeModalById('tk-modal');_tkOpen=null;tkAudit(o,`Meldung ${tkNo(t)} gelöscht`);showToast('Meldung gelöscht');}
  catch(e){showToast('Löschen fehlgeschlagen: '+(e.code||e.message),{type:'err'});}
}

// ===================== ANZEIGE (Startseite) =====================
const _tkChip=s=>`<span class="st-chip" style="--c:${TK_COLORS[s]||'var(--mu)'}">${esc(s)}</span>`;
const _tkCat=t=>{const c=TK_CATS[t.cat]||TK_CATS.support;return`<span class="tk-cat" style="--c:${c.c}"><i class="ti ${c.icon}"></i> ${esc(c.l)}</span>`;};
const _tkOrgChip=o=>{const g=_tkOrg(o);return`<span class="tk-org" style="--c:${g.color}">${g.logo?`<img src="${esc(g.logo)}" alt="">`:''}${esc(g.short)}</span>`;};
function tkRender(){
  const sec=$('org-tk'),box=$('tk-list');if(!sec||!box)return;
  const on=!!(TKX.me&&TKX.ctx.length&&TKX.where==='picker');
  show('tk-area',on);show('tk-login-hint',!on);
  if(!on){box.innerHTML='';return;}
  const h=tkAnyHandler(),multi=TKX.ctx.length>1;
  show('tk-scope',h);show('tk-stats',h);show('tk-org-filter',multi);
  setOb('tk-list-h',h?'Eingegangene Meldungen':'Deine Meldungen');
  const of=$('tk-org-filter');
  if(of&&multi&&of.options.length!==TKX.ctx.length+1){const v=of.value;of.innerHTML='<option value="">Alle Orgas</option>'+TKX.ctx.map(c=>`<option value="${esc(c.org)}">${esc(_tkOrg(c.org).short)}</option>`).join('');of.value=v;}
  const scope=h?gv('tk-scope'):'mine',st=gv('tk-status'),cat=gv('tk-cat-filter'),org=multi?gv('tk-org-filter'):'',q=(gv('tk-q')||'').toLowerCase();
  if(h){
    const base=TK.filter(t=>tkIsHandler(t.org)&&(!org||t.org===org)),cnt=s=>base.filter(t=>t.status===s).length;
    $('tk-stats').innerHTML=[['Offen',cnt('Offen')],['In Bearbeitung',cnt('In Bearbeitung')],['Mir zugewiesen',base.filter(t=>t.assignee===TKX.me&&!['Erledigt','Abgelehnt'].includes(t.status)).length],
      ['Erledigt (7 Tage)',base.filter(t=>t.status==='Erledigt'&&(t.upd||0)>Date.now()-7*864e5).length]]
      .map(([l,n])=>`<div class="app-stat"><span class="muted small">${esc(l)}</span><span class="val mono">${n}</span></div>`).join('');
  }
  const list=TK.filter(t=>
    (scope==='mine'?t.by===TKX.me:scope==='me'?t.assignee===TKX.me:true)&&
    (st==='*'||(st?t.status===st:['Offen','In Bearbeitung'].includes(t.status)))&&
    (!cat||t.cat===cat)&&(!org||t.org===org)&&
    (!q||[tkNo(t),t.title,t.text,t.about,t.by,t.byName,t.assignee,_tkOrg(t.org).short].join(' ').toLowerCase().includes(q)));
  box.innerHTML=list.length?list.map(t=>{const n=(t.msgs||[]).filter(m=>!m.sys).length,mine=t.by===TKX.me;
    return`<button type="button" class="pan tk-card${tkUnread(t)?' unread':''}" data-action="tk-open" data-arg="${esc(_tkKey(t))}">
      <span class="tk-top">${multi?_tkOrgChip(t.org):''}${_tkCat(t)}<span class="mono muted small">${esc(tkNo(t))}</span><span class="grow"></span>${_tkChip(t.status)}</span>
      <span class="strong tk-title">${tkUnread(t)?'<i class="tk-dot" aria-label="neu"></i>':''}${esc(t.title)}</span>
      <span class="muted small">${mine?'von dir':`von ${esc(t.byName||t.by)}${t.anon?' (anonym in Discord)':''}`} · ${t.about?`betrifft ${esc(t.about)} · `:''}${esc(timeAgo(t.upd||t.at))}${t.assignee?` · bei ${esc(t.assignee)}`:''}${n?` · <i class="ti ti-message"></i> ${n}`:''}</span>
    </button>`;}).join('')
    :`<div class="empty">${TK.length?'Keine passenden Meldungen.':(h?'Noch keine Meldungen eingegangen.':'Du hast noch nichts gemeldet.')}</div>`;
}
function tkOpen(ref){
  const [o,id]=_tkRef(ref);if(!_tkFind(o,id))return;
  _tkOpen={org:o,id};tkRenderDetail(o,id);openModal('tk-modal');
}
function tkRenderDetail(o,id){
  const t=_tkFind(o,id),body=$('tk-body');if(!body)return;
  if(!t){body.innerHTML='<p class="muted">Diese Meldung gibt es nicht mehr.</p>';return;}
  tkMarkSeen(t);renderTkNav();
  const h=tkIsHandler(o),ref=esc(_tkKey(t)),keepReply=gv('tk-reply');
  const msgs=(t.msgs||[]).map(m=>m.sys?`<li class="tk-sys"><i class="ti ti-point"></i> ${esc(m.text)} <span class="muted">· ${esc(m.name||m.by)} · ${esc(fmtDateTime(m.at))}</span></li>`
    :`<li class="tk-msg${m.by===t.by?' own':''}"><div class="tk-msg-h"><span class="strong">${esc(m.name||m.by)}</span>${m.by===t.by?'<span class="muted small">Melder</span>':'<span class="muted small">Bearbeiter</span>'}<span class="grow"></span><span class="muted small">${esc(fmtDateTime(m.at))}</span></div><div class="tk-msg-t">${esc(m.text).replace(/\n/g,'<br>')}</div></li>`).join('');
  body.innerHTML=`<div class="tk-top">${_tkOrgChip(o)}${_tkCat(t)}<span class="mono muted small">${esc(tkNo(t))}</span><span class="grow"></span>${_tkChip(t.status)}</div>
    <h2 class="tk-h">${esc(t.title)}</h2>
    <div class="muted small">Von <b>${esc(t.byName||t.by)}</b>${t.byName&&t.byName!==t.by?` (${esc(t.by)})`:''}${t.anon?' · in Discord anonym':''} · ${esc(fmtDateTime(t.at))}${t.about?` · betrifft <b>${esc(t.about)}</b>`:''}</div>
    <div class="tk-text">${esc(t.text).replace(/\n/g,'<br>')}</div>
    ${h?`<div class="tk-tools">
      <label class="fl" for="tk-st-sel">Status</label>
      <select class="fi auto" id="tk-st-sel" data-change="tk-status-set" data-arg="${ref}">${TK_STATUS.map(s=>`<option${s===t.status?' selected':''}>${esc(s)}</option>`).join('')}</select>
      <span class="muted small">${t.assignee?`Zuständig: <b>${esc(t.assignee)}</b>`:'Niemandem zugewiesen'}</span>
      <span class="grow"></span>
      ${t.assignee!==TKX.me?`<button class="btn sm" data-action="tk-assign" data-arg="${ref}"><i class="ti ti-user-check"></i> Übernehmen</button>`:`<button class="btn sm ghost" data-action="tk-unassign" data-arg="${ref}">Freigeben</button>`}
      ${tkIsLeader(o)?`<button class="btn sm danger" data-action="tk-del" data-arg="${ref}" title="Löschen" aria-label="Meldung löschen"><i class="ti ti-trash"></i></button>`:''}
    </div>`:''}
    <h3 class="tk-sub">Verlauf</h3>
    <ul class="tk-thread">${msgs||'<li class="empty small">Noch keine Antworten.</li>'}</ul>
    ${t.status==='Erledigt'||t.status==='Abgelehnt'?`<p class="muted small">Diese Meldung ist abgeschlossen.${h?' Du kannst trotzdem antworten oder den Status ändern.':' Du kannst trotzdem noch antworten.'}</p>`:''}
    <div class="f"><label class="fl" for="tk-reply">${h&&t.by!==TKX.me?'Antwort an den Melder':'Nachricht an die Bearbeiter'}</label><textarea class="fi" id="tk-reply" rows="3" maxlength="2000"></textarea></div>
    <div class="toolbar"><span class="grow"></span><button class="btn ok" data-action="tk-reply" data-arg="${ref}"><i class="ti ti-send"></i> Senden</button></div>`;
  if(keepReply)sv2('tk-reply',keepReply);
}

Object.assign(ACTIONS,{
  'tk-new':cat=>tkNewOpen(cat),'tk-submit':tkSubmit,'tk-open':ref=>tkOpen(ref),'tk-reply':ref=>tkReply(ref),
  'tk-assign':ref=>tkAssign(ref,true),'tk-unassign':ref=>tkAssign(ref,false),'tk-del':ref=>tkDelete(ref),'tk-goto':cat=>tkGoto(cat),'tk-panel':()=>tkPanel(),'tk-panel-close':()=>tkPanel(false),
  'tk-bot':tkBotOpen,'tk-bot-connect':tkBotConnect,'tk-bot-code':tkBotCode,'tk-rules-code':tkRulesCode,'tk-bot-save':tkBotSaveForm,'tk-bot-test':tkBotTest
});
Object.assign(INPUTS,{'tk-filter':tkRender});
Object.assign(CHANGES,{'tk-filter':tkRender,'tk-cat':tkCatChanged,'tk-org':tkOrgChanged,'tk-status-set':(ref,el)=>tkSetStatus(ref,el.value)});
