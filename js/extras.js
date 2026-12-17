// Orga-Portal · Dashboard-Erweiterungen und Komfortfunktionen
//
//  • Ankündigungen (schwarzes Brett, optional nach Discord)
//  • Stempeluhr, Dienststunden, Inaktivität und Abmeldungen
//  • Bewerbungsverfahren
//  • Meine Aufgaben, Probezeit-/Beförderungs-Radar, Dienstjubiläen
//  • Diagramme: Ranggefüge, Personalentwicklung, Orga-Vergleich (Admin)
//  • Personalakte als Zeitstrahl, Export als PDF (Druckansicht)
//  • Schnellzugriff anheften, globale Suche, Benachrichtigungen
//  • Sicherheit: automatische Abmeldung, aktive Sitzungen, fehlgeschlagene Logins

// ===================== HILFSFUNKTIONEN =====================
const _DAY=864e5;
function _uid(p){return (p||'x')+Date.now().toString(36)+Math.random().toString(36).slice(2,6);}
function _today(){const d=new Date();d.setHours(0,0,0,0);return d;}
function _isoDay(d){const p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;}
function _weekStart(ts){const d=new Date(ts);d.setHours(0,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return d.getTime();}
function _fmtH(ms){const h=ms/36e5;return h<10?h.toFixed(1).replace('.',','):String(Math.round(h));}
function _fmtTime(ts){return new Date(ts).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});}
function _me(){return currentUser||'';}
function _myName(){return currentName||currentUser||'';}
function _maById(id){return MA.find(m=>String(m.id)===String(id));}
function _rankNo(r){return parseInt(r)||0;}

// ===================== ANKÜNDIGUNGEN =====================
let _newsAll=false,_newsFirst=true;
function _newsSeenKey(){return `${ORG_PREFIX}_news_seen_${_me()}`;}
function _newsSeen(){return +(localStorage.getItem(_newsSeenKey())||0);}
function newsUnread(){const s=_newsSeen();return (DB.news||[]).filter(n=>n.at>s&&n.by!==_me());}
function _newsSorted(){return (DB.news||[]).slice().sort((a,b)=>(b.pin?1:0)-(a.pin?1:0)||b.at-a.at);}
function _newsHtml(n,withTools){
  return`<article class="news${n.pin?' pinned':''}">
    <div class="news-h"><span class="strong">${n.pin?'<i class="ti ti-pin"></i> ':''}${esc(n.title)}</span>
      <span class="muted small">${esc(n.name||n.by||'')} · ${esc(fmtDateTime(n.at))}</span>
      ${withTools&&hasRole('news')?`<span class="news-tools"><button class="btn sm icon ghost" data-action="news-pin" data-arg="${esc(n.id)}" title="${n.pin?'Lösen':'Anheften'}" aria-label="Anheften"><i class="ti ti-pin${n.pin?'-filled':''}"></i></button><button class="btn sm icon ghost" data-action="news-del" data-arg="${esc(n.id)}" title="Löschen" aria-label="Löschen"><i class="ti ti-trash"></i></button></span>`:''}
    </div>
    <div class="news-b">${mdToHtml(n.text)}</div></article>`;
}
function renderNews(){
  const pan=$('dash-news-pan'),box=$('dash-news');if(!pan||!box)return;
  const list=_newsSorted();
  pan.hidden=!list.length&&!hasRole('news');
  if(!list.length){box.innerHTML='<p class="muted small">Noch keine Ankündigungen. Was du hier veröffentlichst, sehen alle beim nächsten Login.</p>';return;}
  const shown=_newsAll?list:list.slice(0,3);
  box.innerHTML=shown.map(n=>_newsHtml(n,true)).join('')+(list.length>3?`<button class="btn sm ghost" data-action="news-all">${_newsAll?'Weniger anzeigen':`Alle ${list.length} anzeigen`}</button>`:'');
}
function openNewsForm(){
  sv2('news-title','');sv2('news-text','');$('news-pin').checked=false;
  const hook=ORG.webhookNews||ORG.webhook;
  show('news-discord-row',!!hook);$('news-discord').checked=!!hook;
  openModal('news-modal');setTimeout(()=>$('news-title').focus(),30);
}
async function saveNews(){
  if(!requireFields([['news-title','Titel eingeben'],['news-text','Text eingeben']]))return;
  const n={id:_uid('n'),at:Date.now(),by:_me(),name:_myName(),title:gv('news-title').trim(),text:gv('news-text').trim(),pin:$('news-pin').checked};
  await localMutate('news',l=>{l.unshift(n);return l.slice(0,100);},`Ankündigung veröffentlicht: ${n.title}`);
  closeModalById('news-modal');showToast('Ankündigung veröffentlicht');
  if($('news-discord').checked){
    try{await sendToDiscord(`-# Ankündigung . ${ORG.short}\n\n**${n.title}**\n\n${n.text}\n\n— ${n.name}`,ORG.webhookNews||ORG.webhook);showToast('Auch in Discord gepostet');}
    catch(e){showToast('Discord: '+(e.message||'Senden fehlgeschlagen'),{type:'err'});}
  }
}
async function deleteNews(id){
  const n=(DB.news||[]).find(x=>x.id===id);if(!n)return;
  if(!await uiConfirm(`Ankündigung „${n.title}“ löschen?`,{okText:'Löschen',danger:true}))return;
  await localMutate('news',l=>l.filter(x=>x.id!==id),`Ankündigung gelöscht: ${n.title}`);
}
async function togglePinNews(id){await localMutate('news',l=>{const n=l.find(x=>x.id===id);if(!n)return undefined;n.pin=!n.pin;return l;},false);}
function showUnreadNews(){
  const list=newsUnread();if(!list.length)return;
  $('news-unread-body').innerHTML=list.slice(0,5).map(n=>_newsHtml(n,false)).join('');
  openModal('news-unread');
}
function markNewsSeen(){try{localStorage.setItem(_newsSeenKey(),String(Math.max(Date.now(),...(DB.news||[]).map(n=>+n.at||0))));}catch(e){}closeModalById('news-unread');renderTasks();}
onStore('news',()=>{
  renderNews();renderTasks();
  {const p=(DB.news||[]).filter(n=>n.pin).sort((a,b)=>b.at-a.at)[0];orgPulse({news:p?{t:String(p.title||'').slice(0,120),at:p.at}:null});}
  if(!currentUser)return;
  const unread=newsUnread();
  if(_newsFirst){_newsFirst=false;if(unread.length)setTimeout(showUnreadNews,400);return;}
  const fresh=unread.filter(n=>n.at>Date.now()-120000);
  fresh.forEach(n=>notify(`Ankündigung: ${n.title}`,n.text.slice(0,140),'news-'+n.id));
  if(fresh.length&&!$('news-unread').classList.contains('show'))showUnreadNews();
});

