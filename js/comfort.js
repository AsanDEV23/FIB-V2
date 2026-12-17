// =====================================================================
// Komfort: Benachrichtigungen auf der Startseite, Druck/PDF von Meldungen,
// einfache Ansicht für Mitglieder, Einführung beim ersten Login.
// =====================================================================

// ===================== (15) BENACHRICHTIGUNGEN AUF DER STARTSEITE =====================
function renderPickNotif(){
  const el=$('tk-notif');if(!el)return;
  const ok=notifSupported()&&Notification.permission==='default';
  el.hidden=!ok;
}
// Neue Antworten auf eigene Meldungen bzw. neue Meldungen für Bearbeiter
let _tkNotifSeen=null;
function tkNotifyCheck(){
  if(typeof TK==='undefined'||typeof tkUnread!=='function')return;
  const now=new Set(TK.filter(tkUnread).map(t=>_tkKey(t)+'|'+(t.upd||t.at)));
  if(_tkNotifSeen){const neu=[...now].filter(k=>!_tkNotifSeen.has(k));
    if(neu.length&&document.visibilityState!=='visible')notify(neu.length>1?`${neu.length} Meldungen mit Neuigkeiten`:'Neuigkeit zu einer Meldung','Im Portal unter „Melden“ ansehen.','tk');}
  _tkNotifSeen=now;
}
setInterval(()=>{try{tkNotifyCheck();}catch(e){}},30000);

// ===================== (16) MELDUNG DRUCKEN =====================
function printTicket(ref){
  const [o,id]=_tkRef(ref),t=_tkFind(o,id);if(!t)return;
  const org=ORG_BY_ID[o]||{short:o};
  printDoc(`Meldung ${tkNo(t)}`,`<h1>Meldung ${esc(tkNo(t))} · ${esc(t.title)}</h1>
    <p class="meta">${esc(org.short)} · ${esc(t.cat||'')} · Status: ${esc(t.status)} · ${esc(fmtDateTime(t.at))}</p>
    <table class="kv"><tr><th>Von</th><td>${esc(t.byName||t.by)}</td></tr>${t.about?`<tr><th>Betrifft</th><td>${esc(t.about)}</td></tr>`:''}<tr><th>Zuständig</th><td>${esc(t.assignee||'–')}</td></tr></table>
    <h2>Beschreibung</h2><pre>${esc(t.text)}</pre>
    <h2>Verlauf</h2>${(t.msgs||[]).map(m=>`<p><b>${esc(m.name||m.by)}</b> <span class="meta">${esc(fmtDateTime(m.at))}</span><br>${esc(m.text).replace(/\n/g,'<br>')}</p>`).join('')||'<p>–</p>'}`);
}
if(typeof tkRenderDetail==='function'){
  const _tkRenderDetailBase=tkRenderDetail;
  tkRenderDetail=function(o,id){
    _tkRenderDetailBase(o,id);
    const t=_tkFind(o,id),top=document.querySelector('#tk-body .tk-top');
    if(t&&top&&!top.querySelector('[data-action="tk-pdf"]'))top.insertAdjacentHTML('beforeend',`<button class="btn sm ghost" data-action="tk-pdf" data-arg="${esc(_tkKey(t))}" title="Drucken / PDF" aria-label="Drucken / PDF"><i class="ti ti-printer"></i></button>`);
  };
}

// ===================== (17) EINFACHE ANSICHT =====================
function _simpleKey(){return `${ORG_PREFIX}_simple_${_me()}`;}
// Standard: an für einfache Mitglieder (keine HR-, Leader-, Abteilungs- oder Berichtsrechte)
function _plainMember(){return !hasRole('hr*|leader|rep')&&!(ORG.depts||[]).some(d=>hasRole(d));}
function simpleOn(){const v=localStorage.getItem(_simpleKey());return v==null?_plainMember():v==='1';}
function applySimple(){
  const on=!!_me()&&simpleOn();
  document.body.classList.toggle('simple',on);
  const c=$('simple-toggle');if(c)c.checked=on;
}
function setSimple(on){try{localStorage.setItem(_simpleKey(),on?'1':'0');}catch(e){}applySimple();showToast(on?'Einfache Ansicht an':'Volle Ansicht an');}

