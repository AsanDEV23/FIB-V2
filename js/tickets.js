// Orga-Portal · Meldungen & Support (Ticketsystem mit Discord)
//
// Angemeldete Mitglieder melden Beschwerden, Fehler im Portal, Lob/Vorschläge oder
// stellen Support-Anfragen. Bearbeiter (Rolle „Meldungen bearbeiten“, Leaderschaft,
// Admins) sehen alle Meldungen, ändern den Status, übernehmen und antworten.
// Neue Meldungen und Status-Änderungen gehen als Embed an Discord (eigener Webhook,
// optional mit Rollen-Ping).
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
let TK=[],_tkUnsub=null,_tkLoaded=false,_tkOpen='',_tkKnown=new Map();

const tkHandler=()=>hasRole('tickets');
const tkNo=t=>'#'+(t.nr||String(t.id).slice(-5).toUpperCase());
const _tkCol=()=>`orgs/${ORG_PREFIX}/tickets`;
const _tkLocalKey=()=>`${ORG_PREFIX}_tickets_v1`;
function _tkLocalRead(){try{const l=JSON.parse(localStorage.getItem(_tkLocalKey())||'[]');return Array.isArray(l)?l:[];}catch(e){return[];}}
function _tkLocalWrite(l){localStorage.setItem(_tkLocalKey(),JSON.stringify(l));}
function _tkVisible(l){return tkHandler()?l:l.filter(t=>t.by===currentUser);}

// ===================== LADEN =====================
function tkStart(){
  tkStop();_tkLoaded=false;
  if(FBMODE){
    if(!FBX.ready)return;
    const fs=FBX.fs,col=fbCol(_tkCol());
    const q=tkHandler()?fs.query(col,fs.orderBy('at','desc'),fs.limit(300)):fs.query(col,fs.where('by','==',currentUser));
    _tkUnsub=fs.onSnapshot(q,snap=>{const l=[];snap.forEach(d=>l.push({...d.data(),id:d.id}));_tkSet(l);},
      e=>console.warn('Meldungen',e.code||e));
  }else{
    _tkSet(_tkLocalRead());
    window.addEventListener('storage',_tkStorage);
  }
}
function tkStop(){if(_tkUnsub){try{_tkUnsub();}catch(e){}_tkUnsub=null;}window.removeEventListener('storage',_tkStorage);TK=[];_tkKnown=new Map();}
function _tkStorage(e){if(e.key===_tkLocalKey())_tkSet(_tkLocalRead());}
function _tkSet(list){
  TK=_tkVisible(list).sort((a,b)=>(b.upd||b.at)-(a.upd||a.at));
  // Benachrichtigungen für Neues, das nach dem ersten Laden eintrifft
  if(_tkLoaded&&typeof notify==='function')TK.forEach(t=>{
    const prev=_tkKnown.get(t.id),cur=t.upd||t.at;
    if(t.updBy===currentUser)return;
    if(prev===undefined){if(tkHandler()&&t.by!==currentUser)notify(`Neue Meldung ${tkNo(t)}`,t.title,'tk-'+t.id);}
    else if(cur>prev&&(t.by===currentUser||t.assignee===currentUser))notify(`Meldung ${tkNo(t)} aktualisiert`,t.title,'tk-'+t.id);
  });
  _tkKnown=new Map(TK.map(t=>[t.id,t.upd||t.at]));
  _tkLoaded=true;
  tkChanged();
}
function tkChanged(){
  renderTkNav();
  if($('v-tickets')&&$('v-tickets').classList.contains('act'))tkRender();
  if(_tkOpen&&$('tk-modal').classList.contains('show'))tkRenderDetail(_tkOpen);
  if(typeof renderTasks==='function')renderTasks();
}

