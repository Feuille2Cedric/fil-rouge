// Le nom inclut le projet car les sites GitHub Pages d’un même compte partagent une origine.
const DATABASE = 'fil-rouge';
const STORE = 'carnet';
const MAX_FILE = 10 * 1024 * 1024;
const TYPES = ['note', 'article', 'image', 'quote', 'document', 'person', 'country', 'organization'];
const COVERS = ['', 'assets/assemblee.webp', 'assets/paris.webp'];
const FORMATS = {
  'image/jpeg': ['jpg', 'jpeg', 'jfif'],
  'image/png': ['png'],
  'image/gif': ['gif'],
  'image/webp': ['webp'],
  'application/pdf': ['pdf'],
};

let revision = 0;
let queue = Promise.resolve();

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// La lecture de la révision et les deux écritures font partie de la même transaction.
// Un autre onglet ne peut donc pas s’intercaler entre la vérification et la sauvegarde.
async function transact(snapshot) {
  let db;
  try {
    db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, snapshot ? 'readwrite' : 'readonly');
      const store = tx.objectStore(STORE);
      const version = store.get('revision');
      const current = snapshot ? null : store.get('state');
      if (snapshot) {
        version.onsuccess = () => {
          if ((version.result ?? 0) !== revision) return;
          store.put(snapshot, 'state');
          store.put(revision + 1, 'revision');
        };
      }
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => {
        const previous = version.result ?? 0;
        if (snapshot && previous !== revision) {
          reject(new Error('Un autre onglet a modifié le fil. Copiez vos changements et rechargez la page.'));
          return;
        }
        revision = snapshot ? previous + 1 : previous;
        resolve(snapshot ? undefined : current.result ?? null);
      };
    });
  } catch (error) {
    if (error?.name === 'QuotaExceededError') {
      throw new Error('Espace du navigateur insuffisant. Libérez de la place puis réessayez.');
    }
    if (error?.name === 'Error') throw error;
    throw new Error('Stockage local indisponible. Vérifiez les autorisations du navigateur.');
  } finally {
    db?.close();
  }
}

function enqueue(snapshot) {
  const task = queue.then(() => transact(snapshot));
  queue = task.catch(() => {}); // Une erreur ne doit pas bloquer les tentatives suivantes.
  return task;
}

export function loadState() {
  return enqueue();
}

export async function saveState(state) {
  // Capturer les valeurs dès l’appel, même si une autre sauvegarde est en cours.
  return enqueue(validateState(state));
}

function check(ok, message = 'Données invalides ou incomplètes.') {
  if (!ok) throw new Error(message);
}

function text(value, limit = Infinity) {
  check(typeof value === 'string' && value.length <= limit);
  return value;
}

function id(value) {
  check(/^[a-zA-Z0-9_-]{1,128}$/.test(text(value)));
  return value;
}

function ids(values) {
  check(Array.isArray(values));
  return [...new Set(values.map(id))];
}

function validUrl(url) {
  if (url === '') return true;
  try {
    return /^https?:\/\//i.test(url) && Boolean(new URL(url).hostname);
  } catch {
    return false;
  }
}

function matchesFile(mime, bytes) {
  switch (mime) {
    case 'image/png': return bytes.startsWith('\x89PNG\r\n\x1a\n');
    case 'image/jpeg': return bytes.startsWith('\xff\xd8\xff');
    case 'image/gif': return /^GIF8[79]a/.test(bytes);
    case 'image/webp': return bytes.startsWith('RIFF') && bytes.slice(8, 12) === 'WEBP';
    case 'application/pdf': return bytes.startsWith('%PDF-');
    default: return false;
  }
}

function validateFile(file, fullCheck) {
  if (file === null) return null;
  const { name, mime, size, data } = file ?? {};
  check(Number.isInteger(size) && size > 0 && size <= MAX_FILE, 'La pièce jointe doit peser entre 1 octet et 10 Mo.');
  check(Object.hasOwn(FORMATS, text(mime)), 'Choisissez une image JPG, PNG, GIF, WebP ou un PDF.');
  check(text(name, 512).trim() && !/[\\/\x00-\x1f]/.test(name), 'Nom de fichier invalide.');
  const prefix = 'data:' + mime + ';base64,';
  const invalid = 'La pièce jointe est invalide ou son format ne correspond pas au fichier.';
  check(text(data).startsWith(prefix) && data.length === prefix.length + 4 * Math.ceil(size / 3), invalid);
  if (fullCheck) {
    let bytes;
    try {
      bytes = atob(data.slice(prefix.length));
    } catch {
      throw new Error(invalid);
    }
    check(bytes.length === size && matchesFile(mime, bytes), invalid);
  }
  // Éviter qu’un fichier importé ne soit téléchargé avec une extension exécutable.
  const formats = FORMATS[mime];
  const safeName = formats.some(ext => name.toLowerCase().endsWith('.' + ext)) ? name : name + '.' + formats[0];
  return { name: safeName, mime, size, data };
}

