// Lokaler Demo-Speicher: Authentifizierung und Daten bleiben in diesem Browser.
// Dies ist keine serverseitige Anmeldung und schützt keine sensiblen Daten vor
// Personen mit Zugriff auf das Gerät oder die Entwicklerwerkzeuge.
// Pro Orga getrennt (Präfix = Orga-ID, z. B. fib_local_db_v1 / lspd_local_db_v1)
const LOCAL_DB_KEY=`${ORG_PREFIX}_local_db_v1`;
const LOCAL_AUTH_KEY=`${ORG_PREFIX}_local_auth_v1`;
const LOCAL_SESSION_KEY=`${ORG_PREFIX}_local_session_v1`;
const LOCAL={ready:false,app:null,db:{},auth:{currentUser:null},secAuth:{currentUser:null},storeApi:{},authApi:{}};
const _localListeners=new Map(),_authListeners=new Map();
const _DELETE={__localDeleteField:true};
// Fehlender Eintrag -> fallback. Beschädigte Daten werfen absichtlich einen Fehler,
// damit nie ein leerer Stand über vorhandene Konten geschrieben wird.
function _read(key,fallback){const raw=localStorage.getItem(key);if(raw==null)return fallback;return JSON.parse(raw)||fallback;}
// Vor jedem Zugriff den aktuellen Stand laden: ein anderer Tab kann ihn geändert haben.
function _refresh(){LOCAL.db=_read(LOCAL_DB_KEY,{});LOCAL._authUsers=_read(LOCAL_AUTH_KEY,{});}
function _write(key,value){localStorage.setItem(key,JSON.stringify(value));}
function _clone(v){return v===undefined?undefined:JSON.parse(JSON.stringify(v));}
function _err(code,message){const e=new Error(message||code);e.code=code;return e;}
function _notify(ref){for(const fn of _localListeners.get(ref.col+'/'+ref.id)||[])fn(_snapshot(ref));}
function _snapshot(ref){const exists=!!(LOCAL.db[ref.col]&&Object.prototype.hasOwnProperty.call(LOCAL.db[ref.col],ref.id));return{exists:()=>exists,id:ref.id,data:()=>exists?_clone(LOCAL.db[ref.col][ref.id]):undefined};}
function _authNotify(auth){for(const fn of _authListeners.get(auth)||[])fn(auth.currentUser);}
function _saveAuth(){_write(LOCAL_AUTH_KEY,LOCAL._authUsers||{});}
const _PBKDF2_ITER=210000;
function _hex(buf){return Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,'0')).join('');}
function _unhex(h){return new Uint8Array((h.match(/../g)||[]).map(x=>parseInt(x,16)));}
// Altes Verfahren (SHA-256 ohne Salt) – nur noch zum Prüfen bestehender Passwörter.
async function _legacyHash(password){return _hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(password)));}
async function _pbkdf2(password,saltHex,iter){
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
  return _hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:_unhex(saltHex),iterations:iter},key,256));
}
async function _makePasswordRecord(password){
  const salt=_hex(crypto.getRandomValues(new Uint8Array(16)));
  return{algo:'pbkdf2-sha256',salt,iter:_PBKDF2_ITER,passwordHash:await _pbkdf2(password,salt,_PBKDF2_ITER),pwAt:Date.now()};
}
function _sameHash(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
async function _verifyPassword(rec,password){
  if(!rec)return false;
  if(rec.algo==='pbkdf2-sha256')return _sameHash(rec.passwordHash,await _pbkdf2(password,rec.salt,rec.iter||_PBKDF2_ITER));
  return _sameHash(rec.passwordHash,await _legacyHash(password));
}
// Nach erfolgreicher Anmeldung altes Hash-Format durch PBKDF2 ersetzen.
async function _upgradePasswordRecord(email,password){
  const rec=LOCAL._authUsers[email];if(!rec||rec.algo==='pbkdf2-sha256')return;
  const fresh=await _makePasswordRecord(password);_refresh();
  if(LOCAL._authUsers[email]){LOCAL._authUsers[email]={...LOCAL._authUsers[email],...fresh};_saveAuth();}
}
function _authContext(auth){return auth===LOCAL.secAuth?LOCAL.secAuth:LOCAL.auth;}
// Konto-Datensätze bekommen einen Zeitstempel – damit gewinnt beim Admin-Abgleich die neueste Fassung
function _stamp(col,data){return col==='fib_users'&&data&&typeof data==='object'?{...data,syncAt:Date.now()}:data;}
function _merge(oldData,newData){const out={...(oldData||{})};for(const [k,v] of Object.entries(newData||{})){if(v&&v.__localDeleteField)delete out[k];else out[k]=v;}return out;}
function initLocalMode(){if(FBMODE)return initFirebaseMode();if(LOCAL.ready)return Promise.resolve(true);LOCAL.db=_read(LOCAL_DB_KEY,{});LOCAL._authUsers=_read(LOCAL_AUTH_KEY,{});LOCAL.storeApi={
 doc:(_db,col,id)=>({col,id}),collection:(_db,col)=>({col}),
 getDoc:async ref=>{_refresh();return _snapshot(ref);},
 getDocs:async col=>(_refresh(),{forEach:fn=>Object.entries(LOCAL.db[col.col]||{}).forEach(([id,data])=>fn({id,data:()=>_clone(data)}))}),
 setDoc:async(ref,data,opts={})=>{_refresh();LOCAL.db[ref.col]??={};data=_stamp(ref.col,data);LOCAL.db[ref.col][ref.id]=opts.merge?_merge(LOCAL.db[ref.col][ref.id],data):_clone(data);_write(LOCAL_DB_KEY,LOCAL.db);_notify(ref);},
 updateDoc:async(ref,data)=>{_refresh();if(!LOCAL.db[ref.col]||!Object.hasOwn(LOCAL.db[ref.col],ref.id))throw _err('not-found','Dokument nicht gefunden');LOCAL.db[ref.col][ref.id]=_merge(LOCAL.db[ref.col][ref.id],_stamp(ref.col,data));_write(LOCAL_DB_KEY,LOCAL.db);_notify(ref);},
 deleteDoc:async ref=>{_refresh();if(LOCAL.db[ref.col])delete LOCAL.db[ref.col][ref.id];_write(LOCAL_DB_KEY,LOCAL.db);_notify(ref);},
 deleteField:()=>_DELETE,
 onSnapshot:(ref,next,error)=>{const k=ref.col+'/'+ref.id;const list=_localListeners.get(k)||[];list.push(next);_localListeners.set(k,list);queueMicrotask(()=>{try{next(_snapshot(ref));}catch(e){if(error)error(e);}});return()=>_localListeners.set(k,(_localListeners.get(k)||[]).filter(f=>f!==next));},
 writeBatch:()=>{
  const ops=[];
  return {
   set:(ref,data,opts={})=>{ops.push({type:'set',ref,data:_stamp(ref.col,data),opts});},
   delete:ref=>{ops.push({type:'delete',ref});},
   commit:async()=>{
    _refresh();
    for(const op of ops){
     LOCAL.db[op.ref.col]??={};
     if(op.type==='delete')delete LOCAL.db[op.ref.col][op.ref.id];
     else LOCAL.db[op.ref.col][op.ref.id]=op.opts.merge?_merge(LOCAL.db[op.ref.col][op.ref.id],op.data):_clone(op.data);
    }
    _write(LOCAL_DB_KEY,LOCAL.db);
    ops.forEach(op=>_notify(op.ref));
   }
  };
 },
 };
 LOCAL.storeApi.runTransaction=async(_db,work)=>{const ops=[];const tx={get:async ref=>_snapshot(ref),set:(ref,data)=>{ops.push({ref,data});}};const result=await work(tx);_refresh();for(const op of ops){LOCAL.db[op.ref.col]??={};LOCAL.db[op.ref.col][op.ref.id]=_clone(op.data);}if(ops.length){_write(LOCAL_DB_KEY,LOCAL.db);ops.forEach(op=>_notify(op.ref));}return result;};
 const api={
  createUserWithEmailAndPassword:async(auth,email,password)=>{const ctx=_authContext(auth);const rec=await _makePasswordRecord(password);_refresh();if(LOCAL._authUsers[email])throw _err('auth/email-already-in-use');LOCAL._authUsers[email]=rec;_saveAuth();ctx.currentUser={email};if(ctx===LOCAL.auth)localStorage.setItem(LOCAL_SESSION_KEY,email);_authNotify(ctx);return{user:ctx.currentUser};},
  signInWithEmailAndPassword:async(auth,email,password)=>{_refresh();const ctx=_authContext(auth),rec=LOCAL._authUsers[email];if(!await _verifyPassword(rec,password))throw _err('auth/invalid-credential');await _upgradePasswordRecord(email,password);ctx.currentUser={email};if(ctx===LOCAL.auth)localStorage.setItem(LOCAL_SESSION_KEY,email);_authNotify(ctx);return{user:ctx.currentUser};},
  signOut:async auth=>{const ctx=_authContext(auth);ctx.currentUser=null;if(ctx===LOCAL.auth)localStorage.removeItem(LOCAL_SESSION_KEY);_authNotify(ctx);},
  onAuthStateChanged:(auth,fn)=>{const ctx=_authContext(auth),list=_authListeners.get(ctx)||[];list.push(fn);_authListeners.set(ctx,list);queueMicrotask(()=>fn(ctx.currentUser));return()=>_authListeners.set(ctx,(_authListeners.get(ctx)||[]).filter(f=>f!==fn));},
  updatePassword:async(user,password)=>{const fresh=await _makePasswordRecord(password);_refresh();if(!user||!LOCAL._authUsers[user.email])throw _err('auth/no-current-user');LOCAL._authUsers[user.email]={...LOCAL._authUsers[user.email],...fresh};_saveAuth();},
  EmailAuthProvider:{credential:(email,password)=>({email,password})},
  reauthenticateWithCredential:async(user,cred)=>{_refresh();const rec=LOCAL._authUsers[cred.email];if(!user||!await _verifyPassword(rec,cred.password))throw _err('auth/invalid-credential');return{user};}
 };
 LOCAL.authApi=api;
 const email=localStorage.getItem(LOCAL_SESSION_KEY);if(email&&LOCAL._authUsers[email])LOCAL.auth.currentUser={email};
 LOCAL.ready=true;return Promise.resolve(true);
}
// Änderungen aus anderen Tabs: Daten neu laden, offene Listener benachrichtigen,
// Abmeldung bzw. Kontowechsel übernehmen.
window.addEventListener('storage',e=>{
 if(FBMODE||!LOCAL.ready||e.storageArea!==localStorage)return;
 if(e.key===LOCAL_DB_KEY||e.key===LOCAL_AUTH_KEY||e.key===null){
  try{_refresh();}catch(err){console.error('Lokale Konten nicht lesbar',err);return;}
  for(const k of _localListeners.keys()){const i=k.indexOf('/');_notify({col:k.slice(0,i),id:k.slice(i+1)});}
 }
 if(e.key===LOCAL_SESSION_KEY||e.key===null){
  const email=localStorage.getItem(LOCAL_SESSION_KEY),cur=LOCAL.auth.currentUser&&LOCAL.auth.currentUser.email;
  if(!email&&cur){LOCAL.auth.currentUser=null;_authNotify(LOCAL.auth);}
  else if(email&&email!==cur)location.reload();
 }
});
// Lokale Sitzung für einen bestehenden Login setzen (Discord-Anmeldung im lokalen Modus)
function localSignInAs(email){_refresh();if(!LOCAL._authUsers[email])throw _err('auth/user-not-found');LOCAL.auth.currentUser={email};localStorage.setItem(LOCAL_SESSION_KEY,email);_authNotify(LOCAL.auth);}
function localDoc(col,id){return LOCAL.storeApi.doc(LOCAL.db,col,id);}
function localLoginAddress(username,key){return `${username}+${key}@${FBMODE?(FIREBASE_CONFIG.authDomain||FIREBASE_CONFIG.projectId+'.firebaseapp.com'):'fib.local'}`;}
function usernameFromLocalAddress(user){const local=(user&&user.email||'').split('@')[0]||'';const [username,key]=local.split('+');return{username:(username||'').toLowerCase(),key:key||''};}
function newLocalKey(){return Array.from(crypto.getRandomValues(new Uint8Array(8)),b=>b.toString(16).padStart(2,'0')).join('');}
function isPermissionError(e){return !!(e&&e.code==='permission-denied');}









// ===================== GLOBALE ADMINS (alle Orgas) =====================
// Jedes Konto mit der Rolle "admin" gilt in allen Orgas. Beim Laden der Seite wird
// je Kennung die neueste Fassung (Konto oder Passwort) in alle Orgas übertragen.
// Wurde einem Admin die Rolle in der neuesten Fassung entzogen, verliert er sie überall.
function _orgStores(){
  return ORG_LIST.map(o=>({id:o.id,dbKey:`${o.id}_local_db_v1`,authKey:`${o.id}_local_auth_v1`,
    db:_read(`${o.id}_local_db_v1`,{}),auth:_read(`${o.id}_local_auth_v1`,{})}));
}
function _loginEmail(username,key){return `${username}+${key}@fib.local`;}
function portalSyncAdmins(){if(FBMODE)return;
  let stores;
  try{stores=_orgStores();}catch(e){console.warn('Admin-Abgleich übersprungen (Daten nicht lesbar)',e);return;}
  const names=new Set();
  stores.forEach(st=>Object.entries((st.db.fib_users)||{}).forEach(([u,acc])=>{if((acc.roles||[]).includes('admin'))names.add(u);}));
  const changed=new Set();
  names.forEach(u=>{
    // neueste Fassung über alle Orgas suchen
    let best=null;
    stores.forEach(st=>{
      const acc=(st.db.fib_users||{})[u];if(!acc)return;
      const rec=st.auth[_loginEmail(u,acc.authKey)];
      const ver=Math.max(acc.syncAt||0,(rec&&rec.pwAt)||0);
      if(!best||ver>best.ver)best={st,acc,rec,ver};
    });
    if(!best)return;
    const isAdmin=(best.acc.roles||[]).includes('admin');
    stores.forEach(st=>{
      if(st===best.st)return;
      const acc=(st.db.fib_users||{})[u];
      if(!isAdmin){
        // Admin-Rolle wurde entzogen: in den anderen Orgas ebenfalls entfernen
        if(acc&&(acc.roles||[]).includes('admin')){
          acc.roles=acc.roles.filter(r=>r!=='admin');
          if(!acc.roles.length){delete st.db.fib_users[u];if(st.db.fib_login)delete st.db.fib_login[u];}
          changed.add(st);
        }
        return;
      }
      const email=_loginEmail(u,best.acc.authKey);
      const same=acc&&acc.authKey===best.acc.authKey&&JSON.stringify(acc.roles)===JSON.stringify(best.acc.roles)&&!!acc.mustChange===!!best.acc.mustChange
        &&best.rec&&st.auth[email]&&st.auth[email].passwordHash===best.rec.passwordHash;
      if(same)return;
      st.db.fib_users=st.db.fib_users||{};st.db.fib_login=st.db.fib_login||{};st.db.fib_meta=st.db.fib_meta||{};
      st.db.fib_users[u]={...(acc||{}),...best.acc};
      st.db.fib_login[u]={key:best.acc.authKey};
      if(best.rec)st.auth[email]={...best.rec};
      const prof=(best.st.db.fib_profiles||{})[u];
      if(prof&&!(st.db.fib_profiles||{})[u]){st.db.fib_profiles=st.db.fib_profiles||{};st.db.fib_profiles[u]={...prof};}
      if(!st.db.fib_meta.bootstrap)st.db.fib_meta.bootstrap={by:u,at:Date.now(),global:true};
      changed.add(st);
    });
  });
  changed.forEach(st=>{try{_write(st.dbKey,st.db);_write(st.authKey,st.auth);}catch(e){console.error('Admin-Abgleich: Speichern fehlgeschlagen',st.id,e);}});
}
// Globalen Admin aus allen Orgas löschen
function portalDeleteAdminEverywhere(username){if(FBMODE)return fbDeleteAdminEverywhere(username);
  _orgStores().forEach(st=>{
    if(!(st.db.fib_users||{})[username])return;
    delete st.db.fib_users[username];
    if(st.db.fib_login)delete st.db.fib_login[username];
    if(st.db.fib_profiles)delete st.db.fib_profiles[username];
    _write(st.dbKey,st.db);
  });
}
// Beim Orga-Wechsel als Admin angemeldet bleiben
function portalCarrySession(targetOrg){if(FBMODE)return;
  try{
    const email=localStorage.getItem(LOCAL_SESSION_KEY);if(!email)return;
    const acc=((LOCAL.db.fib_users)||{})[email.split('+')[0]];
    if(acc&&(acc.roles||[]).includes('admin')&&!acc.mustChange)localStorage.setItem(`${targetOrg}_local_session_v1`,email);
  }catch(e){}
}
