import {caption,showSources,explore,face} from './research.js';
import { loadState, saveState, readBackup, exportBackup } from './storage.js?v=4';
import { cleanFeed, day } from './examples.js?v=2';
import { $, $$, icon, ib, types, esc, dot, pill, plural, typeMark, sourceOf, titleOf, searchEntry, shortDate } from './ui.js?v=4';
import { modal, dismiss, message, ask, topDialog, closeAll } from './dialogs.js?v=4';
import { makeEditor } from './editor.js?v=4';
import { preview, network, resizeNetwork, edges } from './graph.js?v=5';
import { connect, user, updated, loadCloud, saveCloud } from './cloud.js?v=4';
import { accountButton, showAccount } from './account.js?v=4';

let state, view='all', topicId='', filter='', sort='recent', query='', limit=25, focus='', saving=false;
const entryOf=id=>state.entries.find(e=>e.id===id);
const topicOf=id=>state.topics.find(t=>t.id===id);
const active=()=>state.entries.filter(e=>!e.archived);
const menu={
  all:['Mon fil','rows-3'], graph:['Hub des liens','waypoints'],
  favorite:['Favoris','star'], verify:['À vérifier','circle-dashed'], archived:['Archives','archive']
};
const sorts={recent:'Plus récentes', oldest:'Plus anciennes', linked:'Plus de liens'};
let hubMode='map', includeArchives=true, hubTopic='';
const hasExamples=()=>state.entries.some(e=>e.demo);
let refreshing=false;
function setSync(text,warning=false){
  const status=$('#sync-state');
  if(!status) return;
  status.textContent=text;
  status.classList.toggle('red',warning);
}
async function refresh(force=false) {
  if(!user||saving||refreshing||document.hidden||(!force&&topDialog())) return;
  refreshing=true;
  try {
    if(force||await updated()){
      if(saving||(!force&&topDialog()))return;
      const current=await loadCloud();
      state=cleanFeed(current);
      if(topicId&&!topicOf(topicId)){topicId='';view='all';}
      render();
      if(force) closeAll();
      message('Fil actualisé');
    }
    setSync('Synchronisé');
  } catch(error) {
    setSync('Connexion à vérifier',true);
    if(force) message(error.message,true);
  } finally {refreshing=false;}
}

async function write(next) {
  if(saving) throw new Error('Une sauvegarde est déjà en cours.');
  saving=true;
  try {
    if(user){
      setSync('Enregistrement…');
      const warning=await saveCloud(next);
      setSync(warning||'Synchronisé',!!warning);
    }else await saveState(next);
    state=next;
    if(topicId&&!topicOf(topicId)){topicId='';view='all';}
    render();
  } catch(error) {
    if(user)setSync('Actualiser le fil',true);
    throw error;
  } finally { saving=false; }
}

const {edit,editTopic}=makeEditor(()=>state,write,(e,existing)=>{
  const wasReading=$('dialog.detail');
  closeAll();
  if(!existing) {
    navigate('all');
    if($('.feed .card')?.dataset.id!==e.id) read(e);
  } else if(wasReading) read(e);
});

function start() {
  $('#shell').innerHTML=`
  <div class="scrim" data-action="close-nav"></div>
  <aside class="nav" id="nav" aria-label="Navigation principale"></aside>
  <header class="bar"><div class="bar-inner">
    ${ib('nav','menu','Ouvrir le menu','','mobile')}
    <button class="mobile word" data-action="view" data-id="all"><img src="assets/logo.svg" alt="">Fil rouge</button>
    <div class="search">${icon('search',19)}
      <input id="query" type="search" autocomplete="off" placeholder="Rechercher dans mon fil…" aria-label="Rechercher dans mon fil">
      <kbd>Ctrl K</kbd>${ib('clear','x','Effacer la recherche')}
    </div>
    ${ib('mobile-search','search','Rechercher','','mobile')}
    ${ib('help','circle-help','Aide et crédits','','help')}
    ${accountButton()}
    <button class="primary new" data-action="new">${icon('plus',20)} <span>Nouvelle info</span></button>
  </div></header>
  <main id="main" tabindex="-1"></main>`;
  $('#query').oninput=e=>{
    query=e.target.value; limit=25; focus='';
    renderMain(); window.scrollTo(0,0);
  };
  render();
}

