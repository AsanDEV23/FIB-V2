// Orga-Portal · Startseite (Orga-Auswahl)
//
// - Anmeldung mit Discord direkt auf der Startseite (öffnet die passende Orga)
// - „Weiter als …“, eigene Orgas oben, Live-Kennzahlen und angeheftete Ankündigung
// - Suche, Tastatursteuerung, Link je Orga kopieren, Installation als App
// - Admins: globaler Hinweis, Orgas sortieren/ausblenden, neue Orga anlegen, Übersicht
//
// Gespeichert: portal_hub_v1 (Hinweis, Reihenfolge, ausgeblendet) und
// portal_custom_orgs_v1 (eigene Orgas) – online aus Firestore portal/hub und portalorgs/.

const HUB_KEY='portal_hub_v1';
const PICK={booted:false,me:null,admin:false,adminEmail:'',sessions:{},roles:{},mine:new Set(),readable:new Set(),stats:{},edit:false,newLogo:''};
function _readJSON(k,f){try{const v=JSON.parse(localStorage.getItem(k)||'null');return v==null?f:v;}catch(e){return f;}}

// ===================== HUB (Hinweis, Reihenfolge, ausgeblendet) =====================
function hubRead(){const h=_readJSON(HUB_KEY,{});return h&&typeof h==='object'?h:{};}
function _hubCache(h){try{localStorage.setItem(HUB_KEY,JSON.stringify(h||{}));}catch(e){}}
async function hubSave(patch){
  const h={...hubRead(),...patch};
  if(FBMODE){await initFirebaseMode();await FBX.fs.setDoc(fbDoc('portal/hub'),{v:JSON.stringify(h),at:Date.now(),by:PICK.me||(typeof currentUser!=='undefined'&&currentUser)||''});}
  _hubCache(h);return h;
}
// Online: Hinweis und eigene Orgas laden. Liefert true, wenn sich die Orga-Liste geändert hat.
async function hubFetch(){
  if(!FBMODE)return false;
  await initFirebaseMode();
  const [h,orgs]=await Promise.all([FBX.fs.getDoc(fbDoc('portal/hub')),FBX.fs.getDocs(fbCol('portalorgs'))]);
  let hv={};if(h.exists()){try{hv=JSON.parse(h.data().v)||{};}catch(e){}}
  _hubCache(hv);
  const list=[];orgs.forEach(d=>{try{const o=JSON.parse(d.data().v);if(o&&typeof o==='object'){o.id=d.id;list.push(o);}}catch(e){}});
  list.sort((a,b)=>String(a.id).localeCompare(String(b.id)));
  const nw=JSON.stringify(list);
  if(nw===(localStorage.getItem(CUSTOM_ORG_KEY)||'[]'))return false;
  try{localStorage.setItem(CUSTOM_ORG_KEY,nw);}catch(e){}
  _applyCustomOrgs(list);
  return true;
}
function _customRaw(){const l=_readJSON(CUSTOM_ORG_KEY,[]);return Array.isArray(l)?l:[];}
function _applyCustomOrgs(list){
  for(let i=ORG_LIST.length-1;i>=0;i--)if(ORG_LIST[i].custom){delete ORG_BY_ID[ORG_LIST[i].id];ORG_LIST.splice(i,1);}
  list.forEach(r=>{const o=normalizeCustomOrg(r);if(o&&!ORG_BY_ID[o.id]){ORG_LIST.push(o);ORG_BY_ID[o.id]=o;}});
}

