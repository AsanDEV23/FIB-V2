// Orga-Portal · Konfiguration aller Organisationen + Auswahl der aktiven Orga
//
// Jede Organisation bekommt hier ihr eigenes Branding, eigene Ränge, eigene
// Abteilungen und optional ein eigenes Google Sheet. Konten und Daten werden
// pro Orga getrennt im Browser gespeichert (Präfix = Orga-ID, z. B. "lspd_…").
// Das FIB nutzt weiterhin die bisherigen "fib_…"-Schlüssel – vorhandene Daten
// bleiben dadurch erhalten.
//
// Neue Orga hinzufügen: Eintrag in ORG_LIST ergänzen. Ränge und Sheet-Link
// können Admins zusätzlich unter Einstellungen → Organisation überschreiben.

const SERVER_NAME='GrandRP DE01';

// Abteilungsmodule, die es in der App gibt (Bereiche mit eigener Seite)
const DEPT_MODULES={
  fibco:{code:'FIBCO',label:'FIBCO',role:'FIBCO'},
  cid:{code:'CID',label:'CID',role:'CID'},
  td:{code:'TD',label:'Training Division',role:'TD'},
  cirg:{code:'CIRG',label:'CIRG',role:'CIRG'},
  law:{code:'LAW',label:'LAW Department',role:'LAW'}
};

function _numberedRanks(list){return list.map((r,i)=>`${list.length-i}. ${r}`);}

