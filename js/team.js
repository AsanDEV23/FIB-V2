// =====================================================================
// Team-Alltag: Kalender mit Zusagen, Prüfungen, Dienststatistik,
// Beförderungsvorschläge mit Abstimmung, Ausrüstung/Fahrzeuge, Notizen.
// =====================================================================

function _myPass(){return String((currentProfile&&currentProfile.passId)||'').trim();}
function _personPick(val){const r=findPerson(String(val||'').trim());return r&&r.m?r.m:null;}
// „Neu seit dem letzten Mal“ – für Benachrichtigungen (erste Ladung zählt nicht)
const _seenInit={};
function _notifyNew(key,list,isRelevant,title,body){
  const sk=`${ORG_PREFIX}_seen_${key}_${_me()}`,last=+(localStorage.getItem(sk)||0);
  const maxAt=Math.max(0,...list.map(x=>+x.at||0));
  if(_seenInit[key]&&last){const neu=list.filter(x=>(+x.at||0)>last&&x.by!==_me()&&isRelevant(x));if(neu.length)notify(title(neu),body(neu),key);}
  _seenInit[key]=true;
  if(maxAt>last)try{localStorage.setItem(sk,String(maxAt));}catch(e){}
}

// ===================== (6) KALENDER =====================
const EV_TYPES=[['dienst','Dienstbesprechung','ti-briefcase','var(--bl)'],['training','Ausbildung','ti-school','var(--gr)'],['einsatz','Einsatz','ti-siren','var(--re)'],['event','Event','ti-confetti','var(--wa)'],['sonst','Sonstiges','ti-calendar','var(--mu)']];
const RSVP=[['ja','Zusage','ti-circle-check','ok'],['vl','Vielleicht','ti-help-circle',''],['nein','Absage','ti-circle-x','']];
let _calMonth=null,_calDay='',_evEditing='';
function canEvents(){return hasRole('events|hr*|td|cirg|news');}
function _evType(t){return EV_TYPES.find(x=>x[0]===t)||EV_TYPES[4];}
function _evTs(e){const d=_parseDeDate(e.date);if(!d)return 0;const [h,mi]=String(e.time||'00:00').split(':');d.setHours(+h||0,+mi||0,0,0);return d.getTime();}
function _evSorted(){return (DB.events||[]).slice().sort((a,b)=>_evTs(a)-_evTs(b));}
function _evUpcoming(){const t=_isoDay(_today());return _evSorted().filter(e=>e.date>=t);}
function _rsvpCount(e,s){return Object.values(e.rsvp||{}).filter(r=>r.s===s).length;}
function _evWhen(e){const d=_parseDeDate(e.date);return `${d?d.toLocaleDateString('de-DE',{weekday:'short',day:'2-digit',month:'2-digit'}):e.date}${e.time?' · '+e.time+' Uhr':''}${e.dur?` (${e.dur} Min.)`:''}`;}
function _evItemHtml(e,compact){
  const [,tl,ic,col]=_evType(e.type),mine=(e.rsvp||{})[_me()],canEdit=canEvents()&&(e.by===_me()||hasRole('events'));
  const names=s=>Object.values(e.rsvp||{}).filter(r=>r.s===s).map(r=>r.name).join(', ');
  return`<li class="ev-item"><span class="activity-icon" style="color:${col}"><i class="ti ${ic}"></i></span>
    <span class="activity-text"><span class="strong">${esc(e.title)}</span><span class="muted small">${esc(_evWhen(e))}${e.place?' · '+esc(e.place):''} · ${esc(tl)}</span>
    ${!compact&&e.desc?`<span class="small ev-desc">${esc(e.desc).replace(/\n/g,'<br>')}</span>`:''}
    <span class="small ev-rsvp-sum" title="${esc('Zusagen: '+(names('ja')||'–')+' · Vielleicht: '+(names('vl')||'–'))}"><span class="ok-text">${_rsvpCount(e,'ja')} Zusagen</span> · ${_rsvpCount(e,'vl')} vielleicht · ${_rsvpCount(e,'nein')} Absagen</span>
    ${!compact&&(canEdit||hasRole('hr*'))&&Object.keys(e.rsvp||{}).length?`<span class="muted small">Zugesagt: ${esc(names('ja')||'–')}</span>`:''}</span>
    <span class="ev-tools">${RSVP.map(([k,l,i,c])=>`<button class="btn sm ${mine&&mine.s===k?(c||'')+' act':'ghost'}" data-action="ev-rsvp" data-arg="${esc(e.id)}|${k}" title="${l}" aria-pressed="${mine&&mine.s===k?'true':'false'}"><i class="ti ${i}"></i>${compact?'':' '+l}</button>`).join('')}
    ${!compact&&canEdit?`<button class="btn sm ghost" data-action="ev-edit" data-arg="${esc(e.id)}" title="Bearbeiten" aria-label="Bearbeiten"><i class="ti ti-edit"></i></button><button class="btn sm ghost" data-action="ev-del" data-arg="${esc(e.id)}" title="Löschen" aria-label="Löschen"><i class="ti ti-trash"></i></button>`:''}</span></li>`;
}
function renderCal(){
  const grid=$('cal-grid');if(!grid)return;
  if(!_calMonth){const d=_today();d.setDate(1);_calMonth=d;}
  const m=new Date(_calMonth),y=m.getFullYear(),mo=m.getMonth();
  setOb('cal-month',m.toLocaleDateString('de-DE',{month:'long',year:'numeric'}));
  const first=new Date(y,mo,1),start=new Date(first);start.setDate(1-((first.getDay()+6)%7));
  const by={};(DB.events||[]).forEach(e=>{(by[e.date]=by[e.date]||[]).push(e);});
  const today=_isoDay(_today());let html=['Mo','Di','Mi','Do','Fr','Sa','So'].map(d=>`<div class="cal-dow">${d}</div>`).join('');
  for(let i=0;i<42;i++){const d=new Date(start);d.setDate(start.getDate()+i);const iso=_isoDay(d),ev=(by[iso]||[]).sort((a,b)=>_evTs(a)-_evTs(b));
    if(i>=35&&d.getMonth()!==mo)break;
    html+=`<button type="button" class="cal-day${d.getMonth()!==mo?' other':''}${iso===today?' today':''}${iso===_calDay?' sel':''}" data-action="cal-day" data-arg="${iso}" aria-label="${esc(_fmtDay(d))}${ev.length?`, ${ev.length} Termin(e)`:''}">
      <span class="cal-n">${d.getDate()}</span>${ev.slice(0,3).map(e=>`<span class="cal-ev" style="--c:${_evType(e.type)[3]}">${esc(e.time?e.time+' ':'')}${esc(e.title)}</span>`).join('')}${ev.length>3?`<span class="muted small">+${ev.length-3}</span>`:''}</button>`;}
  grid.innerHTML=html;
  const list=_calDay?_evSorted().filter(e=>e.date===_calDay):_evUpcoming();
  setOb('cal-list-title',_calDay?`Termine am ${_fmtDay(_parseDeDate(_calDay))}`:'Kommende Termine');
  show('cal-all-btn',!!_calDay);
  const box=$('cal-list');if(box)box.innerHTML=list.length?list.map(e=>_evItemHtml(e,false)).join(''):`<li class="empty">${_calDay?'Keine Termine an diesem Tag.':'Keine kommenden Termine.'}</li>`;
  show('cal-form-pan',canEvents());
}
function renderDashEvents(){
  const box=$('dash-events');if(!box)return;
  const l=_evUpcoming().slice(0,4);
  box.innerHTML=l.length?l.map(e=>_evItemHtml(e,true)).join(''):'<li class="empty">Keine kommenden Termine.</li>';
}
function evClear(){_evEditing='';['ev-title','ev-time','ev-dur','ev-place','ev-desc'].forEach(id=>sv2(id,''));sv2('ev-type','dienst');sv2('ev-date',_calDay||_isoDay(_today()));if($('ev-discord'))$('ev-discord').checked=false;setOb('ev-form-title','Neuer Termin');show('ev-cancel',false);}
function evEdit(id){const e=(DB.events||[]).find(x=>x.id===id);if(!e)return;_evEditing=id;
  sv2('ev-title',e.title);sv2('ev-type',e.type);sv2('ev-date',e.date);sv2('ev-time',e.time||'');sv2('ev-dur',e.dur||'');sv2('ev-place',e.place||'');sv2('ev-desc',e.desc||'');
  setOb('ev-form-title','Termin bearbeiten');show('ev-cancel',true);const f=$('ev-title');if(f){f.scrollIntoView({block:'center'});f.focus();}}
