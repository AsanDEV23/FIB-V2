// =====================================================================
// Orgübergreifend: gemeinsames Personen-/Fahndungsregister der Behörden,
// Übergabe einer Personalakte an eine andere Orga, Admin-Gesamtstatistik.
// =====================================================================

// ===================== (12) GEMEINSAMES REGISTER =====================
const REG_ORGS=['fib','lspd','sahp','ng','gov'];
const REG_LOCAL_KEY='portal_registry_v1';
const REG_DANGER=[['1','gering','var(--gr)'],['2','mittel','var(--wa)'],['3','hoch','var(--re)']];
let REG=[],_regEditing='',_regAccessOk=false;
function regAvailable(){return REG_ORGS.includes(ORG.id);}
function _regLocal(){try{return JSON.parse(localStorage.getItem(REG_LOCAL_KEY)||'[]')||[];}catch(e){return[];}}
async function _regAccess(){
  if(!FBMODE||_regAccessOk)return;
  try{await FBX.fs.setDoc(fbDoc('regaccess/'+_me()),{org:ORG.id,at:Date.now()});_regAccessOk=true;}catch(e){console.warn('Registerzugang',e.code||e);}
}
async function regLoad(){
  if(FBMODE){
    await _regAccess();
    const l=[];(await FBX.fs.getDocs(fbCol('registry'))).forEach(d=>{try{l.push({...JSON.parse(d.data().v),id:d.id});}catch(e){}});
    REG=l;
  }else REG=_regLocal();
}
async function _regPut(e){
  if(FBMODE)await FBX.fs.setDoc(fbDoc('registry/'+e.id),{v:JSON.stringify(e),at:Date.now(),by:_me(),org:ORG.id});
  else{const l=_regLocal().filter(x=>x.id!==e.id);l.push(e);localStorage.setItem(REG_LOCAL_KEY,JSON.stringify(l));}
  const i=REG.findIndex(x=>x.id===e.id);if(i>=0)REG[i]=e;else REG.push(e);
}
function _regOrgChip(o){const x=ORG_BY_ID[o];return`<span class="st-chip" style="--c:${x?x.color||'var(--g)':'var(--mu)'}">${esc(x?x.short:o)}</span>`;}
async function renderReg(reload){
  const box=$('reg-list');if(!box)return;
  if(!regAvailable()){box.innerHTML='<li class="empty">Das Register steht nur Behörden zur Verfügung.</li>';return;}
  if(reload!==false){box.innerHTML='<li class="empty">Lade …</li>';try{await regLoad();}catch(e){box.innerHTML=`<li class="empty err-text">Register nicht lesbar${e.code?` (${esc(e.code)})`:''} – Firestore-Regeln aktualisiert?</li>`;return;}}
  const q=(gv('reg-q')||'').toLowerCase(),f=gv('reg-filter')||'';
  const l=REG.filter(e=>(!f||(f==='aktiv'?e.status!=='erledigt':f==='erledigt'?e.status==='erledigt':e.kind===f))
    &&(!q||[e.name,e.alias,e.pass,e.desc,...(e.records||[]).map(r=>r.text)].join(' ').toLowerCase().includes(q)))
    .sort((a,b)=>(a.status==='erledigt'?1:0)-(b.status==='erledigt'?1:0)||(b.kind==='wanted'?1:0)-(a.kind==='wanted'?1:0)||(b.upd||b.at)-(a.upd||a.at));
  setOb('reg-count',`${REG.filter(e=>e.kind==='wanted'&&e.status!=='erledigt').length} aktive Fahndungen · ${REG.length} Einträge`);
  box.innerHTML=l.length?l.map(e=>{const [,dl,dc]=REG_DANGER.find(d=>d[0]===String(e.danger))||REG_DANGER[0];
    return`<li class="reg-item${e.status==='erledigt'?' done':''}"><span class="activity-icon" style="color:${e.kind==='wanted'?'var(--re)':'var(--bl)'}"><i class="ti ti-${e.kind==='wanted'?'urgent':'user-search'}"></i></span>
      <span class="activity-text"><span><span class="strong">${esc(e.name)}</span>${e.alias?` <span class="muted">„${esc(e.alias)}“</span>`:''} ${e.kind==='wanted'?`<span class="st-chip" style="--c:var(--re)">Fahndung</span> <span class="st-chip" style="--c:${dc}">Gefahr ${esc(dl)}</span>`:'<span class="st-chip" style="--c:var(--bl)">Person</span>'} ${e.status==='erledigt'?'<span class="role-tag">erledigt</span>':''}</span>
      <span class="muted small">${e.pass?`Pass-ID ${esc(e.pass)} · `:''}angelegt von ${_regOrgChip(e.org)} ${esc(e.byName||e.by)} · ${esc(timeAgo(e.at))}</span>
      ${e.desc?`<span class="small">${esc(e.desc).replace(/\n/g,'<br>')}</span>`:''}
      ${(e.records||[]).length?`<ul class="reg-records">${e.records.slice(-5).reverse().map(r=>`<li class="small">${_regOrgChip(r.org)} <span class="muted">${esc(fmtDateTime(r.at))} · ${esc(r.name||r.by)}:</span> ${esc(r.text)}</li>`).join('')}</ul>`:''}</span>
      <span class="ev-tools"><button class="btn sm ghost" data-action="reg-note" data-arg="${esc(e.id)}" title="Vermerk hinzufügen"><i class="ti ti-message-plus"></i> Vermerk</button>
      <button class="btn sm ghost" data-action="reg-edit" data-arg="${esc(e.id)}" title="Bearbeiten" aria-label="Bearbeiten"><i class="ti ti-edit"></i></button>
      <button class="btn sm ghost" data-action="reg-toggle" data-arg="${esc(e.id)}" title="${e.status==='erledigt'?'Wieder aktiv':'Erledigt'}" aria-label="Status wechseln"><i class="ti ti-${e.status==='erledigt'?'refresh':'check'}"></i></button>
      <button class="btn sm ghost" data-action="reg-pdf" data-arg="${esc(e.id)}" title="Drucken" aria-label="Drucken"><i class="ti ti-printer"></i></button>
      ${e.org===ORG.id||hasRole('admin')?`<button class="btn sm ghost" data-action="reg-del" data-arg="${esc(e.id)}" title="Löschen" aria-label="Löschen"><i class="ti ti-trash"></i></button>`:''}</span></li>`;}).join('')
    :'<li class="empty">Keine Einträge.</li>';
}
function regClear(){_regEditing='';['reg-name','reg-alias','reg-pass','reg-desc'].forEach(id=>sv2(id,''));sv2('reg-kind','wanted');sv2('reg-danger','2');setOb('reg-form-title','Neuer Eintrag');show('reg-cancel',false);}
function regEdit(id){const e=REG.find(x=>x.id===id);if(!e)return;_regEditing=id;
  sv2('reg-name',e.name);sv2('reg-alias',e.alias||'');sv2('reg-pass',e.pass||'');sv2('reg-desc',e.desc||'');sv2('reg-kind',e.kind);sv2('reg-danger',String(e.danger||'1'));
  setOb('reg-form-title','Eintrag bearbeiten');show('reg-cancel',true);const f=$('reg-name');if(f){f.scrollIntoView({block:'center'});f.focus();}}