function navigation(){
  const list=active();
  $('#nav').innerHTML=`<div class="brand">
    <button class="word" data-action="view" data-id="all"><img src="assets/logo.svg" alt="">Fil rouge</button>
    ${ib('close-nav','x','Fermer le menu','','mobile')}</div>
    <div class="nav-body">
     <nav>${Object.entries(menu).map(([id,[label,symbol]])=>{
       const count=id==='verify'?list.filter(e=>e.verify).length:0;
       return `<button data-action="view" data-id="${id}" ${view===id?'aria-current="page"':''}>
       ${icon(symbol,19)} ${label}${count?`<span class="attention">${count}</span>`:''}</button>`;
     }).join('')}</nav>
     <div class="theme-head">Thèmes ${ib('new-topic','plus','Créer un thème')}</div>
     <nav class="themes">${!state.topics.length?'<button data-action="new-topic" class="first-theme">Créer un thème</button>':''}${state.topics.map(t=>`<button data-action="topic" data-id="${t.id}" ${topicId===t.id?'aria-current="page"':''}>
       ${dot(t)}<span>${esc(t.name)}</span><small>${list.filter(e=>e.topics.includes(t.id)).length}</small></button>`).join('')}</nav>
     </div>
     <nav class="bottom">
     <button class="storage-label" data-action="${user?'refresh':'account'}">${icon(user?'cloud-check':'hard-drive',16)}<span id="sync-state">${user?'Synchronisé':'Fil local · Se connecter'}</span></button>
     <button class="mobile" data-action="help">${icon('circle-help')}Aide</button>
     <button data-action="backup">${icon('database-backup',19)}Sauvegarde</button>
     <button data-action="settings">${icon('settings',19)}Paramètres</button></nav>`;
}

function render(){
  navigation(); renderMain();
}

function navigate(next,topic='') {
  view=next; topicId=topic; filter=query=focus=''; limit=25;
  hubMode='map';hubTopic='';includeArchives=true;
  $('#query').value='';
  document.body.classList.remove('drawer','searching');
  render();
  window.scrollTo(0,0);
}

function listEntries(){
  return state.entries.filter(e=>(view==='archived'?e.archived:!e.archived||(view==='graph'&&includeArchives)) &&
    (view!=='favorite'||e.favorite) && (view!=='verify'||e.verify) &&
    (!topicId||e.topics.includes(topicId)) && (!filter||e.type===filter) &&
    searchEntry(e,state.topics,query))
    .sort((a,b)=>(sort==='linked'?b.links.length-a.links.length:0) ||
       (sort==='oldest'?1:-1)*(a.date.localeCompare(b.date)||a.createdAt-b.createdAt));
}

function hubBar(){
  return `<div class="hub-bar">
    <div class="modes">
      <button data-action="hub-mode" data-id="map" aria-pressed="${hubMode==='map'}">${icon('waypoints',16)}Carte</button>
      <button data-action="hub-mode" data-id="list" aria-pressed="${hubMode==='list'}">${icon('list',16)}Liens</button>
    </div>
    <button class="secondary path-open" data-action="path">${icon('route',16)} Chemin</button><select id="hub-topic" aria-label="Thème des connexions"><option value="">Tous les thèmes</option>
    ${state.topics.map(t=>`<option value="${t.id}" ${t.id===hubTopic?'selected':''}>${esc(t.name)}</option>`).join('')}</select>
    ${state.entries.some(e=>e.archived)?`<label><input id="include-archives" type="checkbox" ${includeArchives?'checked':''}> Archives incluses</label>`:''}
  </div>`;
}

function pairs(list,pick){
  const links=edges(list).filter(pair=>!pick||pair.includes(pick.id));
  const half=id=>{
    const e=entryOf(id), t=topicOf(e.topics[0]);
    return `<button data-action="read" data-id="${e.id}">${t?dot(t):icon(types[e.type][1],16)} <span>${esc(titleOf(e))}${e.archived?' · Archive':''}</span></button>`;
  };
  return `<div class="panel pair-list"><div class="net-tools">${plural(links.length,'lien')} · ${plural(list.length,'info')}</div>
    ${links.slice(0,limit).map(([a,b])=>`<div>${half(a)}${caption(entryOf(a),entryOf(b))}${half(b)}</div>`).join('')||
      '<p>Ouvrez une fiche et choisissez « Relier » pour créer un lien.</p>'}
    ${links.length>limit?more():''}</div>`;
}

