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
  tkStartFor(ctx,PICK.me,PICK.me,'picker');
  // Aus der App über „Meldungen & Support“ gekommen → zum Bereich springen
  let f='';try{f=sessionStorage.getItem('portal_tk_focus')||'';sessionStorage.removeItem('portal_tk_focus');}catch(e){}
  if(f){const sec=$('org-tk');if(sec)setTimeout(()=>sec.scrollIntoView({behavior:'smooth',block:'start'}),120);if(TK_CATS[f])tkNewOpen(f);}
}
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

// ===================== DISCORD =====================
// Webhook und Rollen-Ping der Orga (Einstellungen → Organisation)
async function tkOrgCfg(o){
  if(typeof ORG_CHOSEN!=='undefined'&&ORG_CHOSEN===o)return{hook:ORG.webhookTickets||ORG.webhook||'',ping:ORG.ticketPing||''};
  let c={};
  if(FBMODE){try{const d=await _fbTry(_fbGet(fbp.cfg(o)));if(d&&typeof d.v==='string')c=JSON.parse(d.v)||{};}catch(e){}}
  else{try{c=JSON.parse(localStorage.getItem(`${o}_org_cfg_v1`)||'{}')||{};}catch(e){}}
  return{hook:c.webhookTickets||c.webhook||_tkOrg(o).webhook||'',ping:c.ticketPing||''};
}
async function tkDiscord(o,embed,ping){
  const cfg=await tkOrgCfg(o);
  if(!cfg.hook||!WEBHOOK_RE.test(cfg.hook))return false;
  const org=_tkOrg(o),role=ping&&/^\d{17,20}$/.test(cfg.ping)?cfg.ping:'';
  let avatar='';try{if(org.logo&&!/^data:/.test(org.logo))avatar=new URL(org.logo,location.href).href;}catch(e){}
  const body={username:`${org.short} Meldungen`,embeds:[embed],allowed_mentions:{parse:[],roles:role?[role]:[]},
    ...(role?{content:`<@&${role}>`}:{}),...(avatar&&/^https:/.test(avatar)?{avatar_url:avatar}:{})};
  const r=await fetch(cfg.hook+(cfg.hook.includes('?')?'&':'?')+'wait=true',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!r.ok){let m='';try{m=(await r.json()).message||'';}catch(e){}throw new Error(`Discord antwortet mit ${r.status}${m?' – '+m:''}`);}
  return true;
}
const _cut=(s,n)=>{s=String(s||'');return s.length>n?s.slice(0,n-1)+'…':s;};
function tkEmbedNew(t){
  const c=TK_CATS[t.cat]||TK_CATS.support;
  const fields=[{name:'Gemeldet von',value:t.anon?'Anonym':_cut(t.byName&&t.byName!==t.by?`${t.byName} (${t.by})`:t.by,1024),inline:true}];
  if(t.about)fields.push({name:'Betrifft',value:_cut(t.about,1024),inline:true});
  fields.push({name:'Status',value:t.status,inline:true});
  return{title:_cut(`${c.l} ${tkNo(t)}: ${t.title}`,256),description:_cut(t.text,4000),color:c.dc,fields,
    footer:{text:_cut(`${_tkOrg(t.org).name} · Orga-Portal`,2048)},timestamp:new Date(t.at).toISOString()};
}
function tkEmbedStatus(t,status,note){
  return{title:_cut(`${tkNo(t)} · ${status}`,256),description:_cut(`**${t.title}**${note?'\n\n'+note:''}`,4000),color:TK_DC_COLORS[status]||0x8e8e93,
    fields:[{name:'Bearbeitet von',value:_cut(TKX.name||TKX.me,1024),inline:true},{name:'Kategorie',value:(TK_CATS[t.cat]||{}).l||'–',inline:true}],
    footer:{text:_cut(`${_tkOrg(t.org).name} · Orga-Portal`,2048)},timestamp:new Date().toISOString()};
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
  setOb('tk-dc-note',cfg.hook?`Die Meldung geht an die Bearbeiter von ${_tkOrg(o).short} und zusätzlich in deren Discord-Kanal.`:`Die Meldung geht an die Bearbeiter von ${_tkOrg(o).short}.`);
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
  }catch(e){console.error('Meldung',e);uiAlert('Meldung konnte nicht gespeichert werden: '+(e.code||e.message));}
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
    const v=await uiPrompt(`Kurze Rückmeldung an den Melder (optional). Sie erscheint im Verlauf${cfg.hook?' und in Discord':''}.`,{title:`${tkNo(t)} · ${status}`,okText:status==='Erledigt'?'Erledigt':'Ablehnen'});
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
    tkDiscord(o,tkEmbedStatus(t,status,note),false).catch(e=>showToast('Discord: '+e.message,{type:'err'}));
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
  'tk-assign':ref=>tkAssign(ref,true),'tk-unassign':ref=>tkAssign(ref,false),'tk-del':ref=>tkDelete(ref),'tk-goto':cat=>tkGoto(cat)
});
Object.assign(INPUTS,{'tk-filter':tkRender});
Object.assign(CHANGES,{'tk-filter':tkRender,'tk-cat':tkCatChanged,'tk-org':tkOrgChanged,'tk-status-set':(ref,el)=>tkSetStatus(ref,el.value)});