const ORG_LIST=[
  {
    id:'fib',logo:'assets/logos/fib.png',short:'FIB',name:'Federal Investigation Bureau',icon:'ti-shield-search',
    color:'#007aff',emoji:'🟡',
    welcome:'Willkommen im Federal Investigation Bureau!',
    memberWord:'Agenten',
    ranks:["30. Director of FIB","29. Deputy Director of FIB","28. Assistant Director of FIB","27. Divisional Director","26. Inspector of the FIB","25. Supervisory Head Agent","24. Supervisory Agent","23. Special Agent in Charge","22. Division Chief","21. Deputy Division Chief","20. Senior Special Agent","19. Tactical Operator","18. Department Specialist","17. Commander","16. Lieutenant Commander","15. Special Senior Agent","14. Master Special Agent","13. Senior Special Agent","12. Operational Agent","11. Field Agent","10. Senior Agent","9. Agent II","8. Agent I","7. Junior Agent","6. Probationary Agent","5. Analyst","4. Associate Analyst","3. Recruit II","2. Recruit I","1. Trainee"],
    depts:['fibco','cid','td','cirg','law'],
    hireDepts:['Human Resources','Critical Incident Response Group','Criminal Investigative Division','Corruption Office','Public Relations','Training Division','LAW Department','Internal Affairs'],
    dashDepts:[['CIRG','Critical Incident Response Group'],['CID','Criminal Investigative Division'],['FIBCO','Corruption Office'],['HR','Human Resources'],['PR','Public Relations'],['TD','Training Division'],['IA','Internal Affairs'],['LAW','LAW Department']],
    sheet:{id:'1uzAA-_O2JtDBs3bpRG9Mqbva67dqh45LPDjPEf8-njQ',gid:'1591796957'},
    trainCols:[[19,'GA'],[20,'EVS'],[22,'AKS'],[23,'TST'],[24,'VHF/EL'],[25,'JUR'],[26,'UC'],[27,'FTK']],
    seed:true
  },
  {
    id:'lspd',logo:'assets/logos/lspd.png',short:'LSPD',name:'Los Santos Police Department',icon:'ti-shield',
    color:'#5856d6',emoji:'🔵',
    welcome:'Willkommen beim Los Santos Police Department!',
    memberWord:'Officer',
    ranks:_numberedRanks(['Chief of Police','Assistant Chief of Police','Deputy Chief of Police','Commander','Captain III','Captain II','Captain I','Lieutenant II','Lieutenant I','Sergeant II','Sergeant I','Detective III','Detective II','Detective I','Senior Lead Officer','Police Officer III','Police Officer II','Police Officer I','Cadet']),
    depts:[],
    hireDepts:['Human Resources','Patrol Division','Detective Bureau','SWAT','Air Support Division','Traffic Division','Police Academy','Internal Affairs'],
    dashDepts:[['HR','Human Resources'],['PD','Patrol Division'],['DB','Detective Bureau'],['SWAT','Special Weapons and Tactics'],['ASD','Air Support Division'],['ACA','Police Academy'],['IA','Internal Affairs']]
  },
  {
    id:'sahp',logo:'assets/logos/sahp.png',short:'SAHP',name:'San Andreas Highway Patrol',icon:'ti-road',
    color:'#34c759',emoji:'🟢',
    welcome:'Willkommen bei der San Andreas Highway Patrol!',
    memberWord:'Trooper',
    ranks:_numberedRanks(['Commissioner','Deputy Commissioner','Assistant Commissioner','Chief','Captain','Lieutenant','Sergeant II','Sergeant I','Corporal','Senior Trooper','Trooper II','Trooper I','Probationary Trooper','Cadet']),
    depts:[],
    hireDepts:['Human Resources','Highway Patrol','Motor Unit','Air Operations','Academy','Internal Affairs'],
    dashDepts:[['HR','Human Resources'],['HP','Highway Patrol'],['MU','Motor Unit'],['AIR','Air Operations'],['ACA','Academy'],['IA','Internal Affairs']]
  },
  {
    id:'li',logo:'assets/logos/li.png',short:'LI',name:'Lifeinvader',icon:'ti-broadcast',
    color:'#af52de',emoji:'🟣',
    welcome:'Willkommen bei Lifeinvader!',
    memberWord:'Mitarbeiter',
    ranks:_numberedRanks(['Geschäftsführung','Stellv. Geschäftsführung','Chefredaktion','Ressortleitung','Senior Redakteur','Redakteur','Reporter','Junior Reporter','Praktikant']),
    depts:[],
    hireDepts:['Human Resources','Redaktion','Werbung','Event & Social Media','Technik'],
    dashDepts:[['HR','Human Resources'],['RED','Redaktion'],['WER','Werbung'],['EVT','Event & Social Media'],['TEC','Technik']]
  },
  {
    id:'ems',logo:'assets/logos/ems.png',short:'EMS',name:'Emergency Medical Services',icon:'ti-first-aid-kit',
    color:'#ff3b30',emoji:'🔴',
    welcome:'Willkommen bei den Emergency Medical Services!',
    memberWord:'Mitarbeiter',
    ranks:_numberedRanks(['Medical Director','Deputy Medical Director','Chief Physician','Senior Physician','Physician','Assistant Physician','Senior Paramedic','Paramedic','Emergency Medical Technician','Medical Trainee']),
    depts:[],
    hireDepts:['Human Resources','Rettungsdienst','Notaufnahme','Chirurgie','Psychologie','Ausbildung','Air Rescue'],
    dashDepts:[['HR','Human Resources'],['RD','Rettungsdienst'],['ZNA','Notaufnahme'],['CHI','Chirurgie'],['PSY','Psychologie'],['AUS','Ausbildung'],['AIR','Air Rescue']]
  },
  {
    id:'ng',logo:'assets/logos/ng.png',short:'NG',name:'National Guard',icon:'ti-military-rank',
    color:'#30b0c7',emoji:'🩵',
    welcome:'Willkommen in der National Guard!',
    memberWord:'Soldaten',
    ranks:_numberedRanks(['General','Lieutenant General','Major General','Brigadier General','Colonel','Lieutenant Colonel','Major','Captain','First Lieutenant','Second Lieutenant','Sergeant Major','Master Sergeant','Staff Sergeant','Sergeant','Corporal','Specialist','Private First Class','Private','Recruit']),
    depts:[],
    hireDepts:['Human Resources','Infanterie','Special Forces','Military Police','Air Force','Logistik','Ausbildung'],
    dashDepts:[['HR','Human Resources'],['INF','Infanterie'],['SF','Special Forces'],['MP','Military Police'],['AF','Air Force'],['LOG','Logistik'],['AUS','Ausbildung']]
  },
  {
    id:'gov',logo:'assets/logos/gov.png',short:'GOV',name:'Government',icon:'ti-building-bank',
    color:'#ff9500',emoji:'🟠',
    welcome:'Willkommen in der Regierung von San Andreas!',
    memberWord:'Mitarbeiter',
    ranks:_numberedRanks(['Gouverneur','Vizegouverneur','Staatssekretär','Senator','Richter','Staatsanwalt','Abteilungsleitung','Referent','Sachbearbeiter','Praktikant']),
    depts:[],
    hireDepts:['Human Resources','Justiz','Staatsanwaltschaft','Finanzen','Security','Verwaltung'],
    dashDepts:[['HR','Human Resources'],['JUS','Justiz'],['STA','Staatsanwaltschaft'],['FIN','Finanzen'],['SEC','Security'],['VER','Verwaltung']]
  }
];

