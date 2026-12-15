import { $, $$, icon, esc, titleOf, typeMark, types } from './ui.js?v=4';
import { modal } from './dialogs.js?v=4';
import { flagCode } from './flags.js';

export function face(e){
  if(e.type==='person'&&e.attachment?.mime.startsWith('image/')) return e.attachment.data;
  const code=e.type==='country'&&flagCode(e.title);
  return code?'assets/flags/'+code+'.svg':'';
}

export function relation(a,b){
  const out=a.relations?.find(r=>r.to===b.id);
  const back=b.relations?.find(r=>r.to===a.id);
  return {label:out?.label||back?.label||'',dir:out?.both||back?.both?0:out?1:back?-1:0};
}
export function caption(a,b){
  const {label,dir}=relation(a,b);
  return `<span class="relation">${dir<0?'← ':''}${esc(label)}${dir>0?' →':dir===0?' ↔':''}</span>`;
}

export function linkEditor(form,data,selected,all){
  const drafts=new Map();
  const box=$('.relations',form);
  const choices=['soutient','finance','est membre de','dirige','rencontre','représente','s’oppose à','cite','concerne'];
  function redraw(){
    const items=new Map(all().map(e=>[e.id,e]));
    box.innerHTML=[...selected].map(id=>{
      const other=items.get(id);
      if(!drafts.has(id)) drafts.set(id,relation(data,other));
      const {label,dir}=drafts.get(id);
      return `<div data-target="${id}"><strong>${esc(titleOf(other))}</strong>
      <div class="rel-controls"><select aria-label="Sens du lien">${['Sans sens','Vers cette fiche','Depuis cette fiche'].map((s,i)=>{
        const value=[0,1,-1][i];
        return `<option value="${value}" ${value===dir?'selected':''}>${['↔','→','←'][i]} ${s}</option>`;
      }).join('')}</select>
      <input maxlength="90" type="text" list="verbs" aria-label="Nature du lien" placeholder="Ex. soutient" value="${esc(label)}"></div>
      <small></small></div>`;
    }).join('')+`<datalist id="verbs">${choices.map(v=>`<option value="${v}"></option>`).join('')}</datalist>`;
    for(const row of $$('[data-target]',box)){
      const id=row.dataset.target, draft=drafts.get(id);
      const input=$('input',row),select=$('select',row);
      const update=()=>{
        draft.dir=Number(select.value);
        draft.label=input.value.trim();
        const me=form.elements.title?.value.trim()||data.title||'Cette fiche';
        const them=titleOf(items.get(id));
        $('small',row).textContent=[draft.dir<0?them:me,draft.label||'Lien',draft.dir<0?me:them].join(draft.dir?' → ':' ↔ ');
      };
      input.oninput=select.onchange=update;update();
    }
  }
  form.elements.title?.addEventListener('change',redraw);
  function apply(entries){
    data.relations=[];
    return entries.map(e=>{
      if(e.id===data.id)return data;
      if(!selected.has(e.id)&&!e.relations?.some(r=>r.to===data.id))return e;
      const relations=(e.relations||[]).filter(r=>r.to!==data.id);
      if(selected.has(e.id)){
        const {dir,label}=drafts.get(e.id);
        if(dir<0)relations.push({to:data.id,label,both:false});
        else if(dir||label)data.relations.push({to:e.id,label,both:!dir});
      }
      return {...e,relations};
    });
  }
  return {redraw,apply};
}

export const levels=['Non évaluée','Fiable','À recouper','Contestée','Peu fiable'];
function rating(value){
  return `<select aria-label="Fiabilité">${levels.map(s=>`<option ${value===s?'selected':''}>${s}</option>`).join('')}</select>`;
}
export function editSources(form,data){
  const box=$('.references',form);
  box.innerHTML=`<div>Fiabilité de la source ${rating(data.rating)}</div><section></section>
  <button type="button" class="text-btn">${icon('plus',15)} Ajouter une source</button>`;
  function add(s={}){
    const row=document.createElement('div');
    row.className='ref-row';
    row.innerHTML=`<input type="text" maxlength="500" aria-label="Autre source" placeholder="Média, auteur…" value="${esc(s.name)}">
      <input type="url" maxlength="8192" aria-label="Autre adresse" placeholder="https://…" value="${esc(s.url)}">
      ${rating(s.rating)}<button type="button" class="icon-btn" aria-label="Retirer la source">${icon('x')}</button>`;
    $('section',box).append(row);
    $('button',row).onclick=()=>{row.remove();form.closest('dialog').dirty=true;};
    return row;
  }
  (data.sources||[]).forEach(add);
  $('.text-btn',box).onclick=()=>$('input',add()).focus();
  return ()=>{
    data.rating=$('select',box).value;
    data.sources=$$('.ref-row',box).map(row=>({name:$('input',row).value.trim(),url:$('[type=url]',row).value.trim(),rating:$('select',row).value})).filter(s=>s.name||s.url);
  };
}
export function showSources(e){
  const refs=[{name:e.source,url:e.url,rating:e.rating},...e.sources||[]].filter(s=>s.name||s.url);
  return refs.map(s=>{
    const title=esc(s.name||new URL(s.url).hostname);
    return `<div class="ref-view">${s.url?`<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${title} ↗</a>`:title}<small>${esc(s.rating||levels[0])}</small></div>`;
  }).join('');
}

function route(items,start,end,directed){
  const queue=[start],prev=new Map([[start,null]]);
  for(const id of queue){
    if(id===end){
      const path=[];
      for(let k=id;k;k=prev.get(k))path.push(items.get(k));
      return path.reverse();
    }
    const e=items.get(id);
    for(const next of e.links){
      if(prev.has(next)||!items.has(next)||directed&&relation(e,items.get(next)).dir<0)continue;
      queue.push(next);prev.set(next,id);
    }
  }
  return [];
}

export function explore(entries,focus){
  const items=new Map(entries.map(e=>[e.id,e]));
  const options=entries.map(e=>`<option value="${e.id}">${esc(titleOf(e))} · ${types[e.type][0]}</option>`).join('');
  const dialog=modal('Trouver une connexion',`<p>Le plus court chemin entre deux fiches, tous thèmes confondus.</p>
    <div class="path-fields"><label>Départ<select>${options}</select></label><label>Arrivée<select>${options}</select></label></div>
    <label><input type="checkbox"> Respecter le sens des flèches</label>
    <div class="route"></div>`,'explore');
  const [a,b]=$$('select',dialog);
  if(items.has(focus))a.value=focus;
  b.value=entries.find(e=>e.id!==a.value)?.id||a.value;
  function draw(){
    const result=$('.route',dialog);
    if(a.value===b.value){result.textContent='Choisissez deux fiches différentes.';return;}
    const path=route(items,a.value,b.value,$('input',dialog).checked);
    result.innerHTML=path.length?`<h3>${path.length===2?'Lien direct':'Connexion indirecte · '+(path.length-1)+' liens'}</h3>`+
      path.map((e,i)=>`${i?caption(path[i-1],e):''}<button data-action="read" data-id="${e.id}">${typeMark(e)} ${esc(titleOf(e))}</button>`).join('')+
      '<small>Un chemin ne prouve pas une relation directe.</small>':'Aucun chemin trouvé avec ces critères.';
  }
  dialog.onchange=draw;draw();
}