async function regSave(){
  if(!requireFields([['reg-name','Name eingeben']]))return;
  const o={kind:gv('reg-kind')||'person',name:gv('reg-name').trim().slice(0,80),alias:gv('reg-alias').trim().slice(0,60),pass:gv('reg-pass').trim().slice(0,20),desc:gv('reg-desc').trim().slice(0,2000),danger:+gv('reg-danger')||1};
  let e;
  if(_regEditing){const old=REG.find(x=>x.id===_regEditing);if(!old)return;e={...old,...o,upd:Date.now(),updBy:_me()};}
  else e={id:_uid('rg'),...o,status:'aktiv',org:ORG.id,by:_me(),byName:_myName(),at:Date.now(),records:[]};
  try{await _regPut(e);}catch(err){showToast('Speichern fehlgeschlagen'+(err.code?` (${err.code})`:''),{type:'err'});return;}
  auditLog('data',`Register: ${e.kind==='wanted'?'Fahndung':'Person'} „${e.name}“ ${_regEditing?'geändert':'angelegt'}`);
  if(!_regEditing&&e.kind==='wanted'){const hook=ORG.webhookRep||ORG.webhook;if($('reg-discord')&&$('reg-discord').checked&&hook)sendToDiscord(`🚨 **Fahndung:** ${e.name}${e.alias?` („${e.alias}“)`:''}\nGefahr: ${(REG_DANGER.find(d=>+d[0]===e.danger)||[])[1]||'-'}${e.desc?`\n${e.desc}`:''}`,hook).catch(x=>showToast('Discord: '+x.message,{type:'err'}));}
  regClear();renderReg(false);showToast('Gespeichert');
}
async function regUpd(id,fn,audit){
  await regLoad().catch(()=>{});const e=REG.find(x=>x.id===id);if(!e)return;
  fn(e);e.upd=Date.now();
  try{await _regPut(e);}catch(err){showToast('Speichern fehlgeschlagen'+(err.code?` (${err.code})`:''),{type:'err'});return;}
  if(audit)auditLog('data',audit);renderReg(false);
}
async function regNote(id){const e=REG.find(x=>x.id===id);if(!e)return;
  const t=await uiPrompt(`Vermerk zu „${e.name}“ (z. B. „Gesehen am Pier, 14:20 Uhr“):`,{title:'Vermerk',okText:'Speichern'});if(!t||!t.trim())return;
  regUpd(id,x=>{x.records=(x.records||[]).concat([{at:Date.now(),by:_me(),name:_myName(),org:ORG.id,text:t.trim().slice(0,500)}]).slice(-100);},`Register: Vermerk zu „${e.name}“`);}
