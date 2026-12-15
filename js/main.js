// Orga-Portal · Start der Anwendung

// Texte, Farben und Abteilungen der aktiven Orga setzen – vor allem anderen,
// damit nicht vorhandene Abteilungsmodule gar nicht erst aufgebaut werden.
applyOrgBranding();
buildReports();
buildTemplates();
renderColorPresets();
restoreNavGroups();
renderThemeButtons();
renderTplVars();
try{ setCol(localStorage.getItem(`${ORG_PREFIX}_accent`)||ORG.color); }catch(e){ setCol(ORG.color); }
tick(); setInterval(tick,1000);
loadAbsIntoFields();
updateAllPreviews();
if(DEPTS.fibco)fcPreview();
refreshDirectory();
renderOrgSettings();
// Lädt die Icon-Schrift nicht (CDN blockiert/offline), zeigen Knöpfe Text statt leerer Kästchen
window.addEventListener('load',()=>{
  if(!document.fonts||!document.fonts.load)return;
  document.fonts.load('16px "tabler-icons"').then(f=>{if(!f.length)document.documentElement.classList.add('no-icons');}).catch(()=>document.documentElement.classList.add('no-icons'));
});

// Als App installierbar (PWA) – nur über HTTPS bzw. localhost
if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1')){
  window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(e=>console.warn('Service Worker',e)));
}

let _dataStarted=false;
function startAppData(){
  if(_dataStarted)return;
  _dataStarted=true;
  startStore();      // lokale Daten im Browser
  startSheetSync();  // Mitarbeiterverzeichnis aus dem Google Sheet (alle 30 Sek.)
  renderReminders();
  auditStartLive();
  if(typeof tkStart==='function')tkStart();
  if(!SHEET_ID){saveOrgStats();notifyDueReminders();}
}
function stopAppData(){
  _dataStarted=false;
  auditStopLive();
  if(typeof tkStop==='function')tkStop();
  stopStore();
  stopSheetSync();
}

// ===================== ORGA-AUSWAHL / -WECHSEL =====================
function showOrgPicker(){
  $('boot-screen').hidden=true;
  $('login-screen').hidden=true;
  $('app-root').hidden=true;
  renderOrgPicker();
  $('org-screen').hidden=false;
  document.title='Orga-Portal · '+SERVER_NAME;
}
Object.assign(ACTIONS,{
  'org-pick':(id)=>switchOrg(id),
  'org-switch':()=>switchOrg('')
});

