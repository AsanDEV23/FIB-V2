// Orga-Portal · Anmeldung mit Discord
//
// Zusätzlich zur Anmeldung mit Zugangskennung + Passwort. Ein Discord-Account muss
// vorher mit einem Portal-Account verknüpft werden – selbst unter „Mein Profil“
// (nach normaler Anmeldung) oder durch einen Admin (Discord-ID eintragen).
//
// Ablauf: Discord OAuth2 (nur Scope „identify“) → zurück auf diese Seite mit einem
// Zugriffstoken im #-Teil der Adresse → Discord-ID ermitteln → verknüpften Account
// anmelden.
//   Lokal:  Verknüpfungen in <orga>_discord im Browser-Speicher (Demo-Betrieb).
//   Online: Verknüpfungen in Firestore discord/<id>. Die eigentliche Anmeldung macht
//           der Login-Dienst (worker/discord-login.js): Er prüft das Discord-Token
//           selbst und stellt ein Firebase-Anmeldetoken aus. Ohne ihn könnte jeder
//           eine fremde Discord-ID vortäuschen.

const DISCORD_ID_RE=/^\d{17,20}$/;
const DC_STATE_KEY='portal_dc_state';
let _dcLoginError='';     // Fehlermeldung für den Login-Bildschirm nach der Rückkehr
let _dcPendingLink=null;  // Discord-Token zum Verknüpfen nach dem Login

function discordEnabled(){
  const c=typeof DISCORD_CONFIG!=='undefined'&&DISCORD_CONFIG;
  return !!(c&&c.clientId&&(!FBMODE||c.loginUrl));
}
function discordRedirectUri(){return location.origin+location.pathname;}

// Zu Discord weiterleiten. mode: 'login' | 'link'
function discordStart(mode){
  if(!discordEnabled())return;
  const state=newLocalKey()+newLocalKey();
  try{sessionStorage.setItem(DC_STATE_KEY,JSON.stringify({state,mode,org:ORG.id,at:Date.now()}));}catch(e){}
  const q=new URLSearchParams({client_id:DISCORD_CONFIG.clientId,response_type:'token',scope:'identify',redirect_uri:discordRedirectUri(),state,prompt:'none'});
  location.href='https://discord.com/oauth2/authorize?'+q.toString();
}