// ===================== HINWEIS =====================
const BANNER_LEVELS={info:['Information','ti-speakerphone'],warn:['Wichtig','ti-alert-triangle'],danger:['Dringend','ti-urgent'],maint:['Wartung','ti-tool']};
function _dtLocal(ts){if(!ts)return'';const d=new Date(ts),p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;}
function renderBanner(el){
  if(!el)return;
  const b=hubRead().banner;
  const dash=el.id==='dash-banner';
  if(!b||!b.text||(b.until&&b.until<Date.now())||(dash&&localStorage.getItem('portal_banner_dismiss')===String(b.at))){el.hidden=true;el.innerHTML='';return;}
  const lv=BANNER_LEVELS[b.level]||BANNER_LEVELS.info;
  el.className=(dash?'portal-banner':'org-banner')+(b.level&&b.level!=='info'?' '+b.level:'');
  el.innerHTML=`<i class="ti ${lv[1]}"></i><span>${esc(b.text)}${b.until?`<span class="banner-until"> · bis ${esc(fmtDateTime(b.until))}</span>`:''}</span>`+
    (dash?`<button type="button" class="btn sm icon ghost" data-action="banner-dismiss" title="Ausblenden" aria-label="Hinweis ausblenden"><i class="ti ti-x"></i></button>`:'');
  el.hidden=false;
}
function pickBannerEdit(){
  const b=hubRead().banner||{};
  sv2('hub-banner-text',b.text||'');sv2('hub-banner-level',BANNER_LEVELS[b.level]?b.level:'info');
  sv2('hub-banner-until',b.until&&b.until>Date.now()?_dtLocal(b.until):'');sv2('hub-restarts',hubRead().restarts||'');
  openModal('hub-banner-modal');setTimeout(()=>$('hub-banner-text').focus(),50);
}
async function pickBannerSave(){
  const text=gv('hub-banner-text').trim().slice(0,400),level=BANNER_LEVELS[gv('hub-banner-level')]?gv('hub-banner-level'):'info';
  const untilRaw=gv('hub-banner-until'),until=untilRaw?new Date(untilRaw).getTime():0;
  if(until&&until<Date.now()){fieldError('hub-banner-until','Der Zeitpunkt liegt in der Vergangenheit');return;}
  const restarts=typeof parseRestarts==='function'?parseRestarts(gv('hub-restarts')):null;
  if(restarts===null){fieldError('hub-restarts','Uhrzeiten wie 06:00, 18:00 eintragen');return;}
  try{
    await hubSave({banner:text?{text,level,until:until||0,at:Date.now(),by:PICK.me||''}:null,restarts:restarts.join(', ')});
    if(typeof renderRestart==='function')renderRestart();
    closeModalById('hub-banner-modal');renderBanner($('org-banner'));
    showToast(text?'Hinweis gespeichert':'Hinweis entfernt');
  }catch(e){console.error(e);showToast('Speichern fehlgeschlagen: '+(e.code||e.message),{type:'err'});}
}

// ===================== ANMELDESTATUS AUF DER STARTSEITE =====================
function _pickLocal(){
  ORG_LIST.forEach(o=>{
    try{
      const email=localStorage.getItem(`${o.id}_local_session_v1`);if(!email)return;
      const local=email.split('@')[0],u=local.split('+')[0],key=local.split('+')[1]||'';
      const acc=((_readJSON(`${o.id}_local_db_v1`,{}).fib_users)||{})[u];
      if(!acc||acc.authKey!==key||acc.disabled)return;
      PICK.sessions[o.id]=u;PICK.mine.add(o.id);PICK.roles[o.id]=acc.roles||[];
      if(!PICK.me)PICK.me=u;
      if((acc.roles||[]).includes('admin')&&!acc.mustChange){PICK.admin=true;PICK.adminEmail=email;}
    }catch(e){}
  });
  // Lokale Admins gelten überall: in jeder Orga mit diesem Admin-Konto „Weiter als …“
  if(PICK.admin)ORG_LIST.forEach(o=>{const acc=((_readJSON(`${o.id}_local_db_v1`,{}).fib_users)||{})[PICK.me];
    if(acc&&(acc.roles||[]).includes('admin')&&!acc.disabled){PICK.sessions[o.id]=PICK.me;PICK.mine.add(o.id);PICK.roles[o.id]=['admin'];}});
  const me=PICK.me||localStorage.getItem('portal_me')||'';
  if(me)ORG_LIST.forEach(o=>{const acc=((_readJSON(`${o.id}_local_db_v1`,{}).fib_users)||{})[me];if(acc&&!acc.disabled)PICK.mine.add(o.id);});
  ORG_LIST.forEach(o=>{
    if(!PICK.admin&&!PICK.sessions[o.id])return;
    PICK.readable.add(o.id);
    const st=_readJSON(`${o.id}_stats_v1`,{}),data=(_readJSON(`${o.id}_local_data_v1`,{}).data)||{};
    const audit=_readJSON(`${o.id}_audit_v1`,[]);
    const pin=(data.news||[]).filter(n=>n.pin).sort((a,b)=>b.at-a.at)[0];
    PICK.stats[o.id]={members:st.members,sheet:st.sheet,duty:data.duty?Object.keys(data.duty.open||{}).length:undefined,
      news:pin?{t:pin.title,at:pin.at}:null,act:Math.max(st.act||0,audit.length?audit[audit.length-1].at:0)};
  });
}
function _authOnce(){
  return new Promise(res=>{let done=false,un=null;
    un=LOCAL.authApi.onAuthStateChanged(LOCAL.auth,u=>{if(done)return;done=true;res(u);setTimeout(()=>{if(un)un();},0);});});
}
async function _pickOnline(){
  await initFirebaseMode();
  const user=await _authOnce();if(!user)return;
  const {username:u,key}=await authIdentity(user);if(!u)return;
  const login=await _fbGet(fbp.login(u));
  if(!login||login.key!==key)return;   // veraltete Anmeldung (Passwort neu vergeben)
  PICK.me=u;
  PICK.admin=!!(await _fbTry(_fbGet(fbp.admin(u))));
  await Promise.all(ORG_LIST.map(async o=>{
    let roles=['admin'];
    if(!PICK.admin){const m=await _fbTry(_fbGet(fbp.user(u,o.id)));if(!m||m.disabled)return;roles=m.roles||[];}
    PICK.mine.add(o.id);PICK.sessions[o.id]=u;PICK.roles[o.id]=roles;
  }));
  await Promise.all([...PICK.mine].map(async id=>{
    const st=await _fbTry(_fbGet(fbp.stats(id)));
    PICK.readable.add(id);PICK.stats[id]=st||null;
  }));
}
async function pickRefresh(){
  Object.assign(PICK,{me:null,admin:false,adminEmail:'',sessions:{},roles:{},mine:new Set(),readable:new Set(),stats:{}});
  if(FBMODE){try{await _pickOnline();}catch(e){console.warn('Startseite: Anmeldestatus',e.code||e);}}
  else _pickLocal();
  if(!PICK.admin)_readJSON('portal_my_orgs',[]).forEach(id=>{if(ORG_BY_ID[id])PICK.mine.add(id);});
  if(!PICK.admin)PICK.edit=false;
  renderOrgPicker();
  renderPickAdmin();
  if(typeof tkPickerStart==='function')tkPickerStart();
  if(typeof hubRefresh==='function')hubRefresh();
}
async function pickSignOut(){
  if(FBMODE){try{await initFirebaseMode();await LOCAL.authApi.signOut(LOCAL.auth);}catch(e){}}
  else ORG_LIST.forEach(o=>{try{localStorage.removeItem(`${o.id}_local_session_v1`);}catch(e){}});
  try{localStorage.removeItem('portal_me');localStorage.removeItem('portal_my_orgs');}catch(e){}
  await pickRefresh();
  showToast('Abgemeldet');
}