function regToggle(id){const e=REG.find(x=>x.id===id);if(!e)return;const done=e.status!=='erledigt';
  regUpd(id,x=>{x.status=done?'erledigt':'aktiv';x.records=(x.records||[]).concat([{at:Date.now(),by:_me(),name:_myName(),org:ORG.id,text:done?'Als erledigt markiert':'Wieder aktiv'}]);},`Register: „${e.name}“ ${done?'erledigt':'wieder aktiv'}`);}
async function regDel(id){const e=REG.find(x=>x.id===id);if(!e)return;
  if(!await uiConfirm(`„${e.name}“ aus dem Register löschen?`,{okText:'Löschen',danger:true}))return;
  try{if(FBMODE)await FBX.fs.deleteDoc(fbDoc('registry/'+id));else localStorage.setItem(REG_LOCAL_KEY,JSON.stringify(_regLocal().filter(x=>x.id!==id)));}
  catch(err){showToast('Löschen fehlgeschlagen',{type:'err'});return;}
  REG=REG.filter(x=>x.id!==id);auditLog('data',`Register: „${e.name}“ gelöscht`);renderReg(false);}
function regPdf(id){const e=REG.find(x=>x.id===id);if(!e)return;
  printDoc(`${e.kind==='wanted'?'Fahndung':'Register'} ${e.name}`,`<h1>${e.kind==='wanted'?'Fahndung':'Personenregister'} · ${esc(e.name)}</h1>
    <table class="kv"><tr><th>Name</th><td>${esc(e.name)}</td></tr><tr><th>Alias</th><td>${esc(e.alias||'–')}</td></tr><tr><th>Pass-ID</th><td>${esc(e.pass||'–')}</td></tr>
    ${e.kind==='wanted'?`<tr><th>Gefährlichkeit</th><td>${esc((REG_DANGER.find(d=>+d[0]===+e.danger)||[])[1]||'–')}</td></tr>`:''}<tr><th>Status</th><td>${esc(e.status||'aktiv')}</td></tr>
    <tr><th>Angelegt</th><td>${esc(fmtDateTime(e.at))} · ${esc((ORG_BY_ID[e.org]||{}).short||e.org)} · ${esc(e.byName||e.by)}</td></tr></table>
    ${e.desc?`<h2>Beschreibung</h2><pre>${esc(e.desc)}</pre>`:''}<h2>Vermerke</h2>${(e.records||[]).map(r=>`<p><b>${esc(fmtDateTime(r.at))}</b> · ${esc((ORG_BY_ID[r.org]||{}).short||r.org)} · ${esc(r.name||r.by)}<br>${esc(r.text)}</p>`).join('')||'<p>–</p>'}`);}