// ---------- Spezialbereiche (Berichte) je Orga ----------
// Felder: [schlüssel, Beschriftung, Typ (text|textarea|select|date), Optionen]
// Ein Feld vom Typ "date" mit Schlüssel "gueltig" erscheint in den Erinnerungen.
const _EINSATZ_FIELDS=(arten)=>[
  ['art','Einsatzart','select',arten],['ort','Ort','text'],['beteiligte','Beteiligte Einsatzkräfte','text'],
  ['personen','Beteiligte Personen / Verdächtige','text'],['bericht','Bericht','textarea']
];
const ORG_REPORTS={
  lspd:{title:'Einsatzberichte',item:'Einsatzbericht',icon:'ti-report',
    fields:_EINSATZ_FIELDS(['Verkehrskontrolle','Diebstahl / Raub','Bankraub','Schusswechsel','Verfolgungsjagd','Festnahme','Geiselnahme','Sonstiges']),
    status:['Offen','In Bearbeitung','Abgeschlossen']},
  sahp:{title:'Einsatzberichte',item:'Einsatzbericht',icon:'ti-report',
    fields:_EINSATZ_FIELDS(['Verkehrskontrolle','Geschwindigkeitsverstoß','Verkehrsunfall','Verfolgungsjagd','Festnahme','Fahrzeugsicherstellung','Sonstiges']),
    status:['Offen','In Bearbeitung','Abgeschlossen']},
  ems:{title:'Behandlungsprotokolle',item:'Behandlungsprotokoll',icon:'ti-heartbeat',
    fields:[['patient','Patient','text'],['ort','Einsatzort','text'],['diagnose','Diagnose / Verletzung','text'],
      ['behandlung','Behandlung','textarea'],['ergebnis','Ergebnis','select',['Ambulant versorgt','Ins Krankenhaus gebracht','Stationär aufgenommen','Behandlung abgelehnt','Verstorben']],
      ['rechnung','Rechnung ($)','text']],
    status:['Offen','Abgeschlossen','Abgerechnet']},
  gov:{title:'Gesetze & Lizenzen',item:'Eintrag',icon:'ti-certificate',
    fields:[['typ','Typ','select',['Gesetz','Verordnung','Lizenz','Genehmigung','Gewerbeschein']],['titel','Titel / Bezeichnung','text'],
      ['inhaber','Inhaber / Antragsteller','text'],['gueltig','Gültig bis','date'],['inhalt','Inhalt / Auflagen','textarea']],
    status:['Entwurf','Gültig','Abgelaufen','Aufgehoben']},
  ng:{title:'Einsatzberichte',item:'Einsatzbericht',icon:'ti-report',
    fields:_EINSATZ_FIELDS(['Übung','Katastrophenschutz','Unterstützung Behörden','Objektschutz','Konvoi / Transport','Sonstiges']),
    status:['Offen','In Bearbeitung','Abgeschlossen']},
  li:{title:'Anzeigen & Artikel',item:'Eintrag',icon:'ti-news',
    fields:[['typ','Art','select',['Werbeanzeige','Artikel','Interview','Event']],['titel','Titel','text'],['kunde','Kunde / Quelle','text'],
      ['preis','Preis ($)','text'],['text','Text','textarea']],
    status:['Entwurf','Veröffentlicht','Abgerechnet']}
};
ORG_LIST.forEach(o=>{if(ORG_REPORTS[o.id])o.reports=ORG_REPORTS[o.id];});

