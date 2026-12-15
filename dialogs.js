import { $, ib, esc } from './ui.js?v=4';

export const topDialog = () => $('dialog:last-child');
export function closeAll() {
  while (topDialog()) topDialog().close();
}

export function message(text,error=false) {
  const toast = $('#toast');
  const dialog=topDialog();
  if (dialog && error) {
    const box=$('.error', dialog);
    box.textContent=text;
    box.hidden=false;
    box.scrollIntoView({block:'nearest'});
    return;
  }
  clearTimeout(message.timer);
  toast.classList.toggle('bad',error);
  toast.textContent=text;
  toast.classList.add('visible');
  message.timer=setTimeout(()=>toast.classList.remove('visible'),error?7000:3000);
}

export function modal(title,content,cls='',onClose) {
  const dialog=document.createElement('dialog');
  dialog.className=cls;
  dialog.setAttribute('aria-label',title);
  dialog.innerHTML=`<div class="modal-head"><h2>${esc(title)}</h2>${ib('close','x','Fermer')}</div>
    <div class="modal-scroll">${content}<p role="alert" hidden class="error"></p></div>`;
  $('#dialogs').append(dialog);
  const close=dialog.close.bind(dialog);
  dialog.close=()=>{
    if (!dialog.open) return;
    close();
    dialog.remove();
    onClose?.();
  };
  dialog.addEventListener('cancel',e=>{ e.preventDefault(); dismiss(); });
  let outside=false;
  dialog.addEventListener('pointerdown',e=>outside=e.target===dialog);
  dialog.addEventListener('click',e=>{ if(e.target===dialog && outside) dismiss(); });
  dialog.showModal();
  return dialog;
}

export function ask(title,body,action,callback,danger=false) {
  const dialog=modal(title,`<p>${esc(body)}</p><div class="actions">
    <button class="secondary" data-action="close">Annuler</button>
    <button id="confirm" class="primary ${danger?'danger':''}">${esc(action)}</button></div>`,'small');
  $('#confirm',dialog).onclick=async e=>{
    e.currentTarget.disabled=true;
    try { await callback(); dialog.close(); }
    catch (error) { message(error.message,true); $('#confirm',dialog).disabled=false; }
  };
}

export function dismiss() {
  const dialog=topDialog();
  if (dialog?.dirty) {
    ask('Abandonner les modifications ?','Les changements en cours ne seront pas enregistrés.','Abandonner',()=>dialog.close(),true);
  } else dialog?.close();
}
