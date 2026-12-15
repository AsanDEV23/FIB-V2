// Orga-Portal · Spezialbereiche (Berichte), Erinnerungen, Discord-Webhook,
// Übersicht aller Organisationen (Admin)

// ===================== DISCORD-WEBHOOK =====================
const WEBHOOK_RE=/^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;
function _splitDiscord(text){
  const parts=[];let rest=String(text||'');
  while(rest.length>2000){
    let cut=rest.lastIndexOf('\n',2000);if(cut<1000)cut=2000;
    parts.push(rest.slice(0,cut));rest=rest.slice(cut).replace(/^\n/,'');
  }
  if(rest.trim())parts.push(rest);
  return parts;
}
async function sendToDiscord(text,url){
  url=url||ORG.webhook;
  if(!url||!WEBHOOK_RE.test(url))throw new Error('Kein gültiger Discord-Webhook eingestellt');
  let avatar='';try{if(ORG.logo)avatar=new URL(ORG.logo,location.href).href;}catch(e){}
  for(const content of _splitDiscord(text)){
    const r=await fetch(url+(url.includes('?')?'&':'?')+'wait=true',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({content,username:`${ORG.short} Personalabteilung`,...(avatar&&/^https:/.test(avatar)?{avatar_url:avatar}:{}),allowed_mentions:{parse:['users','roles']}})});
    if(!r.ok){let msg='';try{msg=(await r.json()).message||'';}catch(e){}throw new Error(`Discord antwortet mit ${r.status}${msg?' – '+msg:''}`);}
  }
}

// ===================== HR: kopieren / senden + Protokoll =====================
const HR_PFX={ra:['hr:rang','Ranganpassung'],es:['hr:ein','Einstellung'],ku:['hr:kue','Kündigung'],sa:['hr:san','Sanktion'],pa:['hr:pa','Personalakte'],az:['hr:az','Arbeitszeugnis']};
function hrAuditText(p){
  const n=gv(p+'-name')||'?';
  switch(p){
    case 'ra':{const o=gv('ra-old'),nw=gv('ra-new');const dir=parseInt(nw)>parseInt(o)?'Beförderung':parseInt(nw)<parseInt(o)?'Degradierung':'Ranganpassung';
      return `${dir}: ${n} (DN ${gv('ra-dn')||'–'}) ${o||'?'} → ${nw||'?'}${gv('ra-grund')?' · '+gv('ra-grund'):''}`;}
    case 'es':return `Einstellung: ${n} als ${gv('es-rang')||'?'} (${gv('es-abt')||'–'})`;
    case 'ku':return `Kündigung: ${n} (${gv('ku-rang')||'–'})${gv('ku-grund')?' · Grund: '+gv('ku-grund'):''}`;
    case 'sa':return `Sanktion: ${n} – ${gv('sa-art')||'?'}${gv('sa-grund')?' · '+gv('sa-grund'):''}`;
    case 'pa':return `Personalakte erstellt: ${n}`;
    case 'az':return `Arbeitszeugnis: ${n}`;
  }
  return n;
}
let _hrDone={};  // doppelte Protokolleinträge vermeiden (kopieren + senden derselben Nachricht)
function hrFinish(p,how){
  const txt=$(p+'-pre')?$(p+'-pre').textContent:'';
  const sig=p+'|'+txt;
  if(_hrDone[p]!==sig){
    _hrDone[p]=sig;
    const text=hrAuditText(p);
    auditLog('hr',text+(how?` (${how})`:''));
    // Verlauf für die Personalakte (Zeitstrahl)
    const found=typeof findPerson==='function'&&$(p+'-pass-in')?findPerson(gv(p+'-pass-in').trim()).m:null;
    const entry={at:Date.now(),by:currentUser||'',mod:p,id:found?String(found.id):'',name:gv(p+'-name')||'',text};
    localMutate('hrlog',l=>{l.push(entry);return l.slice(-2000);},false).catch(()=>{});
    hrDiscordRoleHint(p);
    if(p==='sa'&&$('sa-remind')&&$('sa-remind').checked&&gv('sa-art')&&!/Mündlich/.test(gv('sa-art'))){
      const days=Math.max(1,Math.min(365,parseInt(gv('sa-remind-days'))||ORG.strikeDays));
      addReminder(`${gv('sa-art')} von ${gv('sa-name')||'?'} läuft aus`,_isoInDays(days),'strike').catch(()=>{});
    }
  }
}
// Hinweis, welche Discord-Rollen nach der HR-Aktion angepasst werden müssen
function hrDiscordRoleHint(p){
  const n=gv(p+'-name')||'die Person';
  const msg=p==='ra'?`Discord-Rollen von ${n} anpassen:\n• entfernen: ${gv('ra-old')||'alter Rang'}\n• vergeben: ${gv('ra-new')||'neuer Rang'}`
    :p==='es'?`Discord-Rollen für ${n} vergeben:\n• Rang: ${gv('es-rang')||'–'}\n• Abteilung: ${gv('es-abt')||'–'}\n• Orga-Rolle ${ORG.short}`
    :p==='ku'?`Discord-Rollen von ${n} entfernen:\n• Rang ${gv('ku-rang')||''}\n• alle Abteilungs- und ${ORG.short}-Rollen`:'';
  if(msg)setTimeout(()=>uiAlert(msg,{title:'Rollen-Check Discord'}),250);
}
async function hrCopy(p){
  const el=$(p+'-pre');if(!el)return;
  copyText(el.textContent);
  hrFinish(p,'kopiert');
}
async function hrSend(p,btn){
  if(!hasRole('hr:send')){showToast('Keine Berechtigung zum Senden',{type:'err'});return;}
  if(!hasRole(HR_PFX[p][0])){showToast('Keine Berechtigung für dieses Modul',{type:'err'});return;}
  const txt=$(p+'-pre')?$(p+'-pre').textContent:'';
  if(!gv(p+'-name')){showToast('Erst eine Person auswählen bzw. einen Namen eintragen',{type:'err'});return;}
  const ok=await uiConfirm(`${HR_PFX[p][1]} jetzt in den Discord-Kanal senden?`,{title:'An Discord senden',okText:'Senden'});
  if(!ok)return;
  if(btn)btn.disabled=true;
  try{await sendToDiscord(txt);showToast('An Discord gesendet');hrFinish(p,'an Discord gesendet');}
  catch(e){showToast(e.message||'Senden fehlgeschlagen',{type:'err'});}
  finally{if(btn)btn.disabled=false;}
}
function _isoInDays(n){const d=new Date();d.setDate(d.getDate()+n);return d.toISOString().slice(0,10);}

