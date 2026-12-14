// Orga-Portal · Online-Modus über Firebase (Authentication + Firestore)
//
// Aktiv, sobald in js/firebase-config.js eine Konfiguration steht. Die übrige App
// spricht weiter LOCAL.storeApi / LOCAL.authApi an – hier wird beides auf Firebase
// umgelenkt. Rechte prüft Firebase selbst (firestore.rules), nicht nur die Oberfläche.
//
// Aufbau in Firestore:
//   login/<kennung>               {key, mustChange}   Login-Schlüssel (einzeln lesbar)
//   admins/<kennung>              {at}                globale Admins (alle Orgas)
//   meta/bootstrap                {by, at}            erster Admin eingerichtet
//   orgs/<orga>/users/<kennung>   {roles, disabled}   Mitgliedschaft + Rollen
//   orgs/<orga>/profiles/<kennung>                    Profil
//   orgs/<orga>/data/<bereich>    {v, at, by}         App-Daten je Bereich (JSON)
//   orgs/<orga>/meta/cfg          {v, at, by}         Orga-Einstellungen
//   orgs/<orga>/meta/stats        {members, at}       Kennzahlen für die Übersicht
//   orgs/<orga>/audit/<auto-id>   {at, by, type, text}

const FBMODE=!!(typeof FIREBASE_CONFIG!=='undefined'&&FIREBASE_CONFIG&&FIREBASE_CONFIG.apiKey&&FIREBASE_CONFIG.projectId);
const FB_SDK_VERSION='10.12.0';
const FBX={ready:false,fs:null,au:null,db:null,auth:null,secAuth:null};
const fbp={
  user:(u,o=ORG_PREFIX)=>`orgs/${o}/users/${u}`,users:(o=ORG_PREFIX)=>`orgs/${o}/users`,
  profile:(u,o=ORG_PREFIX)=>`orgs/${o}/profiles/${u}`,profiles:(o=ORG_PREFIX)=>`orgs/${o}/profiles`,
  login:u=>`login/${u}`,admin:u=>`admins/${u}`,admins:()=>'admins',boot:()=>'meta/bootstrap',
  data:(k,o=ORG_PREFIX)=>`orgs/${o}/data/${k}`,cfg:(o=ORG_PREFIX)=>`orgs/${o}/meta/cfg`,
  stats:(o=ORG_PREFIX)=>`orgs/${o}/meta/stats`,audit:(o=ORG_PREFIX)=>`orgs/${o}/audit`
};
function fbDoc(path){return FBX.fs.doc(FBX.db,path);}
function fbCol(path){return FBX.fs.collection(FBX.db,path);}
function fbIsPermission(e){return e&&(e.code==='permission-denied'||/permission/i.test(e.message||''));}

let _fbInitPromise=null;
function initFirebaseMode(){
  if(_fbInitPromise)return _fbInitPromise;
  _fbInitPromise=(async()=>{
    const base=`https://www.gstatic.com/firebasejs/${FB_SDK_VERSION}`;
    const [appMod,fsMod,authMod]=await Promise.all([
      import(`${base}/firebase-app.js`),import(`${base}/firebase-firestore.js`),import(`${base}/firebase-auth.js`)
    ]);
    const app=appMod.initializeApp(FIREBASE_CONFIG);
    FBX.fs=fsMod;FBX.au=authMod;
    FBX.db=fsMod.getFirestore(app);
    FBX.auth=authMod.getAuth(app);
    // Zweite Instanz nur zum Anlegen fremder Accounts – sonst würde der Admin abgemeldet
    const sec=appMod.initializeApp(FIREBASE_CONFIG,'account-creator');
    FBX.secAuth=authMod.initializeAuth(sec,{persistence:authMod.inMemoryPersistence});
    LOCAL.auth=FBX.auth;LOCAL.secAuth=FBX.secAuth;LOCAL.authApi=authMod;LOCAL.storeApi=_fbStoreApi();
    LOCAL.ready=true;FBX.ready=true;
    return true;
  })().catch(e=>{console.error('Firebase konnte nicht gestartet werden',e);_fbInitPromise=null;throw e;});
  return _fbInitPromise;
}

