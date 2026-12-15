// Orga-Portal · Audit-Log: wer hat wann was gemacht (pro Orga)
//
// Einträge liegen unter "<orga>_audit_v1" (mit gemeinsamer Datenbank auch dort).
// Sichtbar für Admins, Leaderschaft und Accounts mit dem Recht „Audit-Log“.

const AUDIT_KEY=`${ORG_PREFIX}_audit_v1`;
const AUDIT_MAX=3000;
const AUDIT_TYPES={
  login:['Anmeldung','ti-login'],
  account:['Accounts','ti-user-cog'],
  hr:['HR-Nachricht','ti-briefcase'],
  data:['Daten','ti-database'],
  report:['Berichte','ti-report'],
  reminder:['Erinnerungen','ti-bell'],
  settings:['Einstellungen','ti-settings'],
  tickets:['Meldungen','ti-message-report']
};

let _auditCache=[],_auditUnsub=null;
function auditRead(org){
  if(FBMODE)return _auditCache;
  try{const v=JSON.parse(localStorage.getItem(org?`${org}_audit_v1`:AUDIT_KEY)||'[]');return Array.isArray(v)?v:[];}catch(e){return[];}
}
// type: siehe AUDIT_TYPES · text: was passiert ist · by: optional (sonst angemeldeter Nutzer)
function auditLog(type,text,by){
  if(typeof orgPulse==='function'&&typeof currentUser!=='undefined'&&currentUser)orgPulse({act:Date.now()});
  if(FBMODE){
    const e={at:Date.now(),by:by||(typeof currentUser!=='undefined'&&currentUser)||'',type,text:String(text||'').slice(0,500)};
    if(!FBX.ready||!FBX.auth.currentUser)return Promise.resolve();
    return FBX.fs.addDoc(fbCol(fbp.audit()),e).catch(err=>console.warn('Audit-Log nicht gespeichert',err.code||err));
  }
  try{
    const list=auditRead();
    list.push({at:Date.now(),by:by||(typeof currentUser!=='undefined'&&currentUser)||'',type,text:String(text||'').slice(0,500)});
    if(list.length>AUDIT_MAX)list.splice(0,list.length-AUDIT_MAX);
    localStorage.setItem(AUDIT_KEY,JSON.stringify(list));
  }catch(e){console.warn('Audit-Log nicht gespeichert',e);}
  if($('v-audit')&&$('v-audit').classList.contains('act'))renderAudit();
  return Promise.resolve();
}
// Online: Protokoll live abonnieren (nur wer es sehen darf)
function auditStartLive(){
  if(!FBMODE||_auditUnsub||!hasRole('audit'))return;
  const q=FBX.fs.query(fbCol(fbp.audit()),FBX.fs.orderBy('at','desc'),FBX.fs.limit(AUDIT_MAX));
  _auditUnsub=FBX.fs.onSnapshot(q,snap=>{
    const l=[];snap.forEach(d=>l.push(d.data()));_auditCache=l.reverse();
    if($('v-audit')&&$('v-audit').classList.contains('act'))renderAudit();
  },err=>console.warn('Audit-Log nicht lesbar',err.code||err));
}
function auditStopLive(){if(_auditUnsub){_auditUnsub();_auditUnsub=null;}_auditCache=[];}

let _auditPage=0;
const AUDIT_PER_PAGE=50;
function _auditFiltered(){
  const q=(gv('audit-q')||'').trim().toLowerCase(),t=gv('audit-type'),who=gv('audit-who');
  return auditRead().slice().reverse().filter(e=>
    (!t||e.type===t)&&(!who||e.by===who)&&(!q||(e.text+' '+e.by).toLowerCase().includes(q)));
}
function renderAudit(resetPage){
  if(resetPage)_auditPage=0;
  const box=$('audit-list');if(!box)return;
  // Filter-Auswahl befüllen (Personen aus dem Log)
  const whoSel=$('audit-who');
  if(whoSel){
    const cur=whoSel.value,people=[...new Set(auditRead().map(e=>e.by).filter(Boolean))].sort();
    whoSel.innerHTML='<option value="">Alle Personen</option>'+people.map(p=>`<option${p===cur?' selected':''}>${esc(p)}</option>`).join('');
  }
  const list=_auditFiltered();
  const pages=Math.max(1,Math.ceil(list.length/AUDIT_PER_PAGE));
  _auditPage=Math.min(_auditPage,pages-1);
  const slice=list.slice(_auditPage*AUDIT_PER_PAGE,(_auditPage+1)*AUDIT_PER_PAGE);
  setOb('audit-count',list.length+' Einträge');
  box.innerHTML=slice.length?slice.map(e=>{
    const [label,icon]=AUDIT_TYPES[e.type]||[e.type,'ti-point'];
    return`<tr><td class="mono small nowrap">${esc(fmtDateTime(e.at))}</td><td><span class="audit-type"><i class="ti ${icon}"></i> ${esc(label)}</span></td><td class="strong">${esc(e.by||'--')}</td><td>${esc(e.text)}</td></tr>`;
  }).join(''):`<tr><td colspan="4" class="empty">Keine Einträge.</td></tr>`;
  const pgr=$('audit-pgr');
  if(pgr)pgr.innerHTML=pages>1?`<button class="btn sm ghost" data-action="audit-page" data-arg="-1"${_auditPage?'':' disabled'}><i class="ti ti-chevron-left"></i></button><span class="muted small">Seite ${_auditPage+1} von ${pages}</span><button class="btn sm ghost" data-action="audit-page" data-arg="1"${_auditPage<pages-1?'':' disabled'}><i class="ti ti-chevron-right"></i></button>`:'';
}
function fmtDateTime(ts){
  const d=new Date(ts);const p=n=>String(n).padStart(2,'0');
  return `${p(d.getDate())}.${p(d.getMonth()+1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function exportAuditCsv(){
  const rows=[['Zeit','Bereich','Person','Aktion'],..._auditFiltered().map(e=>[fmtDateTime(e.at),(AUDIT_TYPES[e.type]||[e.type])[0],e.by,e.text])];
  const csv=rows.map(r=>r.map(c=>`"${String(c==null?'':c).replace(/"/g,'""')}"`).join(';')).join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['﻿'+csv],{type:'text/csv;charset=utf-8'}));
  a.download=`${ORG.id}-audit-${new Date().toISOString().slice(0,10)}.csv`;
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

Object.assign(ACTIONS,{
  'audit-page':d=>{_auditPage+=+d;renderAudit();},
  'audit-csv':exportAuditCsv
});
Object.assign(INPUTS,{'audit-filter':()=>renderAudit(true)});
Object.assign(CHANGES,{'audit-filter':()=>renderAudit(true)});
// Einträge aus anderen Tabs / der gemeinsamen Datenbank
window.addEventListener('storage',e=>{if(e.key===AUDIT_KEY&&$('v-audit')&&$('v-audit').classList.contains('act'))renderAudit();});
