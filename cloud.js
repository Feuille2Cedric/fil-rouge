import {validateState, readAttachment} from './storage.js?v=3';

const {url,key}=window.PERSONAL_SYNC_CONFIG;
const storageKey='personal-app-auth';
const client=window.supabase.createClient(url,key,{auth:{
  storageKey, persistSession:true,autoRefreshToken:true,detectSessionInUrl:false
}});
export const auth=client.auth;
export let user=null;
let ready=false;
let leaving=false;
const switched='La session a changé. Rechargez la page.';
const conflict='Ce fil a changé sur un autre appareil. Copiez votre saisie, fermez la fiche puis actualisez le fil avant de réessayer.';
const unavailable='Synchronisation impossible. Vérifiez la connexion et réessayez.';

function switchAccount(){
  if(leaving) return;
  leaving=true;
  // Retirer tout contenu du compte précédent avant de charger le suivant.
  document.body.replaceChildren();
  location.reload();
}
auth.onAuthStateChange((event,session)=>{
  if(ready && (session?.user?.id||null)!==(user?.id||null)) switchAccount();
});
window.addEventListener('storage',event=>{
  if(!ready||event.key!==storageKey) return;
  try {
    const next=JSON.parse(event.newValue||'null');
    if((next?.user?.id||null)!==(user?.id||null)) switchAccount();
  } catch { switchAccount(); }
});
window.addEventListener('pageshow',e=>{ if(e.persisted) switchAccount(); });

export async function connect(){
  const {data,error}=await auth.getSession();
  if(error) throw new Error('Impossible de vérifier la session de Mes Apps. Réessayez en ligne.');
  user=data.session?.user||null;
  ready=true;
  return user;
}

// Chaque requête reste rattachée au propriétaire initial, même en cas de changement
// de session dans un autre onglet pendant un transfert.
async function assertSession() {
  const {data,error}=await auth.getSession();
  if(error||!user||leaving||data.session?.user.id!==user.id) throw new Error(switched);
}
const files=client.storage.from('fil-rouge');
const table=()=>client.from('fil_rouge_state');
const fullPath=id=>user.id+'/'+id;
let revision=0;
let cache=new Map();
let busy=false;
export async function updated() {
  if(!user || busy) return false;
  const {data,error}=await table().select('revision').eq('owner_id',user.id).maybeSingle();
  if(error) throw new Error(unavailable);
  return !busy && (data?.revision??0)!==revision;
}

async function unpack(document) {
  if(!Array.isArray(document?.entries)) throw new Error('Fil distant non reconnu.');
  const next=new Map();
  const copy=document.entries.filter(e=>e.attachment);
  const workers=Array.from({length:Math.min(4,copy.length)},async()=>{
    while(copy.length){
      const entry=copy.shift();
      const {id,name,mime,size}=entry.attachment;
      if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)) throw new Error('Fichier distant invalide.');
      let file=cache.get(id);
      if(!file){
        const {data,error}=await files.download(fullPath(id));
        if(error || !data || data.size!==size) throw new Error('Impossible de charger une pièce jointe. Réessayez en ligne.');
        file=await readAttachment(new File([data],name,{type:mime}));
      }
      entry.attachment=file;
      next.set(id,file);
    }
  });
  await Promise.all(workers);
  const result=validateState(document);
  cache=next;
  return result;
}

export async function loadCloud(){
  if(busy) throw new Error('Fil en cours de synchronisation.');
  busy=true;
  try {
    await assertSession();
    const {data,error}=await table().select('revision,document').eq('owner_id',user.id).maybeSingle();
    if(error) throw new Error(unavailable);
    const result=data?await unpack(data.document):null;
    await assertSession();
    revision=data?.revision??0;
    return result;
  } finally {busy=false;}
}

function toBlob(file){
  const bytes=atob(file.data.split(',')[1]);
  const buffer=new Uint8Array(bytes.length);
  for(let i=0;i<bytes.length;i++) buffer[i]=bytes.charCodeAt(i);
  return new Blob([buffer],{type:file.mime});
}
async function discard(ids){
  if(!ids.length) return;
  try{
    await assertSession();
    const {error}=await files.remove(ids.map(fullPath));
    if(error) return 'Un fichier inutilisé n’a pas pu être retiré du stockage.';
  }catch{ return 'Nettoyage des fichiers à réessayer.'; }
}

export async function saveCloud(state) {
  if(busy) throw new Error('Fil en cours de synchronisation. Réessayez dans un instant.');
  busy=true;
  const added=[];
  let committing=false;
  try {
    const document=validateState(state);
    await assertSession();
    const next=new Map();
    const lookup=new Map([...cache].map(([id,f])=>[f.data,id]));
    for(const entry of document.entries) {
      const file=entry.attachment;
      if(!file) continue;
      const {name,mime,size}=file;
      let id=lookup.get(file.data);
      if(!id || (cache.get(id)||next.get(id))?.name!==name) {
        id=crypto.randomUUID();
        const {error}=await files.upload(fullPath(id),toBlob(file),{contentType:mime,upsert:false,cacheControl:'0'});
        if(error) throw new Error('Échec de l’envoi de la pièce jointe. Vérifiez la connexion et l’espace disponible.');
        added.push(id);
        lookup.set(file.data,id);
      }
      next.set(id,file);
      entry.attachment={id,name,mime,size};
    }
    await assertSession();
    const row={owner_id:user.id,revision:revision+1,document};
    committing=true;
    const request=revision===0?table().insert(row):table().update(row).eq('owner_id',user.id).eq('revision',revision);
    const {data,error}=await request.select('revision').maybeSingle();
    if(error) {
      if(error.code==='23505') {committing=false;throw new Error(conflict);}
      if(error.code==='23514') {committing=false;throw new Error('Le fil dépasse la limite de 10 Mo de texte. Les pièces jointes sont comptées séparément.');}
      throw new Error('Enregistrement non confirmé. Vérifiez la connexion, puis actualisez le fil.');
    }
    if(!data) {committing=false;throw new Error(conflict);}
    const obsolete=[...cache.keys()].filter(id=>!next.has(id));
    revision=data.revision;
    cache=next;
    return await discard(obsolete);
  } catch(error) {
    // Une coupure après le départ de la requête rend son résultat incertain.
    // Ne jamais supprimer des fichiers potentiellement déjà référencés.
    if(!committing) await discard(added);
    throw error;
  } finally {busy=false;}
}
