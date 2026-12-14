// FIB Personalabteilung · Klassifizierung (Kontakte anderer Organisationen)
let KL_ORGA='Alle';
let _klEditKey=null;
let _klImportRows=[];

function klFormValues(p){
  return{orga:gv(p+'-orga'),name:gv(p+'-name').trim(),id:gv(p+'-id').trim(),rang:gv(p+'-rang').trim(),tel:gv(p+'-tel').trim(),info:gv(p+'-info').trim()};
}
// Neuer Eintrag: gleiches Fenster wie „Bearbeiten“, nur ohne Schlüssel
function klOpenNew(){
  _klEditKey=null;
  ['name','id','rang','tel','info'].forEach(f=>{sv2('kl-edit-'+f,'');clearFieldError($('kl-edit-'+f));});
  sv2('kl-edit-orga',KL_ORGA!=='Alle'?KL_ORGA:'');clearFieldError($('kl-edit-orga'));
  setOb('kl-modal-title','Neuer Eintrag');
  $('kl-save-btn').innerHTML='<i class="ti ti-plus"></i> Hinzufügen';
  openModal('kl-modal');
  setTimeout(()=>$(gv('kl-edit-orga')?'kl-edit-name':'kl-edit-orga').focus(),30);
}
async function klAdd(){
  if(!requireFields([['kl-edit-orga','Organisation wählen'],['kl-edit-name','Name eingeben']]))return;
  const v=klFormValues('kl-edit');
  if(DB.kl.some(e=>klIdentity(e)===klIdentity(v))){
    fieldError('kl-edit-name',`${v.name} ist in ${v.orga} bereits eingetragen`);return;
  }
  // "id" ist hier die Pass-ID (Altbestand) – der interne Schlüssel heißt "key"
  const entry={...v,key:uid('kl')};
  let dup=false;
  await localMutate('kl',list=>{
    if(list.some(e=>klIdentity(e)===klIdentity(v))){dup=true;return undefined;}
    list.push(entry);return list;
  });
  if(dup){fieldError('kl-edit-name',`${v.name} ist in ${v.orga} bereits eingetragen`);return;}
  closeModalById('kl-modal');
  if(KL_ORGA!=='Alle'&&KL_ORGA!==v.orga)klSwitch(v.orga);
  showToast('Eintrag hinzugefügt');
}
// Klassifizierungs-Einträge nutzen "id" für die Pass-ID → eigener Schlüssel
function klKey(e){ return e.key||('h'+_hash(JSON.stringify(e,Object.keys(e||{}).sort()))); }
function klFind(list,k){ return list.find(e=>klKey(e)===k); }