// ===================== STEMPELUHR =====================
function _duty(){const d=DB.duty||{};return{open:d.open||{},log:d.log||[]};}
function myShift(){return _duty().open[_me()]||null;}
async function dutyToggle(){
  if(!_me())return;
  const on=!!myShift(),u=_me(),name=_myName(),now=Date.now();
  await localMutate('duty',d=>{
    d.open=d.open||{};d.log=d.log||[];
    if(d.open[u]){
      const s=d.open[u];delete d.open[u];
      d.log.push({u,name:s.name||name,a:s.at,b:now});
    }else d.open[u]={at:now,name};
    const lim=now-120*_DAY;d.log=d.log.filter(x=>x.b>lim);
    return d;
  },false);
  showToast(on?'Dienst beendet':'Dienst begonnen – viel Erfolg!');
}
async function dutyKick(u){
  const s=_duty().open[u];if(!s)return;
  if(!await uiConfirm(`Dienst von „${s.name||u}“ jetzt beenden (Austragen)?`,{okText:'Austragen'}))return;
  await localMutate('duty',d=>{const o=(d.open||{})[u];if(!o)return undefined;delete d.open[u];d.log=d.log||[];d.log.push({u,name:o.name||u,a:o.at,b:Date.now(),by:_me()});return d;},`Dienst von „${s.name||u}“ ausgetragen`);
}
// Stunden je Person in [from,to)
function dutyStats(){
  const {open,log}=_duty(),now=Date.now(),ws=_weekStart(now),lws=ws-7*_DAY;
  const by={};
  const get=(u,name)=>by[u]||(by[u]={u,name:name||u,week:0,last:0,lastEnd:0,on:null});
  const add=(row,a,b)=>{
    const ov=(x,y)=>Math.max(0,Math.min(b,y)-Math.max(a,x));
    row.week+=ov(ws,ws+7*_DAY);row.last+=ov(lws,ws);
  };
  log.forEach(x=>{const r=get(x.u,x.name);r.name=x.name||r.name;add(r,x.a,x.b);r.lastEnd=Math.max(r.lastEnd,x.b);});
  Object.entries(open).forEach(([u,s])=>{const r=get(u,s.name);r.name=s.name||r.name;r.on=s.at;add(r,s.at,now);r.lastEnd=now;});
  return Object.values(by).sort((a,b)=>(b.on?1:0)-(a.on?1:0)||b.week-a.week||a.name.localeCompare(b.name));
}
function _absentToday(){const t=_isoDay(_today());return (DB.absences||[]).filter(a=>a.from<=t&&a.to>=t);}
function dutyInactive(){
  const lim=Date.now()-ORG.inactiveDays*_DAY,abs=new Set(_absentToday().map(a=>a.u));
  return dutyStats().filter(r=>!r.on&&r.lastEnd<lim&&!abs.has(r.u));
}
function renderDutyButtons(){
  const s=myShift();
  ['duty-btn','duty-btn2'].forEach(id=>{const b=$(id);if(!b)return;
    b.classList.toggle('on',!!s);
    b.innerHTML=s?`<i class="ti ti-player-stop"></i> Im Dienst seit ${_fmtTime(s.at)} · Beenden`:'<i class="ti ti-player-play"></i> Dienst beginnen';});
}
function renderDuty(){
  renderDutyButtons();renderPresence();
  if(!$('duty-body'))return;
  const all=hasRole('hr*'),stats=dutyStats(),rows=all?stats:stats.filter(r=>r.u===_me());
  setOb('duty-table-title',all?'Dienststunden aller':'Meine Dienststunden');
  setOb('duty-on-count',String(stats.filter(r=>r.on).length));
  const me=stats.find(r=>r.u===_me());setOb('duty-my-week',me?_fmtH(me.week)+' h':'0 h');
  setOb('duty-abs-count',String(_absentToday().length));
  const inact=dutyInactive();setOb('duty-inactive-count',String(inact.length));
  document.querySelectorAll('#duty-inactive-days,.duty-inactive-days').forEach(el=>el.textContent=ORG.inactiveDays);
  fillTable('duty-body',rows.map(r=>`<tr>
      <td class="strong">${esc(r.name)} <span class="muted small">@${esc(r.u)}</span></td>
      <td>${r.on?`<span class="st-chip" style="--c:var(--gr)">im Dienst seit ${esc(_fmtTime(r.on))}</span>${Date.now()-r.on>10*36e5?' <span class="warn-text small">über 10 Std.</span>':''}`:'<span class="muted">außer Dienst</span>'}</td>
      <td class="right mono">${_fmtH(r.week)} h</td><td class="right mono muted">${_fmtH(r.last)} h</td>
      <td class="muted small">${r.on?'jetzt':r.lastEnd?esc(timeAgo(r.lastEnd)):'–'}</td>
      <td class="right">${r.on&&all&&r.u!==_me()?`<button class="btn sm ghost" data-action="duty-kick" data-arg="${esc(r.u)}">Austragen</button>`:''}</td></tr>`).join(''),'duty-empty',!rows.length);
  const ib=$('duty-inactive');
  if(ib)ib.innerHTML=inact.length?inact.map(r=>`<li><span class="activity-icon"><i class="ti ti-zzz"></i></span><span class="activity-text"><span class="strong">${esc(r.name)}</span><span class="muted small">letzter Dienst ${esc(timeAgo(r.lastEnd))}</span></span></li>`).join(''):'<li class="empty">Niemand inaktiv.</li>';
  renderAbsences();
}
function renderPresence(){
  const box=$('dash-presence');if(!box)return;
  const on=dutyStats().filter(r=>r.on),abs=_absentToday();
  const chips=(l,f)=>l.length?`<div class="chips">${l.map(f).join('')}</div>`:'<span class="muted small">niemand</span>';
  box.innerHTML=`<div class="presence-row"><span class="fl">Im Dienst (${on.length})</span>${chips(on,r=>`<span class="role-tag ok" title="seit ${esc(_fmtTime(r.on))}"><i class="ti ti-point-filled"></i> ${esc(r.name)}</span>`)}</div>
    <div class="presence-row"><span class="fl">Heute abgemeldet (${abs.length})</span>${chips(abs,a=>`<span class="role-tag" title="${esc(a.reason||'')}">${esc(a.name)} · bis ${esc(_fmtDay(_parseDeDate(a.to)))}</span>`)}</div>`;
}
onStore('duty',()=>{renderDuty();renderTasks();orgPulse({duty:Object.keys((DB.duty&&DB.duty.open)||{}).length});});

// ===================== ABMELDUNGEN =====================
async function addAbsence(){
  const from=gv('abs-from'),to=gv('abs-to')||gv('abs-from');
  if(!requireFields([['abs-from','Startdatum wählen']]))return;
  if(to<from){fieldError('abs-to','Ende liegt vor dem Start');return;}
  const a={id:_uid('a'),u:_me(),name:_myName(),from,to,reason:gv('abs-reason').trim().slice(0,200),at:Date.now()};
  await localMutate('absences',l=>{const lim=_isoDay(new Date(Date.now()-60*_DAY));l=l.filter(x=>x.to>=lim);l.push(a);return l;},
    `Abmeldung: ${a.name} ${_fmtDay(_parseDeDate(from))}–${_fmtDay(_parseDeDate(to))}`);
  sv2('abs-from','');sv2('abs-to','');sv2('abs-reason','');showToast('Abmeldung gespeichert');
}
async function delAbsence(id){
  const a=(DB.absences||[]).find(x=>x.id===id);if(!a)return;
  if(a.u!==_me()&&!hasRole('hr*'))return;
  if(!await uiConfirm('Abmeldung löschen?',{okText:'Löschen',danger:true}))return;
  await localMutate('absences',l=>l.filter(x=>x.id!==id),`Abmeldung von ${a.name} gelöscht`);
}
function renderAbsences(){
  const box=$('abs-list');if(!box)return;
  const t=_isoDay(_today());
  const list=(DB.absences||[]).filter(a=>a.to>=t).sort((a,b)=>a.from.localeCompare(b.from));
  box.innerHTML=list.length?list.map(a=>{const now=a.from<=t;return`<li><span class="activity-icon"><i class="ti ti-${now?'plane-departure':'calendar'}"></i></span>
    <span class="activity-text"><span class="strong">${esc(a.name)}${now?' <span class="role-tag warn">abwesend</span>':''}</span><span class="muted small">${esc(_fmtDay(_parseDeDate(a.from)))} – ${esc(_fmtDay(_parseDeDate(a.to)))}${a.reason?' · '+esc(a.reason):''}</span></span>
    ${a.u===_me()||hasRole('hr*')?`<button class="btn icon ghost sm" data-action="abs-del" data-arg="${esc(a.id)}" aria-label="Löschen" title="Löschen"><i class="ti ti-trash"></i></button>`:''}</li>`;}).join(''):'<li class="empty">Keine Abmeldungen.</li>';
}
onStore('absences',()=>{renderDuty();});