// ===================== GELESEN / UNGELESEN =====================
const _tkSeenKey=()=>`${ORG_PREFIX}_tk_seen_${currentUser}`;
function _tkSeen(){try{return JSON.parse(localStorage.getItem(_tkSeenKey())||'{}')||{};}catch(e){return{};}}
function tkUnread(t){return (t.upd||t.at)>(_tkSeen()[t.id]||0)&&t.updBy!==currentUser;}
function tkMarkSeen(t){const s=_tkSeen();s[t.id]=t.upd||t.at;try{localStorage.setItem(_tkSeenKey(),JSON.stringify(s));}catch(e){}}
function renderTkNav(){
  const el=$('tk-nav-count');if(!el)return;
  const n=TK.filter(tkUnread).length;
  el.textContent=n?String(n):'';el.hidden=!n;
}
// Für „Meine Aufgaben“ im Dashboard
function tkTasks(){
  const out=[];if(!currentUser)return out;
  if(tkHandler()){
    const open=TK.filter(t=>t.status==='Offen'&&!t.assignee).length;
    if(open)out.push({icon:'ti-message-report',text:`${open} neue Meldung${open>1?'en':''}`,sub:'Noch niemandem zugewiesen',action:'nav',arg:'tickets',btn:'Öffnen'});
    const mine=TK.filter(t=>t.assignee===currentUser&&(t.status==='Offen'||t.status==='In Bearbeitung')).length;
    if(mine)out.push({icon:'ti-user-check',text:`${mine} Meldung${mine>1?'en':''} bei dir`,sub:'Dir zugewiesen',action:'nav',arg:'tickets',btn:'Öffnen'});
  }
  const ans=TK.filter(t=>t.by===currentUser&&tkUnread(t)&&t.updBy).length;
  if(ans)out.push({icon:'ti-message-reply',text:`${ans} Antwort${ans>1?'en':''} auf deine Meldungen`,sub:'Neue Rückmeldung',action:'nav',arg:'tickets',btn:'Ansehen'});
  return out;
}

// ===================== SPEICHERN =====================
async function _tkCreate(t){
  if(FBMODE){const d={...t};delete d.id;await FBX.fs.setDoc(fbDoc(_tkCol()+'/'+t.id),d);return;}
  const l=_tkLocalRead();l.push(t);_tkLocalWrite(l);_tkSet(l);
}
async function _tkPatch(id,patch){
  if(FBMODE){await FBX.fs.setDoc(fbDoc(_tkCol()+'/'+id),patch,{merge:true});return;}
  const l=_tkLocalRead(),t=l.find(x=>x.id===id);if(!t)throw new Error('Meldung nicht gefunden');
  Object.assign(t,patch);_tkLocalWrite(l);_tkSet(l);
}
async function _tkRemove(id){
  if(FBMODE){await FBX.fs.deleteDoc(fbDoc(_tkCol()+'/'+id));return;}
  const l=_tkLocalRead().filter(x=>x.id!==id);_tkLocalWrite(l);_tkSet(l);
}