// ---------- Eigene Orgas (von Admins auf der Startseite angelegt) ----------
// Liegen online in Firestore (portalorgs/<id>), lokal nur im Browser. Damit die Seite
// sie ohne Wartezeit kennt, steht immer eine Kopie in portal_custom_orgs_v1.
const CUSTOM_ORG_KEY='portal_custom_orgs_v1';
const ORG_ID_RE=/^[a-z][a-z0-9]{1,11}$/;
const BUILTIN_ORG_IDS=ORG_LIST.map(o=>o.id);
function normalizeCustomOrg(o){
  if(!o||typeof o!=='object')return null;
  const id=String(o.id||'').toLowerCase();
  if(!ORG_ID_RE.test(id)||BUILTIN_ORG_IDS.includes(id)||id==='portal')return null;
  const name=String(o.name||'').trim().slice(0,60),short=String(o.short||'').trim().slice(0,8);
  if(!name||!short)return null;
  const color=/^#[0-9a-f]{6}$/i.test(o.color||'')?o.color:'#8e8e93';
  const logo=/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(o.logo||'')?o.logo:'';
  const ranks=(Array.isArray(o.ranks)?o.ranks:[]).map(r=>String(r).trim().slice(0,60)).filter(Boolean).slice(0,60);
  const depts=(Array.isArray(o.depts)?o.depts:[]).map(d=>[String(d[0]||'').slice(0,12),String(d[1]||d[0]||'').slice(0,60)]).filter(d=>d[0]).slice(0,30);
  return{id,short,name,color,logo,icon:'ti-building',custom:true,emoji:'⚪',
    welcome:`Willkommen bei ${name}!`,memberWord:String(o.memberWord||'Mitglieder').slice(0,30),
    ranks:_numberedRanks(ranks.length?ranks:['Leitung','Stellv. Leitung','Mitglied','Anwärter']),
    depts:[],dashDepts:depts,hireDepts:depts.map(d=>d[1]),
    src:{name,short,color,logo,memberWord:String(o.memberWord||'Mitglieder').slice(0,30),ranks,depts}};
}
(function loadCustomOrgs(){
  let list=[];try{list=JSON.parse(localStorage.getItem(CUSTOM_ORG_KEY)||'[]')||[];}catch(e){}
  (Array.isArray(list)?list:[]).forEach(raw=>{const o=normalizeCustomOrg(raw);if(o&&!ORG_LIST.some(x=>x.id===o.id))ORG_LIST.push(o);});
})();

const ORG_BY_ID=Object.fromEntries(ORG_LIST.map(o=>[o.id,o]));

// Spaltenaufbau des Mitarbeiter-Sheets (Buchstaben wie in Google Sheets).
// Standard = Aufbau des FIB-Sheets; jede Orga kann ihn unter Einstellungen → Organisation ändern.
const SHEET_COL_FIELDS=[
  ['id','Pass-ID'],['name','Name'],['rank','Rang'],['dn','Dienstnr.'],['div','Division'],
  ['strike','Strike'],['date','Eintritt'],['lastPromo','Letzte Beförderung'],['abt','Abteilungen']
];
const DEFAULT_SHEET_COLS={id:'B',name:'C',rank:'D',dn:'F',div:'I',strike:'K',date:'M',lastPromo:'N',abt:'Q,R',
  trainings:'T=GA, U=EVS, W=AKS, X=TST, Y=VHF/EL, Z=JUR, AA=UC, AB=FTK'};