// ---------- Logische Sammlungen der App -> Firestore ----------
function _fbSnap(id,data){return{id,exists:()=>data!=null,data:()=>data==null?undefined:{...data}};}
async function _fbGet(path){const s=await FBX.fs.getDoc(fbDoc(path));return s.exists()?s.data():null;}
async function _fbTry(p){try{return await p;}catch(e){if(fbIsPermission(e))return null;throw e;}}
// Account einer Kennung in der aktiven Orga (Rollen + Login-Schlüssel)
async function _fbAccount(u){
  const [login,adm,mem]=await Promise.all([_fbGet(fbp.login(u)),_fbTry(_fbGet(fbp.admin(u))),_fbTry(_fbGet(fbp.user(u)))]);
  if(!login||(!adm&&!mem))return null;
  return{roles:adm?['admin']:(mem.roles||[]),authKey:login.key,mustChange:!!login.mustChange,...(mem&&mem.disabled?{disabled:true}:{})};
}
// Eine Schreiboperation der App in Firestore-Operationen übersetzen
function _fbOps(type,ref,data,opts){
  const {col,id}=ref,d=data||{},out=[];
  if(col==='fib_users'){
    if(type==='delete'){out.push(['delete',fbp.user(id)]);return out;}
    if(Array.isArray(d.roles)){
      if(d.roles.includes('admin')){out.push(['set',fbp.admin(id),{at:Date.now()},false]);if(type==='update')out.push(['delete',fbp.user(id)]);}
      else{out.push(['set',fbp.user(id),{roles:d.roles},true]);if(type==='update')out.push(['delete',fbp.admin(id)]);}
    }
    const l={};if('authKey' in d)l.key=d.authKey;if('mustChange' in d)l.mustChange=!!d.mustChange;
    if(Object.keys(l).length)out.push(['set',fbp.login(id),l,true]);
  }else if(col==='fib_login'){
    if(type!=='delete')out.push(['set',fbp.login(id),{key:d.key},true]); // Löschen: Login bleibt (evtl. Mitglied anderer Orgas)
  }else if(col==='fib_profiles'){
    if(type==='delete')out.push(['delete',fbp.profile(id)]);
    else{const clean={};Object.entries(d).forEach(([k,v])=>{if(!(v&&v.__localDeleteField))clean[k]=v;});out.push(['set',fbp.profile(id),clean,type==='update'||!!(opts&&opts.merge)]);}
  }else if(col==='fib_meta'&&id==='bootstrap'){
    if(type!=='delete')out.push(['set',fbp.boot(),{by:d.by,at:d.at||Date.now()},false]);
  }else throw new Error('Unbekannte Sammlung '+col);
  return out;
}
async function _fbCommit(ops){
  if(!ops.length)return;
  const b=FBX.fs.writeBatch(FBX.db);
  ops.forEach(([t,path,data,merge])=>{if(t==='delete')b.delete(fbDoc(path));else b.set(fbDoc(path),data,{merge:!!merge});});
  await b.commit();
}
function _fbStoreApi(){
  return{
    doc:(_db,col,id)=>({col,id}),collection:(_db,col)=>({col}),
    deleteField:()=>({__localDeleteField:true}),
    getDoc:async ref=>{
      const {col,id}=ref;
      if(col==='fib_users')return _fbSnap(id,await _fbAccount(id));
      if(col==='fib_login')return _fbSnap(id,await _fbGet(fbp.login(id)));
      if(col==='fib_profiles')return _fbSnap(id,await _fbTry(_fbGet(fbp.profile(id))));
      if(col==='fib_meta'&&id==='bootstrap')return _fbSnap(id,await _fbGet(fbp.boot()));
      throw new Error('Unbekannte Sammlung '+col);
    },
    getDocs:async ({col})=>{
      const list=[];
      if(col==='fib_users'){
        const [us,as]=await Promise.all([FBX.fs.getDocs(fbCol(fbp.users())),FBX.fs.getDocs(fbCol(fbp.admins()))]);
        const rows=new Map();
        us.forEach(d=>rows.set(d.id,{roles:d.data().roles||[],...(d.data().disabled?{disabled:true}:{})}));
        as.forEach(d=>rows.set(d.id,{roles:['admin']}));
        await Promise.all([...rows.keys()].map(async u=>{const l=await _fbGet(fbp.login(u));const r=rows.get(u);r.authKey=l?l.key:'';r.mustChange=!!(l&&l.mustChange);}));
        rows.forEach((v,id)=>list.push({id,data:()=>({...v})}));
      }else if(col==='fib_profiles'){
        (await FBX.fs.getDocs(fbCol(fbp.profiles()))).forEach(d=>list.push({id:d.id,data:()=>d.data()}));
      }else throw new Error('Unbekannte Sammlung '+col);
      return{forEach:fn=>list.forEach(fn),size:list.length};
    },
    setDoc:async(ref,data,opts)=>_fbCommit(_fbOps('set',ref,data,opts)),
    updateDoc:async(ref,data)=>_fbCommit(_fbOps('update',ref,data)),
    deleteDoc:async ref=>_fbCommit(_fbOps('delete',ref)),
    writeBatch:()=>{const ops=[];return{
      set:(ref,data,opts)=>{ops.push(..._fbOps('set',ref,data,opts));},
      update:(ref,data)=>{ops.push(..._fbOps('update',ref,data));},
      delete:ref=>{ops.push(..._fbOps('delete',ref));},
      commit:()=>_fbCommit(ops)
    };}
  };
}