// ===================== DARSTELLUNG =====================
function _pickOrdered(){
  const h=hubRead(),order=Array.isArray(h.order)?h.order:[],hidden=new Set(Array.isArray(h.hidden)?h.hidden:[]);
  const pos=o=>{const i=order.indexOf(o.id);return i<0?1000+ORG_LIST.indexOf(o):i;};
  const fav=new Set(typeof hubFavs==='function'?hubFavs():[]);
  return ORG_LIST.slice().sort((a,b)=>(fav.has(b.id)?1:0)-(fav.has(a.id)?1:0)||pos(a)-pos(b)).map(o=>({o,hidden:hidden.has(o.id)}));
}
function _pickStatus(o){
  if(!FBMODE){
    const n=orgHasLocalData(o.id);
    if(!n)return{dot:'off',txt:'Noch nicht eingerichtet'};
    if(_readJSON(`${o.id}_stats_v1`,{}).sheet==='err')return{dot:'warn',txt:'Sheet nicht erreichbar'};
    return{dot:'ok',txt:`${n} Konto${n===1?'':'en'} eingerichtet`};
  }
  if(!PICK.readable.has(o.id))return{dot:'',txt:'Online'};
  const st=PICK.stats[o.id];
  if(!st)return{dot:'off',txt:'Noch nicht eingerichtet'};
  if(st.sheet==='err')return{dot:'warn',txt:'Sheet nicht erreichbar'};
  return{dot:'ok',txt:'Bereit'};
}
function _pickMeta(o){
  const st=PICK.readable.has(o.id)&&PICK.stats[o.id];
  const parts=[];
  if(st){
    if(st.members!=null&&st.sheet&&st.sheet!=='none')parts.push(`${st.members} ${esc(o.memberWord||'Mitglieder')}`);
    if(st.duty!=null)parts.push(`${st.duty} im Dienst`);
    if(st.act)parts.push(`aktiv ${esc(timeAgo(st.act))}`);
  }
  if(!parts.length)parts.push(`${o.ranks.length} Ränge`,`${(o.dashDepts||[]).length} Abteilungen`);
  return parts.map(p=>`<span>${p}</span>`).join('');
}
function _pickRow(o,hidden,last,idx){
  const st=_pickStatus(o),sess=PICK.sessions[o.id],stats=PICK.readable.has(o.id)&&PICK.stats[o.id];
  const news=stats&&stats.news&&stats.news.t?stats.news:null;
  const q=[o.name,o.short,o.id].join(' ').toLowerCase();
  const edit=PICK.edit?`<button type="button" class="btn sm icon ghost" data-action="pick-up" data-arg="${o.id}" title="Nach oben" aria-label="${esc(o.short)} nach oben"><i class="ti ti-chevron-up"></i></button>
      <button type="button" class="btn sm icon ghost" data-action="pick-down" data-arg="${o.id}" title="Nach unten" aria-label="${esc(o.short)} nach unten"><i class="ti ti-chevron-down"></i></button>
      <button type="button" class="btn sm icon ghost" data-action="pick-hide" data-arg="${o.id}" title="${hidden?'Einblenden':'Ausblenden'}" aria-label="${esc(o.short)} ${hidden?'einblenden':'ausblenden'}"><i class="ti ti-eye${hidden?'-off':''}"></i></button>
      <button type="button" class="btn sm icon ghost${typeof maintOf==='function'&&maintOf(o.id)?' warn-text':''}" data-action="pick-maint" data-arg="${o.id}" title="Wartungsmodus" aria-label="Wartungsmodus für ${esc(o.short)}"><i class="ti ti-tool"></i></button>
      ${o.custom?`<button type="button" class="btn sm icon ghost danger" data-action="pick-del" data-arg="${o.id}" title="Organisation löschen" aria-label="${esc(o.short)} löschen"><i class="ti ti-trash"></i></button>`:''}`
    :`${typeof hubRowActs==='function'?hubRowActs(o):''}<button type="button" class="btn sm icon ghost org-link" data-action="pick-link" data-arg="${o.id}" title="Link kopieren" aria-label="Link zu ${esc(o.short)} kopieren"><i class="ti ti-link"></i></button>`;
  return`<div class="org-row${hidden?' is-hidden':''}${PICK.edit?' editing':''}" data-org-row="${o.id}" data-q="${esc(q)}" style="--c:${o.color}">
    <button type="button" class="org-card" data-action="pick-org" data-arg="${o.id}" aria-keyshortcuts="${idx<9?idx+1:''}">
      <span class="org-mark${o.logo?' has-logo':''}" data-short="${esc(o.short)}">${o.logo?`<img class="org-logo" src="${esc(o.logo)}" alt="${esc(o.short)}">`:`<i class="ti ${o.icon}"></i>`}</span>
      <span class="org-name"><span class="org-n">${esc(o.name)}</span>${o.id===last?'<span class="org-last">zuletzt geöffnet</span>':''}${hidden?'<span class="org-hid">ausgeblendet</span>':''}${typeof hubRowChips==='function'?hubRowChips(o):''}</span>
      <span class="org-meta">${_pickMeta(o)}</span>
      ${news?`<span class="org-news"><i class="ti ti-pin"></i> ${esc(news.t)}</span>`:''}
      <span class="org-state${sess?' cont':''}"><i class="org-dot ${st.dot}" title="${esc(st.txt)}"></i>${sess?`Weiter als <b>${esc(sess)}</b>`:esc(st.txt)}</span>
      <span class="org-go" aria-hidden="true"><i class="ti ti-chevron-right"></i></span>
    </button>
    <div class="org-acts">${edit}</div>
  </div>`;
}
function renderOrgPicker(){
  const grid=$('org-grid');if(!grid)return;
  if(!PICK.booted){PICK.booted=true;setTimeout(pickBoot,0);}
  const last=localStorage.getItem('portal_last_org')||'';
  const rows=_pickOrdered().filter(r=>PICK.admin||!r.hidden);
  const mine=rows.filter(r=>PICK.mine.has(r.o.id)),other=rows.filter(r=>!PICK.mine.has(r.o.id));
  let idx=0;const list=rs=>`<div class="org-list">${rs.map(r=>_pickRow(r.o,r.hidden,last,idx++)).join('')}</div>`;
  if(PICK.edit||PICK.admin||!mine.length||!other.length)grid.innerHTML=`<div class="org-sec">${list(rows)}</div>`;
  else grid.innerHTML=`<div class="org-sec"><h3 class="org-sec-t">Meine Organisationen</h3>${list(mine)}</div><div class="org-sec"><h3 class="org-sec-t">Weitere Organisationen</h3>${list(other)}</div>`;
  // Kopfzeile: angemeldet als …
  const me=$('org-me');
  if(me){me.hidden=!PICK.me;me.innerHTML=PICK.me?`<i class="ti ti-user-circle"></i> <span>Angemeldet als <b>${esc(PICK.me)}</b></span> <button type="button" class="btn sm ghost" data-action="pick-signout">Abmelden</button>`:'';}
  show('org-dc-btn',typeof discordEnabled==='function'&&discordEnabled()&&!PICK.me);
  show('org-admin-bar',PICK.admin);
  const eb=$('org-edit-btn');if(eb){eb.classList.toggle('on',PICK.edit);eb.innerHTML=PICK.edit?'<i class="ti ti-check"></i> Fertig':'<i class="ti ti-arrows-sort"></i> Orgas sortieren / ausblenden';}
  pickFilter();
  if(typeof hubAfterRender==='function')hubAfterRender();
}
function pickFilter(){
  const q=(gv('org-q')||'').trim().toLowerCase();
  let n=0;
  document.querySelectorAll('#org-grid .org-row').forEach(r=>{const ok=!q||r.dataset.q.includes(q);r.hidden=!ok;if(ok)n++;});
  document.querySelectorAll('#org-grid .org-sec').forEach(s=>{s.hidden=!s.querySelector('.org-row:not([hidden])');});
  show('org-empty',!n);
}