function renderMain(){
  const t=topicOf(topicId);
  const title=t?.name||menu[view][0];
  const map=view==='graph';
  if(hubTopic&&!topicOf(hubTopic)) hubTopic='';
  let list=listEntries();
  if(map&&(hubTopic||query)){
    const hits=list.filter(e=>!hubTopic||e.topics.includes(hubTopic));
    const keys=new Set(hits.flatMap(e=>[e.id,...e.links]));
    list=state.entries.filter(e=>keys.has(e.id)&&(includeArchives||!e.archived));
  }
  document.title=title+' · Fil rouge';
  const heading=`<div class="heading">
    <h1>${t?dot(t):''}${esc(title)}</h1>
    ${t?ib('edit-topic','pencil','Modifier le thème',t.id):''}
    ${!map?`<button class="sort" data-action="sort" aria-label="Trier les infos">
      ${icon(sort==='oldest'?'arrow-up-narrow-wide':'arrow-down-wide-narrow',17)}${sorts[sort]} ${icon('chevron-down',15)}</button>`:
      `<button data-action="view" data-id="all" class="secondary">${icon('rows-3',16)} Mon fil</button>`}
    </div>`;
  document.body.classList.toggle('hub-open',map&&hubMode==='map');
  if(!map||hubMode!=='map'||!list.length) document.body.classList.remove('wide-map');
  if(map){
    const pick=state.entries.find(e=>e.id===focus&&(includeArchives||!e.archived));
    if(pick){
      const ids=new Set([pick.id,...pick.links]);
      list=state.entries.filter(e=>ids.has(e.id)&&(includeArchives||!e.archived));
    }
    const matches=pick?pick.links.map(entryOf).filter(e=>includeArchives||!e.archived):list;
    const scroller=$('.net-scroll');
    const x=scroller?.scrollLeft||0,y=scroller?.scrollTop||0;
    $('#main').innerHTML=`<div class="main-col">${heading}${hubBar()}
      ${hubTopic||query?'<p class="hub-filter-notice">Résultats et connexions directes · <button data-action="reset">Tout afficher</button></p>':''}
      ${list.length?(hubMode==='list'?pairs(list,pick):network(list,state.topics,focus)):
      (query||hubTopic||state.entries.length?'<div class="panel empty">Aucun résultat dans cette sélection.</div>':empty())}</div>
      <aside class="rail graph-list"><section class="panel">
      <div class="panel-title">${pick?'Sélection':'Informations'} ${pick?ib('focus-node','x','Voir toutes les infos'):''}</div>
      ${pick?`<div class="selected-node"><strong>${esc(titleOf(pick))}</strong>
      <button class="secondary" data-action="read" data-id="${pick.id}">Ouvrir</button>
      <button class="secondary" data-action="link" data-id="${pick.id}">${icon('link-2')} Relier</button></div>
      <h3>${plural(matches.length,'info')} ${matches.length>1?'liées':'liée'}</h3>`:''}
      ${matches.slice(0,limit).map(e=>(pick?caption(pick,e):"")+'<div class="find-node">'+mini(e)+(hubMode==='map'?ib('focus-node','crosshair','Isoler les liens de '+titleOf(e),e.id):'')+'</div>').join('')||'<p>Aucune info liée.</p>'}
      ${matches.length>limit?more():''}</section></aside>`;
    $('#hub-topic').onchange=e=>{hubTopic=e.target.value;focus='';renderMain();};
    if($('#include-archives'))$('#include-archives').onchange=e=>{includeArchives=e.target.checked;focus='';renderMain();};
    scaleMap(); $('.net-scroll')?.scrollTo(x,y); return;
  }
  const filters=`<div class="filters" aria-label="Filtrer par type">
    ${[['',['Tout','']],...Object.entries(types)].map(([id,[name,symbol]])=>`<button data-action="filter" data-id="${id}" aria-pressed="${filter===id}">${id?icon(symbol,15)+name+(id==='country'?'':'s'):name}</button>`).join('')}</div>`;
  $('#main').innerHTML=`<div class="main-col">${heading}${map?'':filters}
    ${query?`<div class="result-count">${plural(list.length,'résultat')} pour « ${esc(query)} » ${ib('clear','x','Effacer la recherche')}</div>`:''}
    <section class="feed" aria-label="Informations">
    ${list.length?list.slice(0,limit).map(e=>card(e)).join(''):empty()}
    ${list.length>limit?more():''}
    </section>
  </div><aside class="rail">${rail()}</aside>`;
  const row=$('.filters');
  if(row && filter){
    const current=$('[aria-pressed=true]',row);
    row.scrollLeft=current.offsetLeft-row.offsetLeft-(row.clientWidth-current.clientWidth)/2;
  }
}
function more(){return '<button class="secondary more" data-action="more">Afficher la suite</button>';}