// ===================== DISCORD =====================
function _tkHook(){const u=ORG.webhookTickets||ORG.webhook;return u&&WEBHOOK_RE.test(u)?u:'';}
async function tkDiscord(embed,ping){
  const url=_tkHook();if(!url)return false;
  const role=ping&&/^\d{17,20}$/.test(ORG.ticketPing||'')?ORG.ticketPing:'';
  let avatar='';try{if(ORG.logo&&!/^data:/.test(ORG.logo))avatar=new URL(ORG.logo,location.href).href;}catch(e){}
  const body={username:`${ORG.short} Meldungen`,embeds:[embed],allowed_mentions:{parse:[],roles:role?[role]:[]},
    ...(role?{content:`<@&${role}>`}:{}),...(avatar&&/^https:/.test(avatar)?{avatar_url:avatar}:{})};
  const r=await fetch(url+(url.includes('?')?'&':'?')+'wait=true',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!r.ok){let m='';try{m=(await r.json()).message||'';}catch(e){}throw new Error(`Discord antwortet mit ${r.status}${m?' – '+m:''}`);}
  return true;
}
const _cut=(s,n)=>{s=String(s||'');return s.length>n?s.slice(0,n-1)+'…':s;};
function tkEmbedNew(t){
  const c=TK_CATS[t.cat]||TK_CATS.support;
  const fields=[{name:'Gemeldet von',value:t.anon?'Anonym':_cut(`${t.byName||t.by} (${t.by})`,1024),inline:true}];
  if(t.about)fields.push({name:'Betrifft',value:_cut(t.about,1024),inline:true});
  fields.push({name:'Status',value:t.status,inline:true});
  return{title:_cut(`${c.l} ${tkNo(t)}: ${t.title}`,256),description:_cut(t.text,4000),color:c.dc,fields,
    footer:{text:_cut(`${ORG.name} · Orga-Portal`,2048)},timestamp:new Date(t.at).toISOString()};
}
function tkEmbedStatus(t,status,note){
  return{title:_cut(`${tkNo(t)} · ${status}`,256),description:_cut(`**${t.title}**${note?'\n\n'+note:''}`,4000),color:TK_DC_COLORS[status]||0x8e8e93,
    fields:[{name:'Bearbeitet von',value:_cut(currentName||currentUser,1024),inline:true},{name:'Kategorie',value:(TK_CATS[t.cat]||{}).l||'–',inline:true}],
    footer:{text:_cut(`${ORG.name} · Orga-Portal`,2048)},timestamp:new Date().toISOString()};
}

// ===================== NEUE MELDUNG =====================
function tkNewOpen(cat){
  sv2('tk-cat',TK_CATS[cat]?cat:'beschwerde');['tk-title','tk-text','tk-about'].forEach(k=>sv2(k,''));
  const a=$('tk-anon');if(a)a.checked=false;
  const dl=$('tk-about-list');if(dl)dl.innerHTML=(typeof MA!=='undefined'?MA:[]).slice(0,500).map(m=>`<option value="${esc(m.name)}${m.dn?' (DN '+esc(m.dn)+')':''}">`).join('');
  tkCatChanged();
  setOb('tk-dc-note',_tkHook()?'Die Meldung wird zusätzlich im Discord-Kanal der Bearbeiter gepostet.':'');
  openModal('tk-new-modal');setTimeout(()=>$('tk-title').focus(),50);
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
  const cat=gv('tk-cat'),title=gv('tk-title').trim(),text=gv('tk-text').trim();
  if(!TK_CATS[cat])return;
  if(!requireFields([['tk-title','Kurzen Betreff eingeben'],['tk-text','Beschreibung eingeben']]))return;
  if(title.length>120){fieldError('tk-title','Höchstens 120 Zeichen');return;}
  if(text.length>3000){fieldError('tk-text','Höchstens 3000 Zeichen');return;}
  const now=Date.now();
  const t={id:now.toString(36)+Math.random().toString(36).slice(2,6),nr:'T-'+now.toString(36).toUpperCase().slice(-5),cat,title,text,
    about:(cat==='beschwerde'||cat==='lob')?gv('tk-about').trim().slice(0,120):'',anon:cat==='beschwerde'&&!!($('tk-anon')&&$('tk-anon').checked),
    by:currentUser,byName:currentName||currentUser,at:now,upd:now,updBy:currentUser,status:'Offen',assignee:'',msgs:[]};
  const btn=$('tk-submit');if(btn)btn.disabled=true;
  try{
    await _tkCreate(t);
    auditLog('tickets',`Meldung ${tkNo(t)} erstellt (${TK_CATS[cat].l})`);
    closeModalById('tk-new-modal');
    let dcOk=false;
    try{dcOk=await tkDiscord(tkEmbedNew(t),true);}catch(e){console.warn('Discord',e);showToast('Gespeichert, aber Discord: '+e.message,{type:'err'});}
    if(dcOk)showToast(`Meldung ${tkNo(t)} gesendet – auch in Discord`);else if(!_tkHook())showToast(`Meldung ${tkNo(t)} gesendet`);
    sv('tickets');
  }catch(e){console.error('Meldung',e);uiAlert('Meldung konnte nicht gespeichert werden: '+(e.code||e.message));}
  finally{if(btn)btn.disabled=false;}
}