// ===================== ORGA ÖFFNEN =====================
function pickGo(id){
  const o=ORG_BY_ID[id];if(!o)return;
  const mt=typeof maintOf==='function'&&maintOf(id);
  if(mt&&!PICK.admin){uiAlert(`${mt.text||'Die Organisation wird gerade gewartet.'}${mt.until?`\n\nVoraussichtlich bis ${fmtDateTime(mt.until)}.`:''}`,{title:`${o.short} · Wartung`});return;}
  // Lokal: angemeldeter Admin bleibt auch in der neuen Orga angemeldet
  if(!FBMODE&&PICK.admin&&PICK.sessions[id]&&!localStorage.getItem(`${id}_local_session_v1`)){
    const acc=((_readJSON(`${id}_local_db_v1`,{}).fib_users)||{})[PICK.me];
    if(acc&&acc.authKey){try{localStorage.setItem(`${id}_local_session_v1`,`${PICK.me}+${acc.authKey}@fib.local`);}catch(e){}}
  }
  const scr=$('org-screen');
  if(!scr||(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)){switchOrg(id);return;}
  scr.style.setProperty('--tint',o.color);
  scr.classList.add('leaving');
  setTimeout(()=>switchOrg(id),280);
}
function pickLink(id){copyText(location.origin+location.pathname+'?org='+encodeURIComponent(id),'Link kopiert');}