function empty() {
  if(!query&&['person','country','organization'].includes(filter))return `<div class="empty panel">${icon(types[filter][1],34)}
    <h2>${filter==='organization'?'Aucune organisation':filter==='person'?'Aucune personnalité':'Aucun pays'}</h2><button class="primary" data-action="new">${icon('plus')} ${filter==='organization'?'Ajouter une organisation':filter==='person'?'Ajouter une personnalité':'Ajouter un pays'}</button></div>`;
  const filtering=query||filter;
  if(!filtering&&view==='all'&&!state.entries.length)return `<div class="welcome panel">
  <div class="orbit"><i>${icon('newspaper',27)}</i><i>${icon('pen-line',32)}</i><i>${icon('image',26)}</i></div>
  <h2>Votre première info</h2><p>Gardez une idée, une source ou une image.<br>Reliez vos trouvailles au fil du temps.</p>
  <button class="primary" data-action="new">${icon('plus')} Ajouter une info</button>
  </div>`;
  const title=filtering?'Aucune info trouvée':({favorite:'Aucun favori',archived:'Aucune archive',verify:'Tout est vérifié !'})[view]||'Votre fil commence ici';
  const hint=filtering?'Essayez une autre recherche ou effacez les filtres.':
    ({favorite:'Cliquez sur l’étoile d’une info pour la retrouver ici.',archived:'Les infos archivées restent disponibles ici.',verify:'Vous retrouverez ici les informations marquées « À vérifier ».'})[view]||
    'Ajoutez une note, un article ou une image. Vous pourrez ensuite relier vos infos entre elles.';
  return `<div class="empty panel">${icon('waypoints',36)}<h2>${title}</h2><p>${hint}</p>
   <button class="secondary" data-action="${filtering?'reset':'new'}">${filtering?'Effacer les filtres':icon('plus')+' Nouvelle info'}</button></div>`;
}

function mini(e,verify=false){
  return `<button class="mini" data-action="read" data-id="${e.id}">
    <span class="mini-icon ${e.type}">${face(e)?`<img src="${face(e)}" alt="">`:icon(types[e.type][1],17)}</span>
    <span><strong>${esc(titleOf(e))}</strong><small>${shortDate(e.date)}${e.archived?' · Archivée':''}</small></span>
    ${verify?'':icon('chevron-right',15)}</button>`;
}

function rail(){
  const list=active(), todo=list.filter(e=>e.verify).sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt-a.createdAt);
  return preview(state.entries,state.topics)+`
    ${todo.length?`<section class="panel todo">
      <button class="panel-title" data-action="view" data-id="verify">À vérifier <span class="attention">${todo.length}</span>${icon('arrow-up-right',19)}</button>
      ${todo.slice(0,3).map(e=>mini(e,true)).join('')}</section>`:''}
    ${hasExamples()?demoHint():''}`;
}
function demoHint(){
  return `<div class="demo-hint">${icon('info',16)}<div>Votre fil contient des exemples.
      <button data-action="clear-demo">Retirer les exemples</button></div></div>`;
}