// ===================== BEWERBUNGEN =====================
const APP_STATUS=['Eingegangen','Gespräch geplant','Angenommen','Abgelehnt'];
const APP_COLORS={'Eingegangen':'var(--bl)','Gespräch geplant':'var(--wa)','Angenommen':'var(--gr)','Abgelehnt':'var(--mu)'};
let _appEditing='';
function appClear(){_appEditing='';['app-name','app-pass','app-phone','app-discord','app-note'].forEach(id=>sv2(id,''));setOb('app-form-title','Neue Bewerbung');show('app-cancel',false);}
async function appSave(){
  if(!requireFields([['app-name','Name eingeben']]))return;
  const f={name:gv('app-name').trim(),pass:gv('app-pass').trim(),phone:gv('app-phone').trim(),discord:gv('app-discord').trim(),note:gv('app-note').trim()};
  if(_appEditing){
    const id=_appEditing;
    await localMutate('apps',l=>{const a=l.find(x=>x.id===id);if(!a)return undefined;Object.assign(a,f);return l;},`Bewerbung bearbeitet: ${f.name}`);
  }else{
    await localMutate('apps',l=>{l.unshift({id:_uid('b'),at:Date.now(),by:_me(),status:APP_STATUS[0],hist:[{at:Date.now(),by:_me(),s:APP_STATUS[0]}],...f});return l;},`Bewerbung erfasst: ${f.name}`);
  }
  showToast('Bewerbung gespeichert');appClear();
}
function appEdit(id){
  const a=(DB.apps||[]).find(x=>x.id===id);if(!a)return;
  _appEditing=id;sv2('app-name',a.name);sv2('app-pass',a.pass);sv2('app-phone',a.phone);sv2('app-discord',a.discord);sv2('app-note',a.note);
  setOb('app-form-title','Bewerbung bearbeiten');show('app-cancel',true);$('app-name').focus();
}
async function appStatus(id,status){
  const a=(DB.apps||[]).find(x=>x.id===id);if(!a||a.status===status)return;
  await localMutate('apps',l=>{const x=l.find(y=>y.id===id);if(!x)return undefined;x.status=status;(x.hist=x.hist||[]).push({at:Date.now(),by:_me(),s:status});return l;},`Bewerbung ${a.name}: ${status}`);
}
async function appDelete(id){
  const a=(DB.apps||[]).find(x=>x.id===id);if(!a)return;
  if(!await uiConfirm(`Bewerbung von „${a.name}“ löschen?`,{okText:'Löschen',danger:true}))return;
  await localMutate('apps',l=>l.filter(x=>x.id!==id),`Bewerbung gelöscht: ${a.name}`);
}
async function appHire(id){
  const a=(DB.apps||[]).find(x=>x.id===id);if(!a)return;
  if(a.status!=='Angenommen')await appStatus(id,'Angenommen');
  sv('ein');
  show('es-fields',true);show('es-hint',false);
  sv2('es-name',a.name);
  if(a.pass&&$('es-pass-in'))sv2('es-pass-in',a.pass);
  updatePreview('es');
  showToast('Einstellung vorausgefüllt – Rang und Abteilung wählen');
}
function appRender(){
  const box=$('app-list');if(!box)return;
  const st=$('app-filter-status');
  if(st&&st.options.length<=2)st.insertAdjacentHTML('beforeend',APP_STATUS.map(s=>`<option>${esc(s)}</option>`).join(''));
  const all=DB.apps||[],q=(gv('app-q')||'').toLowerCase(),f=gv('app-filter-status');
  const list=all.filter(a=>(f==='*'||(f?a.status===f:APP_STATUS.slice(0,2).includes(a.status)))&&(!q||[a.name,a.pass,a.phone,a.discord,a.note].join(' ').toLowerCase().includes(q)));
  const stats=$('app-stats');
  if(stats)stats.innerHTML=APP_STATUS.map(s=>`<div class="app-stat"><span class="st-chip" style="--c:${APP_COLORS[s]}">${esc(s)}</span><span class="val mono">${all.filter(a=>a.status===s).length}</span></div>`).join('');
  box.innerHTML=list.length?list.map(a=>`<div class="pan app-card">
      <div class="app-head">
        <div><div class="strong">${esc(a.name)}</div><div class="muted small">${[a.pass&&'Pass '+esc(a.pass),a.phone&&'Tel. '+esc(a.phone),a.discord&&'Discord '+esc(a.discord)].filter(Boolean).join(' · ')||'–'}</div></div>
        <select class="fi auto" data-change="app-status" data-arg="${esc(a.id)}" aria-label="Status">${APP_STATUS.map(s=>`<option${s===a.status?' selected':''}>${esc(s)}</option>`).join('')}</select>
      </div>
      ${a.note?`<p class="small app-note">${esc(a.note).replace(/\n/g,'<br>')}</p>`:''}
      <div class="muted small">Eingegangen ${esc(fmtDateTime(a.at))} · ${esc(a.by||'')}${(a.hist||[]).length>1?' · zuletzt: '+esc(a.hist[a.hist.length-1].s)+' ('+esc(timeAgo(a.hist[a.hist.length-1].at))+')':''}</div>
      <div class="toolbar">
        ${a.status!=='Abgelehnt'?`<button class="btn sm ok" data-action="app-hire" data-arg="${esc(a.id)}"><i class="ti ti-user-plus"></i> Einstellen</button>`:''}
        <span class="grow"></span>
        <button class="btn sm ghost" data-action="app-edit" data-arg="${esc(a.id)}"><i class="ti ti-edit"></i> Bearbeiten</button>
        <button class="btn sm danger" data-action="app-del" data-arg="${esc(a.id)}"><i class="ti ti-trash"></i></button>
      </div></div>`).join(''):`<div class="empty">${all.length?'Keine passenden Bewerbungen.':'Noch keine Bewerbungen erfasst.'}</div>`;
}
onStore('apps',()=>{appRender();renderTasks();});

// ===================== RADAR & JUBILÄEN =====================
function radarItems(){
  const out=[];
  MA.forEach(m=>{
    const start=_parseDeDate(m.date);
    if(start){const end=new Date(start);end.setDate(end.getDate()+ORG.probation);const d=_dayDiff(end);
      if(d<=7&&d>=-3)out.push({kind:'prob',m,days:d,text:d<0?`Probezeit seit ${-d} Tag${d===-1?'':'en'} vorbei`:d===0?'Probezeit endet heute':`Probezeit endet in ${d} Tag${d===1?'':'en'}`});}
    const rn=_rankNo(m.rank);
    if(!rn||rn>=ORG_LEAD_MIN||rn>=ORG_RANK_MAX)return;
    const ref=_parseDeDate(m.lastPromo)||start;if(!ref)return;
    const since=-_dayDiff(ref);
    if(since>=ORG.promoDays)out.push({kind:'promo',m,days:since,text:`seit ${since} Tagen ohne Beförderung`});
  });
  return out.sort((a,b)=>(a.kind===b.kind?0:a.kind==='prob'?-1:1)||(a.kind==='prob'?a.days-b.days:b.days-a.days));
}
function renderRadar(){
  const box=$('dash-radar');if(!box)return;
  setOb('radar-promo-days',ORG.promoDays);
  if(!hasRole('hr*')){box.innerHTML='';return;}
  const items=radarItems();
  setOb('dash-radar-count',items.length?String(items.length):'');
  box.innerHTML=items.length?items.slice(0,12).map(i=>`<div class="radar-item ${i.kind}">
      <span class="activity-icon"><i class="ti ti-${i.kind==='prob'?'hourglass':'trending-up'}"></i></span>
      <span class="activity-text"><button type="button" class="name-link strong" data-action="person" data-arg="${esc(i.m.id)}">${esc(i.m.name)}</button><span class="muted small">${esc(i.m.rank||'')} · ${esc(i.text)}</span></span>
      ${hasRole('hr:rang')?`<button class="btn sm" data-action="radar-promo" data-arg="${esc(i.m.id)}"><i class="ti ti-award"></i> ${i.kind==='promo'?'Befördern':'Rang'}</button>`:''}
      ${i.kind==='promo'?`<button class="btn sm ghost" data-action="vote-propose" data-arg="${esc(i.m.id)}" title="Zur Abstimmung vorschlagen" aria-label="Zur Abstimmung vorschlagen"><i class="ti ti-thumb-up"></i></button>`:''}
    </div>`).join('')+(items.length>12?`<div class="muted small">… und ${items.length-12} weitere</div>`:''):'<div class="empty">Nichts fällig.</div>';
}
const JUBI=[[30,'1 Monat'],[90,'3 Monate'],[180,'6 Monate'],[365,'1 Jahr'],[730,'2 Jahre'],[1095,'3 Jahre']];
function renderJubi(){
  const box=$('dash-jubi');if(!box)return;
  const out=[];
  MA.forEach(m=>{const s=_parseDeDate(m.date);if(!s)return;const since=-_dayDiff(s);
    JUBI.forEach(([d,l])=>{const diff=d-since;if(diff<=7&&diff>=-3)out.push({m,l,diff});});});
  out.sort((a,b)=>a.diff-b.diff);
  box.innerHTML=out.length?out.slice(0,8).map(j=>`<li><span class="activity-icon"><i class="ti ti-${j.diff===0?'confetti':'calendar-heart'}"></i></span>
    <span class="activity-text"><span><button type="button" class="name-link strong" data-action="person" data-arg="${esc(j.m.id)}">${esc(j.m.name)}</button> · ${esc(j.l)} dabei</span>
    <span class="muted small">${j.diff===0?'heute 🎉':j.diff>0?`in ${j.diff} Tag${j.diff===1?'':'en'}`:`vor ${-j.diff} Tag${j.diff===-1?'':'en'}`}</span></span></li>`).join(''):'<li class="empty">Keine Jubiläen in den nächsten Tagen.</li>';
}