// ---------- Globale Admins (online liegen sie zentral unter admins/) ----------
async function fbDeleteAdminEverywhere(u){
  try{await _fbCommit([['delete',fbp.admin(u)],['delete',fbp.login(u)]]);}catch(e){console.error('Admin löschen',e);}
}

// ---------- Orga-Einstellungen ----------
// Gespeichert in Firestore, im Browser zwischengespeichert (js/orgs.js liest beim Start).
async function orgCfgPersist(obj){
  if(!FBMODE)return;
  const ref=fbDoc(fbp.cfg());
  if(obj==null)await FBX.fs.deleteDoc(ref);
  else await FBX.fs.setDoc(ref,{v:JSON.stringify(obj),at:Date.now(),by:currentUser||''});
}
// Nach dem Login: Einstellungen aus der Datenbank übernehmen (lädt bei Änderung neu)
async function orgCfgSync(){
  if(!FBMODE)return;
  let remote;
  try{const d=await _fbGet(fbp.cfg());remote=d&&typeof d.v==='string'?d.v:null;}catch(e){console.warn('Orga-Einstellungen nicht lesbar',e);return;}
  const local=localStorage.getItem(ORG_CFG_KEY);
  if(remote===local){sessionStorage.removeItem('portal_cfg_reload');return;}
  // Erster Start online: Einstellungen aus diesem Browser übernehmen (nur Admins)
  if(remote==null&&local&&hasRole('admin')){try{await FBX.fs.setDoc(fbDoc(fbp.cfg()),{v:local,at:Date.now(),by:currentUser||''});}catch(e){}return;}
  if(remote==null)localStorage.removeItem(ORG_CFG_KEY);else localStorage.setItem(ORG_CFG_KEY,remote);
  if(!sessionStorage.getItem('portal_cfg_reload')){sessionStorage.setItem('portal_cfg_reload','1');location.reload();}
}

// ---------- App-Daten aus dem Browser hochladen (Umstieg vom lokalen Modus) ----------
function _localSections(orgId){
  try{const raw=JSON.parse(localStorage.getItem(`${orgId}_local_data_v1`)||'{}')||{};return raw.data||{};}catch(e){return{};}
}
function _isDefault(k,v){return JSON.stringify(v)===JSON.stringify(STORE_KEYS[k][2]);}
async function fbWriteSections(orgId,data){
  const keys=Object.keys(data||{}).filter(k=>STORE_KEYS[k]&&!_isDefault(k,data[k]));
  if(!keys.length)return 0;
  const b=FBX.fs.writeBatch(FBX.db);
  keys.forEach(k=>b.set(fbDoc(fbp.data(k,orgId)),{v:JSON.stringify(data[k]),at:Date.now(),by:currentUser||''}));
  await b.commit();
  return keys.length;
}
async function fbMigrateLocal(){
  if(!FBMODE||!hasRole('admin'))return;
  const found=ORG_LIST.map(o=>({o,data:_localSections(o.id)})).map(x=>({...x,keys:Object.keys(x.data).filter(k=>STORE_KEYS[k]&&!_isDefault(k,x.data[k]))})).filter(x=>x.keys.length);
  if(!found.length){uiAlert('In diesem Browser sind keine lokalen Daten gespeichert.',{title:'Nichts zum Hochladen'});return;}
  const ok=await uiConfirm(`Gefunden: ${found.map(x=>`${x.o.short} (${x.keys.length} Bereiche)`).join(', ')}.\n\nDiese Daten in die Online-Datenbank hochladen? Gleichnamige Bereiche dort werden ersetzt. Konten können nicht übertragen werden – sie werden online neu angelegt.`,{title:'Lokale Daten hochladen',okText:'Hochladen',danger:true});
  if(!ok)return;
  try{
    let n=0;for(const x of found)n+=await fbWriteSections(x.o.id,x.data);
    auditLog('settings',`Lokale Daten hochgeladen (${n} Bereiche aus ${found.length} Orgas)`);
    showToast(`${n} Bereiche hochgeladen`);
  }catch(e){console.error(e);showToast('Hochladen fehlgeschlagen: '+(e.code||e.message),{type:'err'});}
}

function renderDbSettings(){
  if(!$('db-pan'))return;
  show('db-online',FBMODE);show('db-local',!FBMODE);
  if(FBMODE)setOb('db-project',FIREBASE_CONFIG.projectId);
}
Object.assign(ACTIONS,{'db-migrate':fbMigrateLocal});