function when(e){
  const str=e.date===day()?'Aujourd’hui':e.date===day(-1)?'Hier':shortDate(e.date);
  return `<time datetime="${e.date}" title="${shortDate(e.date)}">${str}</time>`;
}
function source(e) {
  const text=esc(sourceOf(e));
  return e.url?`<a href="${esc(e.url)}" rel="noopener noreferrer" target="_blank" title="Ouvrir la source"><span>${text}</span>${icon('arrow-up-right',14)}</a>`:
    `<span class="source" title="${text}">${text}</span>`;
}
function star(e) {
  return ib('star','star',e.favorite?'Retirer des favoris':'Ajouter aux favoris',e.id,e.favorite?'starred':'');
}
function meta(e){
  return `<div class="meta">${typeMark(e)}<i></i>${when(e)}${sourceOf(e)?'<i></i>'+source(e):''}</div>`;
}
function tags(e){
  return e.topics.map(id=>pill(topicOf(id))).join('');
}
function file(e,full=false) {
  const f=e.attachment;
  if(f?.mime==='application/pdf')return `<a class="file" href="${f.data}" download="${esc(f.name)}">${icon('file-text',22)}<span>${esc(f.name)}</span>${icon('download',16)}</a>`;
  const img=f?.data||e.cover;
  if(!img) return '';
  const src=`<img loading="lazy" decoding="async" class="cover" src="${img}" alt="${esc(e.cover==='assets/assemblee.webp'?'Hémicycle de l’Assemblée nationale':titleOf(e))}">`;
  if(!full) return src;
  let credit='';
  if(e.cover){
    credit=`<small>${e.cover.includes('assemblee')?'Richard Ying et Tangui Morlier · CC BY-SA 3.0':'Jebulon · CC0'} · <a href="https://github.com/Feuille2Cedric/fil-rouge/blob/main/CREDITS.md" target="_blank" rel="noopener noreferrer">Crédits photos</a></small>`;
  }
  return src+credit+(f?`<a class="text-btn" download="${esc(f.name)}" href="${f.data}">${icon('download',16)} Télécharger l’image</a>`:'');
}
function description(e,full=false) {
  const text=esc(full?e.body:e.body.slice(0,800));
  if(e.type==='quote') return `<blockquote>« ${text} »</blockquote>`;
  return e.body?`<p class="body">${text}</p>`:'';
}
function card(e) {
  const title=e.title||(!e.body?titleOf(e):'');
  return `<article class="card panel" data-id="${e.id}" data-action="read">
    <div class="card-head">${meta(e)}${star(e)}${ib('menu','ellipsis','Options de l’info',e.id)}</div>
    <h2 class="${title?'':'sr'}"><button data-action="read" data-id="${e.id}">${esc(title||titleOf(e))}</button></h2>
    ${description(e)}${file(e)}
    <div class="entity-links">${e.links.map(entryOf).filter(x=>['country','person','organization'].includes(x.type)).map(x=>`<button class="${x.type}" data-action="read" data-id="${x.id}">${icon(types[x.type][1],14)}${esc(titleOf(x))}</button>`).join('')}</div>
    <div class="card-footer"><div class="pills">${tags(e)}${e.verify?'<span class="pending">'+icon('circle-dashed',13)+'À vérifier</span>':''}</div>
      <div class="link-buttons">${e.links.length?`<button class="links" data-action="read-links" data-id="${e.id}">${plural(e.links.length,'lien')}</button>`:''}<button class="links" data-action="link" data-id="${e.id}">${icon('link-2',17)}Relier</button></div>
    </div></article>`;
}

let trail=[];
function read(e,links=false,back=false) {
  const previous=$('dialog.detail');
  if(previous){
    if(!back) trail.push(previous.dataset.id);
    previous.close();
  } else trail=[];
  const dialog=modal(types[e.type][0]+(e.demo?' · Exemple':''),`
    <div class="detail-tools">${trail.length?ib('back','chevron-left','Info précédente'):''}
      ${when(e)} ${star(e)}${ib('edit','pencil','Modifier',e.id)}
      ${ib('archive',e.archived?'archive-restore':'archive',e.archived?'Désarchiver':'Archiver',e.id)}
      ${ib('delete','trash-2','Supprimer',e.id)}
    </div>
    <h2>${esc(e.title||(!e.body?titleOf(e):types[e.type][0]))}</h2>
    ${showSources(e)}
    ${description(e,true)}${file(e,true)}
    <div class="pills">${tags(e)}</div>
    <button class="verify-switch ${e.verify?'pending':''}" data-action="verify" data-id="${e.id}">${icon(e.verify?'circle-check':'circle-dashed',16)}${e.verify?'Marquer comme vérifiée':'Ajouter aux infos à vérifier'}</button>
    <div class="related"><h3>Infos liées <span class="counter">${e.links.length}</span></h3>
    <button class="secondary" data-action="link" data-id="${e.id}">${icon('link-2',17)} ${e.links.length?'Gérer les liens':'Relier'}</button></div>
    ${e.links.map(id=>caption(e,entryOf(id))+mini(entryOf(id))).join('')}`,'detail');
  dialog.dataset.id=e.id;
  if(links) $('.related',dialog).scrollIntoView({block:'start'});
}

