import {relation,face} from './research.js';
export {resizeNetwork} from './canvas.js';
import {esc, titleOf, icon, ib, plural, types} from './ui.js?v=4';

export function edges(items) {
  const keys=new Set(items.map(e=>e.id));
  return items.flatMap(e=>e.links.filter(k=>keys.has(k) && k>e.id).map(k=>[e.id,k]));
}

function counts(items,links) {
  const degree=new Map(items.map(e=>[e.id,0]));
  for(const [a,b] of links) {
    degree.set(a,degree.get(a)+1);
    degree.set(b,degree.get(b)+1);
  }
  return degree;
}

const colorOf = e=>({person:'#7750c5',country:'#078678',organization:'#ca751f',article:'#d94137',quote:'#497bda'})[e.type]||'#497bda';

// On part d’emplacements distincts, puis on rapproche les voisins sans jamais
// superposer deux titres. Le résultat reste stable quand la sélection change.
function arrange(nodes,links,slots,step=0,gap=0) {
  if(nodes.length>28 || links.length>70 || !links.length) return;
  const order=new Map(nodes.map((id,i)=>[id,i]));
  const pairs=links.map(([a,b])=>[order.get(a),order.get(b)]);
  const cost=()=>{
    let total=0;
    for (const [a,b] of pairs) {
      const dx=slots[a][0]-slots[b][0], dy=slots[a][1]-slots[b][1];
      total+=dx*dx+dy*dy;
      if(step && (Math.abs(dx)>step*1.1 || Math.abs(dy)>gap*1.35)) total+=step*step*3;
    }
    return total;
  };
  let score=cost();
  for(let pass=0;pass<6;pass++) {
    let changed=false;
    for(let i=0;i<slots.length;i++) for(let j=0;j<i;j++) {
      [slots[i],slots[j]]=[slots[j],slots[i]];
      const next=cost();
      if(next<score) { score=next; changed=true; }
      else [slots[i],slots[j]]=[slots[j],slots[i]];
    }
    if(!changed) break;
  }
}

// Sur les grands fils, un parcours en largeur regroupe chaque composante.
function neighbors(entries,degree) {
  const unseen=new Map(entries.map(e=>[e.id,e]));
  const ordered=[];
  function append(id) {
    if(unseen.has(id)) {ordered.push(unseen.get(id)); unseen.delete(id);}
  }
  for(const e of [...entries].sort((a,b)=>degree.get(b.id)-degree.get(a.id))) {
    if(!unseen.has(e.id)) continue;
    const start=ordered.length;
    append(e.id);
    for(let i=start;i<ordered.length;i++) ordered[i].links.forEach(append);
  }
  return ordered;
}

function overviewSlots(n) {
  if(n===1) return [[140,96]];
  if(n===2) return [[70,120],[210,72]];
  if(n===3) return [[140,43],[46,143],[234,136]];
  if(n===4) return [[54,65],[185,30],[226,137],[93,156]];
  const slots=[[138,90]];
  const inner=n>=9 ? 3 : 1;
  if(inner===3) slots.splice(0,1,[88,80],[166,62],[147,130]);
  for(let i=0;i<n-inner;i++) {
    const angle=i*2*Math.PI/(n-inner)-.35;
    slots.push([Math.round(140+115*Math.cos(angle)),Math.round(96+76*Math.sin(angle))]);
  }
  return slots;
}

export function preview(items,topics) {
  const all=edges(items), degree=counts(items,all);
  const selection=items.length>12 ? neighbors(items,degree).slice(0,12) : items;
  const links=edges(selection);
  const slots=overviewSlots(selection.length);
  arrange(selection.map(e=>e.id),links,slots);
  const positions=new Map(selection.map((e,i)=>[e.id,slots[i]]));
  const lines=links.map(([a,b])=>`<path d="M${positions.get(a)} L${positions.get(b)}"/>`).join('');
  const circles=selection.map(e=>{
    const [x,y]=positions.get(e.id);
    const r=6+Math.min(6,degree.get(e.id)*1.3);
    return `<g fill="${colorOf(e,topics)}" transform="translate(${x} ${y})">
      <circle r="${r+5}" opacity=".13"/><circle r="${r}" stroke="white" stroke-width="2"/>
    </g>`;
  }).join('');
  return `<button type="button" class="panel map-preview" data-action="view" data-id="graph">
    <span class="panel-title">Hub des liens ${icon('arrow-up-right',19)}</span>
    <span class="points">${items.length?`<svg viewBox="0 0 280 192" aria-hidden="true">
     <g fill="none" stroke="#adb4bf" stroke-width="1.6">${lines}</g>${circles}</svg>`:`${icon('waypoints',36)} <span>Vos liens apparaîtront ici.</span>`}</span>
    <span class="map-numbers">${plural(items.length,'info')} <b>·</b> ${plural(all.length,'lien')}</span></button>`;
}