// ===================== (18) EINFÜHRUNG =====================
function _tourKey(){return `portal_tour_${ORG_PREFIX}_${_me()}`;}
function tourSteps(){
  const s=[
    ['ti-hand-stop',`Willkommen bei ${ORG.short}!`,`Das ist das Portal der ${ORG.name}. In einer Minute zeigen wir dir das Wichtigste.`],
    ['ti-menu-2','Navigation','Links (am Handy über ☰ oben) findest du alle Bereiche. Mit der Suche (Strg + K) springst du direkt zu Personen und Modulen.'],
    ['ti-clock-play','Dienst stempeln','Auf dem Dashboard startest und beendest du deinen Dienst. Abwesenheiten trägst du unter „Dienst & Abwesenheit“ ein.'],
    ['ti-calendar','Termine & Prüfungen','Unter „Termine“ sagst du zu Besprechungen und Ausbildungen zu. Unter „Prüfungen“ legst du Online-Tests ab.'],
    ['ti-message-report','Melden & Support','Probleme, Vorschläge oder Beschwerden meldest du auf der Startseite über den Knopf „Melden“ unten rechts.'],
    ['ti-user','Dein Profil','Unter „Mein Profil“ pflegst du deine Angaben, verknüpfst Discord und aktivierst Benachrichtigungen.']
  ];
  if((currentRoles||[]).length)s.push(['ti-shield-check','Deine Rechte',`Du hast zusätzliche Rechte (${currentRoles.join(', ')}). Die passenden Bereiche erscheinen automatisch in der Navigation.`]);
  return s;
}
let _tourI=0;
function tourShow(i){
  const st=tourSteps();_tourI=Math.max(0,Math.min(st.length-1,i));const [ic,h,t]=st[_tourI];
  const b=$('tour-body');if(!b)return;
  b.innerHTML=`<div class="tour-icon"><i class="ti ${ic}"></i></div><h2 id="tour-h">${esc(h)}</h2><p>${esc(t)}</p>
    <div class="tour-dots">${st.map((_,j)=>`<span class="${j===_tourI?'on':''}"></span>`).join('')}</div>`;
  show('tour-prev',_tourI>0);
  setOb('tour-next',_tourI===st.length-1?'Los geht’s':'Weiter');
}
function tourStart(){tourShow(0);openModal('tour-modal');}
function tourEnd(){try{localStorage.setItem(_tourKey(),'1');}catch(e){}closeModalById('tour-modal');}
function tourMaybe(){if(!_me()||localStorage.getItem(_tourKey()))return;setTimeout(()=>{if(!document.querySelector('.modal-bg.show'))tourStart();else tourEnd();},900);}

// ===================== NACH DEM LOGIN =====================
function comfortAfterLogin(){
  applySimple();
  if(typeof safetyAfterLogin==='function')safetyAfterLogin();
  if(typeof teamAfterLogin==='function')teamAfterLogin();
  if(typeof networkAfterLogin==='function')networkAfterLogin();
  tourMaybe();
}
const _extrasAfterLoginBase=extrasAfterLogin;
extrasAfterLogin=function(){_extrasAfterLoginBase();comfortAfterLogin();};
const _doLogoutComfort=doLogout;
doLogout=async function(){document.body.classList.remove('simple');return _doLogoutComfort();};

Object.assign(ACTIONS,{
  'tk-pdf':ref=>printTicket(ref),
  'tour-start':tourStart,'tour-next':()=>{if(_tourI>=tourSteps().length-1)tourEnd();else tourShow(_tourI+1);},'tour-prev':()=>tourShow(_tourI-1),'tour-skip':tourEnd,
  'pick-notif':async()=>{await notifEnable();renderPickNotif();}
});
Object.assign(CHANGES,{'simple-toggle':(_,el)=>setSimple(el.checked)});
document.addEventListener('DOMContentLoaded',renderPickNotif);
renderPickNotif();