async function klDel(k){
  let removed=null,index=-1;
  await localMutate('kl',list=>{
    index=list.findIndex(e=>klKey(e)===k);
    if(index<0)return undefined;
    removed=list.splice(index,1)[0];return list;
  });
  if(!removed)return;
  showToast(`${removed.name} gelöscht`,{action:{label:'Rückgängig',fn:()=>{
    localMutate('kl',list=>{ if(klFind(list,klKey(removed)))return undefined; list.splice(Math.min(index,list.length),0,removed); return list; })
      .then(()=>showToast('Wiederhergestellt')).catch(()=>{});
  }}});
}
function klSwitch(orga){
  KL_ORGA=orga;
  document.querySelectorAll('#kl-orga-tabs .orga-tab').forEach(t=>t.classList.toggle('act',t.dataset.orga===orga));
  klRender();
}
function klRender(){
  const data=DB.kl||[];
  const q=gv('kl-search').toLowerCase().trim();
  let list=KL_ORGA==='Alle'?data:data.filter(e=>e.orga===KL_ORGA);
  if(q)list=list.filter(e=>[e.name,e.id,e.rang,e.tel,e.info].join(' ').toLowerCase().includes(q));
  setOb('kl-list-title',KL_ORGA==='Alle'?'Alle Einträge':KL_ORGA);
  setOb('kl-count',list.length+' Einträge');
  fillTable('kl-body',list.map(e=>{
    const k=klKey(e);
    return`<tr draggable="true" data-key="${esc(k)}" class="drag-row">
      <td><span class="grip" title="Ziehen zum Sortieren">⠿</span>${orgaBadge(e.orga)}</td>
      <td class="strong">${esc(e.name)}</td>
      <td class="mono muted">${esc(e.id||'--')}</td>
      <td>${esc(e.rang||'--')}</td>
      <td class="info-text">${esc(e.tel||'--')}</td>
      <td class="muted small clip" title="${esc(e.info)}">${esc(e.info||'--')}</td>
      <td class="actions">
        <button class="btn sm icon" data-action="kl-copy-name" data-arg="${esc(k)}" title="Name kopieren"><i class="ti ti-copy"></i></button>
        <button class="btn sm icon" data-action="kl-edit" data-arg="${esc(k)}" title="Bearbeiten"><i class="ti ti-edit"></i></button>
        <button class="btn sm icon danger" data-action="kl-del" data-arg="${esc(k)}" title="Löschen"><i class="ti ti-trash"></i></button>
      </td>
    </tr>`;
  }).join(''),'kl-empty',!list.length);
  initDragSort('#kl-body .drag-row','key',klDrop);
  // Zähler an den Tabs
  document.querySelectorAll('#kl-orga-tabs .orga-tab').forEach(tab=>{
    const o=tab.dataset.orga;
    const n=o==='Alle'?data.length:data.filter(e=>e.orga===o).length;
    let b=tab.querySelector('.orga-cnt');
    if(n>0){ if(!b){b=document.createElement('span');b.className='orga-cnt';tab.appendChild(b);} b.textContent=n; }
    else if(b)b.remove();
  });
}
function klDrop(fromK,toK,after){
  localMutate('kl',list=>{
    const from=list.findIndex(e=>klKey(e)===fromK);if(from<0)return undefined;
    const item=list.splice(from,1)[0];
    const to=list.findIndex(e=>klKey(e)===toK);if(to<0)return undefined;
    list.splice(after?to+1:to,0,item);return list;
  }).catch(()=>{});
}
function klOpenEdit(k){
  const e=klFind(DB.kl,k);if(!e)return;
  _klEditKey=k;
  ['orga','name','id','rang','tel','info'].forEach(f=>{sv2('kl-edit-'+f,e[f]);clearFieldError($('kl-edit-'+f));});
  setOb('kl-modal-title','Eintrag bearbeiten');
  $('kl-save-btn').innerHTML='<i class="ti ti-device-floppy"></i> Speichern';
  openModal('kl-modal');
}
async function klSaveModal(){
  if(_klEditKey==null)return klAdd();
  if(!requireFields([['kl-edit-orga','Organisation wählen'],['kl-edit-name','Name eingeben']]))return;
  const v=klFormValues('kl-edit');
  const k=_klEditKey;
  const isDup=list=>list.some(e=>klKey(e)!==k&&klIdentity(e)===klIdentity(v));
  if(isDup(DB.kl||[])){fieldError('kl-edit-name',`${v.name} ist in ${v.orga} bereits eingetragen`);return;}
  let found=false,dup=false;
  await localMutate('kl',list=>{
    const i=list.findIndex(e=>klKey(e)===k);
    if(i<0)return undefined;
    if(isDup(list)){dup=true;return undefined;}
    found=true;
    list[i]={...list[i],...v,key:list[i].key||uid('kl')};
    return list;
  });
  if(dup){fieldError('kl-edit-name',`${v.name} ist in ${v.orga} bereits eingetragen`);return;}
  closeModalById('kl-modal');
  showToast(found?'Eintrag gespeichert':'Eintrag existiert nicht mehr',{type:found?'ok':'err'});
}
function klCopyList(){
  const list=KL_ORGA==='Alle'?DB.kl:DB.kl.filter(e=>e.orga===KL_ORGA);
  if(!list.length){showToast('Keine Einträge vorhanden',{type:'info'});return;}
  const mask=s=>(!s||s==='--')?'--':'||'+s+'||';
  const groups={};
  list.forEach(e=>{(groups[e.orga]=groups[e.orga]||[]).push(e);});
  const out=Object.keys(groups).map(org=>`${ORGA_EMOJI[org]||'⚪'} **${org}**\n`+groups[org].map(e=>
    `${e.name} | ${e.rang||'--'} | ID: ${mask(e.id)} | Tel: ${mask(e.tel)}${e.info?' | '+e.info:''}`).join('\n')).join('\n\n');
  copyText(out,'Liste für Discord kopiert');
}