// ===================== DISCORD AUF DER STARTSEITE =====================
async function pickDiscord(token){
  const dc=await discordFetchUser(token);
  try{localStorage.setItem('portal_login_via','discord');}catch(_){}
  if(FBMODE){
    let r,j={};
    try{
      r=await fetch(DISCORD_CONFIG.loginUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({accessToken:token})});
      j=await r.json().catch(()=>({}));
    }catch(e){throw new Error('Der Discord-Login-Dienst ist nicht erreichbar.');}
    if(!r.ok||!j.token)throw new Error(j.error==='no-access'?`„${dc.name}“ hat in keiner Organisation Zugang.`:_dcErrorText(j.error,dc));
    await initFirebaseMode();
    await LOCAL.authApi.signInWithCustomToken(LOCAL.auth,j.token);
  }else{
    let n=0;
    ORG_LIST.forEach(o=>{
      const l=_readJSON(`${o.id}_discord`,{})[dc.id];if(!l)return;
      const acc=((_readJSON(`${o.id}_local_db_v1`,{}).fib_users)||{})[l.u];
      if(!acc||acc.disabled||!acc.authKey||acc.mustChange)return;
      try{localStorage.setItem(`${o.id}_local_session_v1`,`${l.u}+${acc.authKey}@fib.local`);localStorage.setItem('portal_me',l.u);}catch(e){}
      n++;
    });
    if(!n)throw new Error(_dcErrorText('not-linked',dc));
  }
  try{sessionStorage.setItem('portal_login_audit','Angemeldet (Discord, Startseite)');}catch(e){}
  await pickRefresh();
  const orgs=Object.keys(PICK.sessions);
  if(!orgs.length){uiAlert(`„${dc.name}“ ist verknüpft, hat aber in keiner Organisation Zugang. Bitte bei einem Admin melden.`,{title:'Kein Zugang'});return;}
  if(orgs.length===1){pickGo(orgs[0]);return;}
  showToast(`Angemeldet als ${PICK.me} – wähle eine Organisation`);
}