async function evSave(){
  if(!canEvents())return;
  if(!requireFields([['ev-title','Titel eingeben'],['ev-date','Datum wählen']]))return;
  const o={title:gv('ev-title').trim().slice(0,120),type:gv('ev-type')||'sonst',date:gv('ev-date'),time:gv('ev-time'),dur:Math.max(0,Math.min(1440,parseInt(gv('ev-dur'))||0))||'',place:gv('ev-place').trim().slice(0,80),desc:gv('ev-desc').trim().slice(0,1500)};
  const editing=_evEditing,post=$('ev-discord')&&$('ev-discord').checked;
  await localMutate('events',l=>{
    const lim=_isoDay(new Date(Date.now()-90*_DAY));l=l.filter(e=>e.date>=lim||e.id===editing);
    if(editing){const e=l.find(x=>x.id===editing);if(!e)return undefined;Object.assign(e,o,{upd:Date.now()});}
    else l.push({id:_uid('ev'),...o,by:_me(),name:_myName(),at:Date.now(),rsvp:{}});
    return l;
  },`Termin „${o.title}“ ${editing?'geändert':'angelegt'}`);
  if(post){const hook=ORG.webhookNews||ORG.webhook;
    try{await sendToDiscord(`📅 **${o.title}** (${_evType(o.type)[1]})\n🗓️ ${_evWhen(o)}${o.place?`\n📍 ${o.place}`:''}${o.desc?`\n\n${o.desc}`:''}\n\nZu- oder absagen im Portal unter „Termine“.`,hook);showToast('Termin gespeichert und in Discord gepostet');}
    catch(e){showToast('Gespeichert, aber Discord: '+e.message,{type:'err'});}}
  else showToast('Termin gespeichert');
  evClear();
}
async function evDel(id){const e=(DB.events||[]).find(x=>x.id===id);if(!e)return;
  if(!await uiConfirm(`Termin „${e.title}“ löschen?`,{okText:'Löschen',danger:true}))return;
  await localMutate('events',l=>l.filter(x=>x.id!==id),`Termin „${e.title}“ gelöscht`);}
async function evRsvp(arg){
  const [id,s]=arg.split('|');const u=_me();
  await localMutate('events',l=>{const e=l.find(x=>x.id===id);if(!e)return undefined;e.rsvp=e.rsvp||{};
    if(e.rsvp[u]&&e.rsvp[u].s===s)delete e.rsvp[u];else e.rsvp[u]={s,name:_myName(),at:Date.now()};return l;},false);
}
function printEvents(){
  const l=_calDay?_evSorted().filter(e=>e.date===_calDay):_evUpcoming();
  printDoc('Termine',`<h1>Termine</h1><p class="meta">${esc(_calDay?_fmtDay(_parseDeDate(_calDay)):'Kommende Termine')}</p>
    ${l.map(e=>`<h2>${esc(e.title)}</h2><p class="meta">${esc(_evWhen(e))}${e.place?' · '+esc(e.place):''} · ${esc(_evType(e.type)[1])}</p>${e.desc?`<pre>${esc(e.desc)}</pre>`:''}
    <p><b>Zusagen (${_rsvpCount(e,'ja')}):</b> ${esc(Object.values(e.rsvp||{}).filter(r=>r.s==='ja').map(r=>r.name).join(', ')||'–')}<br>
    <b>Vielleicht:</b> ${esc(Object.values(e.rsvp||{}).filter(r=>r.s==='vl').map(r=>r.name).join(', ')||'–')}<br><b>Absagen:</b> ${esc(Object.values(e.rsvp||{}).filter(r=>r.s==='nein').map(r=>r.name).join(', ')||'–')}</p>`).join('')||'<p>Keine Termine.</p>'}`);
}
// Erinnerung 60 Minuten vorher (bei Zusage/Vielleicht)
function evRemind(){
  if(!_me())return;const now=Date.now();
  (DB.events||[]).forEach(e=>{const r=(e.rsvp||{})[_me()];if(!r||r.s==='nein')return;const t=_evTs(e);
    if(t>now&&t-now<=60*60000){const k=`${ORG_PREFIX}_evrem_${e.id}`;if(localStorage.getItem(k))return;try{localStorage.setItem(k,'1');}catch(_){}
      notify(`Gleich: ${e.title}`,`${e.time?'Um '+e.time+' Uhr':'Heute'}${e.place?' · '+e.place:''}`,'ev-'+e.id);}});
}
setInterval(evRemind,60000);
onStore('events',l=>{renderCal();renderDashEvents();renderTasks();evRemind();
  _notifyNew('events',l||[],()=>true,n=>n.length>1?`${n.length} neue Termine`:`Neuer Termin: ${n[0].title}`,n=>n.slice(0,3).map(e=>`${e.title} – ${_evWhen(e)}`).join('\n'));});
TASK_SOURCES.push(()=>{
  if(!_me())return[];const out=[],t=_isoDay(_today()),wk=_isoDay(new Date(Date.now()+7*_DAY));
  const up=_evUpcoming().filter(e=>e.date<=wk);
  const open=up.filter(e=>!(e.rsvp||{})[_me()]);
  if(open.length)out.push({icon:'ti-calendar-question',text:`${open.length} Termin${open.length>1?'e':''} ohne Rückmeldung`,sub:'Bitte zu- oder absagen',action:'nav',arg:'cal',btn:'Ansehen'});
  up.filter(e=>e.date===t&&((e.rsvp||{})[_me()]||{}).s==='ja').forEach(e=>out.push({icon:'ti-calendar-event',text:`Heute: ${e.title}`,sub:`${e.time?e.time+' Uhr':''}${e.place?' · '+e.place:''}`,action:'nav',arg:'cal',btn:'Details'}));
  return out;
});