// ===================== BEARBEITEN =====================
async function tkSetStatus(id,status){
  const t=TK.find(x=>x.id===id);if(!t||!tkHandler()||!TK_STATUS.includes(status)||t.status===status)return;
  let note='';
  if(status==='Erledigt'||status==='Abgelehnt'){
    const v=await uiPrompt(`Kurze Rückmeldung an den Melder (optional). Sie erscheint im Verlauf${_tkHook()?' und in Discord':''}.`,{title:`${tkNo(t)} · ${status}`,okText:status==='Erledigt'?'Erledigt':'Ablehnen'});
    if(v===null){tkRenderDetail(id);return;}
    note=v.trim().slice(0,1000);
  }
  const now=Date.now(),msgs=(t.msgs||[]).slice();
  msgs.push({by:currentUser,name:currentName||currentUser,at:now,sys:true,text:`Status: ${status}`});
  if(note)msgs.push({by:currentUser,name:currentName||currentUser,at:now,text:note});
  const patch={status,upd:now,updBy:currentUser,msgs};
  if(!t.assignee&&status==='In Bearbeitung')patch.assignee=currentUser;
  try{
    await _tkPatch(id,patch);
    auditLog('tickets',`Meldung ${tkNo(t)}: Status ${status}`);
    tkDiscord(tkEmbedStatus(t,status,note),false).catch(e=>showToast('Discord: '+e.message,{type:'err'}));
    showToast(`${tkNo(t)}: ${status}`);
  }catch(e){console.error(e);showToast('Speichern fehlgeschlagen: '+(e.code||e.message),{type:'err'});}
}
async function tkAssign(id,who){
  const t=TK.find(x=>x.id===id);if(!t||!tkHandler())return;
  const now=Date.now(),msgs=(t.msgs||[]).slice();
  msgs.push({by:currentUser,name:currentName||currentUser,at:now,sys:true,text:who?`Übernommen von ${currentName||currentUser}`:'Zuweisung aufgehoben'});
  try{await _tkPatch(id,{assignee:who||'',upd:now,updBy:currentUser,msgs});auditLog('tickets',`Meldung ${tkNo(t)} ${who?'übernommen':'freigegeben'}`);}
  catch(e){showToast('Speichern fehlgeschlagen: '+(e.code||e.message),{type:'err'});}
}
async function tkReply(id){
  const t=TK.find(x=>x.id===id);if(!t)return;
  const text=gv('tk-reply').trim();
  if(!text){fieldError('tk-reply','Nachricht eingeben');return;}
  if(text.length>2000){fieldError('tk-reply','Höchstens 2000 Zeichen');return;}
  if((t.msgs||[]).length>=150){uiAlert('Der Verlauf ist voll. Bitte eine neue Meldung anlegen.');return;}
  const now=Date.now(),msgs=(t.msgs||[]).concat([{by:currentUser,name:currentName||currentUser,at:now,text}]);
  try{await _tkPatch(id,{msgs,upd:now,updBy:currentUser});sv2('tk-reply','');auditLog('tickets',`Antwort auf Meldung ${tkNo(t)}`);}
  catch(e){console.error(e);showToast('Senden fehlgeschlagen: '+(e.code||e.message),{type:'err'});}
}
async function tkDelete(id){
  const t=TK.find(x=>x.id===id);if(!t||!hasRole('leader'))return;
  if(!await uiConfirm(`Meldung ${tkNo(t)} „${t.title}“ endgültig löschen?`,{title:'Meldung löschen',okText:'Löschen',danger:true}))return;
  try{await _tkRemove(id);closeModalById('tk-modal');_tkOpen='';auditLog('tickets',`Meldung ${tkNo(t)} gelöscht`);showToast('Meldung gelöscht');}
  catch(e){showToast('Löschen fehlgeschlagen: '+(e.code||e.message),{type:'err'});}
}