// ===================== ADMIN: ÜBERSICHT =====================
async function renderPickAdmin(){
  const sec=$('org-adminov'),body=$('org-adminov-body');if(!sec||!body)return;
  if(!PICK.admin){sec.hidden=true;return;}
  sec.hidden=false;
  body.innerHTML='<tr><td colspan="5" class="empty">Lade …</td></tr>';
  const day=Date.now()-864e5;
  let rows=[],fails=[],failsBy={};
  try{
    if(FBMODE){
      rows=await Promise.all(ORG_LIST.map(o=>_fbOrgSummary(o,0)));
      try{fails=(await _fails()).filter(f=>f.at>day);}catch(e){}
      await Promise.all(ORG_LIST.map(async o=>{
        let names=new Set();try{(await FBX.fs.getDocs(fbCol(fbp.users(o.id)))).forEach(d=>names.add(d.id));}catch(e){}
        failsBy[o.id]=fails.filter(f=>names.has(f.u)).length;
      }));
    }else{
      rows=ORG_LIST.map(_orgSummary);
      rows.forEach(r=>{const l=(r.audit||[]).filter(e=>e.type==='login'&&e.at>day&&/^Fehlgeschlagener Login/.test(e.text||''));failsBy[r.o.id]=l.length;fails.push(...l);});
    }
  }catch(e){console.warn('Admin-Übersicht',e);body.innerHTML='<tr><td colspan="5" class="empty">Nicht lesbar.</td></tr>';return;}
  const sum=k=>rows.reduce((s,r)=>s+(r[k]||0),0);
  setOb('org-adminov-sum',`${sum('members')} Mitarbeiter · ${sum('accounts')} Konten · ${fails.length} Fehlversuch${fails.length===1?'':'e'} in 24 h`);
  body.innerHTML=rows.map(r=>`<tr>
    <td><button type="button" class="ov-org linkish" data-action="pick-org" data-arg="${r.o.id}">${r.o.logo?`<img class="ov-logo org-logo" src="${esc(r.o.logo)}" alt="">`:''}<span class="strong">${esc(r.o.short)}</span></button></td>
    <td class="right mono">${r.members==null?'<span class="muted">–</span>':r.members}</td>
    <td class="right mono">${r.accounts}</td>
    <td class="right mono${failsBy[r.o.id]?' warn-text':''}">${failsBy[r.o.id]||0}</td>
    <td class="small">${r.lastAudit?`${esc(timeAgo(r.lastAudit.at))} <span class="muted">· ${esc(r.lastAudit.by||'')}: ${esc(r.lastAudit.text)}</span>`:'<span class="muted">noch nichts</span>'}</td>
  </tr>`).join('');
}

// ===================== ADMIN: SORTIEREN / AUSBLENDEN / LÖSCHEN =====================
async function pickMove(id,dir){
  const ids=_pickOrdered().map(r=>r.o.id),i=ids.indexOf(id),j=i+dir;
  if(i<0||j<0||j>=ids.length)return;
  [ids[i],ids[j]]=[ids[j],ids[i]];
  try{await hubSave({order:ids});}catch(e){showToast('Speichern fehlgeschlagen: '+(e.code||e.message),{type:'err'});return;}
  renderOrgPicker();
  const b=document.querySelector(`.org-row[data-org-row="${id}"] [data-action="pick-${dir<0?'up':'down'}"]`);if(b)b.focus();
}
async function pickHide(id){
  const h=new Set(hubRead().hidden||[]);
  if(h.has(id))h.delete(id);else h.add(id);
  try{await hubSave({hidden:[...h]});}catch(e){showToast('Speichern fehlgeschlagen: '+(e.code||e.message),{type:'err'});return;}
  renderOrgPicker();
  showToast(h.has(id)?`${ORG_BY_ID[id].short} ist für Nicht-Admins ausgeblendet`:`${ORG_BY_ID[id].short} wird wieder angezeigt`);
}
async function pickDelete(id){
  const o=ORG_BY_ID[id];if(!o||!o.custom)return;
  if(!await uiConfirm(`„${o.name}“ von der Startseite löschen? Konten und Daten der Orga werden nicht gelöscht, sind aber ohne den Eintrag nicht mehr erreichbar.`,{title:'Organisation löschen',okText:'Löschen',danger:true}))return;
  try{
    if(FBMODE){await initFirebaseMode();await FBX.fs.deleteDoc(fbDoc('portalorgs/'+id));}
    const list=_customRaw().filter(x=>x.id!==id);
    localStorage.setItem(CUSTOM_ORG_KEY,JSON.stringify(list));_applyCustomOrgs(list);
    showToast('Organisation gelöscht');renderOrgPicker();renderPickAdmin();
  }catch(e){console.error(e);showToast('Löschen fehlgeschlagen: '+(e.code||e.message),{type:'err'});}
}

