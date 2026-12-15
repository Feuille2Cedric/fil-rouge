import { user } from './cloud.js?v=3';

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));

export function layout(map, positions, wires, labelWidth, defaultPath) {
  const {width:w,height:h}=map.viewBox.baseVal;
  const key='fil-rouge:layout:'+(user?.id||'local');
  const read=()=>{try{return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}};
  const prefs=read();
  const nodes=[...map.querySelectorAll('.node')];
  const original=new Map(positions);
  let drag;
  const point=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(map.getScreenCTM().inverse());
  const name=el=>el.dataset.id?'node:'+el.dataset.id:'edge:'+el.dataset.a+':'+el.dataset.b;
  function draw(){
    for(const n of nodes){
      const xy=prefs[name(n)];
      if(!xy)continue;
      const pos=[clamp(xy[0]*w,labelWidth/2+3,w-labelWidth/2-3),clamp(xy[1]*h,25,h-70)];
      positions.set(n.dataset.id,pos);
      n.setAttribute('transform','translate('+pos+')');
    }
    for(const path of wires){
      const {a,b}=path.dataset;
      const from=positions.get(a),to=positions.get(b),bend=prefs[name(path)];
      const line=bend?`M${from} Q${2*bend[0]*w-(from[0]+to[0])/2} ${2*bend[1]*h-(from[1]+to[1])/2} ${to}`:
        prefs['node:'+a]||prefs['node:'+b]?`M${from} L${to}`:defaultPath(from,to);
      path.setAttribute('d',line);
      path.hit.setAttribute('d',line);
    }
  }
  for(const path of wires){
    const hit=path.cloneNode(false);
    hit.setAttribute('class','wire-hit');
    path.after(hit);
    path.hit=hit;
    hit.onpointerenter=()=>path.classList.add('hover');
    hit.onpointerleave=()=>path.classList.remove('hover');
  }
  draw();
  map.onpointerdown=e=>{
    const el=e.target.closest('.node,.wire-hit');
    if(!el||e.button!==0||!e.isPrimary)return;
    e.stopPropagation();
    const p=point(e),id=el.dataset.id;
    drag={el,k:name(el),p,x:e.clientX,y:e.clientY,origin:id?positions.get(id):[p.x,p.y],pointer:e.pointerId};
    el.setPointerCapture(e.pointerId);
  };
  map.onpointermove=e=>{
    if(!drag||e.pointerId!==drag.pointer)return;
    if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4)return;
    drag.moved=true;
    const p=point(e);
    drag.el.classList.add('dragging');
    prefs[drag.k]=[clamp((drag.origin[0]+p.x-drag.p.x)/w,.01,.99),clamp((drag.origin[1]+p.y-drag.p.y)/h,.02,.98)];
    draw();
  };
  map.onlostpointercapture=map.onpointerup=map.onpointercancel=e=>{
    if(!drag||e.pointerId!==drag.pointer)return;
    if(drag.moved){
      drag.el.classList.remove('dragging');
      const stop=evt=>evt.stopPropagation();
      map.addEventListener('click',stop,{capture:true,once:true});
      setTimeout(()=>map.removeEventListener('click',stop,true),100);
      try{localStorage.setItem(key,JSON.stringify({...read(),[drag.k]:prefs[drag.k]}));}catch{}
    }
    drag=null;
  };
  map.closest('.network').querySelector('.reset-layout').onclick=()=>{
    try{localStorage.removeItem(key);}catch{}
    for(const k of Object.keys(prefs)) delete prefs[k];
    for(const n of nodes){
      const xy=original.get(n.dataset.id);
      positions.set(n.dataset.id,xy);
      n.setAttribute('transform','translate('+xy+')');
    }
    draw();
  };
}