// ===================== ORGANISATION (Admin-Einstellungen) =====================
// Ränge, Abteilungen, Sheet-Link und Spaltenaufbau lassen sich pro Orga einstellen.
function renderOrgSettings(){
  if(!$('org-cfg-ranks'))return;
  const o=loadOrgOverrides();
  sv2('org-cfg-ranks',ORG.ranks.map(r=>r.replace(/^\d+\.\s*/,'')).join('\n'));
  sv2('org-cfg-depts',(ORG.dashDepts||[]).map(([k,n])=>k===n?k:`${k} | ${n}`).join('\n'));
  sv2('org-cfg-sheet',ORG.sheet?`https://docs.google.com/spreadsheets/d/${ORG.sheet.id}/edit#gid=${ORG.sheet.gid}`:'');
  const box=$('org-cfg-cols');
  if(box)box.innerHTML=SHEET_COL_FIELDS.map(([k,l])=>`<div class="f"><label class="fl" for="org-col-${k}">${esc(l)}</label><input class="fi mono" id="org-col-${k}" value="${esc(ORG.sheetCols[k]||'')}" placeholder="–" spellcheck="false" autocapitalize="characters"></div>`).join('');
  sv2('org-cfg-trains',ORG.sheetCols.trainings||'');
  sv2('org-cfg-webhook',ORG.webhook||'');sv2('org-cfg-webhook-rep',ORG.webhookRep||'');sv2('org-cfg-webhook-news',ORG.webhookNews||'');sv2('org-cfg-webhook-tk',ORG.webhookTickets||'');sv2('org-cfg-tk-ping',ORG.ticketPing||'');
  sv2('org-cfg-promo',ORG.promoDays);sv2('org-cfg-inactive',ORG.inactiveDays);sv2('org-cfg-idle',ORG.idleMin);
  sv2('org-cfg-probation',ORG.probation);sv2('org-cfg-strike',ORG.strikeDays);
  setOb('rem-probation',ORG.probation);sv2('sa-remind-days',ORG.strikeDays);
  setOb('org-cfg-state',(o.ranks||o.sheet||o.cols||o.departments)?'Angepasst in diesem Browser':'Standard aus der Orga-Konfiguration');
  setOb('cfg-rank-count',ORG.ranks.length);
}
function _parseSheetLink(v){
  v=String(v||'').trim();if(!v)return null;
  const id=(v.match(/\/d\/([a-zA-Z0-9_-]{20,})/)||[])[1]||(/^[a-zA-Z0-9_-]{20,}$/.test(v)?v:'');
  if(!id)return undefined;
  const gid=(v.match(/[#&?]gid=(\d+)/)||[])[1]||'0';
  return{id,gid};
}
function _readColsForm(){
  const cols={};
  SHEET_COL_FIELDS.forEach(([k])=>{cols[k]=gv('org-col-'+k).trim().toUpperCase();});
  cols.trainings=gv('org-cfg-trains').trim();
  return cols;
}
function _readDeptsForm(){
  return gv('org-cfg-depts').split('\n').map(l=>l.split('|').map(x=>x.trim())).filter(x=>x[0])
    .map(([k,n])=>[k,n||k]);
}
function _validateCols(cols){
  if(colIndex(cols.name)<0){fieldError('org-col-name','Spalte für Name angeben, z. B. C');return false;}
  for(const [k] of SHEET_COL_FIELDS){
    if(cols[k]&&!colList(cols[k]).length){fieldError('org-col-'+k,'Buchstaben wie A, B, AA');return false;}
  }
  return true;
}
async function testOrgSheet(){
  const sheet=_parseSheetLink(gv('org-cfg-sheet'));
  const out=$('org-cfg-test');
  if(!sheet){fieldError('org-cfg-sheet',sheet===null?'Erst einen Sheet-Link eintragen':'Kein gültiger Google-Sheet-Link');return;}
  const cols=_readColsForm();if(!_validateCols(cols))return;
  out.innerHTML='<span class="spinner"></span> Lade Sheet …';
  try{
    const rows=await fetchSheet(sheet.id,sheet.gid);
    const list=parseSheetRows(rows,cols);
    if(!list.length){out.innerHTML=`<span class="err-text">Sheet geladen (${rows.length} Zeilen), aber keine Mitarbeiter erkannt. Stimmen die Spalten für Name und Pass-ID?</span>`;return;}
    const unknown=list.filter(m=>m.rank&&!/^\d+\./.test(m.rank)).length;
    out.innerHTML=`<div class="ok-text strong">✓ ${list.length} Mitarbeiter erkannt</div>
      ${unknown?`<div class="warn-text small">${unknown} Ränge stehen nicht in der Rangliste – bitte Ränge oben ergänzen oder Schreibweise prüfen.</div>`:''}
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Pass-ID</th><th>Name</th><th>Rang</th><th>DN</th><th>Abteilungen</th></tr></thead><tbody>
      ${list.slice(0,5).map(m=>`<tr><td class="mono">${esc(m.id)}</td><td>${esc(m.name)}</td><td>${esc(m.rank||'–')}</td><td>${esc(m.dn||'–')}</td><td class="muted small">${esc(m.abt||'–')}</td></tr>`).join('')}
      </tbody></table></div>`;
  }catch(e){
    out.innerHTML=`<span class="err-text">✗ ${esc(e.message||'Sheet nicht erreichbar')}. Das Sheet muss über „Teilen → Jeder mit dem Link“ lesbar sein.</span>`;
  }
}
async function saveOrgSettings(){
  if(!hasRole('admin')){showToast('Nur für Admins',{type:'err'});return;}
  const names=gv('org-cfg-ranks').split('\n').map(s=>s.replace(/^\d+\.\s*/,'').trim()).filter(Boolean);
  if(names.length<2){fieldError('org-cfg-ranks','Mindestens zwei Ränge eintragen (höchster oben)');return;}
  const departments=_readDeptsForm();
  if(!departments.length){fieldError('org-cfg-depts','Mindestens eine Abteilung eintragen');return;}
  const sheet=_parseSheetLink(gv('org-cfg-sheet'));
  if(sheet===undefined){fieldError('org-cfg-sheet','Das ist kein gültiger Google-Sheet-Link');return;}
  const cols=_readColsForm();if(!_validateCols(cols))return;
  const webhook=gv('org-cfg-webhook').trim();
  if(webhook&&!WEBHOOK_RE.test(webhook)){fieldError('org-cfg-webhook','Kein gültiger Discord-Webhook (https://discord.com/api/webhooks/…)');return;}
  const webhookRep=gv('org-cfg-webhook-rep').trim(),webhookNews=gv('org-cfg-webhook-news').trim();
  if(webhookRep&&!WEBHOOK_RE.test(webhookRep)){fieldError('org-cfg-webhook-rep','Kein gültiger Discord-Webhook');return;}
  if(webhookNews&&!WEBHOOK_RE.test(webhookNews)){fieldError('org-cfg-webhook-news','Kein gültiger Discord-Webhook');return;}
  const webhookTickets=gv('org-cfg-webhook-tk').trim(),ticketPing=gv('org-cfg-tk-ping').trim().replace(/^<@&|>$/g,'');
  if(webhookTickets&&!WEBHOOK_RE.test(webhookTickets)){fieldError('org-cfg-webhook-tk','Kein gültiger Discord-Webhook');return;}
  if(ticketPing&&!/^\d{17,20}$/.test(ticketPing)){fieldError('org-cfg-tk-ping','Rollen-ID: 17–20 Ziffern');return;}
  const promoDays=Math.max(1,Math.min(365,parseInt(gv('org-cfg-promo'))||14));
  const inactiveDays=Math.max(1,Math.min(365,parseInt(gv('org-cfg-inactive'))||7));
  const idleRaw=parseInt(gv('org-cfg-idle'));const idleMin=Math.max(0,Math.min(1440,isNaN(idleRaw)?60:idleRaw));
  const probation=Math.max(1,Math.min(365,parseInt(gv('org-cfg-probation'))||14));
  const strikeDays=Math.max(1,Math.min(365,parseInt(gv('org-cfg-strike'))||14));
  const ok=await uiConfirm('Einstellungen für '+ORG.short+' speichern? Die Seite lädt danach neu.',{title:'Organisation speichern',okText:'Speichern'});
  if(!ok)return;
  const cfgObj={ranks:_numberedRanks(names),departments,sheet:sheet||{id:''},cols,webhook,webhookRep,webhookNews,webhookTickets,ticketPing,probation,strikeDays,promoDays,inactiveDays,idleMin};
  try{await orgCfgPersist(cfgObj);localStorage.setItem(ORG_CFG_KEY,JSON.stringify(cfgObj));}
  catch(e){console.error(e);showToast('Speichern fehlgeschlagen'+(e.code?' ('+e.code+')':''),{type:'err'});return;}
  await auditLog('settings',`Organisationseinstellungen gespeichert (${names.length} Ränge, ${departments.length} Abteilungen, Sheet ${sheet?'verbunden':'keins'}, Discord ${webhook?'an':'aus'})`);
  location.reload();
}
async function resetOrgSettings(){
  if(!hasRole('admin'))return;
  const ok=await uiConfirm('Ränge, Abteilungen und Sheet wieder auf den Standard der Orga-Konfiguration setzen?',{title:'Zurücksetzen',okText:'Zurücksetzen',danger:true});
  if(!ok)return;
  try{await orgCfgPersist(null);localStorage.removeItem(ORG_CFG_KEY);}catch(e){showToast('Zurücksetzen fehlgeschlagen',{type:'err'});return;}
  await auditLog('settings','Organisationseinstellungen auf Standard zurückgesetzt');
  location.reload();
}
function resetSheetCols(){
  SHEET_COL_FIELDS.forEach(([k])=>sv2('org-col-'+k,DEFAULT_SHEET_COLS[k]));
  sv2('org-cfg-trains',DEFAULT_SHEET_COLS.trainings);
}
Object.assign(ACTIONS,{'org-cfg-test':testOrgSheet,'org-cfg-cols-fib':resetSheetCols});
Object.assign(ACTIONS,{'org-cfg-save':saveOrgSettings,'org-cfg-reset':resetOrgSettings});

// Anmeldestatus überwachen – Die Anmeldung bleibt lokal im Browser gespeichert (pro Orga).
(async()=>{
  if(!ORG_CHOSEN){showOrgPicker();return;}
  portalSyncAdmins();   // lokal: globale Admins in alle Orgas übernehmen (online: zentral)
  try{
    await initLocalMode();
  }catch(e){
    $('boot-screen').hidden=true;
    $('login-screen').hidden=false;
    loginError(FBMODE?'Keine Verbindung zur Datenbank. Bitte Internet prüfen und die Seite neu laden.':'Lokaler Browser-Speicher ist nicht verfügbar.');
    return;
  }
  await discordHandleReturn();   // Rückkehr von der Discord-Anmeldung
  LOCAL.authApi.onAuthStateChanged(LOCAL.auth,user=>{
    if(_bootstrapping)return;
    if(user){ handleSignedIn(user); }
    else if(currentUser){ doLogout(); }
    else { showLogin(); }
  });
})();
