export function day(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
}

// Les dates sont celles du classement dans le fil de démonstration.
export function examples() {
  const topics = [
    ['politique','Politique','#e35048'],
    ['institutions','Institutions','#497bda'],
    ['economie','Économie','#239873'],
    ['societe','Société','#9460cd'],
    ['territoires','Territoires','#df8d28']
  ].map(([id,name,color]) => ({id,name,color}));
  const entries = [];
  function add(id, type, title, body, tags, options = {}) {
    const index = entries.length;
    entries.push({ id, type, title, body, topics:tags.split(' '), links:[],
      favorite:false, archived:false, verify:false, demo:true, source:'', url:'',
      date:day(-Math.floor((index+1)/3)), createdAt:Date.now()-index*1000,
      attachment:null, cover:'', ...options });
  }
  add('loi','article','Comment une loi est-elle adoptée en France ?',
    'De l’examen en commission au vote dans l’hémicycle, les étapes du parcours d’un texte entre l’Assemblée nationale et le Sénat.',
    'politique institutions', { favorite:true, cover:'assets/assemblee.webp', source:'Assemblée nationale',
    url:'https://www.assemblee-nationale.fr/dyn/actualites-accueil-hub/le-parcours-de-la-loi' });
  add('amendements','note','Débat sur le budget à l’Assemblée',
    'Retrouver les amendements évoqués à la radio et les comparer au texte finalement adopté. Quelles mesures ont été retenues pour les collectivités ?',
    'economie politique',{verify:true,source:'Radio · revue de presse'});
  add('ddhc','quote','Le droit de demander des comptes',
    'La société a le droit de demander compte à tout agent public de son administration.',
    'societe institutions', {source:'Déclaration des droits de l’homme et du citoyen, art. 15, 1789',
    url:'https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000006527442/'});
  add('assemblee','image','Le Palais Bourbon vu depuis la Seine',
    'Sur la rive gauche, le siège de l’Assemblée nationale fait face à la place de la Concorde.',
    'institutions territoires', {source:'Jebulon · Wikimedia Commons', cover:'assets/paris.webp',
    url:'https://commons.wikimedia.org/wiki/File:Assembl%C3%A9e_Nationale_Seine.jpg'});
  add('budget','article','Qui vote le budget de l’État ?',
    'Le projet de loi de finances est d’abord examiné par les députés, puis par les sénateurs. Les recettes sont discutées avant les dépenses.',
    'economie institutions',{source:'Direction du Budget', favorite:true,
    url:'https://www.budget.gouv.fr/reperes/budget_etat/articles/preparation-lexamen-budget-letat'});
  add('paris','article','Budget participatif à Paris',
    'Comment les habitants proposent des idées pour leur quartier et choisissent les projets à financer.',
    'territoires societe',{source:'Mairie du 17ᵉ arrondissement',
    url:'https://mairie17.paris.fr/pages/qu-est-ce-que-le-budget-participatif-12057'});
  add('controle','note','Suivre les dépenses publiques',
    'Comparer les dépenses votées et les dépenses réalisées. Regarder les rapports de la Cour des comptes pour retrouver les chiffres.',
    'economie',{});
  add('local','note','Financement des transports locaux',
    'Quelle part du financement des transports vient de la région, de la commune et de l’État ? Rechercher le détail dans les budgets publics.',
    'territoires economie',{verify:true});
  add('citoyens','note','La participation citoyenne',
    'Rassembler des exemples où les habitants interviennent directement dans les décisions publiques.',
    'societe politique');
  add('quartier','article','Repenser les rues avec les habitants',
    'À Paris Centre, des marches exploratoires permettent de repérer les besoins du quartier avant la présentation des plans.',
    'territoires', {source:'Mairie de Paris Centre',
    url:'https://mairiepariscentre.paris.fr/pages/comment-proposer-des-projets-ou-co-construire-ceux-proposes-par-la-mairie-21186'});
  add('navette','note','La navette parlementaire',
    'Suivre un projet de loi d’une chambre à l’autre et repérer les modifications apportées par le Sénat.',
    'institutions politique');
  add('lexique','note','Amendement, motion, scrutin…',
    'Préparer un petit lexique des termes que j’entends pendant les débats parlementaires.',
    'politique');
  for (const [a,b] of [[0,1],[0,3],[0,4],[0,10],[1,4],[1,7],[1,11],[2,6],[2,8],[3,10],[4,6],[4,7],[5,7],[5,8],[5,9],[7,9],[10,11]]) {
    entries[a].links.push(entries[b].id);
    entries[b].links.push(entries[a].id);
  }
  return { entries,topics };
}