// ===================== (7) PRÜFUNGEN =====================
let _exEditing='',_exTake=null;
function canExam(){return hasRole('exam|td');}
function parseQuestions(txt){
  const qs=[];
  String(txt||'').split(/\n\s*\n/).map(b=>b.split('\n').map(l=>l.trim()).filter(Boolean)).filter(b=>b.length).forEach(b=>{
    const q=b[0].replace(/^\d+[.)]\s*/,'');const opts=[];let a=-1;
    b.slice(1).forEach(l=>{const m=l.match(/^([*+\-–])\s*(.+)$/);if(!m)return;if(m[1]==='*'||m[1]==='+'){if(a<0)a=opts.length;}opts.push(m[2]);});
    qs.push({q,opts,a});
  });
  return qs;
}
function questionsText(qs){return(qs||[]).map(q=>[q.q,...q.opts.map((o,i)=>`${i===q.a?'*':'-'} ${o}`)].join('\n')).join('\n\n');}
function _exMyRes(exId){return(DB.examRes||[]).filter(r=>r.exam===exId&&r.u===_me()).sort((a,b)=>b.at-a.at);}
function _exCooldown(exId){const last=_exMyRes(exId)[0];if(!last||last.passed)return 0;const left=last.at+24*36e5-Date.now();return left>0?left:0;}
function renderExams(){
  const box=$('exam-list');if(!box)return;
  const mgr=canExam(),list=(DB.exams||[]).filter(e=>mgr||e.active).sort((a,b)=>a.title.localeCompare(b.title));
  box.innerHTML=list.length?list.map(e=>{const mine=_exMyRes(e.id),best=mine.find(r=>r.passed),cd=_exCooldown(e.id);
    return`<li><span class="activity-icon"><i class="ti ti-checklist"></i></span><span class="activity-text"><span class="strong">${esc(e.title)} ${e.active?'':'<span class="role-tag">entwurf</span>'}</span>
      <span class="muted small">${e.questions.length} Fragen · bestanden ab ${e.pass}%${e.training?` · Ausbildung „${esc(e.training)}“`:''}</span>
      ${e.desc?`<span class="small">${esc(e.desc)}</span>`:''}
      <span class="small">${best?`<span class="ok-text"><i class="ti ti-check"></i> bestanden (${best.pct}%)</span>`:mine.length?`<span class="err-text">nicht bestanden (${mine[0].pct}%)</span>${cd?` · erneut in ${Math.ceil(cd/36e5)} Std.`:''}`:'<span class="muted">noch nicht abgelegt</span>'}</span></span>
      <span class="ev-tools">${e.active&&!cd?`<button class="btn sm ok" data-action="ex-start" data-arg="${esc(e.id)}"><i class="ti ti-player-play"></i> ${mine.length?'Erneut':'Starten'}</button>`:''}
      ${mgr?`<button class="btn sm ghost" data-action="ex-edit" data-arg="${esc(e.id)}" title="Bearbeiten" aria-label="Bearbeiten"><i class="ti ti-edit"></i></button><button class="btn sm ghost" data-action="ex-del" data-arg="${esc(e.id)}" title="Löschen" aria-label="Löschen"><i class="ti ti-trash"></i></button>`:''}</span></li>`;}).join('')
    :`<li class="empty">${mgr?'Noch keine Prüfung angelegt.':'Zurzeit keine Prüfungen freigegeben.'}</li>`;
  show('exam-form-pan',mgr);
  renderExamResults();
}
function renderExamResults(){
  const mgr=canExam(),all=(DB.examRes||[]).slice().sort((a,b)=>b.at-a.at),rows=mgr?all:all.filter(r=>r.u===_me());
  const ex=id=>(DB.exams||[]).find(e=>e.id===id);
  setOb('exam-res-title',mgr?'Ergebnisse aller':'Meine Ergebnisse');
  fillTable('exam-res-body',rows.slice(0,200).map(r=>{const e=ex(r.exam);return`<tr><td class="strong">${esc(r.name)}${mgr?` <span class="muted small">@${esc(r.u)}</span>`:''}</td><td>${esc(e?e.title:r.title||'?')}</td>
    <td class="right mono">${r.score}/${r.total} · ${r.pct}%</td><td>${r.passed?'<span class="st-chip" style="--c:var(--gr)">bestanden</span>':'<span class="st-chip" style="--c:var(--re)">nicht bestanden</span>'}</td>
    <td class="muted small">${esc(fmtDateTime(r.at))}</td>
    <td class="right">${r.passed&&e&&e.training&&hasRole('td')&&!r.confirmed?`<button class="btn sm" data-action="ex-confirm" data-arg="${esc(r.id)}" title="${r.passId?'':'Keine Pass-ID im Profil'}"><i class="ti ti-school"></i> Ausbildung eintragen</button>`:r.confirmed?'<span class="muted small">eingetragen</span>':''}</td></tr>`;}).join(''),'exam-res-empty',!rows.length);
}
function exClear(){_exEditing='';['ex-title','ex-desc','ex-training','ex-q'].forEach(id=>sv2(id,''));sv2('ex-pass','80');if($('ex-active'))$('ex-active').checked=true;setOb('ex-form-title','Neue Prüfung');show('ex-cancel',false);setOb('ex-q-info','');}
function exEdit(id){const e=(DB.exams||[]).find(x=>x.id===id);if(!e)return;_exEditing=id;
  sv2('ex-title',e.title);sv2('ex-desc',e.desc||'');sv2('ex-training',e.training||'');sv2('ex-pass',e.pass);sv2('ex-q',questionsText(e.questions));if($('ex-active'))$('ex-active').checked=!!e.active;
  setOb('ex-form-title','Prüfung bearbeiten');show('ex-cancel',true);exQInfo();const f=$('ex-title');if(f){f.scrollIntoView({block:'center'});f.focus();}}
function exQInfo(){const qs=parseQuestions(gv('ex-q')),bad=qs.filter(q=>q.opts.length<2||q.a<0).length;
  setOb('ex-q-info',qs.length?`${qs.length} Frage${qs.length>1?'n':''} erkannt${bad?` – ${bad} ohne mind. 2 Antworten bzw. ohne richtige (*) Antwort`:''}`:'');}