// ===================== ANZEIGE =====================
const _tkChip=s=>`<span class="st-chip" style="--c:${TK_COLORS[s]||'var(--mu)'}">${esc(s)}</span>`;
const _tkCat=t=>{const c=TK_CATS[t.cat]||TK_CATS.support;return`<span class="tk-cat" style="--c:${c.c}"><i class="ti ${c.icon}"></i> ${esc(c.l)}</span>`;};
function tkRender(){
  const box=$('tk-list');if(!box)return;
  const h=tkHandler();
  show('tk-scope',h);show('tk-stats',h);
  const scope=h?gv('tk-scope'):'mine',st=gv('tk-status'),cat=gv('tk-cat-filter'),q=(gv('tk-q')||'').toLowerCase();
  if(h){
    const cnt=s=>TK.filter(t=>t.status===s).length;
    $('tk-stats').innerHTML=[['Offen',cnt('Offen')],['In Bearbeitung',cnt('In Bearbeitung')],['Mir zugewiesen',TK.filter(t=>t.assignee===currentUser&&!['Erledigt','Abgelehnt'].includes(t.status)).length],
      ['Erledigt (7 Tage)',TK.filter(t=>t.status==='Erledigt'&&(t.upd||0)>Date.now()-7*864e5).length]]
      .map(([l,n])=>`<div class="app-stat"><span class="muted small">${esc(l)}</span><span class="val mono">${n}</span></div>`).join('');
  }
  const list=TK.filter(t=>
    (scope==='mine'?t.by===currentUser:scope==='me'?t.assignee===currentUser:true)&&
    (st==='*'||(st?t.status===st:['Offen','In Bearbeitung'].includes(t.status)))&&
    (!cat||t.cat===cat)&&
    (!q||[tkNo(t),t.title,t.text,t.about,t.by,t.byName,t.assignee].join(' ').toLowerCase().includes(q)));
  box.innerHTML=list.length?list.map(t=>`<button type="button" class="pan tk-card${tkUnread(t)?' unread':''}" data-action="tk-open" data-arg="${esc(t.id)}">
      <span class="tk-top">${_tkCat(t)}<span class="mono muted small">${esc(tkNo(t))}</span><span class="grow"></span>${_tkChip(t.status)}</span>
      <span class="strong tk-title">${tkUnread(t)?'<i class="tk-dot" aria-label="neu"></i>':''}${esc(t.title)}</span>
      <span class="muted small">${h||t.by!==currentUser?`von ${esc(t.byName||t.by)}${t.anon?' (anonym in Discord)':''} · `:''}${t.about?`betrifft ${esc(t.about)} · `:''}${esc(timeAgo(t.upd||t.at))}${t.assignee?` · bei ${esc(t.assignee)}`:''}${(t.msgs||[]).filter(m=>!m.sys).length?` · <i class="ti ti-message"></i> ${(t.msgs||[]).filter(m=>!m.sys).length}`:''}</span>
    </button>`).join('')
    :`<div class="empty">${TK.length?'Keine passenden Meldungen.':(h?'Noch keine Meldungen eingegangen.':'Du hast noch nichts gemeldet.')}</div>`;
}
function tkOpen(id){
  const t=TK.find(x=>x.id===id);if(!t)return;
  _tkOpen=id;tkRenderDetail(id);openModal('tk-modal');
}
function tkRenderDetail(id){
  const t=TK.find(x=>x.id===id),body=$('tk-body');if(!body)return;
  if(!t){body.innerHTML='<p class="muted">Diese Meldung gibt es nicht mehr.</p>';return;}
  tkMarkSeen(t);renderTkNav();
  const h=tkHandler(),keepReply=gv('tk-reply');
  const msgs=(t.msgs||[]).map(m=>m.sys?`<li class="tk-sys"><i class="ti ti-point"></i> ${esc(m.text)} <span class="muted">· ${esc(m.name||m.by)} · ${esc(fmtDateTime(m.at))}</span></li>`
    :`<li class="tk-msg${m.by===t.by?' own':''}"><div class="tk-msg-h"><span class="strong">${esc(m.name||m.by)}</span>${m.by===t.by?'<span class="muted small">Melder</span>':'<span class="muted small">Bearbeiter</span>'}<span class="grow"></span><span class="muted small">${esc(fmtDateTime(m.at))}</span></div><div class="tk-msg-t">${esc(m.text).replace(/\n/g,'<br>')}</div></li>`).join('');
  body.innerHTML=`<div class="tk-top">${_tkCat(t)}<span class="mono muted small">${esc(tkNo(t))}</span><span class="grow"></span>${_tkChip(t.status)}</div>
    <h2 class="tk-h">${esc(t.title)}</h2>
    <div class="muted small">Von <b>${esc(t.byName||t.by)}</b>${t.byName&&t.byName!==t.by?` (${esc(t.by)})`:''}${t.anon?' · in Discord anonym':''} · ${esc(fmtDateTime(t.at))}${t.about?` · betrifft <b>${esc(t.about)}</b>`:''}</div>
    <div class="tk-text">${esc(t.text).replace(/\n/g,'<br>')}</div>
    ${h?`<div class="tk-tools">
      <label class="fl" for="tk-st-sel">Status</label>
      <select class="fi auto" id="tk-st-sel" data-change="tk-status-set" data-arg="${esc(t.id)}">${TK_STATUS.map(s=>`<option${s===t.status?' selected':''}>${esc(s)}</option>`).join('')}</select>
      <span class="muted small">${t.assignee?`Zuständig: <b>${esc(t.assignee)}</b>`:'Niemandem zugewiesen'}</span>
      <span class="grow"></span>
      ${t.assignee!==currentUser?`<button class="btn sm" data-action="tk-assign" data-arg="${esc(t.id)}"><i class="ti ti-user-check"></i> Übernehmen</button>`:`<button class="btn sm ghost" data-action="tk-unassign" data-arg="${esc(t.id)}">Freigeben</button>`}
      ${hasRole('leader')?`<button class="btn sm danger" data-action="tk-del" data-arg="${esc(t.id)}" title="Löschen" aria-label="Meldung löschen"><i class="ti ti-trash"></i></button>`:''}
    </div>`:''}
    <h3 class="tk-sub">Verlauf</h3>
    <ul class="tk-thread">${msgs||'<li class="empty small">Noch keine Antworten.</li>'}</ul>
    ${t.status==='Erledigt'||t.status==='Abgelehnt'?`<p class="muted small">Diese Meldung ist abgeschlossen.${h?' Du kannst trotzdem antworten oder den Status ändern.':' Du kannst trotzdem noch antworten.'}</p>`:''}
    <div class="f"><label class="fl" for="tk-reply">${h&&t.by!==currentUser?'Antwort an den Melder':'Nachricht an die Bearbeiter'}</label><textarea class="fi" id="tk-reply" rows="3" maxlength="2000"></textarea></div>
    <div class="toolbar"><span class="grow"></span><button class="btn ok" data-action="tk-reply" data-arg="${esc(t.id)}"><i class="ti ti-send"></i> Senden</button></div>`;
  if(keepReply)sv2('tk-reply',keepReply);
}

Object.assign(VIEW_ENTER,{tickets:tkRender});
Object.assign(VIEW_TITLES,{tickets:'Meldungen & Support'});
Object.assign(ACTIONS,{
  'tk-new':cat=>tkNewOpen(cat),'tk-submit':tkSubmit,'tk-open':id=>tkOpen(id),'tk-reply':id=>tkReply(id),
  'tk-assign':id=>tkAssign(id,currentUser),'tk-unassign':id=>tkAssign(id,''),'tk-del':id=>tkDelete(id)
});
Object.assign(INPUTS,{'tk-filter':tkRender});
Object.assign(CHANGES,{'tk-filter':tkRender,'tk-cat':tkCatChanged,'tk-status-set':(id,el)=>tkSetStatus(id,el.value)});