// ===================== MEINE AUFGABEN =====================
function renderTasks(){
  const box=$('dash-tasks');if(!box||!_me())return;
  const t=[];
  if(typeof collectReminders==='function'&&hasRole('hr*|rep'))
    collectReminders().filter(r=>r.own&&(r.to?r.to===_me():r.by===_me())).forEach(r=>{const d=_dayDiff(r.due);
      t.push({icon:r.icon,text:r.text,sub:d<0?`seit ${-d} Tag${d===-1?'':'en'} fällig`:d===0?'heute fällig':`fällig am ${_fmtDay(r.due)}`,late:d<=0,action:'rem-done',arg:r.id,btn:'Erledigt'});});
  const unread=newsUnread();
  if(unread.length)t.push({icon:'ti-speakerphone',text:`${unread.length} neue Ankündigung${unread.length>1?'en':''}`,sub:'Jetzt lesen',action:'news-open',btn:'Lesen'});
  if(hasRole('hr:ein')){const n=(DB.apps||[]).filter(a=>a.status==='Eingegangen').length;
    if(n)t.push({icon:'ti-file-cv',text:`${n} neue Bewerbung${n>1?'en':''}`,sub:'Noch nicht bearbeitet',action:'nav',arg:'apps',btn:'Öffnen'});}
  if(hasRole('hr*')){const r=radarItems();const p=r.filter(x=>x.kind==='promo').length,pr=r.filter(x=>x.kind==='prob').length;
    if(pr)t.push({icon:'ti-hourglass',text:`${pr} Probezeit${pr>1?'en':''} enden bald`,sub:'Siehe Radar'});
    if(p)t.push({icon:'ti-trending-up',text:`${p} Beförderung${p>1?'en':''} fällig`,sub:'Siehe Radar'});}
  if(typeof tkTasks==='function')t.push(...tkTasks());
  if(typeof extraTasks==='function')t.push(...extraTasks());
  const s=myShift();
  if(s&&Date.now()-s.at>10*36e5)t.push({icon:'ti-clock-exclamation',text:'Seit über 10 Stunden im Dienst',sub:'Ausstempeln vergessen?',late:true,action:'duty-toggle',btn:'Beenden'});
  setOb('dash-tasks-count',t.length?String(t.length):'');
  box.innerHTML=t.length?t.map(x=>`<li class="rem${x.late?' late':''}"><span class="activity-icon"><i class="ti ${x.icon}"></i></span>
    <span class="activity-text"><span class="strong">${esc(x.text)}</span><span class="muted small">${esc(x.sub||'')}</span></span>
    ${x.action?`<button class="btn sm ghost" data-action="${x.action}" data-arg="${esc(x.arg||'')}">${esc(x.btn)}</button>`:''}</li>`).join(''):'<li class="empty"><i class="ti ti-circle-check"></i> Alles erledigt.</li>';
}
onStore('reminders',()=>{renderTasks();});