// ---------- Aktive Orga bestimmen: ?org=… in der Adresse, sonst zuletzt gewählt ----------
function _readChosenOrg(){
  let id='';
  try{id=(new URLSearchParams(location.search).get('org')||'').toLowerCase();}catch(e){}
  if(!id){try{id=localStorage.getItem('portal_org')||'';}catch(e){}}
  // Als App gestartet (Startbildschirm): gleich die zuletzt genutzte Orga öffnen
  if(!id){try{if(new URLSearchParams(location.search).get('app')==='1')id=localStorage.getItem('portal_last_org')||'';}catch(e){}}
  return ORG_BY_ID[id]?id:'';
}
const ORG_CHOSEN=_readChosenOrg();
// Ohne Auswahl läuft die App mit der ersten Orga im Hintergrund, angezeigt wird aber
// nur die Orga-Auswahl (siehe main.js).
const ORG={...ORG_BY_ID[ORG_CHOSEN||ORG_LIST[0].id]};
const ORG_PREFIX=ORG.id;
if(ORG_CHOSEN){try{localStorage.setItem('portal_org',ORG_CHOSEN);localStorage.setItem('portal_last_org',ORG_CHOSEN);}catch(e){}}

// ---------- Überschreibungen durch Admins (Einstellungen → Organisation) ----------
const ORG_CFG_KEY=`${ORG_PREFIX}_org_cfg_v1`;
function loadOrgOverrides(){try{return JSON.parse(localStorage.getItem(ORG_CFG_KEY))||{};}catch(e){return{};}}
(function applyOrgOverrides(){
  const o=loadOrgOverrides();
  if(Array.isArray(o.ranks)&&o.ranks.length)ORG.ranks=o.ranks.slice();
  if(o.sheet&&typeof o.sheet==='object'){ORG.sheet=o.sheet.id?{id:String(o.sheet.id),gid:String(o.sheet.gid||'0')}:null;}
  if(o.cols&&typeof o.cols==='object')ORG.sheetCols={...o.cols};
  if(typeof o.webhook==='string')ORG.webhook=o.webhook;
  if(o.probation>0)ORG.probation=+o.probation;
  if(o.strikeDays>0)ORG.strikeDays=+o.strikeDays;
  if(typeof o.webhookRep==='string')ORG.webhookRep=o.webhookRep;
  if(typeof o.webhookNews==='string')ORG.webhookNews=o.webhookNews;
  if(typeof o.webhookTickets==='string')ORG.webhookTickets=o.webhookTickets;
  if(typeof o.ticketPing==='string')ORG.ticketPing=o.ticketPing;
  if(o.promoDays>0)ORG.promoDays=+o.promoDays;
  if(o.inactiveDays>0)ORG.inactiveDays=+o.inactiveDays;
  if(o.idleMin>=0&&o.idleMin!==''&&o.idleMin!=null)ORG.idleMin=+o.idleMin;
  if(o.discordOnly)ORG.discordOnly=true;
  if(o.minWeekH>0)ORG.minWeekH=+o.minWeekH;
  if(Array.isArray(o.departments)&&o.departments.length){
    ORG.dashDepts=o.departments.map(d=>[String(d[0]),String(d[1]||d[0])]);
    ORG.hireDepts=ORG.dashDepts.map(d=>d[1]);
  }
})();
ORG.probation=ORG.probation||14;   // Probezeit in Tagen (Erinnerungen)
ORG.strikeDays=ORG.strikeDays||14; // Laufzeit eines Strikes in Tagen
ORG.promoDays=ORG.promoDays||14;   // Beförderungs-Radar: Tage seit letzter Beförderung
ORG.inactiveDays=ORG.inactiveDays||7; // Stempeluhr: ab so vielen Tagen ohne Dienst „inaktiv“
if(ORG.idleMin==null)ORG.idleMin=60; // automatisch abmelden nach Minuten ohne Aktivität (0 = aus)
// Ohne eigene Angabe: FIB-Aufbau (beim FIB inkl. Ausbildungs-Spalten)
if(!ORG.sheetCols)ORG.sheetCols={...DEFAULT_SHEET_COLS,trainings:ORG.trainCols?DEFAULT_SHEET_COLS.trainings:''};

// Rang-Stufen automatisch aus der Rangliste ableiten
const ORG_RANK_MAX=ORG.ranks.length;
const ORG_LEAD_MIN=Math.max(1,ORG_RANK_MAX-2);              // Führungsränge (Top 3)
const ORG_RANK_HIGH=Math.max(1,ORG_RANK_MAX-4);             // farbige Stufe "hoch"
const ORG_RANK_MID=Math.max(1,ORG_RANK_MAX-10);             // farbige Stufe "mittel"

