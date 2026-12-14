// Orga-Portal · Start der Anwendung

// Texte, Farben und Abteilungen der aktiven Orga setzen – vor allem anderen,
// damit nicht vorhandene Abteilungsmodule gar nicht erst aufgebaut werden.
applyOrgBranding();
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

let _dataStarted=false;
function startAppData(){
  if(_dataStarted)return;
  _dataStarted=true;
  startStore();      // lokale Daten im Browser
  startSheetSync();  // Mitarbeiterverzeichnis aus dem Google Sheet (alle 30 Sek.)
}
function stopAppData(){
  _dataStarted=false;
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
// Ränge und Sheet-Link lassen sich pro Orga im Browser überschreiben.
function renderOrgSettings(){
  if(!$('org-cfg-ranks'))return;
  const o=loadOrgOverrides();
  sv2('org-cfg-ranks',ORG.ranks.map(r=>r.replace(/^\d+\.\s*/,'')).join('\n'));
  sv2('org-cfg-sheet',ORG.sheet?`https://docs.google.com/spreadsheets/d/${ORG.sheet.id}/edit#gid=${ORG.sheet.gid}`:'');
  setOb('org-cfg-state',(o.ranks||o.sheet)?'Angepasst in diesem Browser':'Standard aus der Orga-Konfiguration');
  setOb('cfg-rank-count',ORG.ranks.length);
}
function _parseSheetLink(v){
  v=String(v||'').trim();if(!v)return null;
  const id=(v.match(/\/d\/([a-zA-Z0-9_-]{20,})/)||[])[1]||(/^[a-zA-Z0-9_-]{20,}$/.test(v)?v:'');
  if(!id)return undefined;
  const gid=(v.match(/[#&?]gid=(\d+)/)||[])[1]||'0';
  return{id,gid};
}
async function saveOrgSettings(){
  if(!hasRole('admin')){showToast('Nur für Admins',{type:'err'});return;}
  const names=gv('org-cfg-ranks').split('\n').map(s=>s.replace(/^\d+\.\s*/,'').trim()).filter(Boolean);
  if(names.length<2){fieldError('org-cfg-ranks','Mindestens zwei Ränge eintragen (höchster oben)');return;}
  const sheet=_parseSheetLink(gv('org-cfg-sheet'));
  if(sheet===undefined){fieldError('org-cfg-sheet','Das ist kein gültiger Google-Sheet-Link');return;}
  const ok=await uiConfirm('Ränge und Sheet für '+ORG.short+' in diesem Browser speichern? Die Seite lädt danach neu.',{title:'Organisation speichern',okText:'Speichern'});
  if(!ok)return;
  try{localStorage.setItem(ORG_CFG_KEY,JSON.stringify({ranks:_numberedRanks(names),sheet:sheet||{id:''}}));}
  catch(e){showToast('Speichern fehlgeschlagen',{type:'err'});return;}
  location.reload();
}
async function resetOrgSettings(){
  if(!hasRole('admin'))return;
  const ok=await uiConfirm('Ränge und Sheet wieder auf den Standard der Orga-Konfiguration setzen?',{title:'Zurücksetzen',okText:'Zurücksetzen',danger:true});
  if(!ok)return;
  try{localStorage.removeItem(ORG_CFG_KEY);}catch(e){}
  location.reload();
}
Object.assign(ACTIONS,{'org-cfg-save':saveOrgSettings,'org-cfg-reset':resetOrgSettings});

// Anmeldestatus überwachen – Die Anmeldung bleibt lokal im Browser gespeichert (pro Orga).
(async()=>{
  if(!ORG_CHOSEN){showOrgPicker();return;}
  portalSyncAdmins();   // globale Admins in alle Orgas übernehmen
  try{
    await initLocalMode();
  }catch(e){
    $('boot-screen').hidden=true;
    $('login-screen').hidden=false;
    loginError('Lokaler Browser-Speicher ist nicht verfügbar.');
    return;
  }
  LOCAL.authApi.onAuthStateChanged(LOCAL.auth,user=>{
    if(_bootstrapping)return;
    if(user){ handleSignedIn(user); }
    else if(currentUser){ doLogout(); }
    else { showLogin(); }
  });
})();