// ===================== ERINNERUNGEN =====================
// Eigene (gespeichert) + automatische: Probezeit-Ende, ablaufende Lizenzen.
function _parseDeDate(s){
  const m=String(s||'').match(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);if(m){const y=+m[3]<100?2000+ +m[3]:+m[3];return new Date(y,+m[2]-1,+m[1]);}
  const i=String(s||'').match(/^(\d{4})-(\d{2})-(\d{2})/);if(i)return new Date(+i[1],+i[2]-1,+i[3]);
  return null;
}
function _dayDiff(d){const t=new Date();t.setHours(0,0,0,0);const x=new Date(d);x.setHours(0,0,0,0);return Math.round((x-t)/864e5);}
function _fmtDay(d){const p=n=>String(n).padStart(2,'0');return `${p(d.getDate())}.${p(d.getMonth()+1)}.${d.getFullYear()}`;}
function collectReminders(){
  const out=[];
  if(hasRole('hr*')){
    (DB.reminders||[]).filter(r=>!r.done).forEach(r=>{const d=_parseDeDate(r.due);if(d)out.push({id:r.id,due:d,text:r.text,icon:r.kind==='strike'?'ti-alert-triangle':'ti-bell',own:true,by:r.by,to:r.to||'',sub:r.to?'für '+r.to:''});});
    // Probezeit: Eintritt + Probezeit-Tage, angezeigt ab 7 Tage vorher bis 3 Tage danach
    (typeof MA!=='undefined'?MA:[]).forEach(m=>{
      const start=_parseDeDate(m.date);if(!start)return;
      const end=new Date(start);end.setDate(end.getDate()+ORG.probation);
      const diff=_dayDiff(end);
      if(diff<=7&&diff>=-3)out.push({due:end,text:`Probezeit von ${m.name} endet`,icon:'ti-hourglass',sub:m.rank});
    });
  }
  if(ORG.reports&&hasRole('rep')){
    (DB.reports||[]).forEach(r=>{
      const d=_parseDeDate(r.f&&r.f.gueltig);if(!d||['Aufgehoben','Abgelaufen'].includes(r.status))return;
      const diff=_dayDiff(d);
      if(diff<=14)out.push({due:d,text:`${(r.f.typ||ORG.reports.item)} „${r.f.titel||r.f.inhaber||'?'}“ läuft ab`,icon:'ti-certificate',sub:r.f.inhaber||''});
    });
  }
  return out.sort((a,b)=>a.due-b.due);
}
function renderReminders(){
  const box=$('dash-reminders');if(!box)return;
  const list=collectReminders();
  setOb('dash-rem-count',list.length?String(list.length):'');
  box.innerHTML=list.length?list.slice(0,12).map(r=>{
    const diff=_dayDiff(r.due);
    const when=diff<0?`seit ${-diff} Tag${diff===-1?'':'en'} fällig`:diff===0?'heute':diff===1?'morgen':`in ${diff} Tagen`;
    const cls=diff<0?'late':diff<=1?'soon':'';
    return`<li class="rem ${cls}"><span class="activity-icon"><i class="ti ${r.icon}"></i></span>
      <span class="activity-text"><span class="strong">${esc(r.text)}</span><span class="muted small">${esc(_fmtDay(r.due))} · ${when}${r.sub?' · '+esc(r.sub):''}</span></span>
      ${r.own?`<button type="button" class="btn icon ghost sm" data-action="rem-done" data-arg="${esc(r.id)}" title="Erledigt" aria-label="Erledigt"><i class="ti ti-check"></i></button>`:''}</li>`;
  }).join(''):'<li class="empty">Keine anstehenden Erinnerungen.</li>';
}
async function addReminder(text,due,kind,to){
  const id='r'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  await localMutate('reminders',l=>{l.push({id,text,due,kind:kind||'',by:currentUser||'',to:to||'',at:Date.now(),done:false});return l;},`Erinnerung angelegt: ${text} (${_fmtDay(_parseDeDate(due))})${to?' für '+to:''}`);
  showToast('Erinnerung angelegt');
}
async function addReminderFromForm(){
  const text=gv('rem-text').trim(),due=gv('rem-due'),to=(gv('rem-to')||'').trim().toLowerCase();
  if(!requireFields([['rem-text','Text eingeben'],['rem-due','Datum wählen']]))return;
  if(to&&!USERNAME_RE.test(to)){fieldError('rem-to','Zugangskennung (a–z, 0–9, . _ -)');return;}
  await addReminder(text,due,'',to);
  sv2('rem-text','');sv2('rem-due','');sv2('rem-to','');
}
async function reminderDone(id){
  let t='';
  await localMutate('reminders',l=>{const r=l.find(x=>x.id===id);if(!r)return undefined;r.done=true;r.doneBy=currentUser;t=r.text;
    // erledigte älter als 30 Tage aufräumen
    const lim=Date.now()-30*864e5;return l.filter(x=>!x.done||(x.at||0)>lim||x===r);},false);
  if(t)auditLog('reminder',`Erinnerung erledigt: ${t}`);
}
let _remNotified=false;
function notifyDueReminders(){
  if(_remNotified)return;
  const due=collectReminders().filter(r=>_dayDiff(r.due)<=0);
  if(!due.length)return;
  _remNotified=true;
  showToast(`${due.length} Erinnerung${due.length>1?'en':''} fällig – siehe Dashboard`,{type:'info'});
}
onStore('reminders',()=>{renderReminders();});

