// Orga-Portal · HR-Module: Nachrichten-Generatoren + Vorlagen-Editor
//
// Die Vorlagen liegen im lokalen Browser-Speicher und gelten für die HR-Rolle dieses Browsers.
// Das Absender-Profil (Name/Rang/Abteilung) bleibt persönlich im Browser gespeichert.

const _HR=`${ORG.short} Personalabteilung`;
const TPL_DEFAULTS={
  rang:`-# Ranganpassung . ${_HR}\n\n**Mitarbeiter:** {dn} | {name}\n**Von:** {alter_rang}\n**Nach:** {neuer_rang}\n**Datum:** {datum}\n**Begründung:** {grund}{absender}`,
  ein: `-# Einstellung . ${_HR}\n\n**Dienstnummer:** {dn}\n**Name:** {name}\n**Rang:** {rang}\n**Abteilung:** @{abteilung}\n**Einstellungsdatum:** {datum}\n\n${ORG.welcome}{absender}`,
  kue: `-# Kündigung . ${_HR}\n\n**Mitarbeiter:** {dn} | {name}\n**Rang:** {rang}\n**Datum:** {datum}\n**Grund:** {grund}\n\nDer Mitarbeiter wird mit sofortiger Wirkung aus dem Dienst entlassen.{absender}`,
  az:  `${ORG.id==='fib'?'Das ':''}${ORG.name} (${ORG.short}),\nübermittelt hiermit das Arbeitszeugnis von:\n\n**Vor- u. Nachname:** {name}\n**Reisepassnr.:** {pass}\n**Rang:** {rang}\n**Datum der Kündigung:** {datum}\n\n(Arbeitszeugnis wird als Anhang beigefügt){absender}`,
  san: `-# Sanktion . ${_HR}\n\n**Mitarbeiter:** {dn} | {name}\n**Sanktionsart:** {sanktion}\n**Datum:** {datum}\n**Begründung:** {grund}{absender}`,
  pa:  `-# Personalakte . ${ORG.short}\n\n**Dienstnummer:** {dn}\n**Name:** {name}\n**Rang:** {rang}\n**Abteilung:** {abteilung}\n**Eintrittsdatum:** {eintritt}\n**Strike:** {strike}\n**Status:** Aktiv{absender}`
};
const TPL_LABELS={rang:'Ranganpassung',ein:'Einstellung',kue:'Kündigung',az:'AZ-System',san:'Sanktion',pa:'Personalakte'};
const TPL_VARS=[
  ['dn','Dienstnummer'],['name','Name'],['rang','Rang'],['datum','Heutiges Datum'],['grund','Begründung'],
  ['abteilung','Abteilung'],['alter_rang','Alter Rang'],['neuer_rang','Neuer Rang'],['pass','Reisepassnr.'],
  ['absender','Absender-Zeile'],['sanktion','Sanktionsart'],['eintritt','Eintrittsdatum'],['strike','Strike']
];
const _SR=Math.min(RANKS.length-1,Math.floor(RANKS.length/2));
const TPL_SAMPLE={dn:'42',name:'Max Mustermann',rang:RANKS[_SR-1]||'Rang',alter_rang:RANKS[_SR]||'Alter Rang',neuer_rang:RANKS[_SR-1]||'Neuer Rang',grund:'Herausragende Leistungen im Dienst',abteilung:'Human Resources',pass:'99999',sanktion:'Schriftliche Verwarnung',strike:'0/3'};

// Generator je Modul: Vorlage + Variablen aus den Formularfeldern
const GENERATORS={
  ra:{tpl:'rang',vars:()=>({dn:gv('ra-dn')||'XX',name:gv('ra-name')||'Name',alter_rang:gv('ra-old')||'Alter Rang',neuer_rang:gv('ra-new')||'Neuer Rang',rang:gv('ra-old')||'--',grund:gv('ra-grund')||'--'})},
  es:{tpl:'ein', vars:()=>({dn:gv('es-dn')||'XX',name:gv('es-name')||'Name',rang:gv('es-rang')||'Rang',abteilung:gv('es-abt')||'Abteilung'})},
  ku:{tpl:'kue', vars:()=>({dn:gv('ku-dn')||'XX',name:gv('ku-name')||'Name',rang:gv('ku-rang')||'--',grund:gv('ku-grund')||'--'})},
  az:{tpl:'az',  vars:()=>({name:gv('az-name')||'Vor- u. Nachname',pass:gv('az-pass')||'--',rang:gv('az-rang')||'--',datum:gv('az-datum')?fmtD(gv('az-datum')):'--'})},
  sa:{tpl:'san', vars:()=>({dn:gv('sa-dn')||'XX',name:gv('sa-name')||'Name',sanktion:gv('sa-art')||'--',grund:gv('sa-grund')||'--'})},
  pa:{tpl:'pa',  vars:()=>({dn:gv('pa-dn')||'XX',name:gv('pa-name')||'Name',rang:gv('pa-rang')||'--',abteilung:gv('pa-abt')||'--',eintritt:gv('pa-datum')?fmtD(gv('pa-datum')):gd(),strike:gv('pa-strike')||'0/3'})}
};