export function network(entries,topics,focus) {

  const pivot=entries.find(e=>e.id===focus);
  if(pivot) entries=entries.filter(e=>e===pivot||pivot.links.includes(e.id));
  const links=edges(entries).filter(pair=>!pivot||pair.includes(focus)), degree=counts(entries,links);
  const selected=entries.find(e=>e.id===focus);
  const adjacent=new Set(selected?.links);
  const lookup=new Map(entries.map(e=>[e.id,e]));
  const lines=links.map(([a,b])=>{const r=relation(lookup.get(a),lookup.get(b));return `<path data-dir="${r.dir}" data-label="${esc(r.label)}" class="wire ${selected?(a===focus||b===focus?'hot':'dim'):''}"
    data-a="${esc(a)}" data-b="${esc(b)}"/>`}).join('');
  const points=neighbors(entries,degree).map(e=>{
    const color=colorOf(e,topics), n=degree.get(e.id);
    const photo=face(e);
    const title=esc(titleOf(e));
    const label=`${title} · ${plural(n,'lien')}`;
    return `<g class="node ${selected&&focus!==e.id&&!adjacent.has(e.id)?'muted':''}"
      data-count="${n}" style="--node-color:${color}" data-action="focus-node" data-id="${esc(e.id)}"
      role="button" aria-label="${label}" aria-pressed="${focus===e.id}" tabindex="0">
      <title>${label}</title>
      <rect class="hitbox" y="-24" height="92" rx="11" fill="transparent"/>
      <circle r="23" fill="${color}" opacity=".14"/>
      <circle r="17" stroke="white" stroke-width="2.5" fill="${color}"/>
      <text y="4.5" text-anchor="middle" fill="white" font-size="${n>99?10:13}" font-weight="700">${n}</text>
      ${photo?`<clipPath id="crop-${e.id}"><circle r="18"/></clipPath><image href="${photo}" x="-18" y="-18" width="36" height="36" preserveAspectRatio="xMidYMid slice" clip-path="url(#crop-${e.id})"/><circle cx="16" cy="-13" r="9" fill="${color}"/><text x="16" y="-10" text-anchor="middle" fill="white" font-size="10">${n}</text>`:""}
      <foreignObject y="21" height="48"><div xmlns="http://www.w3.org/1999/xhtml" class="node-title">
        ${['person','country','organization'].includes(e.type)?icon(types[e.type][1],15):''}<span>${title}</span></div></foreignObject>
    </g>`;
  }).join('');
  return `<section class="network panel" data-center="${pivot?.id||''}">
    <div class="net-tools">${pivot?'<button class="all-network" data-action="focus-node">← Tout voir</button>':''}<span>${plural(entries.length,'info')} · ${plural(links.length,'lien')}</span>
    <button type="button" class="icon-btn reset-layout" title="Réinitialiser la disposition" aria-label="Réinitialiser la disposition">${icon("rotate-ccw",16)}</button>${ib('zoom-out','minus','Réduire')}<button class="zoom-value" data-action="zoom-reset" title="Recentrer">100 %</button>${ib('zoom-in','plus','Agrandir')}${ib('map-full','maximize-2','Agrandir ou réduire la carte')}</div>
    <div class="net-scroll points" tabindex="0" role="region" aria-label="Carte interactive des informations">
    <svg id="map" role="group" aria-label="Informations et connexions">${lines}${points}</svg></div>
    <div class="map-tip"></div>
    <div class="key-map">${Object.entries({person:'Personnalité',country:'Pays',organization:'Organisation',article:'Article',note:'Autre'}).map(([type,name])=>'<span style="--t:'+colorOf({type})+'">'+name+'</span>').join('')}</div>
    <p>${pivot?'Liens directs · '+esc(titleOf(pivot)):'Cliquez sur une fiche pour isoler ses liens. Molette pour zoomer, fond à glisser pour naviguer.'}</p>
  </section>`;
}