export async function readAttachment(file) {
  check(file?.size && file.size <= MAX_FILE, 'La pièce jointe doit peser entre 1 octet et 10 Mo.');
  const mime = file.type || Object.keys(FORMATS).find(type =>
    FORMATS[type].some(ext => file.name.toLowerCase().endsWith('.' + ext)));
  check(mime && Object.hasOwn(FORMATS, mime), 'Choisissez une image JPG, PNG, GIF, WebP ou un PDF.');
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reader.onabort = () => reject(new Error('Impossible de lire la pièce jointe.'));
    reader.readAsDataURL(file.slice(0, file.size, mime));
  });
  return validateFile({ name: file.name || 'fichier', mime, size: file.size, data }, true);
}

export function validateState(state, fullCheck = false) {
  check(Array.isArray(state?.topics) && Array.isArray(state?.entries));
  const topics = state.topics.map(topic => {
    const { name, color } = topic ?? {};
    check(text(name, 100).trim() && /^#[a-f0-9]{6}$/i.test(text(color)), 'Thème invalide.');
    return { id: id(topic.id), name, color };
  });
  const keys = new Set(topics.map(topic => topic.id));
  check(keys.size === topics.length, 'Deux thèmes ont le même identifiant.');
  const links = new Map();
  const entries = state.entries.map(entry => {
    const { type, date, createdAt, favorite, archived, verify, demo, cover } = entry ?? {};
    check(TYPES.includes(type) && COVERS.includes(cover), 'Type de fiche ou illustration invalide.');
    check([favorite, archived, verify, demo].every(flag => typeof flag === 'boolean'));
    check(/^\d{4}-\d{2}-\d{2}$/.test(text(date)) && Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().slice(0, 10) === date, 'Date de fiche invalide.');
    check(Number.isInteger(createdAt) && Math.abs(createdAt) <= 8.64e15);
    check(validUrl(text(entry.url, 8192)), 'L’adresse doit commencer par http:// ou https://.');
    const topicIds = ids(entry.topics);
    check(topicIds.every(key => keys.has(key)), 'Une fiche mentionne un thème introuvable.');
    const key = id(entry.id);
    check(!links.has(key), 'Deux fiches ont le même identifiant.');
    const related = ids(entry.links);
    links.set(key, new Set(related));
    const extra={};
    if(entry.rating)extra.rating=text(entry.rating,60);
    if(entry.sources){
      check(Array.isArray(entry.sources));
      extra.sources=entry.sources.map(s=>{
        check(validUrl(text(s.url,8192)),'Adresse de source invalide.');
        return {name:text(s.name,500),url:s.url,rating:text(s.rating,60)};
      });
    }
    if(entry.relations){
      check(Array.isArray(entry.relations));
      extra.relations=entry.relations.filter(r=>related.includes(r.to)).map(r=>({
        to:id(r.to),label:text(r.label,90),both:r.both===true
      }));
    }
    return {
      ...extra, id: key, type, title: text(entry.title, 500), body: text(entry.body),
      source: text(entry.source, 500), url: entry.url, date, createdAt,
      topics: topicIds, links: related, favorite, archived, verify, demo, cover,
      attachment: validateFile(entry.attachment, fullCheck),
    };
  });
  for (const [key, related] of links) {
    for (const other of related) {
      check(other !== key && links.get(other)?.has(key), 'Lien entre fiches incomplet ou invalide.');
    }
  }
  return { entries, topics };
}

export function exportBackup(state) {
  const exportedAt = new Date().toISOString();
  const backup = { app: DATABASE, version: 1, exportedAt, ...validateState(state) };
  const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'fil-rouge-' + exportedAt.slice(0, 10) + '.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export async function readBackup(file) {
  let backup;
  try {
    backup = JSON.parse(await file.text());
  } catch {
    throw new Error('Impossible de lire ce fichier. Choisissez une sauvegarde JSON de Fil rouge.');
  }
  check(backup?.app === DATABASE && backup.version === 1, 'Sauvegarde Fil rouge absente ou incompatible.');
  return validateState(backup, true);
}