async function exSave(){
  if(!canExam())return;
  if(!requireFields([['ex-title','Titel eingeben'],['ex-q','Fragen eingeben']]))return;
  const qs=parseQuestions(gv('ex-q'));
  const bad=qs.findIndex(q=>q.opts.length<2||q.a<0);
  if(!qs.length||bad>=0){fieldError('ex-q',bad>=0?`Frage ${bad+1}: mindestens 2 Antworten und genau eine richtige (mit * davor)`:'Keine Fragen erkannt');return;}
  const o={title:gv('ex-title').trim().slice(0,100),desc:gv('ex-desc').trim().slice(0,600),training:gv('ex-training').trim().slice(0,80),pass:Math.max(1,Math.min(100,parseInt(gv('ex-pass'))||80)),questions:qs,active:!!($('ex-active')&&$('ex-active').checked)};
  const editing=_exEditing;
  await localMutate('exams',l=>{if(editing){const e=l.find(x=>x.id===editing);if(!e)return undefined;Object.assign(e,o,{upd:Date.now()});}else l.push({id:_uid('ex'),...o,by:_me(),at:Date.now()});return l;},`Prüfung „${o.title}“ ${editing?'geändert':'angelegt'}`);
  showToast('Prüfung gespeichert');exClear();
}
async function exDel(id){const e=(DB.exams||[]).find(x=>x.id===id);if(!e)return;
  if(!await uiConfirm(`Prüfung „${e.title}“ löschen? Ergebnisse bleiben erhalten.`,{okText:'Löschen',danger:true}))return;
  await localMutate('exams',l=>l.filter(x=>x.id!==id),`Prüfung „${e.title}“ gelöscht`);}
function exStart(id){
  const e=(DB.exams||[]).find(x=>x.id===id);if(!e||!e.active)return;
  if(_exCooldown(id)){showToast('Nach einem Fehlversuch erst nach 24 Stunden erneut möglich',{type:'info'});return;}
  _exTake={id,start:Date.now()};
  const box=$('exam-take');if(!box)return;
  box.innerHTML=`<div class="pan-h"><div class="pan-t"><i class="ti ti-pencil"></i> ${esc(e.title)}</div><span class="muted small">${e.questions.length} Fragen · bestanden ab ${e.pass}%</span></div>
    <div class="pan-b"><ol class="ex-qs">${e.questions.map((q,i)=>`<li><fieldset><legend class="strong">${esc(q.q)}</legend>${q.opts.map((o,j)=>`<label class="check-row"><input type="radio" name="exq-${i}" value="${j}"> ${esc(o)}</label>`).join('')}</fieldset></li>`).join('')}</ol>
    <div class="toolbar"><button class="btn ghost" data-action="ex-abort">Abbrechen</button><span class="grow"></span><button class="btn ok" data-action="ex-submit"><i class="ti ti-send"></i> Abgeben</button></div></div>`;
  box.hidden=false;box.scrollIntoView({block:'start'});
}
async function exSubmit(){
  if(!_exTake)return;const e=(DB.exams||[]).find(x=>x.id===_exTake.id);if(!e)return;
  const ans=e.questions.map((q,i)=>{const c=document.querySelector(`input[name="exq-${i}"]:checked`);return c?+c.value:-1;});
  const miss=ans.filter(a=>a<0).length;
  if(miss&&!await uiConfirm(`${miss} Frage${miss>1?'n sind':' ist'} noch offen. Trotzdem abgeben?`,{okText:'Abgeben'}))return;
  const score=ans.filter((a,i)=>a===e.questions[i].a).length,total=e.questions.length,pct=Math.round(score/total*100),passed=pct>=e.pass;
  const res={id:_uid('er'),exam:e.id,title:e.title,u:_me(),name:_myName(),passId:_myPass(),score,total,pct,passed,at:Date.now(),confirmed:false};
  await localMutate('examRes',l=>{l.push(res);return l.slice(-500);},`Prüfung „${e.title}“ abgelegt: ${pct}% (${passed?'bestanden':'nicht bestanden'})`);
  _exTake=null;const box=$('exam-take');
  if(box){box.innerHTML=`<div class="pan-b ex-result ${passed?'ok':'fail'}"><i class="ti ti-${passed?'trophy':'mood-sad'}"></i><div><div class="strong">${passed?'Bestanden!':'Leider nicht bestanden'}</div>
    <div>${score} von ${total} richtig (${pct}%, nötig: ${e.pass}%)</div>${passed&&e.training?'<div class="muted small">Die Ausbildung wird von der Training Division eingetragen.</div>':passed?'':'<div class="muted small">Ein neuer Versuch ist in 24 Stunden möglich.</div>'}</div>
    <button class="btn sm ghost" data-action="ex-abort">Schließen</button></div>`;}
}
async function exConfirm(id){
  const r=(DB.examRes||[]).find(x=>x.id===id),e=r&&(DB.exams||[]).find(x=>x.id===r.exam);if(!r||!e||!e.training)return;
  let pid=r.passId;
  if(!pid){const m=MA.find(x=>x.name.toLowerCase()===String(r.name).toLowerCase());pid=m?m.id:'';}
  if(!pid){pid=await uiPrompt(`Pass-ID von ${r.name} für die Ausbildung „${e.training}“:`,{title:'Pass-ID fehlt',okText:'Eintragen'});if(!pid)return;pid=String(pid).trim();}
  await localMutate('extraTrainings',o=>{o=o||{};const l=(o[pid]||[]).filter(t=>t.name!==e.training);l.push({name:e.training,passed:true,at:Date.now(),by:_me()});o[pid]=l;return o;},`Ausbildung „${e.training}“ für ${r.name} eingetragen (Prüfung)`);
  await localMutate('examRes',l=>{const x=l.find(y=>y.id===id);if(!x)return undefined;x.confirmed=true;return l;},false);
  showToast('Ausbildung eingetragen');
}
function printExamResults(){
  const mgr=canExam(),rows=(DB.examRes||[]).filter(r=>mgr||r.u===_me()).sort((a,b)=>b.at-a.at);
  printDoc('Prüfungsergebnisse',`<h1>Prüfungsergebnisse</h1><table class="kv"><tr><th>Person</th><th>Prüfung</th><th>Ergebnis</th><th>Datum</th></tr>
    ${rows.map(r=>`<tr><td>${esc(r.name)}</td><td>${esc(r.title||'')}</td><td>${r.score}/${r.total} (${r.pct}%) – ${r.passed?'bestanden':'nicht bestanden'}</td><td>${esc(fmtDateTime(r.at))}</td></tr>`).join('')}</table>`);
}
onStore('exams',l=>{renderExams();_notifyNew('exams',(l||[]).filter(e=>e.active),()=>true,n=>`Neue Prüfung: ${n[0].title}`,()=>'Im Portal unter „Prüfungen“ ablegen.');});
onStore('examRes',()=>{renderExamResults();renderExams();renderTasks();});
TASK_SOURCES.push(()=>{if(!hasRole('td'))return[];const ex=id=>(DB.exams||[]).find(e=>e.id===id);
  const n=(DB.examRes||[]).filter(r=>r.passed&&!r.confirmed&&(ex(r.exam)||{}).training).length;
  return n?[{icon:'ti-school',text:`${n} bestandene Prüfung${n>1?'en':''} – Ausbildung eintragen`,sub:'Prüfungen → Ergebnisse',action:'nav',arg:'exam',btn:'Öffnen'}]:[];});

