import {editSources,linkEditor} from './research.js';
import { $, $$, icon, ib, types, typeMark, esc, dot, compact, titleOf, searchEntry, shortDate, plural } from './ui.js?v=4';
import { modal, message, ask } from './dialogs.js?v=4';
import { readAttachment } from './storage.js?v=4';
import { day } from './examples.js';

export function makeEditor(getState, write, onSave) {
  function editTopic(topic, onCreate) {
    const colors=['#e35048','#497bda','#239873','#9460cd','#df8d28','#d4498b','#328b9c','#65758b'];
    const dialog=modal(topic?'Modifier le thème':'Nouveau thème',`
      <form><label>Nom du thème<input name="name" maxlength="100" value="${esc(topic?.name)}" required placeholder="Ex. Éducation" autofocus></label>
      <fieldset><legend>Couleur</legend><div class="colors">
        ${[...new Set([...colors,topic?.color].filter(Boolean))].map(color=>`<label class="swatch" style="--color:${color}">
          <input type="radio" name="color" value="${color}" aria-label="${color}" ${(topic?.color||colors[0])===color?'checked':''}>${icon('check')}</label>`).join('')}
      </div></fieldset><div class="actions">
      ${topic?ib('del-topic','trash-2','Supprimer le thème',topic.id,'red left'):''}
      <button type="button" class="secondary" data-action="close">Annuler</button>
      <button class="primary">${topic?'Enregistrer':'Créer le thème'}</button></div></form>`,'small');
    if(topic) $('[data-action="del-topic"]',dialog).onclick=()=>ask('Supprimer ce thème ?',
      'Les fiches du thème « '+topic.name+' » resteront dans votre fil.','Supprimer',async()=>{
        const state=getState();
        await write({topics:state.topics.filter(t=>t.id!==topic.id),
          entries:state.entries.map(e=>({...e,topics:e.topics.filter(id=>id!==topic.id)}))});
        dialog.close();
        message('Thème supprimé');
      },true);
    $('form',dialog).onsubmit=async ev=>{
      ev.preventDefault();
      const input=new FormData(ev.target);
      const name=input.get('name').trim(), state=getState();
      if(!name) return message('Donnez un nom au thème.',true);
      if(state.topics.some(t=>t.id!==topic?.id&&compact(t.name)===compact(name))) return message('Ce thème existe déjà.',true);
      const next={id:topic?.id||crypto.randomUUID(), name, color:input.get('color')};
      try {
        await write({...state,topics:topic?state.topics.map(t=>t.id===topic.id?next:t):[...state.topics,next]});
        dialog.close();
        onCreate?.(next.id);
        message(topic?'Thème mis à jour':'Thème créé');
      } catch(err) { message(err.message,true); }
    };
  }

  function edit(entry,defaults={},linkMode=false) {
    const data={id:crypto.randomUUID(), type:'note', title:'', body:'', url:'', source:'', topics:[],
      links:[], date:day(), archived:false, favorite:false, verify:false, createdAt:Date.now(),
      attachment:null, cover:'', ...defaults, ...entry, demo:false};
    const selected=new Set(data.links);
    const pending=[];
    const chosen=new Set(data.topics);
    const dialog=modal(linkMode?'Relier des informations':entry?'Modifier l’info':'Nouvelle info',`<form>
      ${linkMode?`<h3>${esc(titleOf(data))}</h3>`:`
      <fieldset class="type-choice"><legend class="sr">Type d’information</legend>${Object.entries(types).map(([id,[label,symbol]])=>
        `<label><input type="radio" name="type" value="${id}" ${data.type===id?'checked':''}>${icon(symbol,16)}${label}</label>`).join('')}</fieldset>
      <label><span id="title-label">Titre</span><input type="text" name="title" maxlength="500" value="${esc(data.title)}" autofocus></label>
      <label id="body-label"><span>Note</span><textarea rows="3" name="body">${esc(data.body)}</textarea></label>
      <div class="row"><label>Source<input type="text" name="source" placeholder="Média, émission, personne…" maxlength="500" value="${esc(data.source)}"></label>
      <label>Date<input type="date" name="date" required min="0001-01-01" max="9999-12-31" value="${data.date}"></label></div>
      <label>Adresse du lien<input type="url" name="url" maxlength="8192" value="${esc(data.url)}" placeholder="https://…" inputmode="url"></label>
      <div class="references"></div><div class="upload-area"><input class="sr" type="file" id="attach" accept="image/png,image/jpeg,image/gif,image/webp,application/pdf">
      <div id="file-preview"></div></div>
      <fieldset><legend>Thèmes</legend><div class="choices" id="topic-choice"></div></fieldset>`}
      <details class="link-choice" ${linkMode||selected.size?'open':''}>
        <summary>${icon('link-2')} Relier des fiches <span class="counter"></span>${icon('chevron-down',16)}</summary>
        <input type="search" maxlength="500" placeholder="Rechercher ou saisir un nom…" aria-label="Rechercher ou saisir un nom" ${linkMode?'autofocus':''}>
        <div class="quick-links">
          <button type="button" class="secondary person" data-create="person">${icon('user-round',16)} + Personnalité</button>
          <button type="button" class="secondary country" data-create="country">${icon('earth',16)} + Pays</button>
          <button type="button" class="secondary organization" data-create="organization">${icon('building',16)} + Organisation</button>
        </div>
        <small class="quick-status" role="status"></small>
        <div class="check-list"></div><div class="relations"></div>
      </details>
      ${linkMode?'':`<div class="flags">
        <label><input type="checkbox" name="verify" ${data.verify?'checked':''}> À vérifier</label>
        <label><input type="checkbox" name="favorite" ${data.favorite?'checked':''}> Favori</label>
      </div>`}
      <div class="actions"><button type="button" class="secondary" data-action="close">Annuler</button>
      <button type="submit" class="primary">${entry?'Enregistrer':'Ajouter au fil'}</button></div></form>`,linkMode?'link-editor':'editor');
    const form=$('form',dialog);
    const submit=$('[type=submit]',form);
    const filter=$('input[type=search]',form);
    const markDirty=()=>dialog.dirty=true;
    form.addEventListener('input',ev=>{ if(ev.target!==filter) markDirty(); });
    const relations=linkEditor(form,data,selected,()=>[...pending,...getState().entries]);
    const collect=linkMode?null:editSources(form,data);
    function related() {
      relations.redraw();
      const state=getState();
      const list=[...pending,...state.entries].filter(e=>e.id!==data.id&&searchEntry(e,state.topics,filter.value))
        .sort((a,b)=>Number(selected.has(b.id))-Number(selected.has(a.id))||b.date.localeCompare(a.date));
      $('.counter',form).textContent=selected.size;
      $('.check-list',form).innerHTML=list.map(e=>`<label><input type="checkbox" value="${e.id}" ${selected.has(e.id)?'checked':''}>
      ${typeMark(e)} <span>${esc(titleOf(e))}${e.archived?' · Archive':''}</span><small>${pending.includes(e)?'Création à la sauvegarde':shortDate(e.date)}</small></label>`).join('')||
        `<p>${filter.value?'Aucune info trouvée.':'Créez une deuxième info pour établir un lien.'}</p>`;
    }
    const status=$('.quick-status',form);
    filter.oninput=()=>{status.textContent='';related();};
    filter.onkeydown=ev=>{if(ev.key==='Enter')ev.preventDefault();};
    for(const button of $$('[data-create]',form))button.onclick=()=>{
      const title=filter.value.trim(),type=button.dataset.create;
      filter.focus();
      if(!title){status.textContent='Saisissez le nom ci-dessus, puis cliquez sur « '+button.textContent.trim()+' ».';return;}
      const same=e=>e.type===type&&compact(e.title)===compact(title);
      if(same(data)||(!linkMode&&form.elements.type.value===type&&compact(form.elements.title.value)===compact(title))){
        status.textContent='Une fiche ne peut pas être reliée à elle-même.';return;
      }
      let target=[...pending,...getState().entries].find(same);
      if(!target){
        target={id:crypto.randomUUID(),title,type,body:'',source:'',url:'',topics:[],links:[data.id],
          favorite:false,archived:false,verify:false,attachment:null,cover:'',demo:false,date:day(),createdAt:entry?Date.now():data.createdAt-1};
        pending.unshift(target);
      }
      selected.add(target.id);
      markDirty();filter.value='';related();
      status.textContent=target.title+' · '+(pending.includes(target)?'Création et lien à l’enregistrement':'Fiche existante sélectionnée');
    };
    $('.check-list',form).onchange=e=>{
      if(e.target.checked) selected.add(e.target.value);
      else selected.delete(e.target.value);
      relations.redraw();
      $('.counter',form).textContent=selected.size;
    };
    related();
    if (!linkMode) {
      function drawTopics(){
        const box=$('#topic-choice',form);
        box.innerHTML=getState().topics.map(t=>`<label style="--color:${t.color}">
          <input type="checkbox" value="${t.id}" ${chosen.has(t.id)?'checked':''}>${dot(t)}${esc(t.name)}</label>`).join('')+
          `<button type="button" class="add-topic">${icon('plus',14)} Créer</button>`;
        box.onchange=e=>e.target.checked?chosen.add(e.target.value):chosen.delete(e.target.value);
        $('.add-topic',box).onclick=()=>editTopic(null,id=>{chosen.add(id);markDirty();drawTopics();});
      }
      drawTopics();
      const input=$('#attach',form);
      function filePreview() {
        const f=data.attachment;
        const slot=$('#file-preview',form);
        slot.innerHTML=f||data.cover ? `<div class="file">
          ${f?.mime==='application/pdf'?icon('file-text',26):`<img src="${f?.data||data.cover}" alt="">`}
          <span>${esc(f?.name||'Illustration d’exemple')}</span>${ib('detach','x','Retirer la pièce jointe')}</div>` :
          `<button type="button" class="drop-button">${icon('paperclip',16)} Joindre une image ou un PDF <small>10 Mo max.</small></button>`;
        if(f||data.cover) $('button',slot).onclick=()=>{data.attachment=null;data.cover=''; markDirty();filePreview();updateType();};
        else $('button',slot).onclick=()=>input.click();
      }
      function updateType(){
        const type=form.elements.type.value;
        const entity=['person','country','organization'].includes(type);
        $('#title-label',form).textContent=({person:'Nom de la personnalité',organization:'Nom de l’organisation',country:'Nom du pays'})[type]||'Titre';
        form.elements.title.required=entity;
        form.elements.title.placeholder=({person:'Prénom et nom',country:'Nom du pays',organization:'Parti, association, entreprise…'})[type]||'Donnez un titre à votre info';
        $('#body-label span',form).textContent=({organization:'Activités et rôle',person:'Fonction et biographie',country:'Contexte et repères',note:'Note',quote:'Citation',article:'Résumé ou commentaire',image:'Légende',document:'Description'})[type];
        form.elements.body.placeholder=type==='quote'?'Saisissez les mots exacts…':'Qu’aimeriez-vous retenir ?';
        form.elements.url.required=false;
        form.dataset.type=type;
      }
      form.onchange=updateType;
      async function attach(file) {
        if(!file) return;
        submit.disabled=true;
        try {
          data.attachment=await readAttachment(file);
          data.cover='';
          if(form.elements.type.value==='note'&&!entry&&!form.elements.body.value)
            form.elements.type.value=data.attachment.mime==='application/pdf'?'document':'image';
          $('.error',dialog).hidden=true;
          markDirty(); filePreview();
        } catch(error) { message(error.message,true); }
        finally { input.value=''; updateType(); submit.disabled=false; }
      }
      input.onchange=()=>attach(input.files[0]);
      form.ondragover=e=>{ if(e.dataTransfer.types.includes('Files')) e.preventDefault(); };
      form.ondrop=e=>{ if(e.dataTransfer.files.length){e.preventDefault();attach(e.dataTransfer.files[0]);} };
      form.onpaste=e=>{ if(e.clipboardData.files.length){e.preventDefault();attach(e.clipboardData.files[0]);} };
      form.elements.url.onblur=ev=>{
        const url=ev.target.value.trim();
        if(/^([\w-]+\.)+[\w-]+(\/.*)?$/i.test(url)) ev.target.value='https://'+url;
      };
      filePreview(); updateType();
    }
    form.onsubmit=async event=>{
      event.preventDefault();
      const fields=new FormData(form);
      data.links=[...selected];
      if(!linkMode){
        for(const name of ['type','title','body','source','date','url']) data[name]=fields.get(name).trim();
        data.topics=[...chosen];
        data.verify=fields.has('verify');
        data.favorite=fields.has('favorite');
        collect();
        if(data.type==='article'&&!data.url&&!data.attachment&&!data.sources.some(s=>s.url))return message('Ajoutez un lien ou une pièce jointe.',true);
        if(['person','country','organization'].includes(data.type)&&!data.title)return message('Indiquez un nom.',true);
        if(pending.some(e=>selected.has(e.id)&&e.type===data.type&&compact(e.title)===compact(data.title)))return message('Retirez le lien vers la fiche du même nom.',true);
        if(!data.title&&!data.body&&!data.url&&!data.attachment&&!data.cover)
          return message('Saisissez un titre, du texte, un lien ou joignez un fichier.',true);
        if(data.type==='image'&&!data.cover&&!data.attachment?.mime.startsWith('image/'))
          return message('Joignez une image à cette fiche.',true);
        if(data.type==='document'&&!data.attachment&&!data.url)
          return message('Joignez un fichier ou indiquez son adresse.',true);
        if(data.type==='quote'&&!data.body) return message('Saisissez le texte de la citation.',true);
        if(data.url&&!/^https?:\/\//i.test(data.url)) return message('Utilisez une adresse http:// ou https://.',true);
      }
      submit.disabled=true;
      try {
        const state=getState();
        const entries=state.entries.map(e=>{
          if(e.id===data.id) return data;
          if(e.links.includes(data.id)===selected.has(e.id)) return e;
          const links=selected.has(e.id)?[...e.links,data.id]:e.links.filter(key=>key!==data.id);
          return {...e, links};
        });
        entries.unshift(...pending.filter(e=>selected.has(e.id)));
        if(!entry) entries.unshift(data);
        await write({...state,entries:relations.apply(entries)});
        dialog.close();
        onSave(data,!!entry);
        message(linkMode?plural(selected.size,'lien')+' · Mise à jour enregistrée':entry?'Info mise à jour':'Info ajoutée au fil');
      } catch(err){ message(err.message,true); }
      finally { submit.disabled=false; }
    };
  }
  return {edit,editTopic};
}