function removeEntries(ids) {
  return write({...state,entries:state.entries.filter(e=>!ids.has(e.id))
    .map(e=>({...e,relations:e.relations?.filter(r=>!ids.has(r.to)),links:e.links.filter(id=>!ids.has(id))}))});
}

function clearDemo(){
  const examples=state.entries.filter(e=>e.demo);
  ask('Retirer les exemples ?',`Les ${plural(examples.length,'fiche')} d’exemple et leurs liens seront retirés du fil. Vos fiches et les exemples que vous avez modifiés seront conservés.`,
    'Retirer les exemples',async()=>{
      await removeEntries(new Set(examples.map(e=>e.id)));
      closeAll();navigate('all');message('Exemples retirés');
    },true);
}

function showBackup() {
  const dialog=modal('Sauvegarde',`<p>Votre fil contient ${plural(state.entries.length,'fiche')}. ${user?'Vos données sont synchronisées avec le compte '+esc(user.email)+'.':'Le fil local reste dans ce navigateur, séparé du fil de votre compte.'}</p>
    <p>Pour les protéger ou les transférer, exportez une sauvegarde JSON. Le fichier contient toutes vos données en clair. Gardez-le en lieu sûr.</p>
    <div class="stack">
    <button class="primary" data-action="export">${icon('download')} Exporter ma sauvegarde</button>
    <button class="secondary" data-action="import">${icon('upload')} Restaurer une sauvegarde</button>
    </div>
    <input id="restore" type="file" accept=".json,application/json" hidden>`,'small');
  $('#restore',dialog).onchange=async e=>{
    const f=e.target.files[0]; if(!f) return;
    try {
      const next=await readBackup(f);
      ask('Remplacer le fil actuel ?',
        `La sauvegarde contient ${plural(next.entries.length,'fiche')} et ${plural(next.topics.length,'thème')}. Elle remplacera ${user?'le fil du compte '+user.email+' sur tous ses appareils':'le fil local de ce navigateur'}. Exportez d’abord le fil actuel pour le conserver.`,
        'Restaurer',async()=>{
          await write(next);closeAll();navigate('all');message('Sauvegarde restaurée');
        },true);
    } catch(error) { message(error.message,true); }
    finally { e.target.value=''; }
  };
}
function settings(){
  modal('Paramètres',`<h3>Mes données</h3>
    <p>${plural(state.entries.length,'fiche')} et ${plural(state.topics.length,'thème')} ${user?'sur le compte '+esc(user.email)+'.':'dans ce navigateur. Effacer les données du site efface le fil local.'}</p>
    <button data-action="backup" class="secondary">${icon('database-backup')} Sauvegarde et restauration</button>
    <h3>Mes thèmes</h3>
    ${state.topics.map(t=>`<button class="theme-item" data-action="edit-setting" data-id="${t.id}">${dot(t)}${esc(t.name)}${icon('pencil',15)}</button>`).join('')}
    <button class="text-btn" data-action="new-setting">${icon('plus',16)}Nouveau thème</button>
    ${hasExamples()?demoHint():''}`,'small settings');
}

