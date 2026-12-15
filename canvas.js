import {layout} from './layout.js?v=5';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

// Placement déterministe. Une liaison avec un gros nœud attire moins ses
// voisins pour laisser les petits groupes se former autour de leurs liens.
function positions(nodes,wires,w,h,center){
  const n=nodes.length;
  const pts=nodes.map((node,i)=>{
    const angle=i*2.39996,r=Math.sqrt(i/n)*.4;
    return {x:w*r*Math.cos(angle),y:h*r*Math.sin(angle),dx:0,dy:0,id:node.dataset.id,d:0};
  });
  const byId=new Map(pts.map(p=>[p.id,p]));
  const pairs=wires.map(({dataset:{a,b}})=>{
    const u=byId.get(a),v=byId.get(b);
    u.d++;v.d++;
    return [u,v];
  });
  if(center){
    const others=pts.filter(p=>p.id!==center);
    others.forEach((p,i)=>{
      const a=i*2*Math.PI/others.length;
      const r=others.length>17&&i%2?.54:1;
      p.x=Math.cos(a)*w*.36*r;p.y=Math.sin(a)*h*.37*r;
    });
    byId.get(center).x=byId.get(center).y=0;
  } else if(n<500){
    const k=Math.sqrt(w*h/n)*.65;
    for(let iter=0;iter<135;iter++){
      for(const p of pts){p.dx=-p.x*.15;p.dy=-p.y*.15;}
      for(let i=0;i<n;i++)for(let j=0;j<i;j++){
        const a=pts[i],b=pts[j],x=a.x-b.x,y=a.y-b.y;
        const f=k*k/(x*x+y*y+.1);
        a.dx+=x*f;a.dy+=y*f;b.dx-=x*f;b.dy-=y*f;
      }
      for(const [a,b] of pairs){
        const x=a.x-b.x,y=a.y-b.y,f=Math.sqrt(x*x+y*y)/k/Math.pow(Math.max(a.d,b.d),.32);
        a.dx-=x*f;b.dx+=x*f;a.dy-=y*f;b.dy+=y*f;
      }
      for(const p of pts){
        const t=Math.min(.35, k*.36*(1-iter/135)/(Math.hypot(p.dx,p.dy)||1));
        p.x+=p.dx*t;p.y+=p.dy*t;
      }
    }
  }
  for(const [axis,len,padding] of [['x',w,94],['y',h,70]]){
    const vals=pts.map(p=>p[axis]),min=Math.min(...vals),max=Math.max(...vals);
    for(const p of pts)p[axis]=(max-min<1)?len/2:padding+(p[axis]-min)/(max-min)*(len-padding*2);
  }
  // Écarter les titres voisins sans casser les regroupements.
  if(n<500)for(let pass=0;pass<70;pass++)for(let i=0;i<n;i++)for(let j=0;j<i;j++){
    const a=pts[i],b=pts[j],dx=a.x-b.x,dy=a.y-b.y;
    if(Math.abs(dx)>=184||Math.abs(dy)>=103)continue;
    const axis=Math.abs(dx)/184>Math.abs(dy)/103?'x':'y';
    const pad=axis==='x'?94:70,len=axis==='x'?w:h;
    const d=a[axis]-b[axis],shift=((axis==='x'?185:104)-Math.abs(d))*(d<0?-.51:.51);
    a[axis]=clamp(a[axis]+shift,pad,len-pad);
    b[axis]=clamp(b[axis]-shift,pad,len-pad);
  }
  return new Map(pts.map(p=>[p.id,[p.x,p.y]]));
}

