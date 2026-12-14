// FIB Personalabteilung · Start der Anwendung

buildTemplates();
renderColorPresets();
restoreNavGroups();
renderThemeButtons();
renderTplVars();
try{ const c=localStorage.getItem('fib_color'); if(c)setCol(c); }catch(e){}
tick(); setInterval(tick,1000);
loadAbsIntoFields();
updateAllPreviews();
fcPreview();
refreshDirectory();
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

// Anmeldestatus überwachen – Die Anmeldung bleibt lokal im Browser gespeichert.
(async()=>{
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








