export function day(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
}

export function cleanFeed(state) {
  const topics = [
    ['politique','Politique','#e35048'],
    ['institutions','Institutions','#497bda'],
    ['economie','Économie','#239873'],
    ['societe','Société','#9460cd'],
    ['territoires','Territoires','#df8d28']
  ].map(([id,name,color]) => ({id,name,color}));
  if (!state) return {entries:[],topics:[]};
  const removed=new Set(state.entries.filter(e=>e.demo).map(e=>e.id));
  const entries=state.entries.filter(e=>!e.demo).map(e=>({...e,links:e.links.filter(id=>!removed.has(id))}));
  const used=new Set(entries.flatMap(e=>e.topics));
  const kept=state.topics.filter(t=>used.has(t.id)||!topics.some(d=>d.id===t.id&&d.name===t.name&&d.color===t.color));
  return removed.size||kept.length!==state.topics.length?{entries,topics:kept}:state;
}