function getTpl(key){ const t=DB.tpls||{}; return typeof t[key]==='string'?t[key]:TPL_DEFAULTS[key]; }
function applyTplVars(tpl,vars){ return tpl.replace(/\{(\w+)\}/g,(m,k)=>vars[k]!==undefined?vars[k]:m); }
function baseVars(){ return{datum:gd(),eintritt:gd(),absender:absLine(),dn:'--',name:'--',rang:'--',grund:'--',abteilung:'--',alter_rang:'--',neuer_rang:'--',pass:'--',sanktion:'--',strike:'0/3'}; }
function updatePreview(pfx){
  const g=GENERATORS[pfx];if(!g)return;
  const txt=applyTplVars(getTpl(g.tpl),{...baseVars(),...g.vars()}).trimEnd();
  setOb(pfx+'-pre',txt);
  const md=$(pfx+'-md');if(md)md.innerHTML=mdToHtml(txt);
}
function updateAllPreviews(){ Object.keys(GENERATORS).forEach(updatePreview); }

// ---------- Absender-Profil ----------
function loadAbs(){ try{ return JSON.parse(localStorage.getItem(`${ORG_PREFIX}_abs`))||{}; }catch(e){ return{}; } }
function loadAbsIntoFields(){ const a=loadAbs(); sv2('cfg-name',a.name);sv2('cfg-rang',a.rang);sv2('cfg-abt',a.abt); }
function saveAbs(){
  try{ localStorage.setItem(`${ORG_PREFIX}_abs`,JSON.stringify({name:gv('cfg-name'),rang:gv('cfg-rang'),abt:gv('cfg-abt')})); }catch(e){}
  updateAllPreviews();
}
function absLine(){
  const a=[gv('cfg-name'),gv('cfg-abt'),gv('cfg-rang')].filter(Boolean);
  return a.length?'\n\n'+a.join('\n'):'';
}

// ---------- Vorlagen-Editor ----------
let curTplKey='rang';
function showTplTab(key){
  curTplKey=key;
  document.querySelectorAll('#tpl-tabs .orga-tab').forEach(b=>b.classList.toggle('act',b.dataset.arg===key));
  setOb('tpl-title',TPL_LABELS[key]+' — Vorlage bearbeiten');
  sv2('tpl-editor',getTpl(key));
  updateTplPreview();
}
function updateTplPreview(){
  const sample={...baseVars(),...TPL_SAMPLE,datum:gd(),eintritt:gd(),absender:absLine()};
  const txt=applyTplVars(gv('tpl-editor'),sample);
  setOb('tpl-preview',txt);
  const md=$('tpl-md');if(md)md.innerHTML=mdToHtml(txt);
}
async function saveTpl(){
  const key=curTplKey,val=gv('tpl-editor');
  await localMutate('tpls',t=>{t[key]=val;return t;});
  showToast(`Vorlage „${TPL_LABELS[key]}“ für alle gespeichert`);
}
async function resetTpl(){
  const key=curTplKey;
  const ok=await uiConfirm(`Vorlage „${TPL_LABELS[key]}“ für alle auf den Standardtext zurücksetzen?`,{okText:'Zurücksetzen',danger:true});
  if(!ok)return;
  await localMutate('tpls',t=>{delete t[key];return t;});
  sv2('tpl-editor',TPL_DEFAULTS[key]);updateTplPreview();
  showToast('Standard wiederhergestellt');
}
// Früher lagen Vorlagen nur im Browser – lokale Vorlagen übernehmen
let _tplLocalChecked=false;
function migrateLocalTemplates(){
  if(_tplLocalChecked||!canWriteKey('tpls'))return;
  _tplLocalChecked=true;
  let local={};
  try{ local=JSON.parse(localStorage.getItem(`${ORG_PREFIX}_tpl`))||{}; }catch(e){}
  const keys=Object.keys(local).filter(k=>TPL_DEFAULTS[k]&&typeof local[k]==='string');
  if(!keys.length)return;
  localMutate('tpls',t=>{ keys.forEach(k=>{ if(typeof t[k]!=='string') t[k]=local[k]; }); return t; })
    .then(()=>{ try{localStorage.removeItem(`${ORG_PREFIX}_tpl`);}catch(e){} showToast('Deine lokalen Vorlagen wurden in den lokalen Speicher übernommen',{type:'info'}); })
    .catch(()=>{});
}
function renderTplVars(){
  const box=$('tpl-vars');if(!box)return;
  box.innerHTML=TPL_VARS.map(([k,l])=>`<button type="button" class="var-chip" data-action="tpl-insert" data-arg="${k}" title="An der Cursor-Position einfügen"><code>{${k}}</code> ${esc(l)}</button>`).join('');
}
function insertTplVar(k){
  const ed=$('tpl-editor');
  const s=ed.selectionStart||0,e=ed.selectionEnd||0,ins='{'+k+'}';
  ed.value=ed.value.slice(0,s)+ins+ed.value.slice(e);
  ed.focus();ed.selectionStart=ed.selectionEnd=s+ins.length;
  updateTplPreview();
}

Object.assign(ACTIONS,{
  'tpl-tab':showTplTab,
  'tpl-save':saveTpl,
  'tpl-reset':resetTpl,
  'tpl-insert':insertTplVar,
  'abs-save':()=>{saveAbs();showToast('Absender-Profil gespeichert');}
});
Object.assign(INPUTS,{
  'preview':(pfx)=>updatePreview(pfx),
  'tpl-preview':updateTplPreview,
  'abs':saveAbs
});
Object.assign(CHANGES,{'preview':(pfx)=>updatePreview(pfx)});
onStore('tpls',()=>{
  updateAllPreviews();
  if($('v-tpl').classList.contains('act')&&document.activeElement!==$('tpl-editor')) showTplTab(curTplKey);
  migrateLocalTemplates();
});