// ===================== (8) DIENSTSTATISTIK =====================
let _dstDays=30;
function dutyRange(days){
  const {open,log}=_duty(),now=Date.now(),from=now-days*_DAY,by={};
  const get=(u,name)=>by[u]||(by[u]={u,name:name||u,ms:0,shifts:0});
  const add=(r,a,b)=>{const ov=Math.max(0,Math.min(b,now)-Math.max(a,from));if(ov>0){r.ms+=ov;r.shifts++;}};
  log.forEach(x=>{const r=get(x.u,x.name);r.name=x.name||r.name;add(r,x.a,x.b);});
  Object.entries(open).forEach(([u,s])=>{const r=get(u,s.name);add(r,s.at,now);});
  return Object.values(by).sort((a,b)=>b.ms-a.ms||a.name.localeCompare(b.name));
}
function renderDutyStats(){
  const box=$('dst-body');if(!box||!hasRole('hr*'))return;
  const rows=dutyRange(_dstDays),max=Math.max(1,...rows.map(r=>r.ms)),soll=(ORG.minWeekH||0)*36e5*_dstDays/7;
  sv2('dst-range',String(_dstDays));
  setOb('dst-soll',ORG.minWeekH?`Soll: ${String(ORG.minWeekH).replace('.',',')} Std./Woche = ${_fmtH(soll)} Std. im Zeitraum`:'Kein Wochen-Soll eingestellt (Einstellungen → Organisation).');
  const total=rows.reduce((s,r)=>s+r.ms,0);
  setOb('dst-total',`${_fmtH(total)} Std. gesamt · ${rows.length} Personen`);
  fillTable('dst-body',rows.map((r,i)=>{const low=soll&&r.ms<soll;return`<tr><td class="right mono muted">${i+1}</td><td class="strong">${esc(r.name)}</td>
    <td><div class="dst-bar"><span style="width:${Math.max(2,Math.round(r.ms/max*100))}%"></span></div></td>
    <td class="right mono">${_fmtH(r.ms)} h</td><td class="right mono muted">${r.shifts}</td><td class="right mono muted">${_fmtH(r.ms/(_dstDays/7))} h</td>
    <td>${low?'<span class="st-chip" style="--c:var(--re)">unter Soll</span>':soll?'<span class="st-chip" style="--c:var(--gr)">ok</span>':''}</td></tr>`;}).join(''),'dst-empty',!rows.length);
}
function printDutyStats(){
  const rows=dutyRange(_dstDays),soll=(ORG.minWeekH||0)*36e5*_dstDays/7;
  printDoc('Dienststatistik',`<h1>Dienststatistik</h1><p class="meta">Letzte ${_dstDays} Tage${ORG.minWeekH?` · Soll ${_fmtH(soll)} Std.`:''}</p>
    <table class="kv"><tr><th>#</th><th>Person</th><th>Stunden</th><th>Schichten</th><th>Ø/Woche</th></tr>${rows.map((r,i)=>`<tr><td>${i+1}</td><td>${esc(r.name)}${soll&&r.ms<soll?' (unter Soll)':''}</td><td>${_fmtH(r.ms)}</td><td>${r.shifts}</td><td>${_fmtH(r.ms/(_dstDays/7))}</td></tr>`).join('')}</table>`);
}
onStore('duty',()=>renderDutyStats());
TASK_SOURCES.push(()=>{if(!ORG.minWeekH||!_me())return[];const me=dutyStats().find(r=>r.u===_me());const h=me?me.week/36e5:0;
  const d=(new Date().getDay()+6)%7;if(d<4||h>=ORG.minWeekH)return[];
  return[{icon:'ti-clock-exclamation',text:`Dienst-Soll: ${_fmtH(h*36e5)} von ${String(ORG.minWeekH).replace('.',',')} Std. diese Woche`,sub:'Die Woche endet am Sonntag',action:'nav',arg:'duty',btn:'Dienst'}];});

// ===================== (9) BEFÖRDERUNGSVORSCHLÄGE =====================
const VOTE_VALS=[['ja','Dafür','ti-thumb-up','ok'],['nein','Dagegen','ti-thumb-down','danger'],['enth','Enthaltung','ti-minus','']];
let _vtShowAll=false;
function _vtCount(v,k){return Object.values(v.votes||{}).filter(x=>x.v===k).length;}
function vtLookup(){
  const m=_personPick(gv('vt-pass'));const f=$('vt-found');
  if(f)f.innerHTML=!gv('vt-pass').trim()?'':m?`<span class="ok-text"><i class="ti ti-check"></i> <b>${esc(m.name)}</b> · ${esc(m.rank||'')}</span>`:'<span class="err-text"><i class="ti ti-x"></i> Kein Treffer</span>';
  const sel=$('vt-to');
  if(sel){sel.innerHTML=RANKS.map(r=>`<option>${esc(r)}</option>`).join('');if(m){const i=RANKS.indexOf(m.rank);sv2('vt-to',i>0?RANKS[i-1]:m.rank||RANKS[0]);}}
}
function vtPropose(id){sv('votes');sv2('vt-pass',id||'');vtLookup();const r=$('vt-reason');if(r)r.focus();}
async function vtSave(){
  const m=_personPick(gv('vt-pass'));
  if(!m){fieldError('vt-pass','Person aus dem Verzeichnis wählen (Name oder Pass-ID)');return;}
  if(!requireFields([['vt-reason','Begründung angeben']]))return;
  const to=gv('vt-to');if(to===m.rank){fieldError('vt-to','Das ist schon der aktuelle Rang');return;}
  if((DB.votes||[]).some(v=>v.status==='offen'&&String(v.maId)===String(m.id))){fieldError('vt-pass','Für diese Person läuft schon ein Vorschlag');return;}
  const v={id:_uid('vt'),maId:m.id,name:m.name,from:m.rank||'',to,reason:gv('vt-reason').trim().slice(0,800),by:_me(),byName:_myName(),at:Date.now(),status:'offen',votes:{[_me()]:{v:'ja',name:_myName(),at:Date.now()}}};
  await localMutate('votes',l=>{l.push(v);return l.slice(-300);},`Beförderung vorgeschlagen: ${m.name} → ${to}`);
  sv2('vt-pass','');sv2('vt-reason','');vtLookup();showToast('Vorschlag eingereicht');
}
async function vtVote(arg){const [id,k]=arg.split('|');const u=_me();
  await localMutate('votes',l=>{const v=l.find(x=>x.id===id);if(!v||v.status!=='offen')return undefined;v.votes=v.votes||{};
    if(v.votes[u]&&v.votes[u].v===k)delete v.votes[u];else v.votes[u]={v:k,name:_myName(),at:Date.now()};return l;},false);}