function help() {
  modal('Découvrir Fil rouge',`
    <h3>Garder une trace</h3><p>Utilisez « Nouvelle info » pour enregistrer un lien, une note, une citation ou un fichier. Pour une information entendue, indiquez l’émission, la personne ou la date et cochez « À vérifier » si besoin.</p>
    <h3>Suivre le fil</h3><p>Les thèmes servent à classer. Pour créer un lien dans les deux sens, ouvrez une fiche puis choisissez « Relier » ou « Gérer les liens ». Le hub présente toutes les connexions en carte ou en liste, archives comprises.</p>
    <h3>Explorer les relations</h3><p>Dans Relier, cochez une fiche puis choisissez le sens et le nom du lien. Dans le hub, Chemin cherche les intermédiaires entre deux fiches. Pour une personnalité, joignez une photo. Les drapeaux sont reconnus par le nom du pays. Évaluez chaque source selon votre propre appréciation.</p><h3>Retrouver une information</h3><p>La recherche parcourt la vue sélectionnée, y compris les thèmes et les sources. Pour chercher dans les archives, ouvrez d’abord « Archives ».</p>
    <h3>Un fil par compte</h3><p>Connectez-vous avec Mes Apps pour synchroniser vos fiches avec Supabase. Une connexion Internet est nécessaire. Le fil local, visible sans connexion, reste séparé. Pour le transférer, exportez-le puis restaurez-le sur votre compte.</p>
    <p>Déconnectez-vous sur les appareils partagés. Les applications hébergées sur la même origine GitHub Pages partagent le stockage du navigateur. Conservez vos sauvegardes en lieu sûr.</p>

    <a class="text-btn" href="https://github.com/Feuille2Cedric/fil-rouge/blob/main/CREDITS.md" target="_blank" rel="noopener noreferrer">Crédits photos et licences ${icon('arrow-up-right',16)}</a>`,'help-dialog');
}
const popup=$('#popup');
function pop(anchor,items) {
  popup.hidden=false;
  popup.innerHTML=items.map(([action,symbol,text,id])=>`<button data-action="${action}" data-id="${id}" class="${action==='delete'?'red':''}">${symbol?icon(symbol,16):'<span style="width:16px"></span>'}${text}</button>`).join('');
  const rect=anchor.getBoundingClientRect();
  popup.style.left=Math.max(8,Math.min(innerWidth-popup.offsetWidth-12,rect.right-popup.offsetWidth))+'px';
  popup.style.top=(rect.bottom+popup.offsetHeight+12>innerHeight?Math.max(8,rect.top-popup.offsetHeight-6):rect.bottom+6)+'px';
  $('button',popup).focus({preventScroll:true});
}
function cardMenu(anchor,e){
  pop(anchor,[
    ['edit','pencil','Modifier',e.id],
    ['link','link-2','Gérer les liens',e.id],
    ['verify',e.verify?'circle-check':'circle-dashed',e.verify?'Marquer comme vérifiée':'À vérifier',e.id],
    ['archive',e.archived?'archive-restore':'archive',e.archived?'Désarchiver':'Archiver',e.id],
    ['delete','trash-2','Supprimer',e.id]
  ]);
}
async function toggle(e,key,button) {
  const next={...e,[key]:!e[key],demo:false};
  await write({...state,entries:state.entries.map(item=>e.id===item.id?next:item)});
  if(key==='archived') {
    closeAll(); message(next.archived?'Info archivée':'Info remise dans le fil');
  } else if(topDialog()){
    if(key==='favorite') button.outerHTML=star(next);
    else read(next,false,true);
  } else if(key==='verify') message(next.verify?'Info à vérifier':'Info vérifiée');
}

function scaleMap(){
  resizeNetwork();
}
function search(){
  document.body.classList.add('searching');
  $('#query').focus();$('#query').select();
}
function clearSearch(){
  query=$('#query').value='';
  document.body.classList.remove('searching');
  renderMain();
}

