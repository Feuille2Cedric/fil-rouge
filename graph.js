import {relation,face} from './research.js';
import {layout} from './layout.js?v=4';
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

const colorOf = (entry,topics) => topics.find(t=>t.id===entry.topics[0])?.color || ({person:'#7852c3',country:'#138573',organization:'#ca751f'})[entry.type] || '#757b88';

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
  const links=edges(entries), degree=counts(entries,links);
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
      style="--node-color:${color}" data-action="focus-node" data-id="${esc(e.id)}"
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
  return `<section class="network panel">
    <div class="net-tools"><span>${plural(entries.length,'info')} · ${plural(links.length,'lien')}</span>
    <button type="button" class="icon-btn reset-layout" title="Réinitialiser la disposition" aria-label="Réinitialiser la disposition">${icon("rotate-ccw",16)}</button>${ib('zoom-out','minus','Réduire')}${ib('zoom-reset','maximize-2','Ajuster à la largeur')}${ib('zoom-in','plus','Agrandir')}</div>
    <div class="net-scroll points" tabindex="0" role="region" aria-label="Carte interactive des informations">
    <svg id="map" role="group" aria-label="Informations et connexions">${lines}${points}</svg></div>
    <p>Faites glisser une fiche pour la déplacer ou un trait pour le courber. Cliquez sur un point pour voir ses liens.</p>
  </section>`;
}

// Lorsqu’un lien saute une rangée ou une colonne, il contourne les fiches
// intermédiaires dans l’espace libre entre leurs cartouches.
function wirePath([x,y],[u,v],step,gap) {
  if (Math.abs(x-u)>step*1.1 && Math.abs(y-v)<gap*1.35) {
    const lane=Math.max(y,v)-gap*.34;
    return `M${x} ${y} Q${x} ${lane} ${x+(u-x)*.14} ${lane} H${u+(x-u)*.14} Q${u} ${lane} ${u} ${v}`;
  }
  if(Math.abs(y-v)>gap*1.35) {
    const lane=x+(x<=u?1:-1)*(step*.5-5);
    const sign=Math.sign(v-y);
    return `M${x} ${y} Q${lane} ${y} ${lane} ${y+sign*38} V${v-sign*38} Q${lane} ${v} ${u} ${v}`;
  }
  return `M${x} ${y} L${u} ${v}`;
}

function positionMap(map,width) {
  map.querySelectorAll('.wire-hit,.wire-caption').forEach(path=>path.remove());
  const nodes=[...map.querySelectorAll('.node')];
  const wires=[...map.querySelectorAll('.wire')];
  const cols=Math.min(Math.ceil(Math.sqrt(nodes.length*1.3)), Math.max(2,Math.floor(width/171)));
  const rows=Math.ceil(nodes.length/cols);
  const step=Math.min(width/cols,238);
  const named=wires.some(w=>w.dataset.label||Number(w.dataset.dir));
  const gap=named?(width<460?167:202):width<460?114:Math.max(125,Math.min(154,448/rows));
  const height=Math.max(width<460?232:278,rows*gap+24);
  const labelWidth=Math.floor(Math.min(176,step-(width<460?18:30)));
  const slots=nodes.map((node,i)=>{
    const row=Math.floor(i/cols);
    const size=Math.min(cols,nodes.length-row*cols);
    const col=row%2 ? size-1-i%cols : i%cols;
    const x=width/2+(col-(size-1)/2)*step;
    const y=height/2+(row-(rows-1)/2)*gap-21+(size>1?(col%2?1:-1)*gap*.105:0);
    return [Math.round(x),Math.round(y)];
  });
  arrange(nodes.map(n=>n.dataset.id),wires.map(w=>[w.dataset.a,w.dataset.b]),slots,step,gap);
  const positions=new Map();
  nodes.forEach((node,i)=>{
    positions.set(node.dataset.id,slots[i]);
    node.setAttribute('transform',`translate(${slots[i]})`);
    for(const box of node.querySelectorAll('rect,foreignObject')) {
      box.setAttribute('x',-labelWidth/2);
      box.setAttribute('width',labelWidth);
    }
  });
  map.setAttribute('viewBox','0 0 '+width+' '+height);
  layout(map,positions,wires,labelWidth,(a,b)=>wirePath(a,b,step,gap));
}

function enablePan(area) {
  area.addEventListener('pointerdown',event=>{
    if(event.pointerType!=='mouse'||event.button!==0||event.target.closest('.node')) return;
    area.setPointerCapture(event.pointerId);
    const x=event.clientX+area.scrollLeft, y=event.clientY+area.scrollTop;
    area.onpointermove=e=>area.scrollTo(x-e.clientX,y-e.clientY);
    area.onlostpointercapture=()=>area.onpointermove=null;
  });
}

let observer;
export function resizeNetwork(zoom=1) {
  const map=document.getElementById('map');
  if(!map) return;
  const area=map.parentElement;
  if(!map.hasAttribute('viewBox')) {
    positionMap(map,area.clientWidth);
    observer?.disconnect();
    observer=new ResizeObserver((_,self)=>{
      if(!area.isConnected) {self.disconnect();return;}
      if(area.clientWidth && area.clientWidth!==map.viewBox.baseVal.width) positionMap(map,area.clientWidth);
    });
    observer.observe(area);
    enablePan(area);
  }
  const x=(area.scrollLeft+area.clientWidth/2)/area.scrollWidth;
  const y=(area.scrollTop+area.clientHeight/2)/area.scrollHeight;
  map.style.width=(zoom*100)+'%';
  area.scrollTo(x*area.scrollWidth-area.clientWidth/2,y*area.scrollHeight-area.clientHeight/2);
}