// ===================== DIAGRAMME =====================
function _chartTip(box){let t=box.querySelector('.chart-tip');if(!t){t=document.createElement('div');t.className='chart-tip';t.hidden=true;box.appendChild(t);}return t;}
function _tipAt(box,html,x,y){const t=_chartTip(box);t.innerHTML=html;t.hidden=false;const bw=box.clientWidth;t.style.left=Math.min(Math.max(0,x-t.offsetWidth/2),bw-t.offsetWidth)+'px';t.style.top=Math.max(0,y-t.offsetHeight-10)+'px';}
function _tipOff(box){const t=box.querySelector('.chart-tip');if(t)t.hidden=true;}
function renderRankChart(){
  const box=$('dash-ranks');if(!box)return;
  const counts=RANKS.map(r=>({r,n:MA.filter(m=>_rankNo(m.rank)===_rankNo(r)).length}));
  const rows=counts.filter(c=>c.n).reverse();
  if(!rows.length){box.innerHTML='<div class="empty">Keine Ränge im Verzeichnis.</div>';return;}
  const max=Math.max(...rows.map(r=>r.n));
  box.innerHTML=`<div class="hbars">${rows.map(c=>`<div class="hbar" tabindex="0" title="${esc(c.r)}: ${c.n}">
      <span class="hbar-l small">${esc(c.r)}</span><span class="hbar-t"><span style="width:${(c.n/max*100).toFixed(1)}%"></span></span><span class="hbar-v mono small">${c.n}</span></div>`).join('')}</div>`;
}
// Personalentwicklung: tägliche Momentaufnahme (Anzahl + Pass-IDs) → Linie + Zu-/Abgänge je Woche
let _histPending=false;
function recordHist(){
  if(!_me()||_histPending||typeof _dataStarted==='undefined'||!_dataStarted)return;
  if(SHEET_ID&&!_sheetLoadedOnce())return;
  const today=_isoDay(_today()),ids=MA.map(m=>String(m.id)).sort(),n=ids.length;
  const h=DB.hist||[],last=h[h.length-1];
  if(last&&last.d===today&&last.n===n&&JSON.stringify(last.ids||[])===JSON.stringify(ids))return;
  _histPending=true;
  localMutate('hist',l=>{
    const x=l[l.length-1];
    if(x&&x.d===today){if(x.n===n&&JSON.stringify(x.ids||[])===JSON.stringify(ids))return undefined;x.n=n;x.ids=ids;}
    else l.push({d:today,n,ids});
    return l.slice(-180);
  },false).catch(()=>{}).finally(()=>{_histPending=false;});
}
function _sheetLoadedOnce(){return typeof _sheetOk==='undefined'?true:!!_sheetOk;}
function renderTrend(){
  const box=$('dash-trend');if(!box)return;
  const h=(DB.hist||[]).slice(-60);
  if(h.length<2){box.innerHTML=`<div class="empty">Der Verlauf wird ab heute täglich aufgezeichnet${h.length?` (heute: ${h[0].n})`:''}. Nach dem zweiten Tag erscheint hier das Diagramm.</div>`;return;}
  // Wochen: Zu-/Abgänge aus dem Vergleich der Pass-IDs
  const weeks=new Map();
  for(let i=1;i<h.length;i++){
    const a=new Set(h[i-1].ids||[]),b=new Set(h[i].ids||[]);
    const ws=_weekStart(_parseDeDate(h[i].d).getTime());
    const w=weeks.get(ws)||{ws,inn:0,out:0};
    b.forEach(id=>{if(!a.has(id))w.inn++;});a.forEach(id=>{if(!b.has(id))w.out++;});
    weeks.set(ws,w);
  }
  const W=600,H=150,P={l:34,r:10,t:12,b:22};
  const ns=h.map(x=>x.n),lo=Math.min(...ns),hi=Math.max(...ns),pad=Math.max(1,Math.round((hi-lo)*.15));
  const y0=Math.max(0,lo-pad),y1=hi+pad;
  const X=i=>P.l+(W-P.l-P.r)*(i/(h.length-1)),Y=v=>P.t+(H-P.t-P.b)*(1-(v-y0)/(y1-y0||1));
  const pts=h.map((x,i)=>`${X(i).toFixed(1)},${Y(x.n).toFixed(1)}`).join(' ');
  const ticks=[y0,Math.round((y0+y1)/2),y1];
  const wl=[...weeks.values()].slice(-8);
  const WW=600,WH=110,mid=WH/2,wm=Math.max(1,...wl.map(w=>Math.max(w.inn,w.out)));
  const bw=Math.min(36,(WW-40)/Math.max(1,wl.length)-8);
  box.innerHTML=`<div class="chart-legend small"><span><i class="lg-line"></i> Mitarbeiter gesamt</span></div>
    <svg class="viz" viewBox="0 0 ${W} ${H}" role="img" aria-label="Mitarbeiter gesamt, ${h.length} Tage">
      ${ticks.map(t=>`<line class="grid" x1="${P.l}" x2="${W-P.r}" y1="${Y(t)}" y2="${Y(t)}"/><text class="ax" x="${P.l-6}" y="${Y(t)+4}" text-anchor="end">${t}</text>`).join('')}
      <text class="ax" x="${P.l}" y="${H-4}">${esc(_fmtDay(_parseDeDate(h[0].d)))}</text><text class="ax" x="${W-P.r}" y="${H-4}" text-anchor="end">${esc(_fmtDay(_parseDeDate(h[h.length-1].d)))}</text>
      <polyline class="ln" points="${pts}"/>
      <line class="xh" id="trend-xh" y1="${P.t}" y2="${H-P.b}" x1="0" x2="0" hidden/>
      <circle class="dot" id="trend-dot" r="4" cx="0" cy="0" hidden/>
      <rect class="hit" x="${P.l}" y="0" width="${W-P.l-P.r}" height="${H}" data-trend="1"/>
    </svg>
    <div class="chart-legend small"><span><i class="lg-sq in"></i> Zugänge</span><span><i class="lg-sq out"></i> Abgänge</span><span class="muted">je Woche</span></div>
    <svg class="viz" viewBox="0 0 ${WW} ${WH}" role="img" aria-label="Zu- und Abgänge je Woche">
      <line class="base" x1="20" x2="${WW-10}" y1="${mid}" y2="${mid}"/>
      ${wl.map((w,i)=>{const x=24+i*((WW-34)/wl.length)+((WW-34)/wl.length-bw)/2,hi2=(mid-14)*w.inn/wm,ho=(mid-14)*w.out/wm;
        const lbl=new Date(w.ws).toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit'});
        return`<g class="wk" data-tip="Woche ab ${esc(lbl)}: +${w.inn} / −${w.out}" tabindex="0">
          <rect class="hit" x="${x-4}" y="0" width="${bw+8}" height="${WH}"/>
          ${w.inn?`<rect class="bar in" x="${x}" y="${mid-1-hi2}" width="${bw}" height="${hi2}" rx="3"/>`:''}
          ${w.out?`<rect class="bar out" x="${x}" y="${mid+1}" width="${bw}" height="${ho}" rx="3"/>`:''}
          <text class="ax" x="${x+bw/2}" y="${WH-1}" text-anchor="middle">${esc(lbl)}</text></g>`;}).join('')}
    </svg>
    <details class="raw"><summary>Als Tabelle</summary><table class="tbl"><thead><tr><th>Datum</th><th class="right">Mitarbeiter</th></tr></thead><tbody>${h.slice().reverse().map(x=>`<tr><td>${esc(_fmtDay(_parseDeDate(x.d)))}</td><td class="right mono">${x.n}</td></tr>`).join('')}</tbody></table></details>`;
  const svg=box.querySelector('svg'),hit=svg.querySelector('[data-trend]'),xh=svg.querySelector('#trend-xh'),dot=svg.querySelector('#trend-dot');
  hit.addEventListener('mousemove',e=>{
    const r=svg.getBoundingClientRect(),sx=(e.clientX-r.left)*W/r.width;
    const i=Math.max(0,Math.min(h.length-1,Math.round((sx-P.l)/(W-P.l-P.r)*(h.length-1))));
    xh.setAttribute('x1',X(i));xh.setAttribute('x2',X(i));xh.hidden=false;
    dot.setAttribute('cx',X(i));dot.setAttribute('cy',Y(h[i].n));dot.hidden=false;
    _tipAt(box,`<b>${h[i].n}</b> Mitarbeiter<br><span class="muted">${esc(_fmtDay(_parseDeDate(h[i].d)))}</span>`,X(i)*r.width/W+svg.offsetLeft,Y(h[i].n)*r.height/H+svg.offsetTop);
  });
  hit.addEventListener('mouseleave',()=>{xh.hidden=true;dot.hidden=true;_tipOff(box);});
  box.querySelectorAll('.wk').forEach(g=>{
    const showTip=()=>{const r=g.getBoundingClientRect(),br=box.getBoundingClientRect();_tipAt(box,esc(g.dataset.tip),r.left-br.left+r.width/2,r.top-br.top+20);};
    g.addEventListener('mouseenter',showTip);g.addEventListener('focus',showTip);
    g.addEventListener('mouseleave',()=>_tipOff(box));g.addEventListener('blur',()=>_tipOff(box));
  });
}
onStore('hist',()=>renderTrend());

// ===================== ORGA-VERGLEICH (Admin) =====================
let _ovRows=null,_ovMetric='members';
function renderOvChart(rows){
  if(rows)_ovRows=rows;
  const box=$('ov-chart');if(!box||!_ovRows)return;
  const val=r=>_ovMetric==='members'?(r.members||0):_ovMetric==='accounts'?(r.accounts||0):(r.audit||[]).filter(e=>e.at>Date.now()-7*_DAY).length;
  const list=_ovRows.map(r=>({o:r.o,v:val(r)})).sort((a,b)=>b.v-a.v);
  const max=Math.max(1,...list.map(x=>x.v));
  document.querySelectorAll('[data-action="ov-metric"]').forEach(b=>b.classList.toggle('act',b.dataset.arg===_ovMetric));
  box.innerHTML=`<div class="hbars">${list.map(x=>`<div class="hbar" tabindex="0" title="${esc(x.o.name)}: ${x.v}">
    <span class="hbar-l small"><span class="ov-dot" style="--c:${x.o.color}"></span>${esc(x.o.short)}</span><span class="hbar-t"><span style="width:${(x.v/max*100).toFixed(1)}%"></span></span><span class="hbar-v mono small">${x.v}</span></div>`).join('')}</div>`;
}