let observer;
export function resizeNetwork(change=0){
  const map=document.getElementById('map');
  if(!map)return;
  if(map.adjust){map.adjust(change);return;}
  const area=map.parentElement, panel=area.parentElement;
  const nodes=[...map.querySelectorAll('.node')],wires=[...map.querySelectorAll('.wire')];
  const center=panel.dataset.center,n=nodes.length;
  const aspect=area.clientWidth<520?.84:1.28;
  const width=Math.max(430,Math.round(Math.sqrt(n*aspect)*196));
  const height=Math.max(330,Math.round(Math.sqrt(n/aspect)*190));
  map.setAttribute('viewBox','0 0 '+width+' '+height);
  const pts=positions(nodes,wires,width,height,center);
  for(const node of nodes){
    node.setAttribute('transform','translate('+pts.get(node.dataset.id)+')');
    for(const box of node.querySelectorAll('rect,foreignObject')){
      box.setAttribute('x',-86);box.setAttribute('width',172);
    }
  }
  layout(map,pts,wires,172,(a,b)=>'M'+a+' L'+b);
  let x=width/2,y=height/2,z=1,scale=1;
  const indicator=panel.querySelector('.zoom-value');
  const ranked=nodes.slice().sort((a,b)=>Number(b.dataset.id===center)-Number(a.dataset.id===center)||b.dataset.count-a.dataset.count);
  const ctx=document.createElement('canvas').getContext('2d');
  ctx.font='650 11px Inter, sans-serif';
  const names=ranked.map(node=>{
    const text=node.querySelector('span').textContent;
    const label=document.createElementNS(map.namespaceURI,'text');
    let short=text;
    while(short.length>1&&ctx.measureText(short).width>115)short=short.slice(0,-1);
    label.textContent=short===text?text:short.trim()+'…';
    label.setAttribute('class','brief');
    label.setAttribute('text-anchor','middle');
    node.append(label);
    return {node,label,len:ctx.measureText(label.textContent).width+8};
  });
  function annotate(){
    const coords=names.map(({node})=>{
      const {e,f}=node.transform.baseVal.getItem(0).matrix;
      return [(e-x)*scale+area.clientWidth/2,(f-y)*scale+area.clientHeight/2];
    });
    const r=clamp(22*scale,8,18);
    const boxes=coords.map(([a,b])=>[a-r,b-r,a+r,b+r]);
    names.forEach(({label,len},i)=>{
      label.style.display='none';
      if(scale>=.76)return;
      const [a,b]=coords[i];
      for(const off of [r+11,-r-11]){
        const l=a-len/2,t=b+off-8,right=l+len,bot=t+16;
        if(l<1||right>area.clientWidth||t<0||bot>area.clientHeight||boxes.some(([u,v,m,k])=>l<m&&right>u&&t<k&&bot>v))continue;
        boxes.push([l,t,right,bot]);
        label.setAttribute('transform','translate(0 '+((off+4)/scale)+') scale('+(1/scale)+')');
        label.style.display='block';break;
      }
    });
  }
  function paint(){
    const w=area.clientWidth,h=area.clientHeight;
    if(!w||!h)return;
    scale=Math.min(1.25,w/width,h/height)*z;
    const vx=w/scale,vy=h/scale;
    x=clamp(x,Math.min(width/2,vx*.28),Math.max(width/2,width-vx*.28));
    y=clamp(y,Math.min(height/2,vy*.28),Math.max(height/2,height-vy*.28));
    map.setAttribute('viewBox',[x-vx/2,y-vy/2,vx,vy].join(' '));
    indicator.textContent=Math.round(z*100)+' %';
    map.classList.toggle('compact-map',scale<.76);
    map.classList.toggle('tiny-map',scale<.49);
    map.style.setProperty('--mag',clamp(1/scale,1,1.58));
    map.classList.toggle('show-captions',scale>.78&&n<9);
    annotate();
  }
  function zoom(next,px=0,py=0){
    const old=z;z=clamp(next,.65,Math.max(6,width/area.clientWidth*1.8));
    x+=px/scale*(1-old/z);y+=py/scale*(1-old/z);paint();
  }
  map.adjust=delta=>{
    if(delta===0){x=width/2;y=height/2;z=1;paint();}
    else zoom(z*(delta>0?1.32:1/1.32));
  };
  area.onwheel=e=>{
    e.preventDefault();
    const r=area.getBoundingClientRect();
    zoom(z*Math.exp(-clamp(e.deltaY,-125,125)*.0026),e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2);
  };
  const pointers=new Map();
  area.onpointerdown=e=>{
    if(e.button!==0)return;
    area.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,[e.clientX,e.clientY]);
  };
  area.onpointermove=e=>{
    const p=pointers.get(e.pointerId);
    if(!p)return;
    const q=[...pointers.values()].find(v=>v!==p);
    if(q)zoom(z*Math.hypot(e.clientX-q[0],e.clientY-q[1])/Math.max(1,Math.hypot(p[0]-q[0],p[1]-q[1])));
    else{x-=(e.clientX-p[0])/scale;y-=(e.clientY-p[1])/scale;paint();}
    pointers.set(e.pointerId,[e.clientX,e.clientY]);
  };
  area.onlostpointercapture=area.onpointercancel=e=>pointers.delete(e.pointerId);
  const tip=panel.querySelector('.map-tip');
  function spotlight(node){
    const id=node?.dataset.id,lit=new Set([id]);
    for(const w of wires){
      const on=w.dataset.a===id||w.dataset.b===id;
      if(on){lit.add(w.dataset.a);lit.add(w.dataset.b);}
      w.classList.toggle('bright',on);
      w.classList.toggle('faint',!!id&&!on);
    }
    nodes.forEach(p=>p.classList.toggle('faded',!!id&&!lit.has(p.dataset.id)));
    tip.textContent=node?.getAttribute('aria-label')||'';
  }
  for(const node of nodes){
    node.onpointerenter=()=>spotlight(node);
    node.onpointerleave=()=>spotlight(null);
    node.onfocus=()=>spotlight(node);
    node.onblur=()=>spotlight(null);
  }
  for(const w of wires){
    w.hit.addEventListener('pointerenter',()=>{
      const title=id=>nodes.find(p=>p.dataset.id===id).querySelector('span').textContent;
      const {a,b,dir,label}=w.dataset;
      tip.textContent=title(dir<0?b:a)+' '+(Number(dir)?'→':'↔')+' '+(label||'Lien')+' · '+title(dir<0?a:b);
    });
    w.hit.onpointerleave=()=>{w.classList.remove('hover');tip.textContent='';};
  }
  observer?.disconnect();
  map.addEventListener('pointerup',()=>requestAnimationFrame(annotate));
  panel.querySelector('.reset-layout').addEventListener('click',()=>map.adjust(0));
  observer=new ResizeObserver((_,self)=>area.isConnected?paint():self.disconnect());
  observer.observe(area);paint();
}