// ===================== (13) ÜBERGABE AN ANDERE ORGA =====================
const TR_LOCAL_KEY='portal_transfers_v1';
let TR_IN=[];
function _trLocal(){try{return JSON.parse(localStorage.getItem(TR_LOCAL_KEY)||'[]')||[];}catch(e){return[];}}
async function trStart(id){
  const m=_maById(id);if(!m||!hasRole('hr*'))return;
  closeModalById('person-modal');
  const opts=ORG_LIST.filter(o=>o.id!==ORG.id);
  sv2('tr-ma',m.id);setOb('tr-who',`${m.name} · ${m.rank||''}`);
  const sel=$('tr-org');if(sel)sel.innerHTML=opts.map(o=>`<option value="${esc(o.id)}">${esc(o.short)} – ${esc(o.name)}</option>`).join('');
  sv2('tr-note','');if($('tr-notes'))$('tr-notes').checked=true;
  openModal('tr-modal');
}
async function trSend(){
  const m=_maById(gv('tr-ma')),to=gv('tr-org');if(!m||!to)return;
  const withNotes=$('tr-notes')&&$('tr-notes').checked;
  const payload={name:m.name,pass:m.id,dn:m.dn||'',rank:m.rank||'',abt:m.abt||'',date:m.date||'',
    trainings:mergeTrainings(m.trainings,m.id).filter(t=>t.passed).map(t=>t.name),
    notes:withNotes?(DB.notes||[]).filter(n=>String(n.maId)===String(m.id)).map(n=>({kind:n.kind,text:n.text,byName:n.byName,at:n.at})):[],
    note:gv('tr-note').trim().slice(0,1000),fromName:ORG.short,byName:_myName()};
  const doc={v:JSON.stringify(payload),from:ORG.id,at:Date.now(),by:_me(),status:'offen'};
  try{
    if(FBMODE)await FBX.fs.addDoc(fbCol(`orgs/${to}/transfers`),doc);
    else{const l=_trLocal();l.push({id:_uid('tr'),to,...doc});localStorage.setItem(TR_LOCAL_KEY,JSON.stringify(l.slice(-200)));}
  }catch(e){showToast('Übergabe fehlgeschlagen'+(e.code?` (${e.code})`:''),{type:'err'});return;}
  closeModalById('tr-modal');
  auditLog('hr',`Personalakte ${m.name} an ${(ORG_BY_ID[to]||{}).short||to} übergeben`);
  showToast(`Übergeben – ${(ORG_BY_ID[to]||{}).short||to} kann ${m.name} jetzt übernehmen`);
}
async function trLoad(){
  if(!hasRole('hr*')){TR_IN=[];return;}
  if(FBMODE){const l=[];(await FBX.fs.getDocs(fbCol(`orgs/${ORG_PREFIX}/transfers`))).forEach(d=>{const x=d.data();try{l.push({id:d.id,...x,p:JSON.parse(x.v)});}catch(e){}});TR_IN=l;}
  else TR_IN=_trLocal().filter(x=>x.to===ORG.id).map(x=>({...x,p:JSON.parse(x.v)}));
  TR_IN.sort((a,b)=>b.at-a.at);
}
async function _trSetStatus(id,status){
  if(FBMODE)await FBX.fs.updateDoc(fbDoc(`orgs/${ORG_PREFIX}/transfers/${id}`),{status});
  else{const l=_trLocal();const x=l.find(y=>y.id===id);if(x)x.status=status;localStorage.setItem(TR_LOCAL_KEY,JSON.stringify(l));}
  const t=TR_IN.find(x=>x.id===id);if(t)t.status=status;
}
async function renderTransfers(){
  const box=$('tr-in'),pan=$('tr-pan');if(!box)return;
  try{await trLoad();}catch(e){if(pan)pan.hidden=true;return;}
  const open=TR_IN.filter(t=>t.status==='offen');
  if(pan)pan.hidden=!open.length;
  box.innerHTML=open.map(t=>`<li><span class="activity-icon"><i class="ti ti-transfer-in"></i></span><span class="activity-text"><span class="strong">${esc(t.p.name)}</span>
    <span class="muted small">von ${esc((ORG_BY_ID[t.from]||{}).short||t.from)} · ${esc(t.p.byName||t.by)} · ${esc(timeAgo(t.at))} · bisher ${esc(t.p.rank||'–')}${t.p.trainings.length?` · ${t.p.trainings.length} Ausbildung(en)`:''}</span>
    ${t.p.note?`<span class="small">${esc(t.p.note)}</span>`:''}</span>
    <span class="ev-tools"><button class="btn sm ok" data-action="tr-take" data-arg="${esc(t.id)}"><i class="ti ti-user-plus"></i> Übernehmen</button><button class="btn sm ghost" data-action="tr-decline" data-arg="${esc(t.id)}">Ablehnen</button></span></li>`).join('');
}
async function trTake(id){
  const t=TR_IN.find(x=>x.id===id);if(!t)return;const p=t.p;
  sv('ein');show('es-fields',true);show('es-hint',false);
  sv2('es-name',p.name);if($('es-pass-in'))sv2('es-pass-in',p.pass||'');
  updatePreview('es');
  try{
    if(p.notes&&p.notes.length&&canWriteKey('notes'))await localMutate('notes',l=>{p.notes.forEach(n=>l.push({id:_uid('n'),maId:p.pass,name:p.name,kind:n.kind,text:`[${p.fromName}] ${n.text}`,by:_me(),byName:n.byName||'',at:n.at||Date.now()}));return l;},false);
    if(p.trainings&&p.trainings.length&&p.pass&&canWriteKey('extraTrainings'))await localMutate('extraTrainings',o=>{o=o||{};const l=o[p.pass]||[];p.trainings.forEach(n=>{if(!l.some(x=>x.name===n))l.push({name:n,passed:true,at:Date.now(),by:_me(),from:p.fromName});});o[p.pass]=l;return o;},false);
    await _trSetStatus(id,'übernommen');
  }catch(e){console.warn('Übernahme',e);}
  auditLog('hr',`Übernahme von ${p.name} aus ${p.fromName} gestartet`);
  renderTransfers();
  showToast(`Einstellung für ${p.name} vorausgefüllt – Rang und Abteilung wählen`);
}
async function trDecline(id){const t=TR_IN.find(x=>x.id===id);if(!t)return;
  if(!await uiConfirm(`Übergabe von ${t.p.name} ablehnen?`,{okText:'Ablehnen',danger:true}))return;
  try{await _trSetStatus(id,'abgelehnt');}catch(e){showToast('Fehlgeschlagen',{type:'err'});return;}
  auditLog('hr',`Übergabe von ${t.p.name} aus ${t.p.fromName} abgelehnt`);renderTransfers();}
