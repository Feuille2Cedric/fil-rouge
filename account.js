import { user,auth } from './cloud.js?v=3';
import { $, icon, esc } from './ui.js?v=3';
import { message, modal } from './dialogs.js?v=3';

const mesApps='https://feuille2cedric.github.io/mes-apps/';
export function accountButton(){
  return `<button class="account ${user?'signed':''}" data-action="account"
    aria-label="${user?'Mon compte':'Se connecter'}" title="${user?esc(user.email):'Se connecter avec Mes Apps'}">
    ${icon(user?'cloud-check':'user-round',18)}<span>${user?esc(user.email?.split('@')[0]||'Mon compte'):'Se connecter'}</span></button>`;
}
const errors={
  invalid_credentials:'Adresse ou mot de passe incorrect.',
  email_not_confirmed:'Confirmez votre adresse e-mail avant de vous connecter.',
  over_email_send_rate_limit:'Limite d’envoi atteinte. Réessayez un peu plus tard.',
  over_request_rate_limit:'Trop de tentatives. Réessayez dans quelques minutes.',
  weak_password:'Choisissez un mot de passe plus long et plus difficile à deviner.',
  user_already_exists:'Cette adresse possède déjà un compte. Utilisez la connexion.',
  signup_disabled:'Création de compte indisponible pour le moment.'
};

export function showAccount(){
  if(user){
    const dialog=modal('Mon compte',`<p>Connecté avec <strong>${esc(user.email)}</strong></p>
      <p>Les fiches, les liens et les fichiers de ce compte sont enregistrés dans Supabase et accessibles sur vos autres appareils.</p>
      <div class="stack"><button class="secondary" data-action="refresh">${icon('refresh-cw')}Actualiser mon fil</button>
      <button class="secondary" data-action="backup">${icon('download')}Sauvegarder ou restaurer</button></div>
      <p>La session est partagée avec Mes Apps. La déconnexion concerne aussi les applications qui utilisent cette session dans ce navigateur.</p>
      <button class="secondary red" id="logout">${icon('log-out')} Se déconnecter</button>`,'small');
    $('#logout',dialog).onclick=async()=>{
      const {error}=await auth.signOut({scope:'local'});
      if(error) message('Impossible de se déconnecter. Vérifiez votre connexion.',true);
    };
    return;
  }
  const dialog=modal('Mon compte',`
    <p>Utilisez le même compte que dans Mes Apps pour retrouver votre fil sur tous vos appareils.</p>
    <div class="auth-tabs"><button type="button" aria-pressed="true">Connexion</button><button type="button" aria-pressed="false">Créer un compte</button></div>
    <form><label>Adresse e-mail<input name="email" type="email" autocomplete="username" required autofocus></label>
    <label>Mot de passe<input name="password" type="password" autocomplete="current-password" required></label>
    <label hidden>Confirmer le mot de passe<input name="repeat" type="password" autocomplete="new-password"></label>
    <button class="primary" type="submit">Se connecter</button></form>
    <div id="auth-notice" role="status"></div>
    <button type="button" class="text-btn" id="forgot">Mot de passe oublié ?</button>
    <p class="local-info">Sans connexion, le fil reste dans ce navigateur. Pour le transférer, exportez-le puis restaurez-le une fois connecté. La restauration remplace le fil du compte.</p>`,'small auth');
  const form=$('form',dialog);
  const tabs=[...dialog.querySelectorAll('.auth-tabs button')];
  const submit=$('button',form);
  const password=form.elements.password, repeat=form.elements.repeat;
  const notice=$('#auth-notice',dialog);
  let mode='login';
  function change(next){
    mode=next;
    const signup=mode==='signup',reset=mode==='reset';
    tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===0?!signup:signup)));
    password.required=!reset;
    password.minLength=signup?8:1;
    password.autocomplete=signup?'new-password':'current-password';
    password.placeholder=signup?'8 caractères minimum':'';
    password.closest('label').hidden=reset;
    repeat.required=signup;
    repeat.closest('label').hidden=!signup;
    $('#forgot',dialog).hidden=reset||signup;
    notice.textContent=reset?'Vous recevrez un lien pour choisir un nouveau mot de passe dans Mes Apps.':'';
    $('.error',dialog).hidden=true;
    submit.textContent=signup?'Créer mon compte':reset?'Demander un lien':'Se connecter';
  }
  tabs[0].onclick=()=>change('login');
  tabs[1].onclick=()=>change('signup');
  $('#forgot',dialog).onclick=()=>change('reset');
  form.onsubmit=async event=>{
    event.preventDefault();
    const email=form.elements.email.value.trim();
    const credentials={email,password:password.value};
    if(mode==='signup'&&password.value!==repeat.value) return message('Les deux mots de passe diffèrent.',true);
    const buttons=dialog.querySelectorAll('button');
    buttons.forEach(b=>b.disabled=true);
    $('.error',dialog).hidden=true;
    notice.textContent='Connexion en cours…';
    try {
      const result=mode==='signup'?await auth.signUp({...credentials,options:{emailRedirectTo:mesApps}}):
        mode==='reset'?await auth.resetPasswordForEmail(email,{redirectTo:mesApps}):await auth.signInWithPassword(credentials);
      if(result.error) throw result.error;
      if(mode==='reset') notice.textContent='Si cette adresse possède un compte, consultez vos e-mails pour la suite.';
      else if(!result.data.session) notice.textContent='Consultez vos e-mails pour confirmer votre adresse, puis connectez-vous ici.';
    } catch(error) {
      notice.textContent='';
      message(errors[error.code]||'Impossible de terminer la demande. Vérifiez votre connexion et réessayez.',true);
    } finally {buttons.forEach(b=>b.disabled=false);}
  };
}