// ===================== ADMIN: NEUE ORGANISATION =====================
function pickNewOpen(){
  if($('neworg-modal').classList.contains('show'))return;   // schon offen: Eingaben nicht löschen
  ['no-name','no-short','no-id','no-word','no-ranks','no-depts'].forEach(k=>sv2(k,''));
  sv2('no-color','#ff9500');$('no-id').dataset.manual='';
  const f=$('no-logo');if(f)f.value='';
  PICK.newLogo='';$('no-preview').innerHTML='';
  setOb('no-mode-note',FBMODE?'Wird online gespeichert und erscheint für alle auf der Startseite. Admins haben automatisch Zugang.':'Lokaler Modus: Die Orga wird nur in diesem Browser angelegt.');
  openModal('neworg-modal');setTimeout(()=>$('no-name').focus(),50);
}
function pickNewShort(){
  const id=$('no-id');if(!id||id.dataset.manual)return;
  id.value=gv('no-short').toLowerCase().replace(/[^a-z0-9]/g,'').replace(/^[0-9]+/,'').slice(0,12);
}
function pickNewLogo(_a,el){
  const file=el&&el.files&&el.files[0];if(!file)return;
  if(!/^image\/(png|jpeg|webp)$/.test(file.type)){showToast('Bitte ein PNG-, JPG- oder WebP-Bild wählen',{type:'err'});el.value='';return;}
  const url=URL.createObjectURL(file),img=new Image();
  img.onload=()=>{
    const S=256,c=document.createElement('canvas');c.width=c.height=S;
    const g=c.getContext('2d'),k=Math.min(S/img.width,S/img.height),w=img.width*k,h=img.height*k;
    g.drawImage(img,(S-w)/2,(S-h)/2,w,h);URL.revokeObjectURL(url);
    let d=c.toDataURL('image/png');if(d.length>300000)d=c.toDataURL('image/webp',.85);
    if(d.length>300000){showToast('Logo ist zu groß',{type:'err'});return;}
    PICK.newLogo=d;$('no-preview').innerHTML=`<img src="${d}" alt="Logo-Vorschau">`;
  };
  img.onerror=()=>{URL.revokeObjectURL(url);showToast('Bild konnte nicht gelesen werden',{type:'err'});};
  img.src=url;
}
async function pickNewSave(){
  if(!gv('no-id').trim())pickNewShort();   // Kennung aus dem Kürzel, falls noch leer
  const name=gv('no-name').trim(),short=gv('no-short').trim(),id=gv('no-id').trim().toLowerCase();
  if(!requireFields([['no-name','Name eingeben'],['no-short','Kürzel eingeben'],['no-id','Kennung eingeben']]))return;
  if(!/^[A-Za-z0-9ÄÖÜäöü&.\- ]{1,8}$/.test(short)){fieldError('no-short','Bis 8 Zeichen: Buchstaben, Ziffern, & . -');return;}
  if(!ORG_ID_RE.test(id)){fieldError('no-id','2–12 Zeichen: a–z und 0–9, beginnt mit einem Buchstaben');return;}
  if(ORG_BY_ID[id]||id==='portal'){fieldError('no-id','Diese Kennung ist schon vergeben');return;}
  const ranks=gv('no-ranks').split('\n').map(x=>x.replace(/^\s*\d+\.\s*/,'').trim()).filter(Boolean);
  if(ranks.length>60){fieldError('no-ranks','Höchstens 60 Ränge');return;}
  const depts=gv('no-depts').split('\n').map(x=>x.trim()).filter(Boolean).map(x=>{const [k,n]=x.split('|').map(s=>s.trim());return[k,n||k];});
  const raw={id,name,short,color:gv('no-color'),logo:PICK.newLogo,memberWord:gv('no-word').trim()||'Mitglieder',ranks,depts};
  const o=normalizeCustomOrg(raw);if(!o){uiAlert('Die Angaben sind ungültig.');return;}
  const clean={id,...o.src};
  try{
    if(FBMODE){await initFirebaseMode();const v={...clean};delete v.id;await FBX.fs.setDoc(fbDoc('portalorgs/'+id),{v:JSON.stringify(v),at:Date.now(),by:PICK.me||''});}
    const list=_customRaw().filter(x=>x.id!==id);list.push(clean);
    localStorage.setItem(CUSTOM_ORG_KEY,JSON.stringify(list));_applyCustomOrgs(list);
    closeModalById('neworg-modal');renderOrgPicker();renderPickAdmin();
    showToast(`${short} angelegt`);
  }catch(e){console.error(e);uiAlert('Anlegen fehlgeschlagen: '+(e.code||e.message));}
}

// ===================== ALS APP INSTALLIEREN =====================
let _installEvt=null;
function _isStandalone(){return (window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true;}
function _isIos(){return /iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);}
function updInstall(){const b=$('org-install');if(b)b.hidden=_isStandalone()||!(_installEvt||_isIos());}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();_installEvt=e;updInstall();});
window.addEventListener('appinstalled',()=>{_installEvt=null;updInstall();showToast('App installiert');});
async function pickInstall(){
  if(_installEvt){const ev=_installEvt;_installEvt=null;ev.prompt();try{await ev.userChoice;}catch(e){}updInstall();return;}
  uiAlert('Tippe in Safari unten auf „Teilen“ und wähle „Zum Home-Bildschirm“. Die App öffnet danach direkt die zuletzt genutzte Organisation.',{title:'Als App installieren'});
}

