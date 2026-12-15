export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export const compact = str => str.trim().normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
export const icon = (id, size=18) => `<svg width="${size}" height="${size}" class="icon" aria-hidden="true"><use href="./assets/icons.svg?v=4#${id}"></use></svg>`;
export const ib = (action, symbol, label, id='', cls='') =>
  `<button type="button" class="icon-btn ${cls}" data-action="${action}" data-id="${id}" title="${esc(label)}" aria-label="${esc(label)}">${icon(symbol)}</button>`;
export const plural = (n, text) => `${n} ${text}${n>1?'s':''}`;
export const types = {
  person:['Personnalité','user-round'], country:['Pays','earth'], organization:['Organisation','building'],
  article:['Article','newspaper'], note:['Note','sticky-note'], image:['Image','image'],
  quote:['Citation','quote'], document:['Document','file-text']
};
export const titleOf = e => e.title || e.body.slice(0,100) || e.attachment?.name || (e.url && new URL(e.url).hostname) || types[e.type][0];
export const sourceOf = e => e.source || (e.url && new URL(e.url).hostname.replace(/^www\./,''));
export const dot = t => `<i class="dot" style="--color:${t.color}"></i>`;
export const pill = (t,action='topic') => `<button type="button" class="pill" data-action="${action}" data-id="${t.id}" style="--color:${t.color}">${dot(t)}<span>${esc(t.name)}</span></button>`;
export const typeMark = entry => `<span class="type-mark ${entry.type}">${icon(types[entry.type][1],16)}${types[entry.type][0]}</span>`;
export function shortDate(date) {
  return new Date(date+'T12:00:00').toLocaleDateString('fr-FR',{day:'numeric', month:'short',year:'numeric'});
}
export function searchEntry(e,topics,query) {
  if (!query) return true;
  const text = compact([e.title,e.body,e.url,e.source,e.date,types[e.type][0],e.attachment?.name, ...(e.sources||[]).flatMap(s=>[s.name,s.url,s.rating]), ...(e.relations||[]).map(r=>r.label),
    ...topics.filter(t=>e.topics.includes(t.id)).map(t=>t.name)].join(' '));
  return compact(query).split(/\s+/).every(word => text.includes(word));
}
