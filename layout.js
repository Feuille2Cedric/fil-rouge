import { user } from './cloud.js?v=4';

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));

export function layout(map, positions, wires, labelWidth, defaultPath) {
  const {width:w,height:h}=map.viewBox.baseVal;
  const key='fil-rouge:map5:'+(user?.id||'local')+':'+map.closest('.network').dataset.center+':'+[...positions.keys()].sort().join(',');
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
      if(path.badge){
        const len=path.getTotalLength();
        const covered=(p,[x,y])=>Math.hypot(p.x-x,p.y-y)<25||
          (Math.abs(p.x-x)<labelWidth/2+4&&p.y>y+18&&p.y<y+72);
        let start=0,end=len;
        while(start<len && covered(path.getPointAtLength(start),from))start+=5;
        while(end>0 && covered(path.getPointAtLength(end),to))end-=5;
        const mid=Math.max(0,Math.min(len,(start+end)/2));
        const p=path.getPointAtLength(mid),q=path.getPointAtLength(Math.min(len,mid+2));
        const angle=Math.atan2(q.y-p.y,q.x-p.x)*180/Math.PI;
        const flip=angle>90||angle< -90;
        path.badge.setAttribute('transform','translate('+p.x+' '+p.y+') rotate('+(flip?angle+180:angle)+')');
        const label=path.dataset.label,dir=Number(path.dataset.dir)*(flip?-1:1);
        const max=Math.min(22,Math.floor((end-start-18)/6));
        path.badge.textContent=(dir<0?'← ':'')+(max<3?'':label.length>max?label.slice(0,max-1)+'…':label)+(dir>0?' →':'');
      }
    }
  }
  for(const path of wires){
    const hit=path.cloneNode(false);
    hit.setAttribute('class','wire-hit');
    path.after(hit);
    path.hit=hit;
    if(path.dataset.label||Number(path.dataset.dir)){
      const badge=document.createElementNS(map.namespaceURI,'text');
      badge.setAttribute('class','wire-caption');
      badge.setAttribute('text-anchor','middle');
      badge.setAttribute('dy','0.35em');
      hit.after(badge);
      path.badge=badge;
    }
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