// ===================== SPEZIALBEREICHE / BERICHTE =====================
const REP=ORG.reports;
function repFieldHtml([k,l,type,opts]){
  const id='rep-f-'+k;
  if(type==='textarea')return`<div class="f span-all"><label class="fl" for="${id}">${esc(l)}</label><textarea class="fi" id="${id}" rows="4"></textarea></div>`;
  if(type==='select')return`<div class="f"><label class="fl" for="${id}">${esc(l)}</label><select class="fi" id="${id}"><option value="">-- wählen --</option>${opts.map(o=>`<option>${esc(o)}</option>`).join('')}</select></div>`;
  return`<div class="f"><label class="fl" for="${id}">${esc(l)}</label><input class="fi" id="${id}" type="${type==='date'?'date':'text'}"></div>`;
}
function buildReports(){
  if(!REP){document.querySelectorAll('[data-rep]').forEach(el=>el.remove());const v=$('v-rep');if(v)v.remove();return;}
  document.querySelectorAll('[data-rep="title"]').forEach(el=>el.textContent=REP.title);
  document.querySelectorAll('[data-rep="icon"]').forEach(el=>el.className='ti '+REP.icon);
  VIEW_TITLES.rep=REP.title;
  const form=$('rep-form');
  if(form)form.innerHTML=REP.fields.map(repFieldHtml).join('');
  const st=$('rep-status');if(st)st.innerHTML=REP.status.map(s=>`<option>${esc(s)}</option>`).join('');
  const fs=$('rep-filter-status');if(fs)fs.innerHTML='<option value="">Alle Status</option>'+REP.status.map(s=>`<option>${esc(s)}</option>`).join('');
  setOb('rep-new-title','Neuer '+REP.item.replace(/^Eintrag$/,'Eintrag'));
}
let _repEditing='';
function repClearForm(){
  _repEditing='';
  REP.fields.forEach(([k])=>sv2('rep-f-'+k,''));
  sv2('rep-status',REP.status[0]);
  setOb('rep-new-title','Neuer '+REP.item);
  show('rep-cancel',false);
}
function _repTitle(r){
  const f=r.f||{};
  return f.titel||f.patient||(f.art?f.art+(f.ort?' · '+f.ort:''):'')||f.typ||REP.item;
}
function repText(r){
  const lines=[`-# ${REP.item} . ${ORG.short}`,'',`**Nr.:** ${r.nr}`,`**Datum:** ${fmtDateTime(r.at)}`,`**Erstellt von:** ${r.by||'–'}`,`**Status:** ${r.status}`];
  REP.fields.forEach(([k,l,type])=>{const v=(r.f||{})[k];if(!v)return;
    const val=type==='date'?_fmtDay(_parseDeDate(v)):v;
    lines.push(type==='textarea'?`**${l}:**\n${val}`:`**${l}:** ${val}`);});
  return lines.join('\n');
}
async function repSave(){
  if(!hasRole('rep'))return;
  const f={};REP.fields.forEach(([k])=>{const v=gv('rep-f-'+k).trim();if(v)f[k]=v;});
  if(!Object.keys(f).length){showToast('Bitte mindestens ein Feld ausfüllen',{type:'err'});return;}
  const status=gv('rep-status')||REP.status[0];
  if(_repEditing){
    const id=_repEditing;
    await localMutate('reports',l=>{const r=l.find(x=>x.id===id);if(!r)return undefined;r.f=f;r.status=status;r.editAt=Date.now();r.editBy=currentUser;return l;},
      `${REP.item} bearbeitet: ${_repTitle({f})}`);
    showToast('Gespeichert');
  }else{
    let nr=1;
    await localMutate('reports',l=>{nr=l.reduce((m,x)=>Math.max(m,x.nr||0),0)+1;l.unshift({id:'p'+Date.now().toString(36),nr,at:Date.now(),by:currentUser,status,f});return l;},false);
    auditLog('report',`${REP.item} #${nr} angelegt: ${_repTitle({f})}`);
    showToast(`${REP.item} angelegt`);
  }
  repClearForm();
}
function repEdit(id){
  const r=(DB.reports||[]).find(x=>x.id===id);if(!r)return;
  _repEditing=id;
  REP.fields.forEach(([k])=>sv2('rep-f-'+k,(r.f||{})[k]||''));
  sv2('rep-status',r.status);
  setOb('rep-new-title',`${REP.item} #${r.nr} bearbeiten`);
  show('rep-cancel',true);
  const first=$('rep-form').querySelector('.fi');if(first)first.focus();
  $('v-rep').scrollIntoView&&$('rep-form').scrollIntoView({block:'center',behavior:'smooth'});
}
async function repDelete(id){
  const r=(DB.reports||[]).find(x=>x.id===id);if(!r)return;
  const ok=await uiConfirm(`${REP.item} #${r.nr} „${_repTitle(r)}“ löschen?`,{okText:'Löschen',danger:true});
  if(!ok)return;
  await localMutate('reports',l=>l.filter(x=>x.id!==id),`${REP.item} #${r.nr} gelöscht: ${_repTitle(r)}`);
  showToast('Gelöscht');
}
async function repSend(id){
  const r=(DB.reports||[]).find(x=>x.id===id);if(!r)return;
  const hook=ORG.webhookRep||ORG.webhook;
  if(!hook){copyText(repText(r),'Text kopiert – kein Discord-Webhook eingestellt');return;}
  const ok=await uiConfirm(`${REP.item} #${r.nr} in den Discord-Kanal senden?`,{title:'An Discord senden',okText:'Senden'});
  if(!ok)return;
  try{await sendToDiscord(repText(r),hook);showToast('An Discord gesendet');auditLog('report',`${REP.item} #${r.nr} an Discord gesendet`);}
  catch(e){showToast(e.message,{type:'err'});}
}
function repRender(){
  const box=$('rep-list');if(!box||!REP)return;
  const q=(gv('rep-q')||'').toLowerCase(),st=gv('rep-filter-status');
  const all=DB.reports||[];
  const list=all.filter(r=>(!st||r.status===st)&&(!q||JSON.stringify(r.f).toLowerCase().includes(q)||String(r.nr)===q||(r.by||'').includes(q)));
  setOb('rep-count',`${list.length} von ${all.length}`);
  box.innerHTML=list.length?list.map(r=>{
    const f=r.f||{};
    const details=REP.fields.filter(([k])=>f[k]).map(([k,l,type])=>`<dt>${esc(l)}</dt><dd>${type==='date'?esc(_fmtDay(_parseDeDate(f[k]))):esc(f[k]).replace(/\n/g,'<br>')}</dd>`).join('');
    const col=STATUS_COLORS[r.status]||(/Gültig|Veröffentlicht|Abgerechnet/.test(r.status)?'var(--gr)':/Entwurf/.test(r.status)?'var(--wa)':'var(--mu)');
    return`<details class="rep-item"><summary>
        <span class="mono muted">#${r.nr}</span>
        <span class="rep-title strong">${esc(_repTitle(r))}</span>
        <span class="rep-st" style="--c:${col}">${esc(r.status)}</span>
        <span class="muted small rep-meta">${esc(r.by||'')} · ${esc(fmtDateTime(r.at))}</span>
      </summary>
      <div class="rep-body"><dl class="kv">${details}</dl>
        <div class="toolbar">
          <button class="btn sm" data-action="rep-copy" data-arg="${esc(r.id)}"><i class="ti ti-copy"></i> Text kopieren</button>
          ${ORG.webhookRep||ORG.webhook?`<button class="btn sm" data-action="rep-send" data-arg="${esc(r.id)}"><i class="ti ti-brand-discord"></i> An Discord senden</button>`:''}
          <button class="btn sm ghost" data-action="rep-pdf" data-arg="${esc(r.id)}"><i class="ti ti-printer"></i> PDF</button>
          <span class="grow"></span>
          <button class="btn sm ghost" data-action="rep-edit" data-arg="${esc(r.id)}"><i class="ti ti-edit"></i> Bearbeiten</button>
          <button class="btn sm danger" data-action="rep-del" data-arg="${esc(r.id)}"><i class="ti ti-trash"></i> Löschen</button>
        </div></div></details>`;
  }).join(''):`<div class="empty">${all.length?'Keine Treffer.':'Noch keine Einträge.'}</div>`;
}
onStore('reports',()=>{repRender();renderReminders();});