async function vtDecide(arg){
  const [id,dec]=arg.split('|');const v=(DB.votes||[]).find(x=>x.id===id);if(!v)return;
  if(!hasRole('hr:rang')){showToast('Entscheiden darf nur, wer Ranganpassungen machen darf',{type:'err'});return;}
  const ok=dec==='angenommen';
  if(!await uiConfirm(`Vorschlag für ${v.name} (${v.from} → ${v.to}) ${ok?'annehmen':'ablehnen'}? Stimmen: ${_vtCount(v,'ja')} dafür, ${_vtCount(v,'nein')} dagegen.`,{okText:ok?'Annehmen':'Ablehnen',danger:!ok}))return;
  await localMutate('votes',l=>{const x=l.find(y=>y.id===id);if(!x)return undefined;x.status=dec;x.doneBy=_me();x.doneAt=Date.now();return l;},`Beförderungsvorschlag ${v.name} ${ok?'angenommen':'abgelehnt'}`);
  if(ok&&MA.some(m=>String(m.id)===String(v.maId))){sv('rang');sv2('ra-pass-in',v.maId);lookupPass('ra');sv2('ra-new',v.to);updatePreview('ra');showToast('Ranganpassung vorausgefüllt – bitte prüfen und senden');}
}
async function vtDel(id){const v=(DB.votes||[]).find(x=>x.id===id);if(!v)return;
  if(!await uiConfirm(`Vorschlag für ${v.name} löschen?`,{okText:'Löschen',danger:true}))return;
  await localMutate('votes',l=>l.filter(x=>x.id!==id),`Beförderungsvorschlag ${v.name} gelöscht`);}
function renderVotes(){
  const box=$('vt-list');if(!box||!hasRole('hr*'))return;
  if($('vt-to')&&!$('vt-to').options.length)vtLookup();
  const l=(DB.votes||[]).slice().sort((a,b)=>(a.status==='offen'?0:1)-(b.status==='offen'?0:1)||b.at-a.at).filter(v=>_vtShowAll||v.status==='offen'||v.doneAt>Date.now()-14*_DAY);
  setOb('vt-count',String((DB.votes||[]).filter(v=>v.status==='offen').length||''));
  box.innerHTML=l.length?l.map(v=>{const mine=(v.votes||{})[_me()],open=v.status==='offen';
    return`<li class="vt-item${open?'':' done'}"><span class="activity-icon"><i class="ti ti-trending-up"></i></span><span class="activity-text">
      <span><button type="button" class="name-link strong" data-action="person" data-arg="${esc(v.maId)}">${esc(v.name)}</button> · ${esc(v.from||'?')} → <b>${esc(v.to)}</b> ${open?'':`<span class="st-chip" style="--c:${v.status==='angenommen'?'var(--gr)':'var(--re)'}">${esc(v.status)}</span>`}</span>
      <span class="small">${esc(v.reason)}</span>
      <span class="muted small">von ${esc(v.byName||v.by)} · ${esc(timeAgo(v.at))} · <span class="ok-text">${_vtCount(v,'ja')} dafür</span> · <span class="err-text">${_vtCount(v,'nein')} dagegen</span> · ${_vtCount(v,'enth')} Enthaltung</span>
      <span class="muted small">${esc(Object.values(v.votes||{}).map(x=>`${x.name}: ${(VOTE_VALS.find(y=>y[0]===x.v)||[])[1]||x.v}`).join(' · '))}</span></span>
      <span class="ev-tools">${open?VOTE_VALS.map(([k,lb,ic,c])=>`<button class="btn sm ${mine&&mine.v===k?(c||'')+' act':'ghost'}" data-action="vt-vote" data-arg="${esc(v.id)}|${k}" title="${lb}" aria-pressed="${mine&&mine.v===k?'true':'false'}"><i class="ti ${ic}"></i></button>`).join(''):''}
      ${open&&hasRole('hr:rang')?`<button class="btn sm ok" data-action="vt-decide" data-arg="${esc(v.id)}|angenommen">Annehmen</button><button class="btn sm ghost" data-action="vt-decide" data-arg="${esc(v.id)}|abgelehnt">Ablehnen</button>`:''}
      ${v.by===_me()||hasRole('leader')?`<button class="btn sm ghost" data-action="vt-del" data-arg="${esc(v.id)}" title="Löschen" aria-label="Löschen"><i class="ti ti-trash"></i></button>`:''}</span></li>`;}).join('')
    :'<li class="empty">Keine offenen Vorschläge.</li>';
}
onStore('votes',l=>{renderVotes();renderTasks();_notifyNew('votes',l||[],v=>v.status==='offen',n=>`Neuer Beförderungsvorschlag: ${n[0].name}`,n=>n.map(v=>`${v.name} → ${v.to}`).join('\n'));});
TASK_SOURCES.push(()=>{if(!hasRole('hr*'))return[];const n=(DB.votes||[]).filter(v=>v.status==='offen'&&!(v.votes||{})[_me()]).length;
  return n?[{icon:'ti-thumb-up',text:`${n} Beförderungsvorschl${n>1?'äge':'ag'} – deine Stimme fehlt`,sub:'Abstimmen unter „Beförderungen“',action:'nav',arg:'votes',btn:'Abstimmen'}]:[];});

// ===================== (10) AUSRÜSTUNG & FAHRZEUGE =====================
const EQ_TYPES=[['fahrzeug','Fahrzeug','ti-car'],['waffe','Waffe','ti-target'],['funk','Funkgerät','ti-antenna'],['ausweis','Ausweis / Marke','ti-id'],['schluessel','Schlüssel','ti-key'],['sonst','Sonstiges','ti-package']];
const EQ_STATUS=[['frei','Verfügbar','var(--gr)'],['aus','Ausgegeben','var(--bl)'],['defekt','Defekt','var(--wa)'],['weg','Verloren','var(--re)']];
function canEquip(){return hasRole('equip');}
function _eqType(t){return EQ_TYPES.find(x=>x[0]===t)||EQ_TYPES[5];}
function _eqSt(s){return EQ_STATUS.find(x=>x[0]===s)||EQ_STATUS[0];}
function equipOf(m){if(!m)return[];const n=String(m.name||'').toLowerCase();return(DB.equip||[]).filter(x=>x.holder&&(String(x.holder.id)===String(m.id)||String(x.holder.name||'').toLowerCase()===n));}
function _myEquip(){const pid=_myPass(),n=_myName().toLowerCase();return(DB.equip||[]).filter(x=>x.holder&&((pid&&String(x.holder.id)===pid)||String(x.holder.name||'').toLowerCase()===n));}
function _eqRow(x,mgr){const [,tl,ic]=_eqType(x.type),[,sl,sc]=_eqSt(x.status);
  return`<tr><td><i class="ti ${ic}"></i> <span class="strong">${esc(x.label)}</span>${x.serial?` <span class="mono muted small">${esc(x.serial)}</span>`:''}<div class="muted small">${esc(tl)}${x.note?' · '+esc(x.note):''}</div></td>
    <td><span class="st-chip" style="--c:${sc}">${esc(sl)}</span></td><td>${x.holder?`<button type="button" class="name-link" data-action="person" data-arg="${esc(x.holder.id)}">${esc(x.holder.name)}</button>`:'<span class="muted">–</span>'}</td>
    <td class="muted small">${x.hist&&x.hist.length?esc(timeAgo(x.hist[x.hist.length-1].at)):''}</td>
    <td class="right">${mgr?`${x.holder?`<button class="btn sm" data-action="eq-return" data-arg="${esc(x.id)}"><i class="ti ti-arrow-back-up"></i> Zurück</button>`:`<button class="btn sm" data-action="eq-give" data-arg="${esc(x.id)}"><i class="ti ti-hand-grab"></i> Ausgeben</button>`}
      <select class="fi auto sm" data-change="eq-status" data-arg="${esc(x.id)}" aria-label="Status">${EQ_STATUS.map(([k,l])=>`<option value="${k}"${k===(x.status||'frei')?' selected':''}>${l}</option>`).join('')}</select>
      <button class="btn sm ghost" data-action="eq-hist" data-arg="${esc(x.id)}" title="Verlauf" aria-label="Verlauf"><i class="ti ti-history"></i></button>
      <button class="btn sm ghost" data-action="eq-del" data-arg="${esc(x.id)}" title="Löschen" aria-label="Löschen"><i class="ti ti-trash"></i></button>`:''}</td></tr>`;}
