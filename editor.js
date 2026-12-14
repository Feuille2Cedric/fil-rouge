import { $, $$, icon, ib, types, esc, dot, compact, titleOf, searchEntry, shortDate, plural } from './ui.js';
import { modal, message, ask } from './dialogs.js';
import { readAttachment } from './storage.js';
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
    const chosen=new Set(data.topics);
    const dialog=modal(linkMode?'Relier des informations':entry?'Modifier l’info':'Nouvelle info',`<form>
      ${linkMode?`<h3>${esc(titleOf(data))}</h3>`:`
      <fieldset class="type-choice"><legend class="sr">Type d’information</legend>${Object.entries(types).map(([id,[label,symbol]])=>
        `<label><input type="radio" name="type" value="${id}" ${data.type===id?'checked':''}>${icon(symbol,16)}${label}</label>`).join('')}</fieldset>
      <label>Titre<input type="text" name="title" placeholder="Donnez un titre à votre info" maxlength="500" value="${esc(data.title)}" autofocus></label>
      <label id="body-label"><span>Note</span><textarea rows="3" name="body">${esc(data.body)}</textarea></label>
      <div class="row"><label>Source<input type="text" name="source" placeholder="Média, émission, personne…" maxlength="500" value="${esc(data.source)}"></label>
      <label>Date<input type="date" name="date" required min="0001-01-01" max="9999-12-31" value="${data.date}"></label></div>
      <label>Adresse du lien<input type="url" name="url" maxlength="8192" value="${esc(data.url)}" placeholder="https://…" inputmode="url"></label>
      <div class="upload-area"><input class="sr" type="file" id="attach" accept="image/png,image/jpeg,image/gif,image/webp,application/pdf">
      <div id="file-preview"></div></div>
      <fieldset><legend>Thèmes</legend><div class="choices" id="topic-choice"></div></fieldset>`}
      <details class="link-choice" ${linkMode||selected.size?'open':''}>
        <summary>${icon('link-2')} Relier à d’autres infos <span class="counter"></span>${icon('chevron-down',16)}</summary>
        <input type="search" placeholder="Rechercher une info à relier…" aria-label="Rechercher une info à relier" ${linkMode?'autofocus':''}>
        <div class="check-list"></div>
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
    function related() {
      const state=getState();
      const list=state.entries.filter(e=>e.id!==data.id&&searchEntry(e,state.topics,filter.value))
        .sort((a,b)=>Number(selected.has(b.id))-Number(selected.has(a.id))||b.date.localeCompare(a.date));
      $('.counter',form).textContent=selected.size;
      $('.check-list',form).innerHTML=list.map(e=>`<label><input type="checkbox" value="${e.id}" ${selected.has(e.id)?'checked':''}>
      ${icon(types[e.type][1],16)} <span>${esc(titleOf(e))}${e.archived?' · Archive':''}</span><small>${shortDate(e.date)}</small></label>`).join('')||
        `<p>${filter.value?'Aucune info trouvée.':'Créez une deuxième info pour établir un lien.'}</p>`;
    }
    filter.oninput=related;
    $('.check-list',form).onchange=e=>{
      if(e.target.checked) selected.add(e.target.value);
      else selected.delete(e.target.value);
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
        $('#body-label span',form).textContent=({note:'Note',quote:'Citation',article:'Résumé ou commentaire',image:'Légende',document:'Description'})[type];
        form.elements.body.placeholder=type==='quote'?'Saisissez les mots exacts…':'Qu’aimeriez-vous retenir ?';
        form.elements.url.required=type==='article'&&!data.attachment;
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
        if(!entry) entries.unshift(data);
        await write({...state,entries});
        dialog.close();
        onSave(data,!!entry);
        message(linkMode?plural(selected.size,'lien')+' · Mise à jour enregistrée':entry?'Info mise à jour':'Info ajoutée au fil');
      } catch(err){ message(err.message,true); }
      finally { submit.disabled=false; }
    };
  }
  return {edit,editTopic};
}