// Rückkehr von Discord auswerten (einmalig beim Start). Liefert {mode, token} | {mode, error} | null
function discordTakeRedirect(){
  const h=location.hash||'';
  if(!/[#&](access_token|error)=/.test(h))return null;
  const p=new URLSearchParams(h.slice(1));
  history.replaceState(null,'',location.pathname+location.search);   // Token nicht in der Adresse lassen
  let saved=null;
  try{saved=JSON.parse(sessionStorage.getItem(DC_STATE_KEY)||'null');sessionStorage.removeItem(DC_STATE_KEY);}catch(e){}
  if(!saved||!p.get('state')||p.get('state')!==saved.state||Date.now()-saved.at>15*60*1000)
    return{mode:'login',error:'Die Discord-Anmeldung ist abgelaufen oder ungültig. Bitte erneut versuchen.'};
  if(p.get('error'))return{mode:saved.mode,error:p.get('error')==='access_denied'?'Discord-Anmeldung abgebrochen.':'Discord meldet einen Fehler: '+(p.get('error_description')||p.get('error'))};
  return{mode:saved.mode,token:p.get('access_token')};
}

async function discordFetchUser(token){
  let r;
  try{r=await fetch('https://discord.com/api/v10/users/@me',{headers:{Authorization:'Bearer '+token}});}
  catch(e){throw new Error('Discord ist nicht erreichbar. Bitte später erneut versuchen.');}
  if(!r.ok)throw new Error('Discord hat die Anmeldung nicht bestätigt. Bitte erneut versuchen.');
  const u=await r.json();
  if(!u||!DISCORD_ID_RE.test(String(u.id||'')))throw new Error('Unerwartete Antwort von Discord.');
  const avatar=u.avatar&&/^[a-f0-9_]+$/i.test(u.avatar)?`https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=256`:'';
  return{id:String(u.id),name:String(u.global_name||u.username||''),avatar};
}

// ---------- Verknüpfungen speichern ----------
function _dcLocalKey(org){return (org||ORG_PREFIX)+'_discord';}
function _dcLocalRead(org){try{return JSON.parse(localStorage.getItem(_dcLocalKey(org))||'{}')||{};}catch(e){return{};}}
function _dcLocalWrite(map,org){localStorage.setItem(_dcLocalKey(org),JSON.stringify(map));}

async function dcFind(id){
  if(FBMODE){const s=await FBX.fs.getDoc(fbDoc('discord/'+id));return s.exists()?s.data():null;}
  return _dcLocalRead()[id]||null;
}
async function dcLinksOf(username){
  if(FBMODE){
    const q=FBX.fs.query(fbCol('discord'),FBX.fs.where('u','==',username));
    const out=[];(await FBX.fs.getDocs(q)).forEach(d=>out.push({id:d.id,...d.data()}));return out;
  }
  return Object.entries(_dcLocalRead()).filter(([,v])=>v.u===username).map(([id,v])=>({id,...v}));
}
// isAdminAcc: lokal gelten Admins in allen Orgas → Verknüpfung überall speichern
async function dcSetLink(id,username,name,isAdminAcc){
  const rec={u:username,name:name||'',at:Date.now()};
  if(FBMODE){await FBX.fs.setDoc(fbDoc('discord/'+id),rec);return;}
  const orgs=isAdminAcc?ORG_LIST.map(o=>o.id):[ORG_PREFIX];
  orgs.forEach(o=>{const m=_dcLocalRead(o);m[id]=rec;_dcLocalWrite(m,o);});
}
async function dcRemoveLink(id,isAdminAcc){
  if(FBMODE){await FBX.fs.deleteDoc(fbDoc('discord/'+id));return;}
  const orgs=isAdminAcc?ORG_LIST.map(o=>o.id):[ORG_PREFIX];
  orgs.forEach(o=>{const m=_dcLocalRead(o);delete m[id];_dcLocalWrite(m,o);});
}

// ---------- Anmeldung ----------
async function discordLogin(token){
  const dc=await discordFetchUser(token);
  if(FBMODE){
    let r,j={};
    try{
      r=await fetch(DISCORD_CONFIG.loginUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({accessToken:token})});
      j=await r.json().catch(()=>({}));
    }catch(e){throw new Error('Der Discord-Login-Dienst ist nicht erreichbar.');}
    if(!r.ok||!j.token)throw new Error(_dcErrorText(j.error,dc));
    try{localStorage.setItem('portal_login_via','discord');}catch(_){}
    await LOCAL.authApi.signInWithCustomToken(LOCAL.auth,j.token);
    auditLog('login','Angemeldet (Discord)',j.username||'');
    return;
  }
  const link=await dcFind(dc.id);
  if(!link)throw new Error(_dcErrorText('not-linked',dc));
  const acc=await loadAccount(link.u);
  if(!acc||acc.disabled||!acc.authKey)throw new Error(_dcErrorText('no-access',dc));
  if(acc.mustChange)throw new Error(_dcErrorText('must-change',dc));
  try{localStorage.setItem('portal_login_via','discord');}catch(_){}
  localSignInAs(localLoginAddress(link.u,acc.authKey));
  auditLog('login','Angemeldet (Discord)',link.u);
}
function _dcErrorText(code,dc){
  const who=dc&&dc.name?`„${dc.name}“`:'Dieser Discord-Account';
  switch(code){
    case 'not-linked':return `${who} ist mit keinem Portal-Account verknüpft. Melde dich einmal mit Zugangskennung und Passwort an und verknüpfe Discord unter „Mein Profil“ – oder bitte einen Admin darum.`;
    case 'must-change':return 'Bitte melde dich einmal mit Zugangskennung und dem temporären Passwort an und lege ein eigenes Passwort fest. Danach klappt auch Discord.';
    case 'no-access':return `${who} ist verknüpft, aber der Account hat keinen Zugang zu ${ORG.short}.`;
    case 'invalid-token':return 'Discord hat die Anmeldung nicht bestätigt. Bitte erneut versuchen.';
    default:return 'Discord-Anmeldung fehlgeschlagen'+(code?` (${code})`:'')+'.';
  }
}

// Beim Start aufrufen, bevor der Anmeldestatus überwacht wird
async function discordHandleReturn(){
  const r=discordTakeRedirect();
  if(!r)return;
  if(r.error){if(r.mode==='link')showToast(r.error,{type:'err'});else _dcLoginError=r.error;return;}
  if(r.mode==='link'){_dcPendingLink=r.token;return;}
  try{await discordLogin(r.token);}
  catch(e){console.warn('Discord-Login',e);_dcLoginError=e.message||String(e);}
}

// Nach erfolgreichem Login: ausstehende Verknüpfung abschließen
async function discordAfterLogin(){
  if(!_dcPendingLink)return;
  const token=_dcPendingLink;_dcPendingLink=null;
  try{
    const dc=await discordFetchUser(token);
    const ex=await dcFind(dc.id);
    if(ex&&ex.u!==currentUser){uiAlert(`Dieser Discord-Account („${dc.name}“) ist bereits mit dem Account „${ex.u}“ verknüpft. Ein Admin kann das ändern.`);return;}
    await dcSetLink(dc.id,currentUser,dc.name,hasRole('admin'));
    // Discord-Profilbild und -Name übernehmen, solange nichts Eigenes eingetragen ist
    const upd={};
    if(dc.avatar&&!currentProfile.photo)upd.photo=dc.avatar;
    if(dc.name&&!currentProfile.name)upd.name=dc.name;
    if(Object.keys(upd).length){try{await saveProfile(currentUser,upd);Object.assign(currentProfile,upd);currentName=currentProfile.name||currentUser;applyRoleVisibility();}catch(e){console.warn('Profilbild',e);}}
    auditLog('account',`Discord „${dc.name}“ (${dc.id}) verknüpft`);
    showToast('Discord verknüpft – du kannst dich jetzt auch mit Discord anmelden');
    sv('profil');
  }catch(e){console.error('Discord verknüpfen',e);uiAlert('Discord konnte nicht verknüpft werden: '+(e.message||e.code||e));}
}

// ---------- Oberfläche ----------
function discordUpdateLoginUi(){
  const on=discordEnabled()&&_authMode!=='bootstrap';
  show('dc-login-wrap',on);
  if(_dcLoginError){loginError(_dcLoginError);_dcLoginError='';}
}
async function discordRenderMyProfile(){
  const btn=$('mp-dc-btn');if(btn)btn.hidden=!discordEnabled();
  const box=$('mp-info');if(!box||!currentUser||!discordEnabled())return;
  let links=[];
  try{links=await dcLinksOf(currentUser);}catch(e){console.warn('Discord-Verknüpfung',e);return;}
  box.querySelectorAll('.dc-row').forEach(el=>el.remove());
  box.insertAdjacentHTML('beforeend',links.length
    ?links.map(l=>`<div class="profile-info-row dc-row"><i class="ti ti-brand-discord"></i> ${esc(l.name||l.id)} <span class="muted small">verknüpft</span> <button class="btn sm ghost" data-action="dc-unlink" data-arg="${esc(l.id)}">Trennen</button></div>`).join('')
    :'<div class="profile-info-row dc-row muted"><i class="ti ti-brand-discord"></i> Discord nicht verknüpft</div>');
}
async function discordUnlinkOwn(id){
  if(!await uiConfirm('Discord-Verknüpfung trennen? Danach ist die Anmeldung nur noch mit Zugangskennung und Passwort möglich.',{title:'Discord trennen',okText:'Trennen',danger:true}))return;
  try{await dcRemoveLink(id,hasRole('admin'));auditLog('account',`Discord-Verknüpfung (${id}) getrennt`);showToast('Discord getrennt');discordRenderMyProfile();}
  catch(e){console.error(e);showToast('Trennen fehlgeschlagen',{type:'err'});}
}
// Admin: Discord-ID für einen Account eintragen oder entfernen
async function discordAdminLink(){
  const u=_pmUser;if(!u)return;
  let links=[];try{links=await dcLinksOf(u.username);}catch(e){}
  const cur=links[0]?links[0].id:'';
  const v=await uiPrompt(`Discord-ID für „${u.username}“ (17–20 Ziffern). Leer lassen, um die Verknüpfung zu entfernen. So findest du die ID: Discord → Einstellungen → Erweitert → Entwicklermodus an, dann Rechtsklick auf die Person → „Benutzer-ID kopieren“.`,{title:'Discord verknüpfen',value:cur,okText:'Speichern'});
  if(v===null)return;
  const id=v.trim();
  const isAdm=(u.roles||[]).includes('admin');
  try{
    if(!id){for(const l of links)await dcRemoveLink(l.id,isAdm);auditLog('account',`Discord-Verknüpfung von „${u.username}“ entfernt`);showToast('Verknüpfung entfernt');}
    else{
      if(!DISCORD_ID_RE.test(id)){uiAlert('Ungültige Discord-ID – erwartet werden 17–20 Ziffern.');return;}
      const ex=await dcFind(id);
      if(ex&&ex.u!==u.username&&!await uiConfirm(`Diese Discord-ID ist bereits mit „${ex.u}“ verknüpft. Verknüpfung auf „${u.username}“ umstellen?`,{title:'Discord verknüpfen',okText:'Umstellen'}))return;
      for(const l of links)if(l.id!==id)await dcRemoveLink(l.id,isAdm);
      await dcSetLink(id,u.username,(ex&&ex.u===u.username&&ex.name)||'',isAdm);
      auditLog('account',`Discord-ID ${id} mit „${u.username}“ verknüpft`);showToast('Discord verknüpft');
    }
    discordRenderPm();
  }catch(e){console.error('discordAdminLink',e);uiAlert('Speichern fehlgeschlagen: '+(e.code||e.message));}
}
async function discordRenderPm(){
  const btn=$('pm-dc-btn');if(btn)btn.hidden=!discordEnabled();
  const u=_pmUser,box=$('pm-info');if(!u||!box||!discordEnabled())return;
  let links=[];try{links=await dcLinksOf(u.username);}catch(e){return;}
  box.querySelectorAll('.dc-row').forEach(el=>el.remove());
  box.insertAdjacentHTML('beforeend',`<div class="profile-info-row dc-row${links.length?'':' muted'}"><i class="ti ti-brand-discord"></i> ${links.length?links.map(l=>esc(l.name||l.id)).join(', '):'Discord nicht verknüpft'}</div>`);
}

Object.assign(ACTIONS,{
  'dc-login':()=>discordStart('login'),
  'dc-link':()=>discordStart('link'),
  'dc-unlink':id=>discordUnlinkOwn(id),
  'dc-admin-link':discordAdminLink
});