// ===================== PERSONALAKTE: ZEITSTRAHL + PDF =====================
function personTimeline(m){
  const ev=[];
  const hire=_parseDeDate(m.date);if(hire)ev.push({at:hire.getTime(),icon:'ti-user-plus',text:'Eintritt',sub:m.date});
  const promo=_parseDeDate(m.lastPromo);if(promo)ev.push({at:promo.getTime(),icon:'ti-award',text:`Letzte Beförderung (${m.rank||''})`,sub:m.lastPromo});
  (DB.hrlog||[]).filter(e=>(e.id&&String(e.id)===String(m.id))||(!e.id&&e.name&&e.name.toLowerCase()===m.name.toLowerCase()))
    .forEach(e=>ev.push({at:e.at,icon:{ra:'ti-award',es:'ti-user-plus',ku:'ti-user-minus',sa:'ti-gavel',pa:'ti-id-badge',az:'ti-file-certificate'}[e.mod]||'ti-point',text:e.text,sub:`${fmtDateTime(e.at)} · ${e.by||''}`}));
  ((DB.extraTrainings||{})[m.id]||[]).forEach(t=>ev.push({at:t.at||0,icon:'ti-school',text:`Ausbildung „${t.name}“: ${t.passed?'bestanden':'nicht bestanden'}`,sub:t.at?fmtDateTime(t.at):''}));
  if(ORG.reports&&hasRole('rep'))(DB.reports||[]).filter(r=>JSON.stringify(r.f||{}).toLowerCase().includes(m.name.toLowerCase()))
    .forEach(r=>ev.push({at:r.at,icon:ORG.reports.icon||'ti-report',text:`${ORG.reports.item} #${r.nr}: ${_repTitle(r)}`,sub:fmtDateTime(r.at)}));
  return ev.sort((a,b)=>b.at-a.at);
}
function _timelineHtml(ev){
  return ev.length?`<ol class="timeline">${ev.map(e=>`<li><span class="tl-dot"><i class="ti ${e.icon}"></i></span><div><div>${esc(e.text)}</div><div class="muted small">${esc(e.sub||'')}</div></div></li>`).join('')}</ol>`:'<div class="empty">Noch keine Einträge.</div>';
}
function personFileHtml(m){
  const trains=mergeTrainings(m.trainings,m.id);
  return`<h1>Personalakte · ${esc(m.name)}</h1>
    <p class="meta">${esc(ORG.name)} (${esc(ORG.short)}) · erstellt ${esc(fmtDateTime(Date.now()))} von ${esc(_myName())}</p>
    <table class="kv"><tr><th>Name</th><td>${esc(m.name)}</td></tr><tr><th>Pass-ID</th><td>${esc(m.id)}</td></tr><tr><th>Dienstnummer</th><td>${esc(m.dn||'–')}</td></tr>
      <tr><th>Rang</th><td>${esc(m.rank||'–')}</td></tr><tr><th>Abteilung</th><td>${esc(m.abt||'–')}</td></tr><tr><th>Strike</th><td>${esc(m.strike||'0/3')}</td></tr>
      <tr><th>Eintritt</th><td>${esc(m.date||'–')}</td></tr><tr><th>Letzte Beförderung</th><td>${esc(m.lastPromo||'–')}</td></tr></table>
    <h2>Ausbildungen</h2><p>${trains.map(t=>`${esc(t.name)}: ${t.passed?'bestanden':'offen'}`).join(' · ')||'–'}</p>
    <h2>Verlauf</h2>${personTimeline(m).map(e=>`<p><b>${esc(e.text)}</b><br><span class="meta">${esc(e.sub||'')}</span></p>`).join('')||'<p>–</p>'}`;
}
// Druckansicht → „Als PDF speichern“
function printDoc(title,bodyHtml){
  const old=$('print-frame');if(old)old.remove();
  const f=document.createElement('iframe');f.id='print-frame';f.title='Druckansicht';
  f.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(f);
  const logo=ORG.logo?new URL(ORG.logo,location.href).href:'';
  f.contentDocument.open();
  f.contentDocument.write(`<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    body{font:12pt/1.5 -apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#111;margin:18mm;}
    header{display:flex;align-items:center;gap:12px;border-bottom:2px solid #111;padding-bottom:8px;margin-bottom:16px}
    header img{width:44px;height:44px;object-fit:contain} h1{font-size:18pt;margin:0 0 4px} h2{font-size:13pt;margin:18px 0 6px;border-bottom:1px solid #ccc}
    .meta{color:#555;font-size:10pt} table.kv{border-collapse:collapse;width:100%} .kv th{text-align:left;width:35%;color:#444;font-weight:600}
    .kv th,.kv td{padding:4px 6px;border-bottom:1px solid #e5e5e5;vertical-align:top} pre{white-space:pre-wrap;font:inherit}
    footer{margin-top:24px;color:#777;font-size:9pt;border-top:1px solid #ddd;padding-top:6px}
  </style></head><body><header>${logo?`<img src="${esc(logo)}" alt="">`:''}<div><b>${esc(ORG.name)}</b><div class="meta">${esc(SERVER_NAME)}</div></div></header>
  ${bodyHtml}<footer>Orga-Portal · ${esc(ORG.short)} · ${esc(fmtDateTime(Date.now()))}</footer></body></html>`);
  f.contentDocument.close();
  const go=()=>{try{f.contentWindow.focus();f.contentWindow.print();}catch(e){showToast('Drucken nicht möglich',{type:'err'});}};
  const img=f.contentDocument.querySelector('img');
  if(img&&!img.complete){img.onload=img.onerror=go;setTimeout(go,1500);}else setTimeout(go,50);
  auditLog('data',`PDF/Druck: ${title}`);
}
function printPerson(id){const m=_maById(id);if(m)printDoc(`Personalakte ${m.name}`,personFileHtml(m));}
function printHr(p){
  const txt=$(p+'-pre')?$(p+'-pre').textContent:'';
  if(!gv(p+'-name')){showToast('Erst eine Person auswählen bzw. einen Namen eintragen',{type:'err'});return;}
  printDoc(`${HR_PFX[p][1]} ${gv(p+'-name')}`,`<h1>${esc(HR_PFX[p][1])}</h1><div>${mdToHtml(txt)}</div>`);
}
function printReport(id){
  const r=(DB.reports||[]).find(x=>x.id===id);if(!r)return;
  const f=r.f||{};
  printDoc(`${ORG.reports.item} #${r.nr}`,`<h1>${esc(ORG.reports.item)} #${r.nr}</h1><p class="meta">${esc(fmtDateTime(r.at))} · ${esc(r.by||'')} · Status: ${esc(r.status)}</p>
    <table class="kv">${ORG.reports.fields.filter(([k])=>f[k]).map(([k,l,type])=>`<tr><th>${esc(l)}</th><td>${type==='date'?esc(_fmtDay(_parseDeDate(f[k]))):esc(f[k]).replace(/\n/g,'<br>')}</td></tr>`).join('')}</table>`);
}
// Personenkarte um Zeitstrahl + PDF ergänzen
const _openPersonBase=openPerson;
openPerson=function(id){
  _openPersonBase(id);
  const m=_maById(id),body=$('person-body');if(!m||!body)return;
  body.insertAdjacentHTML('beforeend',`${hasRole('hr*')?`<h3 class="form-section">Verlauf</h3>${_timelineHtml(personTimeline(m))}`:''}
    <div class="brow"><button class="btn sm ghost" data-action="person-pdf" data-arg="${esc(m.id)}"><i class="ti ti-printer"></i> Als PDF / Drucken</button></div>`);
};