async function action(button) {
  const {action:a,id}=button.dataset;
  const e=state&&entryOf(id);
  switch(a) {
    case 'nav':document.body.classList.add('drawer');$('.nav .mobile').focus();break;
    case 'close-nav':document.body.classList.remove('drawer');break;
    case 'mobile-search':search();break;
    case 'clear':clearSearch();break;
    case 'view':navigate(id);break;
    case 'topic':closeAll();navigate('topic',id);break;
    case 'help':document.body.classList.remove('drawer');help();break;
    case 'account':document.body.classList.remove('drawer');showAccount();break;
    case 'refresh':document.body.classList.remove('drawer');await refresh(true);break;
    case 'backup':document.body.classList.remove('drawer');showBackup();break;
    case 'settings':document.body.classList.remove('drawer');settings();break;
    case 'clear-demo':clearDemo();break;
    case 'export':exportBackup(state);break;
    case 'import':$('#restore').click();break;
    case 'reset':navigate(view,topicId);break;
    case 'close':dismiss();break;
    case 'more':limit+=25; renderMain(); break;
    case 'filter':filter=id;limit=25;renderMain();break;
    case 'sort':pop(button,Object.entries(sorts).map(([key,title])=>['order',sort===key?'check':'',title,key]));break;
    case 'order':sort=id;renderMain();break;
    case 'new-setting':case 'edit-setting':closeAll();editTopic(topicOf(id));break;
    case 'new-topic':case 'edit-topic':document.body.classList.remove('drawer');editTopic(topicOf(id));break;
    case 'new':edit(null,{type:id||filter||'note',topics:topicId?[topicId]:[],favorite:view==='favorite',verify:view==='verify'});break;
    case 'read':if(!getSelection()?.toString()||button.tagName==='BUTTON')read(e);break;
    case 'read-links':read(e,true);break;
    case 'back':read(entryOf(trail.pop()),false,true);break;
    case 'menu':cardMenu(button,e);break;
    case 'edit':edit(e);break;
    case 'link':edit(e,{},true);break;
    case 'star':await toggle(e,'favorite',button);break;
    case 'archive':await toggle(e,'archived',button);break;
    case 'verify':await toggle(e,'verify',button);break;
    case 'delete':ask('Supprimer cette info ?',`« ${titleOf(e)} » et ses liens seront supprimés définitivement. Les autres fiches seront conservées.`,'Supprimer',async()=>{
      await removeEntries(new Set([id])); closeAll();message('Info supprimée');
    },true);break;
    case 'path':explore(state.entries.filter(e=>includeArchives||!e.archived),focus);break;
    case 'hub-mode':hubMode=id;renderMain();break;
    case 'map-full':document.body.classList.toggle('wide-map');break;
    case 'focus-node':
      focus=id===focus?'':id;limit=25;renderMain();
      if(innerWidth<1100&&!document.body.classList.contains('wide-map'))$('.network')?.scrollIntoView({block:'nearest'});
      break;
    case 'zoom-in':resizeNetwork(1);break;
    case 'zoom-out':resizeNetwork(-1);break;
    case 'zoom-reset':resizeNetwork(0);break;
  }
}

document.addEventListener('click',event=>{
  const target=event.target;
  const btn=target.closest('[data-action]');
  const open=!popup.hidden;
  popup.hidden=true;
  if(!btn||target.closest('a')||open&&['sort','menu'].includes(btn.dataset.action)) return;
  action(btn).catch(error=>message(error.message,true));
});
window.addEventListener('resize',()=>popup.hidden=true);
window.addEventListener('scroll',()=>popup.hidden=true);
document.addEventListener('keydown',e=>{
  if(topDialog()) return;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k') { e.preventDefault();search(); }
  if(e.key==='Escape'){
    if(document.body.classList.contains('wide-map'))document.body.classList.remove('wide-map');
    else if(!popup.hidden) popup.hidden=true;
    else if(document.body.classList.contains('drawer')) document.body.classList.remove('drawer');
    else clearSearch();
  }
  if([' ','Enter'].includes(e.key)&&e.target.closest('.node')){
    e.preventDefault();action(e.target.closest('.node'));
  }
});
window.addEventListener('beforeunload',event=>{
  if($$('dialog').some(d=>d.dirty)){event.preventDefault();event.returnValue=true;}
});

try {
  $('#shell').innerHTML='<div class="opening"><img src="assets/logo.svg" alt="" width="42">Ouverture de votre fil…</div>';
  await connect();
  state=user?await loadCloud():await loadState();
  const cleaned=cleanFeed(state);
  if(state&&state!==cleaned) {
    if(user) await saveCloud(cleaned);
    else await saveState(cleaned);
  }
  state=cleaned;
  start();
  if(user){
    setInterval(()=>refresh(),30000);
    window.addEventListener('focus',()=>refresh());
    window.addEventListener('online',()=>refresh());
    window.addEventListener('offline',()=>setSync('Hors connexion',true));
  }
} catch(error) {
  $('#shell').innerHTML=`<main class="panel empty"><h1>Impossible d’ouvrir le fil</h1><p>${esc(error.message)}</p>
    <p>Vérifiez la connexion et les autorisations du navigateur.</p><a class="secondary" href="./">Réessayer</a>
    ${user?'<button class="secondary" data-action="account">Mon compte</button>':''}</main>`;
  console.error(error);
}