// ---------- Import (Text aus Discord, CSV oder JSON) ----------
// Text wird ins Feld eingefügt (oder per Datei geladen) und live ausgewertet.
// Erkannt werden:
//  • JSON-Array / {kl:[…]}
//  • CSV/TSV mit Kopfzeile (mind. „orga“ und „name“)
//  • Discord-Listen, z. B. das Format von „Liste für Discord kopieren“:
//      🟡 **FIB**
//      Max Muster | 12. Agent | ID: ||12345|| | Tel: ||555-1234|| | Notiz
//    Eine Zeile mit nur einem Orga-Kürzel setzt die Orga für die folgenden Zeilen.
//    Felder können mit „ID:“, „Tel:“, „Rang:“, „Info:“ beschriftet sein; ohne
//    Beschriftung gilt: 1. Feld Name, 2. Feld Rang, Rest Info.
let _klImportTimer=null;
const KL_ORGA_ALIASES=['orga','organisation','organisationcode','org'];
const KL_NAME_ALIASES=['name','kontakt','person'];
function klImportOpen(){
  _klImportRows=[];
  $('kl-import-file').value='';
  sv2('kl-import-text','');
  sv2('kl-import-orga','');
  $('kl-import-preview').textContent='Text einfügen oder Datei auswählen.';
  $('kl-import-table').innerHTML='';
  $('kl-import-apply').disabled=true;
  $('kl-import-apply').innerHTML='<i class="ti ti-upload"></i> Importieren';
  openModal('kl-import-modal');
  setTimeout(()=>$('kl-import-text').focus(),30);
}
function klHeader(value){
  return String(value||'').replace(/^﻿/,'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
}
function klReadField(row,aliases){
  const keys=Object.keys(row||{}),wanted=aliases.map(klHeader);
  const key=keys.find(k=>wanted.includes(klHeader(k)));
  return key===undefined?'':String(row[key]??'').trim();
}
function klLooksLikeCsv(text){
  const first=(String(text).replace(/^﻿/,'').split(/\r?\n/).find(l=>l.trim())||'');
  const cells=first.split(/[,;\t]/).map(klHeader);
  return cells.length>1&&cells.some(c=>KL_ORGA_ALIASES.includes(c))&&cells.some(c=>KL_NAME_ALIASES.includes(c));
}
function klParseCsv(text){
  const table=parseCSV(text,{delimiter:'auto',skipEmpty:true});
  if(!table.length)throw new Error('Die CSV-Daten sind leer.');
  const headers=table.shift();
  return table.map(values=>Object.fromEntries(headers.map((h,i)=>[h,values[i]||''])));
}
// Markdown/Spoiler aus Discord entfernen
function klClean(v){
  v=String(v||'').replace(/\|\|/g,'').replace(/\*\*|__|`|~~/g,'').replace(/^[*_]+|[*_]+$/g,'').trim();
  return(v==='--'||v==='-'||v==='—'||v==='/')?'':v;
}
// Gibt das Orga-Kürzel zurück, wenn die Zeile nur aus einer Orga-Überschrift besteht
function klOrgaHeading(line){
  const bare=line.replace(/[\p{Extended_Pictographic}️‍]/gu,'').replace(/[#>*_`~:\[\]()|•\-–—=]/g,' ').trim().toUpperCase();
  return ORGAS.includes(bare)?bare:'';
}
const KL_LABELS=[
  ['id',/^(?:pass[\s-]*(?:id|nr\.?|nummer)?|id|ausweis(?:nummer)?)\s*[:=#]\s*/i],
  ['tel',/^(?:tel(?:efon)?(?:nummer|nr\.?)?|handy(?:nummer)?|nummer|phone|nr\.?)\s*[:=#.]?\s*(?=[\d+(])/i],
  ['tel',/^(?:tel(?:efon)?(?:nummer|nr\.?)?|handy(?:nummer)?|phone)\s*[:=]\s*/i],
  ['rang',/^(?:rang|rank|dienstgrad|position)\s*[:=]\s*/i],
  ['info',/^(?:info|notiz(?:en)?|bemerkung|notes?)\s*[:=]\s*/i],
  ['name',/^(?:name)\s*[:=]\s*/i],
  ['orga',/^(?:orga(?:nisation)?|org)\s*[:=]\s*/i],
];
function klParseDiscord(text,defaultOrga){
  const rows=[],ignored=[];
  let orga=defaultOrga||'';
  String(text||'').split(/\r?\n/).forEach(raw=>{
    let line=raw.replace(/^\s*(?:>+\s*)?(?:[-*•·]\s+|\d+[.)]\s+)?/,'').trim();
    if(!line)return;
    const heading=klOrgaHeading(line);
    if(heading){orga=heading;return;}
    // Spoiler zuerst auflösen, sonst stören deren „||“ beim Trennen an „|“
    const unspoiled=line.replace(/\|\|([^|]*)\|\|/g,'$1');
    let parts;
    if(unspoiled.includes('|'))parts=unspoiled.split('|');
    else if(/\s[-–—]\s/.test(unspoiled))parts=unspoiled.split(/\s[-–—]\s/);
    else parts=[unspoiled];
    parts=parts.map(p=>p.trim()).filter(Boolean);
    const entry={orga,name:'',id:'',rang:'',tel:'',info:''},extra=[];
    let unlabeled=0;
    parts.forEach((part,i)=>{
      // Orga-Kürzel als erstes Feld („LSPD | Max Muster | …“)
      if(i===0&&parts.length>1&&ORGAS.includes(klClean(part).toUpperCase())){entry.orga=klClean(part).toUpperCase();return;}
      const label=KL_LABELS.find(([,re])=>re.test(part));
      if(label){
        const val=klClean(part.replace(label[1],''));
        if(label[0]==='orga')entry.orga=val.toUpperCase();
        else if(label[0]==='info')extra.push(val);
        else entry[label[0]]=val;
        return;
      }
      const val=klClean(part);
      if(unlabeled===0&&!entry.name)entry.name=val;
      else if(unlabeled<=1&&!entry.rang)entry.rang=val;
      else if(val)extra.push(val);
      unlabeled++;
    });
    entry.info=extra.filter(Boolean).join(' | ');
    // Typische Discord-Kopfzeilen („Name — Heute um 14:03“) überspringen
    const isMsgHeader=/(heute|gestern|today|yesterday)\s+(um|at)\s+\d{1,2}:\d{2}/i.test(line)||/^\[?\d{1,2}:\d{2}\]?$/.test(line);
    if(!entry.name||isMsgHeader){ignored.push(line);return;}
    rows.push(entry);
  });
  return{rows,ignored};
}
// Liefert {rows, ignored, format}
function klParseImport(text,defaultOrga){
  const trimmed=String(text||'').trim();
  if(!trimmed)return{rows:[],ignored:[],format:''};
  if(trimmed[0]==='['||trimmed[0]==='{'){
    let parsed;
    try{parsed=JSON.parse(trimmed);}catch(_){parsed=undefined;}
    if(parsed!==undefined){
      const rows=Array.isArray(parsed)?parsed:(parsed&&(parsed.kl||parsed.klassifizierung||parsed.records||parsed.data));
      if(!Array.isArray(rows))throw new Error('JSON muss ein Array von Einträgen enthalten (oder ein Feld „kl“/„klassifizierung“).');
      return{rows,ignored:[],format:'JSON'};
    }
  }
  if(klLooksLikeCsv(trimmed))return{rows:klParseCsv(trimmed),ignored:[],format:'CSV'};
  return{...klParseDiscord(trimmed,defaultOrga),format:'Discord-Text'};
}
function klIdentity(entry){return `${String(entry.orga||'').trim().toUpperCase()}|${String(entry.name||'').trim().toLocaleLowerCase()}`;}
function klImportEvaluate(){
  const preview=$('kl-import-preview'),button=$('kl-import-apply'),tableBox=$('kl-import-table');
  button.disabled=true;_klImportRows=[];tableBox.innerHTML='';
  button.innerHTML='<i class="ti ti-upload"></i> Importieren';
  const text=gv('kl-import-text'),defaultOrga=gv('kl-import-orga');
  if(!text.trim()){preview.textContent='Text einfügen oder Datei auswählen.';return;}
  try{
    const parsed=klParseImport(text,defaultOrga);
    const existing=new Map((DB.kl||[]).map(entry=>[klIdentity(entry),entry])),selected=new Map();
    let invalid=0,noOrga=0,repeated=0;
    parsed.rows.forEach(row=>{
      const orga=klReadField(row,KL_ORGA_ALIASES).toUpperCase()||defaultOrga;
      const name=klReadField(row,KL_NAME_ALIASES);
      if(!name){invalid++;return;}
      if(!ORGAS.includes(orga)){noOrga++;return;}
      const entry={orga,name,id:klReadField(row,['id','passid','passnummer']),rang:klReadField(row,['rang','rank','position']),tel:klReadField(row,['tel','telefon','telefonnummer','phone']),info:klReadField(row,['info','notiz','notizen','bemerkung','notes'])};
      const identity=klIdentity(entry);
      if(selected.has(identity))repeated++;
      selected.set(identity,{...entry,key:(existing.get(identity)&&existing.get(identity).key)||uid('kl')});
    });
    _klImportRows=Array.from(selected.values());
    const ignored=parsed.ignored.length+invalid;
    const parts=[];
    if(noOrga)parts.push(`${noOrga} ohne erkennbare Organisation – oben eine Standard-Orga wählen oder eine Zeile wie „**LSPD**“ davor setzen`);
    if(ignored)parts.push(`${ignored} Zeilen ignoriert`);
    if(repeated)parts.push(`${repeated} doppelt (letzte gewinnt)`);
    if(!_klImportRows.length){preview.textContent=`Erkannt als ${parsed.format}: keine gültigen Einträge.`+(parts.length?' '+parts.join(' · ')+'.':'');return;}
    const replacing=_klImportRows.filter(entry=>existing.has(klIdentity(entry))).length;
    const adding=_klImportRows.length-replacing;
    preview.textContent=`Erkannt als ${parsed.format}: ${adding} neu · ${replacing} werden ersetzt`+(parts.length?' · '+parts.join(' · '):'')+'.';
    tableBox.innerHTML=`<table class="tbl"><thead><tr><th></th><th>Orga</th><th>Name</th><th>Pass-ID</th><th>Rang</th><th>Telefon</th><th>Info</th></tr></thead><tbody>${
      _klImportRows.map(e=>`<tr><td class="small ${existing.has(klIdentity(e))?'muted':'ok-text'}">${existing.has(klIdentity(e))?'ersetzt':'neu'}</td><td>${orgaBadge(e.orga)}</td><td class="strong">${esc(e.name)}</td><td class="mono muted">${esc(e.id||'--')}</td><td>${esc(e.rang||'--')}</td><td>${esc(e.tel||'--')}</td><td class="muted small clip" title="${esc(e.info)}">${esc(e.info||'--')}</td></tr>`).join('')
    }</tbody></table>`+(parsed.ignored.length?`<p class="hint">Ignoriert: ${parsed.ignored.slice(0,5).map(l=>`<code>${esc(l.length>60?l.slice(0,60)+'…':l)}</code>`).join(', ')}${parsed.ignored.length>5?' …':''}</p>`:'');
    button.disabled=false;button.innerHTML=`<i class="ti ti-upload"></i> ${_klImportRows.length} übernehmen`;
  }catch(e){preview.textContent='Import nicht möglich: '+(e.message||'Text konnte nicht gelesen werden.');}
}
function klImportTextChanged(){clearTimeout(_klImportTimer);_klImportTimer=setTimeout(klImportEvaluate,200);}
async function klLoadImport(_,input){
  const file=input.files&&input.files[0];if(!file)return;
  try{sv2('kl-import-text',await file.text());klImportEvaluate();}
  catch(e){$('kl-import-preview').textContent='Datei konnte nicht gelesen werden.';}
  finally{input.value='';}
}
async function klImportApply(){
  if(!_klImportRows.length)return;
  const incoming=_klImportRows;let added=0,replaced=0;
  await localMutate('kl',list=>{
    const indexes=new Map(list.map((entry,index)=>[klIdentity(entry),index]));
    incoming.forEach(entry=>{
      const key=klIdentity(entry),index=indexes.get(key);
      if(index!==undefined){list[index]={...entry,key:list[index].key||entry.key};replaced++;}
      else{indexes.set(key,list.length);list.push(entry);added++;}
    });
    return list;
  });
  _klImportRows=[];closeModalById('kl-import-modal');klSwitch('Alle');
  showToast(`${added} neue Einträge · ${replaced} ersetzt`,{type:added||replaced?'ok':'info'});
}

Object.assign(ACTIONS,{
  'kl-new':klOpenNew,
  'kl-switch':klSwitch,
  'kl-del':klDel,
  'kl-edit':klOpenEdit,
  'kl-save':klSaveModal,
  'kl-import-open':klImportOpen,
  'kl-import-apply':klImportApply,
  'kl-copy-list':klCopyList,
  'kl-copy-name':(k)=>{const e=klFind(DB.kl,k);if(e)copyText(e.name,'Name kopiert: '+e.name);}
});
Object.assign(INPUTS,{'kl-search':klRender,'kl-import-text':klImportTextChanged});
Object.assign(CHANGES,{'kl-import-file':klLoadImport,'kl-import-orga':klImportEvaluate});
onStore('kl',klRender);