// ===================== SCHNELLZUGRIFF ANHEFTEN =====================
let _pinEdit=false;
function _pinKey(){return `${ORG_PREFIX}_pins_${_me()}`;}
function getPins(){try{return JSON.parse(localStorage.getItem(_pinKey())||'[]')||[];}catch(e){return[];}}
function setPins(l){try{localStorage.setItem(_pinKey(),JSON.stringify(l));}catch(e){}renderPins();}
function renderPins(){
  const strip=$('dash-pins'),grid=$('dash-mg');if(!strip||!grid)return;
  const pins=getPins();
  const cards=[...grid.querySelectorAll('.mc')];
  cards.forEach(c=>c.classList.toggle('pinned',pins.includes(c.dataset.arg)));
  const vis=pins.map(a=>cards.find(c=>c.dataset.arg===a&&!c.hidden)).filter(Boolean);
  strip.hidden=!vis.length;
  strip.innerHTML=vis.map(c=>`<button type="button" class="pin-chip" draggable="true" data-pin="${esc(c.dataset.arg)}" data-action="nav" data-arg="${esc(c.dataset.arg)}">
    <i class="${esc((c.querySelector('.mc-icon i')||{}).className||'ti ti-pin')}"></i><span>${esc((c.querySelector('.mt')||{}).textContent||c.dataset.arg)}</span></button>`).join('');
  let src=null;
  strip.querySelectorAll('.pin-chip').forEach(ch=>{
    ch.addEventListener('dragstart',e=>{src=ch.dataset.pin;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',src);});
    ch.addEventListener('dragover',e=>e.preventDefault());
    ch.addEventListener('drop',e=>{e.preventDefault();const from=e.dataTransfer.getData('text/plain'),to=ch.dataset.pin;if(!from||from===to)return;
      const l=getPins().filter(x=>x!==from);const r=ch.getBoundingClientRect();const i=l.indexOf(to)+(e.clientX>r.left+r.width/2?1:0);l.splice(i,0,from);setPins(l);});
  });
}
function togglePinEdit(){
  _pinEdit=!_pinEdit;
  $('dash-mg').classList.toggle('editing',_pinEdit);show('pins-hint',_pinEdit);
  $('pins-edit-btn').innerHTML=_pinEdit?'<i class="ti ti-check"></i> Fertig':'<i class="ti ti-pin"></i> Anheften';
}
document.addEventListener('click',e=>{
  if(!_pinEdit)return;
  const mc=e.target.closest('#dash-mg .mc');if(!mc)return;
  e.preventDefault();e.stopImmediatePropagation();
  const a=mc.dataset.arg,l=getPins();
  setPins(l.includes(a)?l.filter(x=>x!==a):[...l,a]);
},true);

// ===================== GLOBALE SUCHE =====================
const PAL_GROUPS={mod:'Module',person:'Personen',rep:'Berichte',kl:'Kontakte',app:'Bewerbungen',news:'Ankündigungen'};
const _paletteBase=paletteSource;
paletteSource=function(q){
  const base=_paletteBase(q),ql=q.toLowerCase().trim();
  if(ql.length<2)return base;
  const out=[],hit=s=>String(s||'').toLowerCase().includes(ql);
  if(ORG.reports&&hasRole('rep'))(DB.reports||[]).filter(r=>hit(JSON.stringify(r.f))||String(r.nr)===ql).slice(0,6)
    .forEach(r=>out.push({type:'rep',label:`#${r.nr} ${_repTitle(r)}`,sub:r.status,icon:'ti '+(ORG.reports.icon||'ti-report'),run:()=>{sv('rep');sv2('rep-q',String(r.nr));sv2('rep-filter-status','');repRender();}}));
  (DB.kl||[]).filter(e=>hit([e.name,e.id,e.rang,e.tel,e.info].join(' '))).slice(0,6)
    .forEach(e=>out.push({type:'kl',label:e.name,sub:`${e.orga||''} · ${e.rang||''}`,icon:'ti ti-shield-lock',run:()=>{sv('kl');sv2('kl-search',e.name);klRender();}}));
  if(hasRole('hr:ein'))(DB.apps||[]).filter(a=>hit([a.name,a.pass,a.discord,a.note].join(' '))).slice(0,5)
    .forEach(a=>out.push({type:'app',label:a.name,sub:a.status,icon:'ti ti-file-cv',run:()=>{sv('apps');sv2('app-q',a.name);sv2('app-filter-status','*');appRender();}}));
  (DB.news||[]).filter(n=>hit(n.title+' '+n.text)).slice(0,4)
    .forEach(n=>out.push({type:'news',label:n.title,sub:fmtDateTime(n.at),icon:'ti ti-speakerphone',run:()=>{sv('dash');_newsAll=true;renderNews();}}));
  return[...base,...out];
};

// ===================== BENACHRICHTIGUNGEN =====================
function notifSupported(){return 'Notification' in window;}
function renderNotifState(){
  const el=$('notif-state');if(!el)return;
  if(!notifSupported()){el.textContent='Dieser Browser unterstützt keine Benachrichtigungen.';show('notif-btn',false);return;}
  const p=Notification.permission;
  el.textContent=p==='granted'?'Benachrichtigungen sind auf diesem Gerät aktiv.':p==='denied'?'Benachrichtigungen wurden im Browser blockiert – in den Website-Einstellungen erlauben.':'Benachrichtigungen sind aus.';
  show('notif-btn',p==='default');
}
async function notifEnable(){
  if(!notifSupported())return;
  try{await Notification.requestPermission();}catch(e){}
  renderNotifState();
  if(Notification.permission==='granted')notify('Benachrichtigungen aktiv',`Du bekommst ab jetzt Hinweise aus ${ORG.short}.`,'test');
}
function notify(title,body,tag){
  if(!notifSupported()||Notification.permission!=='granted')return;
  const opts={body:String(body||''),tag:tag||'portal',icon:ORG.custom?(ORG.logo||'assets/icons/portal-192.png'):`assets/icons/${ORG.id}-192.png`,badge:ORG.custom?'assets/icons/portal-192.png':`assets/icons/${ORG.id}-192.png`,data:{url:location.href}};
  const fallback=()=>{try{new Notification(title,opts);}catch(e){}};
  if(navigator.serviceWorker&&navigator.serviceWorker.controller)navigator.serviceWorker.ready.then(r=>r.showNotification(title,opts)).catch(fallback);
  else fallback();
}
function notifyMyReminders(){
  if(!hasRole('hr*|rep'))return;
  const key=`${ORG_PREFIX}_rem_notified_${_isoDay(_today())}`;
  if(sessionStorage.getItem(key))return;
  const mine=collectReminders().filter(r=>r.own&&_dayDiff(r.due)<=0&&(r.to?r.to===_me():r.by===_me()));
  if(!mine.length)return;
  sessionStorage.setItem(key,'1');
  notify(`${mine.length} Erinnerung${mine.length>1?'en':''} fällig`,mine.slice(0,3).map(r=>r.text).join('\n'),'rem');
}

// ===================== SICHERHEIT =====================
// --- Automatische Abmeldung ---
const _ACT_KEY='portal_last_act';
let _actLast=0;
function _touchActivity(){const n=Date.now();if(n-_actLast<15000)return;_actLast=n;try{localStorage.setItem(_ACT_KEY,String(n));}catch(e){}}
['mousedown','keydown','touchstart','scroll','mousemove'].forEach(ev=>document.addEventListener(ev,_touchActivity,{passive:true,capture:true}));
setInterval(()=>{
  if(!currentUser||!(ORG.idleMin>0))return;
  const last=Math.max(_actLast,+(localStorage.getItem(_ACT_KEY)||0));
  if(last&&Date.now()-last>ORG.idleMin*60000){
    doLogout().then(()=>loginError(`Du wurdest nach ${ORG.idleMin} Minuten ohne Aktivität automatisch abgemeldet.`));
  }
},20000);

// --- Aktive Sitzungen ---
function _sid(){let s=localStorage.getItem('portal_sid');if(!s){s=_uid('s');try{localStorage.setItem('portal_sid',s);}catch(e){}}return s;}
function _device(){
  const ua=navigator.userAgent;
  const b=/Edg\//.test(ua)?'Edge':/OPR\//.test(ua)?'Opera':/Firefox\//.test(ua)?'Firefox':/Chrome\//.test(ua)?'Chrome':/Safari\//.test(ua)?'Safari':'Browser';
  const o=/Android/.test(ua)?'Android':/iPhone|iPad/.test(ua)?'iOS':/Windows/.test(ua)?'Windows':/Mac OS/.test(ua)?'macOS':/Linux/.test(ua)?'Linux':'';
  return `${b}${o?' · '+o:''}`;
}
async function _sessGet(u){
  if(FBMODE){const s=await FBX.fs.getDoc(fbDoc('sessions/'+u));return s.exists()?s.data():{list:[],revoked:[]};}
  try{return JSON.parse(localStorage.getItem('portal_sessions_'+u)||'null')||{list:[],revoked:[]};}catch(e){return{list:[],revoked:[]};}
}
async function _sessPut(u,d){
  d.list=(d.list||[]).filter(x=>x.last>Date.now()-30*_DAY).slice(-20);d.revoked=(d.revoked||[]).slice(-50);
  if(FBMODE)await FBX.fs.setDoc(fbDoc('sessions/'+u),d);
  else localStorage.setItem('portal_sessions_'+u,JSON.stringify(d));
}
let _sessTimer=null;
async function sessionBeat(){
  const u=_me();if(!u)return;
  try{
    const d=await _sessGet(u),sid=_sid();
    if((d.revoked||[]).includes(sid)){
      d.revoked=d.revoked.filter(x=>x!==sid);d.list=(d.list||[]).filter(x=>x.id!==sid);await _sessPut(u,d);
      try{localStorage.removeItem('portal_sid');}catch(e){}
      await doLogout();loginError('Diese Sitzung wurde von einem anderen Gerät aus beendet.');return;
    }
    const me=(d.list||[]).find(x=>x.id===sid);
    if(me){me.last=Date.now();me.org=ORG.short;me.dev=_device();}else (d.list=d.list||[]).push({id:sid,dev:_device(),at:Date.now(),last:Date.now(),org:ORG.short});
    await _sessPut(u,d);
  }catch(e){console.warn('Sitzungen',e.code||e);}
}
function sessionStart(){sessionBeat();clearInterval(_sessTimer);_sessTimer=setInterval(sessionBeat,3*60000);}
async function sessionEnd(u){
  clearInterval(_sessTimer);_sessTimer=null;
  if(!u)return;
  try{const d=await _sessGet(u);d.list=(d.list||[]).filter(x=>x.id!==_sid());await _sessPut(u,d);}catch(e){}
}
async function renderSessions(){
  const box=$('mp-sessions');if(!box||!_me())return;
  let d;try{d=await _sessGet(_me());}catch(e){box.innerHTML='<li class="empty">Sitzungen nicht lesbar.</li>';return;}
  const sid=_sid(),list=(d.list||[]).slice().sort((a,b)=>b.last-a.last);
  box.innerHTML=list.length?list.map(s=>`<li><span class="activity-icon"><i class="ti ti-${/Android|iOS/.test(s.dev)?'device-mobile':'device-laptop'}"></i></span>
    <span class="activity-text"><span class="strong">${esc(s.dev)}${s.id===sid?' <span class="role-tag ok">dieses Gerät</span>':''}</span><span class="muted small">${esc(s.org||'')} · aktiv ${esc(timeAgo(s.last))} · seit ${esc(fmtDateTime(s.at))}</span></span>
    ${s.id!==sid?`<button class="btn sm ghost" data-action="sess-revoke" data-arg="${esc(s.id)}">Abmelden</button>`:''}</li>`).join(''):'<li class="empty">Keine Sitzungen.</li>';
  renderMyFails();
}
async function sessRevoke(ids){
  const u=_me();const d=await _sessGet(u);
  d.revoked=[...new Set([...(d.revoked||[]),...ids])];d.list=(d.list||[]).filter(x=>!ids.includes(x.id));
  await _sessPut(u,d);auditLog('login',`${ids.length} Sitzung(en) auf anderen Geräten beendet`);
  showToast('Abgemeldet – wirkt spätestens in wenigen Minuten');renderSessions();
}
async function sessOthers(){
  const d=await _sessGet(_me());const ids=(d.list||[]).map(x=>x.id).filter(x=>x!==_sid());
  if(!ids.length){showToast('Keine anderen Sitzungen',{type:'info'});return;}
  if(!await uiConfirm(`${ids.length} andere Sitzung(en) abmelden?`,{okText:'Abmelden'}))return;
  sessRevoke(ids);
}

// --- Fehlgeschlagene Anmeldungen ---
function recordLoginFail(u){
  if(!FBMODE||!FBX.ready||!u)return;
  FBX.fs.addDoc(fbCol('loginfails'),{u:String(u).slice(0,32),at:Date.now(),ua:_device().slice(0,160)}).catch(e=>console.warn('Login-Versuch nicht protokolliert',e.code||e));
}
async function _fails(u){
  if(FBMODE){
    const fs=FBX.fs,q=u?fs.query(fbCol('loginfails'),fs.where('u','==',u)):fs.query(fbCol('loginfails'),fs.orderBy('at','desc'),fs.limit(50));
    const l=[];(await fs.getDocs(q)).forEach(d=>l.push(d.data()));return l.sort((a,b)=>b.at-a.at);
  }
  return auditRead().filter(e=>e.type==='login'&&/^Fehlgeschlagener Login für „(.+)“$/.test(e.text)).map(e=>({u:e.text.match(/„(.+)“/)[1],at:e.at,ua:''}))
    .filter(e=>!u||e.u===u).sort((a,b)=>b.at-a.at).slice(0,50);
}
async function renderMyFails(){
  const el=$('mp-fails');if(!el)return;
  try{const l=(await _fails(_me())).filter(e=>e.at>Date.now()-7*_DAY);
    el.textContent=l.length?`${l.length} fehlgeschlagene Anmeldeversuch${l.length>1?'e':''} für deine Kennung in den letzten 7 Tagen (zuletzt ${timeAgo(l[0].at)}).`:'Keine fehlgeschlagenen Anmeldeversuche in den letzten 7 Tagen.';
    el.classList.toggle('warn-text',!!l.length);}catch(e){el.textContent='';}
}
async function checkFailsOnLogin(){
  try{const l=(await _fails(_me())).filter(e=>e.at>Date.now()-24*36e5);
    if(l.length)showToast(`Achtung: ${l.length} fehlgeschlagene Anmeldeversuch${l.length>1?'e':''} für deine Kennung in den letzten 24 Std.`,{type:'err'});}catch(e){}
}
async function renderAdminFails(){
  const box=$('adm-fails');if(!box||!hasRole('admin'))return;
  try{const l=await _fails();
    box.innerHTML=l.length?l.slice(0,50).map(e=>`<li><span class="activity-icon"><i class="ti ti-shield-x"></i></span><span class="activity-text"><span class="strong">${esc(e.u)}</span><span class="muted small">${esc(fmtDateTime(e.at))}${e.ua?' · '+esc(e.ua):''}</span></span></li>`).join(''):'<li class="empty">Keine fehlgeschlagenen Anmeldungen.</li>';
  }catch(e){box.innerHTML='<li class="empty">Nicht lesbar.</li>';}
}

// ===================== DASHBOARD GESAMT =====================
function renderExtrasDashboard(){
  renderNews();renderTasks();renderRadar();renderJubi();renderRankChart();renderTrend();renderPresence();renderDutyButtons();renderPins();
  recordHist();
}
function extrasAfterLogin(){
  _newsFirst=FBMODE;if(!FBMODE&&newsUnread().length)setTimeout(showUnreadNews,400);_actLast=Date.now();try{localStorage.setItem(_ACT_KEY,String(Date.now()));}catch(e){}
  renderExtrasDashboard();renderNotifState();sessionStart();checkFailsOnLogin();
  setTimeout(()=>{try{notifyMyReminders();}catch(e){}},3000);
}
setInterval(()=>{if(currentUser){renderDutyButtons();if($('v-duty')&&$('v-duty').classList.contains('act'))renderDuty();}},30000);

Object.assign(VIEW_ENTER,{duty:renderDuty,apps:appRender,dash:()=>{renderDashboard();renderReminders();}});
Object.assign(VIEW_TITLES,{duty:'Dienst & Abwesenheit',apps:'Bewerbungen'});

Object.assign(ACTIONS,{
  'news-new':openNewsForm,'news-save':saveNews,'news-del':id=>deleteNews(id),'news-pin':id=>togglePinNews(id),
  'news-all':()=>{_newsAll=!_newsAll;renderNews();},'news-seen':markNewsSeen,'news-open':showUnreadNews,
  'duty-toggle':dutyToggle,'duty-kick':u=>dutyKick(u),'abs-add':addAbsence,'abs-del':id=>delAbsence(id),
  'app-save':appSave,'app-cancel':appClear,'app-edit':id=>appEdit(id),'app-del':id=>appDelete(id),'app-hire':id=>appHire(id),
  'radar-promo':id=>{sv('rang');sv2('ra-pass-in',id);lookupPass('ra');},
  'person-pdf':id=>printPerson(id),'hr-pdf':p=>printHr(p),'rep-pdf':id=>printReport(id),
  'pins-edit':togglePinEdit,
  'ov-metric':m=>{_ovMetric=m;renderOvChart();},
  'notif-enable':notifEnable,'notif-test':()=>{if(!notifSupported()||Notification.permission!=='granted'){showToast('Erst Benachrichtigungen aktivieren',{type:'info'});return;}notify('Test',`Benachrichtigungen aus ${ORG.short} funktionieren.`,'test');},
  'sess-revoke':id=>sessRevoke([id]),'sess-others':sessOthers,
  'fails-refresh':renderAdminFails
});
Object.assign(INPUTS,{'app-filter':appRender});
Object.assign(CHANGES,{'app-filter':appRender,'app-status':(id,el)=>appStatus(id,el.value)});