// ===================== START =====================
async function pickBoot(){
  renderBanner($('org-banner'));updInstall();
  const ret=typeof discordTakeRedirect==='function'?discordTakeRedirect():null;
  if(FBMODE){
    const wanted=(new URLSearchParams(location.search).get('org')||'').toLowerCase();
    try{await hubFetch();renderBanner($('org-banner'));}catch(e){console.warn('Startseite: Hinweis/Orgas',e.code||e);}
    if(wanted&&ORG_BY_ID[wanted]&&!ret){location.reload();return;}   // Link auf eine neue Orga
  }
  await pickRefresh();
  if(ret){
    if(ret.error)uiAlert(ret.error,{title:'Discord-Anmeldung'});
    else try{await pickDiscord(ret.token);}catch(e){console.warn('Discord (Startseite)',e);uiAlert(e.message||String(e),{title:'Discord-Anmeldung'});}
  }
}
// In einer Orga nach dem Login: merken, wer man ist, Hinweis zeigen
function portalAfterLogin(){
  if(typeof orgPulse==='function')orgPulse({act:Date.now()});
  try{
    localStorage.setItem('portal_me',currentUser);
    const l=new Set(_readJSON('portal_my_orgs',[]));l.add(ORG.id);localStorage.setItem('portal_my_orgs',JSON.stringify([...l]));
    const a=sessionStorage.getItem('portal_login_audit');if(a){sessionStorage.removeItem('portal_login_audit');auditLog('login',a);}
  }catch(e){}
  renderBanner($('dash-banner'));
  if(FBMODE)hubFetch().then(()=>renderBanner($('dash-banner'))).catch(()=>{});
}

// Tastatur: Ziffern öffnen, Pfeile wählen, / sucht
document.addEventListener('keydown',e=>{
  const scr=$('org-screen');if(!scr||scr.hidden||document.querySelector('.modal-bg.show'))return;
  const t=e.target,cards=[...document.querySelectorAll('#org-grid .org-row:not([hidden]) .org-card')];
  if(t&&t.id==='org-q'){
    if(e.key==='Enter'){e.preventDefault();if(cards[0])cards[0].click();}
    else if(e.key==='ArrowDown'){e.preventDefault();if(cards[0])cards[0].focus();}
    else if(e.key==='Escape'&&t.value){e.preventDefault();t.value='';pickFilter();}
    return;
  }
  if(t&&/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))return;
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='/'){e.preventDefault();$('org-q').focus();return;}
  if(/^[1-9]$/.test(e.key)){const c=cards[+e.key-1];if(c){e.preventDefault();c.click();}return;}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();
    const i=cards.indexOf(document.activeElement);
    let n=i<0?(e.key==='ArrowDown'?0:cards.length-1):i+(e.key==='ArrowDown'?1:-1);
    if(n<0){$('org-q').focus();return;}
    if(cards[Math.min(n,cards.length-1)])cards[Math.min(n,cards.length-1)].focus();
  }
});
// Hintergrund nimmt die Farbe der Orga unter dem Mauszeiger an
['mouseover','focusin'].forEach(ev=>document.addEventListener(ev,e=>{
  const scr=$('org-screen');if(!scr||scr.hidden||scr.classList.contains('leaving'))return;
  const row=e.target&&e.target.closest&&e.target.closest('#org-grid .org-row');
  const c=row?(ORG_BY_ID[row.dataset.orgRow]||{}).color:'';
  if(c)scr.style.setProperty('--tint',c);else if(ev==='mouseover'&&!(e.target.closest&&e.target.closest('#org-grid')))scr.style.removeProperty('--tint');
}));

Object.assign(ACTIONS,{
  'pick-org':id=>pickGo(id),'pick-link':id=>pickLink(id),'pick-signout':pickSignOut,
  'pick-discord':()=>discordStart('pick'),'pick-install':pickInstall,
  'pick-banner':pickBannerEdit,'pick-banner-save':pickBannerSave,
  'pick-edit':()=>{PICK.edit=!PICK.edit;renderOrgPicker();},
  'pick-up':id=>pickMove(id,-1),'pick-down':id=>pickMove(id,1),'pick-hide':id=>pickHide(id),'pick-del':id=>pickDelete(id),
  'pick-new':pickNewOpen,'pick-new-save':pickNewSave,'pick-adminov':renderPickAdmin,
  'banner-dismiss':()=>{const b=hubRead().banner;if(b)localStorage.setItem('portal_banner_dismiss',String(b.at));renderBanner($('dash-banner'));}
});
Object.assign(INPUTS,{'pick-filter':pickFilter,'pick-new-short':pickNewShort,'pick-new-id':()=>{$('no-id').dataset.manual='1';}});
Object.assign(CHANGES,{'pick-new-logo':pickNewLogo});