// Rollen dieser Orga: HR + eigene Abteilungen + Leaderschaft + Admin
// Feinere Rechte: "hr" erlaubt alle HR-Module, "hr:kue" nur Kündigungen usw.
const HR_PERMS=[['hr:rang','Ranganpassung'],['hr:ein','Einstellung'],['hr:kue','Kündigung'],['hr:san','Sanktion'],['hr:pa','Personalakte'],['hr:az','AZ-System'],['hr:tpl','Vorlagen bearbeiten'],['hr:send','An Discord senden']];
function orgRoles(){
  return[['hr','HR (alles)'],...(ORG.depts||[]).map(k=>[k,DEPT_MODULES[k].role]),...(ORG.reports?[['rep',ORG.reports.title]]:[]),
    ['news','Ankündigungen'],['events','Termine verwalten'],['exam','Prüfungen verwalten'],['equip','Ausrüstung verwalten'],['tickets','Meldungen bearbeiten'],['audit','Audit-Log'],['leader','Leaderschaft'],['admin','Admin']];
}

// Prüft, ob für eine Orga in diesem Browser schon Konten existieren
function orgHasLocalData(id){
  try{const db=JSON.parse(localStorage.getItem(`${id}_local_db_v1`)||'{}');return Object.keys((db&&db.fib_users)||{}).length;}catch(e){return 0;}
}

// Wechselt die Orga (lädt die Seite neu, damit alle Daten sauber getrennt bleiben)
function switchOrg(id){
  if(id&&typeof portalCarrySession==='function')portalCarrySession(id);
  try{
    if(id)localStorage.setItem('portal_org',id);
    else{if(ORG_CHOSEN)localStorage.setItem('portal_last_org',ORG_CHOSEN);localStorage.removeItem('portal_org');}
  }catch(e){}
  location.href=location.pathname+(id?'?org='+encodeURIComponent(id):'');
}

// Logo einer Orga als <img>, sonst farbiges Symbol mit Kürzel
function orgLogoHtml(o,cls){
  return o.logo?`<img class="${cls||''} org-logo" src="${o.logo}" alt="${o.short}">`:'';
}

// Texte und Farben der aktiven Orga in die Seite eintragen
function applyOrgBranding(){
  const map={short:ORG.short,name:ORG.name,server:SERVER_NAME,members:ORG.memberWord,leadrange:`Ränge ${ORG_LEAD_MIN}–${ORG_RANK_MAX}`,title:`${ORG.short} · Personalabteilung`};
  document.querySelectorAll('[data-org]').forEach(el=>{const v=map[el.dataset.org];if(v!=null)el.textContent=v;});
  document.querySelectorAll('[data-org-icon]').forEach(el=>{el.className='ti '+ORG.icon;});
  // Logos: Embleme und Discord-Avatar zeigen das Orga-Logo, sonst das Kürzel
  if(ORG.logo&&ORG_CHOSEN){   // ohne gewählte Orga bleibt das Portal-Logo
    document.querySelectorAll('.emblem:not(.no-logo),.dc-avatar').forEach(el=>{
      el.classList.add('has-logo');
      el.innerHTML=`<img src="${ORG.logo}" alt="${ORG.short}">`;
    });
    let fav=document.querySelector('link[rel="icon"]');
    if(!fav){fav=document.createElement('link');fav.rel='icon';document.head.appendChild(fav);}
    fav.type='image/png';fav.href=ORG.logo;
  }
  document.documentElement.style.setProperty('--org',ORG.color);
  document.documentElement.dataset.org=ORG.id;
  // Abteilungsmodule entfernen, die es in dieser Orga nicht gibt
  Object.keys(DEPT_MODULES).forEach(k=>{
    if((ORG.depts||[]).includes(k))return;
    document.querySelectorAll(`#v-${k},.nav-group[data-group="${k}"],.mc[data-arg="${k}"],[data-dept="${k}"]`).forEach(el=>el.remove());
  });
}

// Die Orga-Auswahl (Startseite) baut js/portal.js auf.