function renderEquip(){
  if(!$('eq-body'))return;
  const mgr=canEquip(),q=(gv('eq-q')||'').toLowerCase(),fs=gv('eq-filter')||'';
  const mine=_myEquip();
  const mb=$('eq-mine');if(mb)mb.innerHTML=mine.length?mine.map(x=>`<li><span class="activity-icon"><i class="ti ${_eqType(x.type)[2]}"></i></span><span class="activity-text"><span class="strong">${esc(x.label)}</span><span class="muted small">${esc(_eqType(x.type)[1])}${x.serial?' · '+esc(x.serial):''}</span></span></li>`).join(''):'<li class="empty">Dir ist nichts zugewiesen.</li>';
  show('eq-all-pan',mgr);show('eq-form-pan',mgr);
  if(!mgr)return;
  const all=DB.equip||[];
  setOb('eq-stats',EQ_STATUS.map(([k,l])=>`${all.filter(x=>(x.status||'frei')===k).length} ${l.toLowerCase()}`).join(' · '));
  const rows=all.filter(x=>(!fs||(x.status||'frei')===fs||x.type===fs)&&(!q||[x.label,x.serial,x.note,x.holder&&x.holder.name].join(' ').toLowerCase().includes(q))).sort((a,b)=>a.type.localeCompare(b.type)||a.label.localeCompare(b.label));
  fillTable('eq-body',rows.map(x=>_eqRow(x,true)).join(''),'eq-empty',!rows.length);
}
async function eqSave(){
  if(!canEquip())return;if(!requireFields([['eq-label','Bezeichnung eingeben']]))return;
  const o={id:_uid('eq'),type:gv('eq-type')||'sonst',label:gv('eq-label').trim().slice(0,80),serial:gv('eq-serial').trim().slice(0,40),note:gv('eq-note').trim().slice(0,200),status:'frei',holder:null,hist:[{at:Date.now(),by:_myName(),text:'Angelegt'}]};
  await localMutate('equip',l=>{l.push(o);return l;},`Ausrüstung „${o.label}“ angelegt`);
  ['eq-label','eq-serial','eq-note'].forEach(id=>sv2(id,''));showToast('Gespeichert');
}
async function _eqUpd(id,fn,audit){await localMutate('equip',l=>{const x=l.find(y=>y.id===id);if(!x)return undefined;fn(x);x.hist=(x.hist||[]).slice(-40);return l;},audit);}
async function eqGive(id){const x=(DB.equip||[]).find(y=>y.id===id);if(!x)return;
  const v=await uiPrompt(`„${x.label}“ ausgeben an (Name oder Pass-ID):`,{title:'Ausgeben',okText:'Ausgeben'});if(!v)return;
  const m=_personPick(v);if(!m){showToast('Keine eindeutige Person im Verzeichnis gefunden',{type:'err'});return;}
  await _eqUpd(id,y=>{y.holder={id:m.id,name:m.name};y.status='aus';y.hist.push({at:Date.now(),by:_myName(),text:`Ausgegeben an ${m.name}`});},`„${x.label}“ an ${m.name} ausgegeben`);}
async function eqReturn(id){const x=(DB.equip||[]).find(y=>y.id===id);if(!x||!x.holder)return;const who=x.holder.name;
  await _eqUpd(id,y=>{y.holder=null;if(y.status==='aus')y.status='frei';y.hist.push({at:Date.now(),by:_myName(),text:`Zurückgegeben von ${who}`});},`„${x.label}“ von ${who} zurückgenommen`);}
async function eqStatus(id,s){const x=(DB.equip||[]).find(y=>y.id===id);if(!x)return;
  await _eqUpd(id,y=>{y.status=s;y.hist.push({at:Date.now(),by:_myName(),text:`Status: ${_eqSt(s)[1]}`});},`„${x.label}“: ${_eqSt(s)[1]}`);}
async function eqDel(id){const x=(DB.equip||[]).find(y=>y.id===id);if(!x)return;
  if(!await uiConfirm(`„${x.label}“ löschen?`,{okText:'Löschen',danger:true}))return;
  await localMutate('equip',l=>l.filter(y=>y.id!==id),`Ausrüstung „${x.label}“ gelöscht`);}
function eqHist(id){const x=(DB.equip||[]).find(y=>y.id===id);if(!x)return;
  uiAlert((x.hist||[]).slice().reverse().map(h=>`${fmtDateTime(h.at)} · ${h.by}: ${h.text}`).join('\n')||'Kein Verlauf.',{title:`Verlauf: ${x.label}`});}
function printEquip(){
  const rows=(DB.equip||[]).slice().sort((a,b)=>a.type.localeCompare(b.type)||a.label.localeCompare(b.label));
  printDoc('Ausrüstung',`<h1>Ausrüstung &amp; Fahrzeuge</h1><table class="kv"><tr><th>Bezeichnung</th><th>Art</th><th>Status</th><th>Bei</th></tr>
    ${rows.map(x=>`<tr><td>${esc(x.label)}${x.serial?' ('+esc(x.serial)+')':''}</td><td>${esc(_eqType(x.type)[1])}</td><td>${esc(_eqSt(x.status)[1])}</td><td>${esc(x.holder?x.holder.name:'–')}</td></tr>`).join('')}</table>`);
}
onStore('equip',()=>renderEquip());
// Kündigung: Hinweis auf noch ausgegebene Ausrüstung
const _kuFillBase=LOOKUP_FILL.ku;
LOOKUP_FILL.ku=function(m){_kuFillBase(m);const eq=equipOf(m),f=$('ku-found');
  if(eq.length&&f)f.insertAdjacentHTML('beforeend',`<div class="warn-text small eq-warn"><i class="ti ti-alert-triangle"></i> Hat noch ${eq.length} Ausrüstungsgegenst${eq.length>1?'ände':'and'}: ${esc(eq.map(x=>x.label).join(', '))} – vor der Kündigung zurücknehmen.</div>`);};

