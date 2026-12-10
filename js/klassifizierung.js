// FIB Personalabteilung · Klassifizierung (Kontakte anderer Organisationen)
let KL_ORGA='Alle';
let _klEditKey=null;
let _klImportRows=[];

function klFormValues(p){
  return{orga:gv(p+'-orga'),name:gv(p+'-name').trim(),id:gv(p+'-id').trim(),rang:gv(p+'-rang').trim(),tel:gv(p+'-tel').trim(),info:gv(p+'-info').trim()};
}
async function klAdd(){
  if(!requireFields([['kl-orga','Organisation wählen'],['kl-name','Name eingeben']]))return;
  const v=klFormValues('kl');
  if(DB.kl.some(e=>e.orga===v.orga&&(e.name||'').toLowerCase()===v.name.toLowerCase())){
    fieldError('kl-name',`${v.name} ist in ${v.orga} bereits eingetragen`);return;
  }
  // "id" ist hier die Pass-ID (Altbestand) – der interne Schlüssel heißt "key"
  const entry={...v,key:uid('kl')};
  await localMutate('kl',list=>{
    if(list.some(e=>e.orga===v.orga&&(e.name||'').toLowerCase()===v.name.toLowerCase()))return undefined;
    list.push(entry);return list;
  });
  clearForm(['kl-name','kl-id','kl-rang','kl-tel','kl-info']);
  klSwitch(v.orga);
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
  openModal('kl-modal');
}
async function klSaveModal(){
  if(!requireFields([['kl-edit-orga','Organisation wählen'],['kl-edit-name','Name eingeben']]))return;
  const v=klFormValues('kl-edit');
  const k=_klEditKey;
  let found=false;
  await localMutate('kl',list=>{
    const i=list.findIndex(e=>klKey(e)===k);
    if(i<0)return undefined;
    found=true;
    list[i]={...list[i],...v,key:list[i].key||uid('kl')};
    return list;
  });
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

// ---------- CSV-/JSON-Import ----------
function klImportOpen(){
  _klImportRows=[];
  $('kl-import-file').value='';
  $('kl-import-preview').textContent='Noch keine Datei ausgewählt.';
  $('kl-import-apply').disabled=true;
  $('kl-import-apply').innerHTML='<i class="ti ti-upload"></i> Importieren';
  openModal('kl-import-modal');
}
function klHeader(value){
  return String(value||'').replace(/^\uFEFF/,'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
}
function klReadField(row,aliases){
  const keys=Object.keys(row||{}),wanted=aliases.map(klHeader);
  const key=keys.find(k=>wanted.includes(klHeader(k)));
  return key===undefined?'':String(row[key]??'').trim();
}
function klParseCsv(text){
  const source=String(text||'').replace(/^\uFEFF/,'');
  const firstLine=source.split(/\r?\n/,1)[0]||'';
  const counts=[',',';','\t'].map(delimiter=>{
    let count=0,quoted=false;
    for(let i=0;i<firstLine.length;i++){
      if(firstLine[i]==='"'){if(quoted&&firstLine[i+1]==='"'){i++;continue;}quoted=!quoted;}
      else if(!quoted&&firstLine[i]===delimiter)count++;
    }
    return count;
  });
  const delimiter=[',',';','\t'][counts.indexOf(Math.max(...counts))];
  const table=[];let row=[],cell='',quoted=false;
  for(let i=0;i<source.length;i++){
    const ch=source[i];
    if(quoted){
      if(ch==='"'){if(source[i+1]==='"'){cell+='"';i++;}else quoted=false;}
      else cell+=ch;
    }else if(ch==='"')quoted=true;
    else if(ch===delimiter){row.push(cell.trim());cell='';}
    else if(ch==='\n'||ch==='\r'){
      if(ch==='\r'&&source[i+1]==='\n')i++;
      row.push(cell.trim());if(row.some(v=>v!==''))table.push(row);row=[];cell='';
    }else cell+=ch;
  }
  if(cell||row.length){row.push(cell.trim());if(row.some(v=>v!==''))table.push(row);}
  if(!table.length)throw new Error('Die CSV-Datei ist leer.');
  const headers=table.shift();
  if(!headers.some(h=>['orga','organisation','organisationcode','org'].includes(klHeader(h)))||!headers.some(h=>['name','kontakt','person'].includes(klHeader(h))))
    throw new Error('CSV-Kopfzeile braucht mindestens die Spalten „orga“ und „name“.');
  return table.map(values=>Object.fromEntries(headers.map((h,i)=>[h,values[i]||''])));
}
function klParseImport(text,fileName){
  const trimmed=String(text||'').trim();
  if(!trimmed)throw new Error('Die Datei ist leer.');
  let rows;
  if(/\.json$/i.test(fileName)||trimmed[0]==='['||trimmed[0]==='{'){
    const parsed=JSON.parse(trimmed);
    rows=Array.isArray(parsed)?parsed:(parsed&& (parsed.kl||parsed.klassifizierung||parsed.records||parsed.data));
    if(!Array.isArray(rows))throw new Error('JSON muss ein Array von Einträgen enthalten (oder ein Feld „kl“/„klassifizierung“).');
  }else rows=klParseCsv(trimmed);
  return rows;
}
function klIdentity(entry){return `${String(entry.orga||'').trim().toUpperCase()}|${String(entry.name||'').trim().toLocaleLowerCase()}`;}
async function klLoadImport(_,input){
  const file=input.files&&input.files[0];if(!file)return;
  const preview=$('kl-import-preview'),button=$('kl-import-apply');
  button.disabled=true;_klImportRows=[];preview.textContent='Datei wird gelesen …';
  try{
    const rows=klParseImport(await file.text(),file.name),existing=new Map((DB.kl||[]).map(entry=>[klIdentity(entry),entry])),selected=new Map();
    let invalid=0,repeated=0;
    rows.forEach(row=>{
      const orga=klReadField(row,['orga','organisation','organisationcode','org']).toUpperCase();
      const name=klReadField(row,['name','kontakt','person']);
      if(!ORGAS.includes(orga)||!name){invalid++;return;}
      const entry={orga,name,id:klReadField(row,['id','passid','passnummer']),rang:klReadField(row,['rang','rank','position']),tel:klReadField(row,['tel','telefon','telefonnummer','phone']),info:klReadField(row,['info','notiz','notizen','bemerkung','notes'])};
      const identity=klIdentity(entry);
      if(selected.has(identity))repeated++;
      selected.set(identity,{...entry,key:(existing.get(identity)&&existing.get(identity).key)||uid('kl')});
    });
    _klImportRows=Array.from(selected.values());
    if(!_klImportRows.length){preview.textContent=`Keine gültigen Einträge gefunden. ${invalid} ungültig.`;return;}
    const replacing=_klImportRows.filter(entry=>existing.has(klIdentity(entry))).length;
    const adding=_klImportRows.length-replacing;
    preview.textContent=`${adding} neu · ${replacing} vorhandene Einträge werden ersetzt · ${invalid} ungültig · ${repeated} Mehrfachzeilen (letzte Zeile gewinnt).`;
    button.disabled=false;button.innerHTML=`<i class="ti ti-upload"></i> ${_klImportRows.length} übernehmen`;
  }catch(e){preview.textContent='Import nicht möglich: '+(e.message||'Datei konnte nicht gelesen werden.');}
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
  'kl-add':klAdd,
  'kl-switch':klSwitch,
  'kl-del':klDel,
  'kl-edit':klOpenEdit,
  'kl-save':klSaveModal,
  'kl-import-open':klImportOpen,
  'kl-import-apply':klImportApply,
  'kl-copy-list':klCopyList,
  'kl-copy-name':(k)=>{const e=klFind(DB.kl,k);if(e)copyText(e.name,'Name kopiert: '+e.name);}
});
Object.assign(INPUTS,{'kl-search':klRender});
Object.assign(CHANGES,{'kl-import-file':klLoadImport});
onStore('kl',klRender);