// ===================== ÜBERSICHT ALLER ORGAS (Admin) =====================
function _orgSummary(o){
  const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(`${o.id}_${k}`)||'null')||f;}catch(e){return f;}};
  const db=read('local_db_v1',{}),data=read('local_data_v1',{}),stats=read('stats_v1',{}),audit=read('audit_v1',[]);
  const users=Object.values(db.fib_users||{});
  const acts=Object.values(data.activity||{}).map(a=>a.at||0);
  const lastAudit=audit.length?audit[audit.length-1]:null;
  const last=Math.max(0,...acts,lastAudit?lastAudit.at:0);
  const cfg=read('org_cfg_v1',{});
  const reports=((data.data||{}).reports||[]).length;
  return{o,accounts:users.length,admins:users.filter(u=>(u.roles||[]).includes('admin')).length,
    members:stats.members,membersAt:stats.at,last,lastAudit,reports,
    sheet:!!((cfg.sheet&&cfg.sheet.id)||(cfg.sheet===undefined&&o.sheet)),webhook:!!cfg.webhook,audit};
}
// Online: Kennzahlen aus der Datenbank (Admins dürfen alle Orgas lesen)
async function _fbOrgSummary(o,adminCount){
  const fs=FBX.fs,safe=p=>p.catch(e=>{console.warn('Übersicht',o.id,e.code||e);return null;});
  const [us,st,au,rep,cfg]=await Promise.all([
    safe(fs.getDocs(fbCol(fbp.users(o.id)))),safe(fs.getDoc(fbDoc(fbp.stats(o.id)))),
    safe(fs.getDocs(fs.query(fbCol(fbp.audit(o.id)),fs.orderBy('at','desc'),fs.limit(30)))),
    o.reports?safe(fs.getDoc(fbDoc(fbp.data('reports',o.id)))):Promise.resolve(null),
    safe(fs.getDoc(fbDoc(fbp.cfg(o.id))))]);
  const audit=[];if(au)au.forEach(d=>audit.push(d.data()));audit.reverse();
  const lastAudit=audit.length?audit[audit.length-1]:null;
  const stats=st&&st.exists()?st.data():{};
  let reports=0;try{if(rep&&rep.exists())reports=JSON.parse(rep.data().v).length;}catch(e){}
  let c={};try{if(cfg&&cfg.exists())c=JSON.parse(cfg.data().v)||{};}catch(e){}
  return{o,accounts:us?us.size:0,admins:adminCount,members:stats.members,membersAt:stats.at,
    last:lastAudit?lastAudit.at:0,lastAudit,reports,
    sheet:!!((c.sheet&&c.sheet.id)||(c.sheet===undefined&&o.sheet)),webhook:!!c.webhook,audit};
}
async function renderOrgOverview(){
  const box=$('ov-list');if(!box)return;
  let rows;
  if(FBMODE){
    box.innerHTML='<tr><td colspan="7" class="empty">Lade …</td></tr>';
    let admins=0;try{admins=(await FBX.fs.getDocs(fbCol(fbp.admins()))).size;}catch(e){}
    rows=await Promise.all(ORG_LIST.map(o=>_fbOrgSummary(o,0)));
    setOb('ov-total-accounts',String(rows.reduce((s,r)=>s+r.accounts,0)+admins));
    _ovRender(box,rows,admins);return;
  }
  rows=ORG_LIST.map(_orgSummary);
  _ovRender(box,rows);
}
function _ovRender(box,rows,globalAdmins){
  const sum=(k)=>rows.reduce((s,r)=>s+(r[k]||0),0);
  setOb('ov-total-members',String(sum('members')));
  if(globalAdmins==null)setOb('ov-total-accounts',String(sum('accounts')));
  setOb('ov-admins-note',globalAdmins==null?'in allen Orgas':`davon ${globalAdmins} globale Admins`);
  setOb('ov-total-active',String(rows.filter(r=>r.last>Date.now()-7*864e5).length)+' / '+rows.length);
  box.innerHTML=rows.map(r=>`<tr>
      <td><span class="ov-org">${orgLogoHtml(r.o,'ov-logo')}<span><span class="strong">${esc(r.o.short)}</span><span class="muted small">${esc(r.o.name)}</span></span></span></td>
      <td class="mono">${r.members==null?'<span class="muted">–</span>':r.members}</td>
      <td class="mono">${r.accounts}${r.admins?`<span class="muted small"> · ${r.admins} Admin</span>`:''}</td>
      <td>${r.o.reports?`<span class="mono">${r.reports}</span> <span class="muted small">${esc(r.o.reports.title)}</span>`:'<span class="muted small">Abteilungen</span>'}</td>
      <td class="small">${r.sheet?'<span class="ok-text">Sheet ✓</span>':'<span class="muted">kein Sheet</span>'} · ${r.webhook?'<span class="ok-text">Discord ✓</span>':'<span class="muted">kein Discord</span>'}</td>
      <td class="small">${r.last?esc(timeAgo(r.last)):'<span class="muted">noch nie</span>'}${r.lastAudit?`<div class="muted small ov-last">${esc(r.lastAudit.by||'')}: ${esc(r.lastAudit.text)}</div>`:''}</td>
      <td class="right"><button class="btn sm${r.o.id===ORG.id?' ghost':''}" data-action="org-pick" data-arg="${r.o.id}">${r.o.id===ORG.id?'Aktuell':'Öffnen'} <i class="ti ti-arrow-right"></i></button></td>
    </tr>`).join('');
  if(typeof renderOvChart==='function')renderOvChart(rows);
  // Letzte Ereignisse aus allen Orgas
  const feed=rows.flatMap(r=>r.audit.slice(-30).map(e=>({...e,org:r.o}))).sort((a,b)=>b.at-a.at).slice(0,15);
  const fb=$('ov-feed');
  if(fb)fb.innerHTML=feed.length?feed.map(e=>`<li><span class="ov-feed-org" style="--c:${e.org.color}">${esc(e.org.short)}</span><span class="activity-text"><span>${esc(e.text)}</span><span class="muted small">${esc(e.by||'')} · ${esc(timeAgo(e.at))}</span></span></li>`).join(''):'<li class="empty">Noch keine Ereignisse.</li>';
}
// Kennzahlen dieser Orga für die Übersicht und die Startseite (Mitarbeiter aus dem Sheet,
// im Dienst, angeheftete Ankündigung, Sheet-Status, letzte Aktivität).
// Lokal in <orga>_stats_v1, online zusätzlich in orgs/<orga>/meta/stats.
let _pulseTimer=0;
function _pulseSig(o){const c={...o};delete c.at;delete c.act;return JSON.stringify(Object.keys(c).sort().map(k=>[k,c[k]]));}
function orgPulse(patch){
  if(!ORG_CHOSEN||!patch)return;
  const key=`${ORG_PREFIX}_stats_v1`;
  let cur={};try{cur=JSON.parse(localStorage.getItem(key)||'{}')||{};}catch(e){}
  const next={...cur,...patch};delete next.act;
  const changed=_pulseSig(next)!==_pulseSig(cur);
  const actDue=!!patch.act&&Date.now()-(cur.act||0)>10*60000;   // Aktivität höchstens alle 10 Min. melden
  if(!changed&&!actDue)return;
  next.act=actDue?Date.now():(cur.act||0);
  next.at=Date.now();
  try{localStorage.setItem(key,JSON.stringify(next));}catch(e){}
  if(FBMODE&&FBX.ready&&typeof currentUser!=='undefined'&&currentUser){
    clearTimeout(_pulseTimer);
    _pulseTimer=setTimeout(()=>{
      const d={};['members','at','duty','news','sheet','act'].forEach(k=>{if(next[k]!==undefined)d[k]=next[k];});
      FBX.fs.setDoc(fbDoc(fbp.stats()),d,{merge:true}).catch(e=>console.warn('Kennzahlen',e.code||e));
    },1500);
  }
}
function saveOrgStats(){orgPulse({members:(typeof MA!=='undefined'?MA.length:0)});}

Object.assign(ACTIONS,{
  'hr-copy':p=>hrCopy(p),
  'hr-send':(p,el)=>hrSend(p,el),
  'rem-add':addReminderFromForm,
  'rem-done':id=>reminderDone(id),
  'rep-save':repSave,
  'rep-cancel':repClearForm,
  'rep-edit':id=>repEdit(id),
  'rep-del':id=>repDelete(id),
  'rep-copy':id=>{const r=(DB.reports||[]).find(x=>x.id===id);if(r)copyText(repText(r));},
  'rep-send':id=>repSend(id),
  'ov-refresh':renderOrgOverview
});
Object.assign(INPUTS,{'rep-filter':repRender});
Object.assign(CHANGES,{'rep-filter':repRender});
