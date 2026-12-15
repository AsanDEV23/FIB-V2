// Orga-Portal · Discord-Login-Dienst für den Online-Modus (Cloudflare Worker)
//
// Wird nur gebraucht, wenn das Portal mit Firebase läuft UND die Anmeldung mit
// Discord genutzt werden soll. Ablauf:
//   1. Die Seite schickt das Discord-Zugriffstoken (POST {accessToken}).
//   2. Der Dienst fragt Discord selbst, wem das Token gehört (Discord-ID).
//   3. Er liest in Firestore discord/<id> → Kennung und login/<kennung> → Schlüssel.
//   4. Er stellt ein Firebase-Anmeldetoken (Custom Token) mit den Claims
//      pu = Kennung, pk = Login-Schlüssel aus. Die Firestore-Regeln prüfen beides.
//
// Einrichtung: siehe SETUP.md, Abschnitt „Discord-Login“. Benötigte Einstellungen
// (Cloudflare → Worker → Settings → Variables):
//   FIREBASE_PROJECT_ID   z. B. orga-portal-12345
//   SA_CLIENT_EMAIL       client_email aus der Dienstkonto-JSON-Datei
//   SA_PRIVATE_KEY        private_key aus der JSON-Datei  (als „Secret“ anlegen!)
//   ALLOWED_ORIGIN        https://asandev23.github.io

const IDT_AUD='https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit';

export default{
  async fetch(req,env){
    const origin=req.headers.get('Origin')||'';
    const allowed=(env.ALLOWED_ORIGIN||'').split(',').map(s=>s.trim()).filter(Boolean);
    const okOrigin=allowed.includes(origin);
    const cors={'Access-Control-Allow-Origin':okOrigin?origin:(allowed[0]||''),'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Vary':'Origin'};
    const json=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{...cors,'Content-Type':'application/json'}});
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
    if(req.method!=='POST')return json({error:'method'},405);
    if(!okOrigin)return json({error:'origin'},403);
    try{
      const body=await req.json().catch(()=>({}));
      const token=typeof body.accessToken==='string'?body.accessToken:'';
      if(!token||token.length>200)return json({error:'invalid-token'},400);

      // 2. Discord fragen, wem das Token gehört
      const dr=await fetch('https://discord.com/api/v10/users/@me',{headers:{Authorization:'Bearer '+token}});
      if(!dr.ok)return json({error:'invalid-token'},401);
      const du=await dr.json();
      const id=String(du.id||'');
      if(!/^\d{17,20}$/.test(id))return json({error:'invalid-token'},401);

      // 3. Verknüpfung und Login-Schlüssel lesen
      const gtoken=await googleAccessToken(env);
      const link=await fsGet(env,gtoken,'discord/'+id);
      const u=link&&link.u&&link.u.stringValue;
      if(!u||!/^[a-z0-9._-]{3,32}$/.test(u))return json({error:'not-linked'},404);
      const login=await fsGet(env,gtoken,'login/'+u);
      const key=login&&login.key&&login.key.stringValue;
      if(!key)return json({error:'not-linked'},404);
      if(login.mustChange&&login.mustChange.booleanValue)return json({error:'must-change'},403);

      // 4. Firebase-Anmeldetoken ausstellen
      const now=Math.floor(Date.now()/1000);
      const custom=await signJwt(env,{iss:env.SA_CLIENT_EMAIL,sub:env.SA_CLIENT_EMAIL,aud:IDT_AUD,iat:now,exp:now+3600,uid:'discord-'+id,claims:{pu:u,pk:key}});
      return json({token:custom,username:u});
    }catch(e){
      console.error(e);
      return json({error:'server'},500);
    }
  }
};

// ---------- Google-Dienstkonto ----------
let _gcache={token:'',exp:0};
async function googleAccessToken(env){
  const now=Math.floor(Date.now()/1000);
  if(_gcache.token&&_gcache.exp-60>now)return _gcache.token;
  const assertion=await signJwt(env,{iss:env.SA_CLIENT_EMAIL,scope:'https://www.googleapis.com/auth/datastore',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600});
  const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})});
  if(!r.ok)throw new Error('Google-Token: '+r.status+' '+await r.text());
  const j=await r.json();
  _gcache={token:j.access_token,exp:now+(j.expires_in||3600)};
  return j.access_token;
}
async function fsGet(env,gtoken,path){
  const url=`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${path}`;
  const r=await fetch(url,{headers:{Authorization:'Bearer '+gtoken}});
  if(r.status===404)return null;
  if(!r.ok)throw new Error('Firestore: '+r.status+' '+await r.text());
  return (await r.json()).fields||{};
}

// ---------- JWT (RS256) mit WebCrypto ----------
let _keyPromise=null;
function importKey(env){
  if(!_keyPromise){
    const pem=String(env.SA_PRIVATE_KEY||'').replace(/\\n/g,'\n').replace(/-----[^-]+-----/g,'').replace(/\s+/g,'');
    const der=Uint8Array.from(atob(pem),c=>c.charCodeAt(0));
    _keyPromise=crypto.subtle.importKey('pkcs8',der,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
  }
  return _keyPromise;
}
function b64url(data){
  const bytes=typeof data==='string'?new TextEncoder().encode(data):new Uint8Array(data);
  let s='';bytes.forEach(b=>{s+=String.fromCharCode(b);});
  return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
async function signJwt(env,payload){
  const head=b64url(JSON.stringify({alg:'RS256',typ:'JWT'}))+'.'+b64url(JSON.stringify(payload));
  const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',await importKey(env),new TextEncoder().encode(head));
  return head+'.'+b64url(sig);
}