TASK_SOURCES.push(()=>{const n=TR_IN.filter(t=>t.status==='offen').length;
  return n&&hasRole('hr:ein')?[{icon:'ti-transfer-in',text:`${n} Personalakte${n>1?'n':''} aus anderen Orgas`,sub:'Zur Übernahme bereit',action:'nav',arg:'ein',btn:'Ansehen'}]:[];});
async function trCheck(){
  if(!hasRole('hr*'))return;
  try{await trLoad();}catch(e){return;}
  const k=`${ORG_PREFIX}_tr_seen_${_me()}`,last=+(localStorage.getItem(k)||0),neu=TR_IN.filter(t=>t.status==='offen'&&t.at>last);
  if(neu.length&&last)notify(`${neu.length} Personalakte${neu.length>1?'n':''} zur Übernahme`,neu.map(t=>`${t.p.name} (${t.p.fromName})`).join('\n'),'tr');
  if(TR_IN.length)try{localStorage.setItem(k,String(Math.max(...TR_IN.map(t=>t.at))));}catch(e){}
  renderTasks();
}

// ===================== (14) ADMIN-GESAMTSTATISTIK (Startseite) =====================
function renderAdminStats(){
  const box=$('org-adminstats');if(!box)return;
  if(!PICK.admin){box.hidden=true;return;}
  const rows=ORG_LIST.map(o=>{const st=PICK.stats[o.id]||{};const open=(typeof TK!=='undefined'?TK:[]).filter(t=>t.org===o.id&&(t.status==='Offen'||t.status==='In Bearbeitung')).length;
    return{o,members:+st.members||0,duty:+st.duty||0,open};});
  const max=k=>Math.max(1,...rows.map(r=>r[k]));
  const block=(k,label,icon)=>`<div class="ast-block"><div class="ast-h"><i class="ti ${icon}"></i> ${label} <span class="muted small">${rows.reduce((s,r)=>s+r[k],0)} gesamt</span></div>
    ${rows.map(r=>`<div class="ast-row"><span class="ast-l">${esc(r.o.short)}</span><span class="ast-bar"><span style="width:${r[k]?Math.max(3,Math.round(r[k]/max(k)*100)):0}%;--c:${r.o.color||'var(--g)'}"></span></span><span class="ast-v mono">${r[k]}</span></div>`).join('')}</div>`;
  box.hidden=false;
  box.innerHTML=block('members','Mitarbeiter','ti-users')+block('duty','Gerade im Dienst','ti-clock-play')+block('open','Offene Meldungen','ti-message-report');
}
const _renderPickAdminBase=renderPickAdmin;
renderPickAdmin=async function(){await _renderPickAdminBase();renderAdminStats();};

function networkAfterLogin(){
  _regAccessOk=false;
  document.querySelectorAll('[data-reg]').forEach(el=>el.hidden=!regAvailable());
  setTimeout(trCheck,2500);
}
Object.assign(VIEW_ENTER,{reg:()=>{renderReg();regClear();},ein:(()=>{const b=VIEW_ENTER.ein;return()=>{if(b)b();renderTransfers();};})()});
Object.assign(VIEW_TITLES,{reg:'Gemeinsames Register'});
Object.assign(ACTIONS,{
  'reg-save':regSave,'reg-cancel':regClear,'reg-edit':id=>regEdit(id),'reg-note':id=>regNote(id),'reg-toggle':id=>regToggle(id),'reg-del':id=>regDel(id),'reg-pdf':id=>regPdf(id),'reg-refresh':()=>renderReg(),
  'tr-start':id=>trStart(id),'tr-send':trSend,'tr-take':id=>trTake(id),'tr-decline':id=>trDecline(id)
});
Object.assign(INPUTS,{'reg-q':()=>renderReg(false)});
Object.assign(CHANGES,{'reg-filter':()=>renderReg(false)});