// ===================== (11) NOTIZEN IN DER PERSONALAKTE =====================
const NOTE_KINDS=[['lob','Lob','ti-thumb-up','var(--gr)'],['kritik','Kritik','ti-thumb-down','var(--re)'],['info','Info','ti-info-circle','var(--bl)']];
let _personOpen='';
function _notesHtml(m){
  const l=(DB.notes||[]).filter(n=>String(n.maId)===String(m.id)).sort((a,b)=>b.at-a.at);
  return l.length?l.map(n=>{const [,kl,ic,c]=NOTE_KINDS.find(k=>k[0]===n.kind)||NOTE_KINDS[2];
    return`<li><span class="activity-icon" style="color:${c}"><i class="ti ${ic}"></i></span><span class="activity-text"><span>${esc(n.text)}</span><span class="muted small">${esc(kl)} · ${esc(n.byName||n.by)} · ${esc(fmtDateTime(n.at))}</span></span>
      ${n.by===_me()||hasRole('leader')?`<button class="btn sm ghost" data-action="note-del" data-arg="${esc(n.id)}" title="Löschen" aria-label="Notiz löschen"><i class="ti ti-trash"></i></button>`:''}</li>`;}).join(''):'<li class="empty small">Noch keine Notizen.</li>';
}
async function noteAdd(maId){
  const m=_maById(maId);if(!m)return;const text=gv('pn-text').trim();
  if(!text){fieldError('pn-text','Notiz eingeben');return;}
  const n={id:_uid('n'),maId:m.id,name:m.name,kind:gv('pn-kind')||'info',text:text.slice(0,1000),by:_me(),byName:_myName(),at:Date.now()};
  await localMutate('notes',l=>{l.push(n);return l;},`Notiz (${n.kind}) zu ${m.name}`);
  sv2('pn-text','');
}
async function noteDel(id){const n=(DB.notes||[]).find(x=>x.id===id);if(!n)return;
  if(!await uiConfirm('Notiz löschen?',{okText:'Löschen',danger:true}))return;
  await localMutate('notes',l=>l.filter(x=>x.id!==id),`Notiz zu ${n.name} gelöscht`);}
onStore('notes',()=>{const m=_personOpen&&_maById(_personOpen),b=$('pn-list');if(m&&b)b.innerHTML=_notesHtml(m);});

// Personenkarte: Ausrüstung, Notizen, Vorschlag, Übergabe
const _openPersonTeam=openPerson;
openPerson=function(id){
  _openPersonTeam(id);
  const m=_maById(id),body=$('person-body');if(!m||!body)return;_personOpen=String(m.id);
  let h='';
  const eq=equipOf(m);
  if(eq.length&&(canEquip()||hasRole('hr*')))h+=`<h3 class="form-section">Ausrüstung <span class="muted small">${eq.length}</span></h3><ul class="activity">${eq.map(x=>`<li><span class="activity-icon"><i class="ti ${_eqType(x.type)[2]}"></i></span><span class="activity-text"><span class="strong">${esc(x.label)}</span><span class="muted small">${esc(_eqType(x.type)[1])}${x.serial?' · '+esc(x.serial):''}</span></span></li>`).join('')}</ul>`;
  if(hasRole('hr*')){
    h+=`<h3 class="form-section">Interne Notizen <span class="muted small">nur HR</span></h3><ul class="activity" id="pn-list">${_notesHtml(m)}</ul>
      <div class="note-form"><select class="fi auto" id="pn-kind" aria-label="Art">${NOTE_KINDS.map(([k,l])=>`<option value="${k}">${l}</option>`).join('')}</select>
      <input class="fi" id="pn-text" maxlength="1000" placeholder="Notiz, z. B. „Sehr gute Einsatzleitung am 12.12.“" data-enter="note-add" data-arg="${esc(m.id)}" aria-label="Notiz">
      <button class="btn sm" data-action="note-add" data-arg="${esc(m.id)}"><i class="ti ti-plus"></i> Notiz</button></div>
      <div class="brow"><button class="btn sm" data-action="vote-propose" data-arg="${esc(m.id)}"><i class="ti ti-thumb-up"></i> Beförderung vorschlagen</button>
      ${typeof trStart==='function'?`<button class="btn sm ghost" data-action="tr-start" data-arg="${esc(m.id)}"><i class="ti ti-transfer"></i> An andere Orga übergeben</button>`:''}</div>`;
  }
  if(h){const last=body.querySelector(':scope > .brow:last-child');if(last)last.insertAdjacentHTML('beforebegin',h);else body.insertAdjacentHTML('beforeend',h);}
};

function teamAfterLogin(){_calDay='';_calMonth=null;renderDashEvents();if(canEvents())evClear();}

Object.assign(VIEW_ENTER,{cal:()=>{renderCal();if(canEvents()&&!_evEditing&&!gv('ev-date'))evClear();},exam:renderExams,votes:renderVotes,equip:renderEquip,
  duty:(()=>{const b=VIEW_ENTER.duty;return()=>{b();renderDutyStats();};})()});
Object.assign(VIEW_TITLES,{cal:'Termine',exam:'Prüfungen',votes:'Beförderungsvorschläge',equip:'Ausrüstung & Fahrzeuge'});
Object.assign(ACTIONS,{
  'cal-prev':()=>{_calMonth.setMonth(_calMonth.getMonth()-1);renderCal();},'cal-next':()=>{_calMonth.setMonth(_calMonth.getMonth()+1);renderCal();},
  'cal-today':()=>{_calMonth=null;_calDay='';renderCal();},'cal-day':d=>{_calDay=_calDay===d?'':d;if(canEvents()&&!_evEditing)sv2('ev-date',_calDay||_isoDay(_today()));renderCal();},
  'cal-all':()=>{_calDay='';renderCal();},'cal-pdf':printEvents,
  'ev-save':evSave,'ev-cancel':evClear,'ev-edit':id=>evEdit(id),'ev-del':id=>evDel(id),'ev-rsvp':a=>evRsvp(a),
  'ex-save':exSave,'ex-cancel':exClear,'ex-edit':id=>exEdit(id),'ex-del':id=>exDel(id),'ex-start':id=>exStart(id),'ex-submit':exSubmit,
  'ex-abort':()=>{_exTake=null;const b=$('exam-take');if(b){b.hidden=true;b.innerHTML='';}},'ex-confirm':id=>exConfirm(id),'ex-pdf':printExamResults,
  'dst-pdf':printDutyStats,
  'vt-save':vtSave,'vt-vote':a=>vtVote(a),'vt-decide':a=>vtDecide(a),'vt-del':id=>vtDel(id),'vt-all':()=>{_vtShowAll=!_vtShowAll;renderVotes();},
  'vote-propose':id=>{closeModalById('person-modal');vtPropose(id);},
  'eq-save':eqSave,'eq-give':id=>eqGive(id),'eq-return':id=>eqReturn(id),'eq-del':id=>eqDel(id),'eq-hist':id=>eqHist(id),'eq-pdf':printEquip,
  'note-add':id=>noteAdd(id),'note-del':id=>noteDel(id)
});
Object.assign(INPUTS,{'vt-pass':vtLookup,'eq-q':renderEquip,'ex-q':exQInfo});
Object.assign(CHANGES,{'dst-range':(_,el)=>{_dstDays=+el.value||30;renderDutyStats();},'eq-filter':renderEquip,'eq-status':(id,el)=>eqStatus(id,el.value)});
