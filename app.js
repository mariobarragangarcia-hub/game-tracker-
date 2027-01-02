const $ = (selector) => document.querySelector(selector);
const DB_NAME = "gt-db";
const STORE_NAME = "games";
const SETTINGS_STORE = "settings";
const BACKUP_STORE_NAME = "mergeBackups";
const SCHEDULED_BACKUP_STORE = "scheduledBackups";
const STORAGE_MODE_KEY = "gt-storage-mode";
const APPEARANCE_MODE_KEY = "gt-appearance-mode";
const GAMEPASS_SYNC_STATE_KEY = "gt-gamepass-sync-state";
const XBOX_PRICE_CACHE_KEY = "gt-xbox-price-cache-v2";
const XBOX_PRICE_CACHE_TTL_MS = 30 * 60 * 1000;
const APPEARANCE_MODE_VALUES = ["app", "dark", "light", "system"];
function readAppearanceMode() {
  try { const saved = localStorage.getItem(APPEARANCE_MODE_KEY); return APPEARANCE_MODE_VALUES.includes(saved) ? saved : "app"; }
  catch { return "app"; }
}
function applyAppearanceMode(mode = readAppearanceMode()) {
  const selected = APPEARANCE_MODE_VALUES.includes(mode) ? mode : "app";
  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches === true;
  const resolved = selected === "system" ? (prefersDark ? "dark" : "light") : selected === "light" ? "light" : "dark";
  document.documentElement.dataset.appearanceMode = selected;
  document.documentElement.dataset.theme = resolved;
  return selected;
}
applyAppearanceMode();
if (window.matchMedia) window.matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => {
  if (readAppearanceMode() === "system") applyAppearanceMode("system");
});
const IGDB_API_URL = "https://game-tracker-api.mario-barragan-garcia.workers.dev";
let names = {
  untracked: "Sin estado",
  backlog: "Pendiente",
  wishlist: "En deseados",
  queued: "En cola",
  playing: "Jugando",
  paused: "En pausa",
  completed: "Terminado",
  dropped: "Abandonado"
};
const defaultCatalogs = {
 statuses: [{id:"untracked",label:"Sin estado",active:true},{id:"backlog",label:"Pendiente",active:true},{id:"wishlist",label:"En deseados",active:true},{id:"queued",label:"En cola",active:true},{id:"playing",label:"Jugando",active:true},{id:"paused",label:"En pausa",active:true},{id:"completed",label:"Terminado",active:true},{id:"dropped",label:"Abandonado",active:true}],
 platforms: ["Sin especificar","PC","macOS","Linux","Android","iOS","Xbox Series X|S","Xbox One","Xbox 360","Xbox","PlayStation 5","PlayStation 4","PlayStation 3","PlayStation 2","PlayStation","PSP","PlayStation Vita","Nintendo Switch 2","Nintendo Switch","Wii U","Wii","GameCube","Nintendo 64","Super Nintendo (SNES)","Nintendo Entertainment System (NES)","Nintendo 3DS","Nintendo DS","Game Boy Advance","Game Boy Color","Game Boy","Steam Deck","Playdate","Atari 2600","Atari 7800","Atari Lynx","Atari Jaguar","Atari ST","Commodore 64","Amiga","Sega Dreamcast","Sega Saturn","Sega Mega Drive / Genesis","Sega Master System","Game Gear","Neo Geo","Neo Geo Pocket","Arcade","MSX","WonderSwan","Virtual Boy","Oculus Quest","Meta Quest","Google Stadia","Amazon Luna","Otra"].map(label=>({id:label,label,active:true})),
 genres: ["Metroidvania","Acción","Aventura","RPG","Soulslike","Plataformas","Run and gun","Beat em up","Survival horror"].map(label=>({id:label,label,active:true})),
 developers: [], companies: [], publishers: [],
 difficulties: [{id:"easy",label:"Fácil",active:true},{id:"normal",label:"Normal",active:true},{id:"hard",label:"Difícil",active:true},{id:"very-hard",label:"Muy difícil",active:true}],
 tags: []
};
let catalogs = null;
const openCatalogSections = new Set();
document.addEventListener("toggle", event => {
 const section=event.target;
 if(section instanceof HTMLDetailsElement && section.matches("[data-catalog-section]")){
  if(section.open)openCatalogSections.add(section.dataset.catalogSection);
  else openCatalogSections.delete(section.dataset.catalogSection);
 }
}, true);
let rankings = [];
let dataCleared = false;
function mergeCatalogs(saved) {
 const result=JSON.parse(JSON.stringify(defaultCatalogs));
 if(saved&&typeof saved==="object") Object.keys(result).forEach(key=>{
  if(Array.isArray(saved[key])){const map=new Map(result[key].map(item=>[item.id,item]));saved[key].forEach(item=>{if(item&&typeof item.id==="string"&&typeof item.label==="string")map.set(item.id,{id:item.id,label:item.label,active:item.active!==false,...(key==="noteTypes"?{hasStatus:item.hasStatus===true}:{})});});result[key]=[...map.values()];}
 });
 if(Array.isArray(saved?.noteTypes))result.noteTypes=saved.noteTypes.filter(item=>item&&typeof item.id==="string"&&typeof item.label==="string").map(item=>({id:item.id,label:item.label,active:item.active!==false,hasStatus:item.hasStatus===true}));
 return result;
}
const platformAliases = new Map([
 ["playstation 5 pro","PlayStation 5"],["ps5","PlayStation 5"],["ps4","PlayStation 4"],["ps3","PlayStation 3"],["ps2","PlayStation 2"],["ps1","PlayStation"],
 ["switch oled","Nintendo Switch"],["switch lite","Nintendo Switch"],["nintendo switch oled","Nintendo Switch"],["nintendo switch lite","Nintendo Switch"],
 ["snes","Super Nintendo (SNES)"],["super nintendo","Super Nintendo (SNES)"],["super nintendo (snes)","Super Nintendo (SNES)"],["super nintendo entertainment system","Super Nintendo (SNES)"],["nintendo super famicom","Super Nintendo (SNES)"],["super famicom","Super Nintendo (SNES)"],["nes","Nintendo Entertainment System (NES)"],["nintendo entertainment system","Nintendo Entertainment System (NES)"],
 ["n64","Nintendo 64"],["nintendo 64","Nintendo 64"],["3ds","Nintendo 3DS"],["ds","Nintendo DS"],["gba","Game Boy Advance"],["gbc","Game Boy Color"],
 ["megadrive","Sega Mega Drive / Genesis"],["mega drive","Sega Mega Drive / Genesis"],["mega-drive","Sega Mega Drive / Genesis"],["sega megadrive","Sega Mega Drive / Genesis"],["sega mega drive","Sega Mega Drive / Genesis"],["mega drive/genesis","Sega Mega Drive / Genesis"],["mega drive / genesis","Sega Mega Drive / Genesis"],["sega mega drive/genesis","Sega Mega Drive / Genesis"],["sega mega drive / genesis","Sega Mega Drive / Genesis"],["genesis","Sega Mega Drive / Genesis"],["sega genesis","Sega Mega Drive / Genesis"],["master system","Sega Master System"],["dreamcast","Sega Dreamcast"],["saturn","Sega Saturn"]
]);
function normalizePlatform(value) {
 const text=String(value||"").replace(/\s+/g," ").trim();if(!text)return "";
 const key=text.toLocaleLowerCase("es").replace(/[™®]/g,"").replace(/\s*\|\s*/g,"|").replace(/\s+/g," ");
 if(["xbox series x","xbox series s","xbox series x|s"].includes(key))return "Xbox Series X|S";
 return platformAliases.get(key)||catalogItems("platforms",true).find(item=>normalizeCatalogText(item.label)===key)?.label||text;
}
function normalizePlatformCatalog() {
 const unique=new Map();
 (catalogs.platforms||[]).forEach(item=>{
  const label=normalizePlatform(item.label||item.id),key=normalizeCatalogText(label);
  if(!unique.has(key))unique.set(key,{id:label,label,active:item.active!==false});
  else unique.get(key).active=unique.get(key).active||item.active!==false;
 });
 catalogs.platforms=[...unique.values()];
 games.forEach(game=>{
  if(game.platform)game.platform=normalizePlatform(game.platform);
 });
}
function syncLegacyCatalogs() {
 const add=(key,id,label)=>{if(!id)return;const list=catalogs[key]||(catalogs[key]=[]);const normalized=String(label||id).trim().toLocaleLowerCase("es");if(!list.some(item=>item.id===id||String(item.label||"").trim().toLocaleLowerCase("es")===normalized))list.push({id,label:label||id,active:true});};
 games.forEach(game=>{
  add("statuses",game.status||"untracked",names[game.status]||game.status||"Sin estado");
  add("platforms",game.platform,game.platform);
  (Array.isArray(game.genres)?game.genres:[]).forEach(value=>add("genres",value,value));
  add("developers",game.developer,game.developer);
  const companyValues=asList(game.companies).length?asList(game.companies):[game.company];
  companyValues.forEach(value=>add("companies",value,value));
  add("publishers",game.publisher,game.publisher);
 });
}
function normalizeCatalogText(value){return String(value||"").trim().replace(/\s+/g," ").toLocaleLowerCase("es");}
function sortCatalogItems(items){return [...items].sort((a,b)=>String(a.label||"").localeCompare(String(b.label||""),"es",{sensitivity:"base",numeric:true})||String(a.id||"").localeCompare(String(b.id||""),"es",{sensitivity:"base",numeric:true}));}
function catalogItems(key,all=false){return sortCatalogItems((catalogs?.[key]||[]).filter(item=>all||item.active));}
function catalogLabel(key,value){const text=String(value||"").trim().replace(/\s+/g," ");if(!text)return "";const normalized=normalizeCatalogText(text);const item=(catalogs?.[key]||[]).find(entry=>normalizeCatalogText(entry.id)===normalized||normalizeCatalogText(entry.label)===normalized);return item?.label||text;}
function catalogOptions(key,selected,empty=false){const items=catalogItems(key,true).filter(item=>item.active||item.id===selected);return (empty?'<option value="">Sin especificar</option>':"")+items.map(item=>'<option value="'+esc(item.id)+'" '+(item.id===selected?"selected":"")+'>'+esc(item.label+(item.active?"":" (inactivo)"))+'</option>').join("");}
function readSettings(){return new Promise((resolve,reject)=>{if(!db)return resolve(null);const r=db.transaction(SETTINGS_STORE,"readonly").objectStore(SETTINGS_STORE).get("main");r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error);});}
async function saveSettings() {
  const payload = { id: "main", catalogs, rankings, dataCleared };
  if (!db) {
    try { writeLocalSnapshot(games); return; }
    catch (error) { throw new Error("No se pudo guardar la configuración: " + error.message); }
  }
  try {
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(SETTINGS_STORE, "readwrite");
      transaction.objectStore(SETTINGS_STORE).put(payload);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error("No se pudo guardar la configuración."));
      transaction.onabort = () => reject(transaction.error || new Error("Se canceló el guardado de la configuración."));
    });
  } catch (error) {
    db.close();
    db = null;
    try { writeLocalSnapshot(games); }
    catch (storageError) { throw new Error("No se pudo guardar la configuración ni activar el almacenamiento alternativo: " + storageError.message); }
  }
}
let db = null;
let games = [];
let view = "dashboard";
let activeAdminMenuSection = "";
let igdbResults = [];
const LIBRARY_FILTERS_KEY = "gt-library-filters";
function readLibraryFilters() {
  try {
    const saved = JSON.parse(localStorage.getItem(LIBRARY_FILTERS_KEY) || "{}");
    return { status: typeof saved.status === "string" ? saved.status : "", gamePass: saved.gamePass === "included" ? "included" : "", stats: saved.stats && typeof saved.stats.type === "string" && typeof saved.stats.value === "string" ? saved.stats : null, advanced: saved.advanced && typeof saved.advanced === "object" ? saved.advanced : {}, collapsed: saved.collapsed === true, activeTab: typeof saved.activeTab === "string" ? saved.activeTab : "general" };
  } catch { return { status: "", gamePass: "", stats: null, advanced: {}, collapsed: false, activeTab: "general" }; }
}
let libraryFilters = readLibraryFilters();
function saveLibraryFilters() {
  const advanced = {};
  document.querySelectorAll("[data-library-advanced-filter]").forEach(field => { if (field.value !== "") advanced[field.dataset.libraryAdvancedFilter] = field.value; });
  document.querySelectorAll("[data-library-advanced-range]").forEach(field => { if (field.value !== "") advanced[field.dataset.libraryAdvancedRange] = field.value; });
  libraryFilters = { ...libraryFilters, status: $("#filter")?.value || "", gamePass: $("#gamepass-filter")?.value === "included" ? "included" : "", advanced };
  try { localStorage.setItem(LIBRARY_FILTERS_KEY, JSON.stringify(libraryFilters)); }
  catch (error) { console.warn("No se pudieron recordar los filtros de biblioteca.", error); }
}
function setStatsFilter(type,value) {
 libraryFilters={...libraryFilters,stats:type&&value?{type:String(type),value:String(value)}:null};
 try{localStorage.setItem(LIBRARY_FILTERS_KEY,JSON.stringify(libraryFilters));}catch(error){console.warn("No se pudo recordar el filtro estadístico.",error);}
}
function statFilterLabel(filter) {
 if(!filter)return "";
 const labels={status:"Estado",genre:"Género",company:"Compañía",developer:"Desarrolladora",publisher:"Distribuidora",platform:"Plataforma",playedPlatform:"Plataforma jugada",supportedPlatform:"Plataforma compatible",difficulty:"Dificultad",completedYear:"Año de finalización",releaseYear:"Año de publicación",ratingBand:"Valoración",rated:"Juegos valorados",hasHours:"Juegos con horas",collection:"Colección"};
 const catalogKeys={difficulty:"difficulties",company:"companies",developer:"developers",publisher:"publishers",platform:"platforms"};const value=filter.type==="status"?(names[filter.value]||catalogLabel("statuses",filter.value)||filter.value):catalogKeys[filter.type]?catalogLabel(catalogKeys[filter.type],filter.value):filter.value;return (labels[filter.type]||"Filtro")+": "+value;
}
function statValues(game,type) {
 if(type==="status")return [game.status||"untracked"];
 if(type==="genre"){const values=asList(game.genres).map(value=>catalogLabel("genres",value)).filter(Boolean);return values.length?values:["Sin asignar"];}
 if(type==="company"){const source=asList(game.companies).length?asList(game.companies):[game.company];const values=source.filter(Boolean).map(value=>catalogLabel("companies",value));return values.length?values:["Sin asignar"];}
 if(type==="developer")return game.developer?[catalogLabel("developers",game.developer)]:["Sin asignar"];
 if(type==="publisher")return game.publisher?[catalogLabel("publishers",game.publisher)]:["Sin asignar"];
 if(type==="platform"){const values=[...new Set([game.platform,...asList(game.platforms)].filter(Boolean).map(normalizePlatform))].filter(value=>value!=="Sin especificar");return values.length?values:["Sin asignar"];}
 if(type==="playedPlatform"){const value=String(game.platform||"").trim();return [!value||normalizeCatalogText(value)===normalizeCatalogText("Sin especificar")?"Sin asignar":normalizePlatform(value)];}
 if(type==="supportedPlatform"){const values=[...new Set(asList(game.platforms).map(normalizePlatform).filter(value=>value&&value!=="Sin especificar"))];return values.length?values:["Sin asignar"];}
 if(type==="difficulty")return game.difficulty?[catalogLabel("difficulties",game.difficulty)]:["Sin asignar"];
 if(type==="completedYear")return game.status!=="completed"?[]:game.completedAt?[game.completedAt.slice(0,4)]:["Sin asignar"];
 if(type==="releaseYear"){const year=Number(game.releaseYear)||Number(String(game.releaseDate||"").slice(0,4));return Number.isInteger(year)&&year>=1950&&year<=2100?[String(year)]:["Sin asignar"];}
 if(type==="ratingBand"){if(game.rating==null||game.rating==="")return ["Sin asignar"];const rating=Number(game.rating);return [rating>=9?"9–10":rating>=7?"7–8,9":rating>=5?"5–6,9":"0–4,9"];}
 if(type==="rated")return game.rating==null||game.rating===""?[]:["Valorados"];
 if(type==="hasHours")return Number(game.hours)>0?["Con horas registradas"]:[];
 if(type==="collection")return game.status==="wishlist"?[]:["En colección"];
 return [];
}
function matchesStatsFilter(game,filter) {
 if(!filter)return true;
 return statValues(game,filter.type).some(value=>String(value).toLocaleLowerCase("es")===String(filter.value).toLocaleLowerCase("es"));
}
function statLink(type,value,label) {
 const legacy=type==="genre"?' data-genre-filter="'+esc(value)+'"':"";
 return '<button type="button" class="genre-stat-link" data-stat-filter="'+esc(type)+'" data-stat-value="'+esc(value)+'"'+legacy+' aria-label="Ver juegos: '+esc(label||value)+'">'+esc(label||value)+'</button>';
}
function syncLibraryFilterButtons() {
  document.querySelectorAll("[data-library-status]").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.libraryStatus === ($("#filter")?.value || "")));
  });
  document.querySelectorAll("[data-library-gamepass]").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.libraryGamepass === ($("#gamepass-filter")?.value || "")));
  });
}


const seed = [
  ["hollow-knight","Hollow Knight","untracked",10,"Metroidvania","Uno de tus grandes favoritos. Referencia absoluta."],
  ["sotn","Castlevania: Symphony of the Night","untracked",null,"Metroidvania","Entre tus tres juegos favoritos."],
  ["dark-souls","Dark Souls Remastered","untracked",null,"Soulslike, RPG","Uno de tus favoritos."],
  ["blasphemous","Blasphemous","untracked",null,"Metroidvania, Acción","Prefieres la primera entrega a Blasphemous 2."],
  ["nine-sols","Nine Sols","untracked",null,"Metroidvania, Acción","Juego destacado."],
  ["aeterna","Aeterna Noctis","playing",null,"Metroidvania, Plataformas","En seguimiento."],
  ["cuphead","Cuphead","playing",9.5,"Run and gun, Plataformas","Nota del juego base. DLC pendiente."],
  ["guacamelee","Guacamelee!","completed",6,"Metroidvania, Acción",""],
  ["marvel-cosmic","Marvel Cosmic Invasion","completed",null,"Beat em up",""],
  ["shinobi","Shinobi: Art of Vengeance","untracked",9,"Acción, Plataformas",""],
  ["gris","GRIS","untracked",8.8,"Plataformas, Aventura",""],
  ["ninja-gaiden","Ninja Gaiden: Ragebound","untracked",null,"Acción, Plataformas","Valoración inferior a Shinobi."],
  ["silent-hill-2","Silent Hill 2","untracked",null,"Survival horror","Uno de tus juegos favoritos."],
  ["ender-lilies","Ender Lilies: Quietus of the Knights","untracked",null,"Metroidvania, Soulslike","Uno de los metroidvania que has destacado."],
  ["blasphemous-2","Blasphemous 2","untracked",null,"Metroidvania, Acción","Has comparado esta entrega con Blasphemous; prefieres la primera."]
].map((x) => ({
  id: x[0], title: x[1], status: x[2], rating: x[3],
  genres: x[4].split(", "), notes: x[5], platform: "Sin especificar"
}));

function openDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) return resolve(null);
    const request = indexedDB.open(DB_NAME, 4);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
      if (!request.result.objectStoreNames.contains(SETTINGS_STORE)) request.result.createObjectStore(SETTINGS_STORE, { keyPath: "id" });
      if (!request.result.objectStoreNames.contains(BACKUP_STORE_NAME)) request.result.createObjectStore(BACKUP_STORE_NAME, { keyPath: "id" });
      if (!request.result.objectStoreNames.contains(SCHEDULED_BACKUP_STORE)) request.result.createObjectStore(SCHEDULED_BACKUP_STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("No se pudo abrir la base de datos."));
    request.onblocked = () => reject(new Error("La base de datos está bloqueada por otra pestaña."));
  });
}

function readIDB() {
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error || new Error("No se pudieron leer los juegos."));
  });
}

function writeIDB(items) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    store.clear();
    items.forEach((game) => store.put(game));
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error("No se pudieron guardar los cambios."));
    transaction.onabort = () => reject(transaction.error || new Error("Se canceló el guardado."));
  });
}

function readLocalSnapshot() {
  try {
    const raw = localStorage.getItem("gt-snapshot");
    if (!raw) return null;
    const snapshot = JSON.parse(raw);
    if (!snapshot || !Array.isArray(snapshot.games)) return null;
    return snapshot;
  } catch (error) {
    console.error("No se pudo leer la copia local de recuperación.", error);
    return null;
  }
}

function writeLocalSnapshot(items) {
  const snapshot = {
    version: 1,
    games: items,
    catalogs: catalogs || defaultCatalogs,
    rankings: Array.isArray(rankings) ? rankings : [],
    dataCleared
  };
  const serialized = JSON.stringify(snapshot);
  localStorage.setItem("gt-snapshot", serialized);
  localStorage.setItem("gt-games", JSON.stringify(items));
  localStorage.setItem("gt-catalogs", JSON.stringify(snapshot.catalogs));
  localStorage.setItem("gt-rankings", JSON.stringify(snapshot.rankings));
  localStorage.setItem(STORAGE_MODE_KEY, "localstorage");
}

function writeSnapshotIDB(items, settings) {
  return new Promise((resolve, reject) => {
    if (!db) return reject(new Error("IndexedDB no está disponible."));
    let transaction;
    try {
      transaction = db.transaction([STORE_NAME, SETTINGS_STORE], "readwrite");
      const gameStore = transaction.objectStore(STORE_NAME);
      gameStore.clear();
      items.forEach(game => gameStore.put(game));
      transaction.objectStore(SETTINGS_STORE).put(settings);
    } catch (error) {
      reject(error);
      return;
    }
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error("No se pudo guardar la copia completa."));
    transaction.onabort = () => reject(transaction.error || new Error("Se canceló la restauración."));
  });
}

async function saveSnapshot() {
  const settings = { id: "main", catalogs, rankings, dataCleared };
  if (db) {
    try {
      await writeSnapshotIDB(games, settings);
      return "indexeddb";
    } catch (error) {
      console.error("No se pudo guardar la copia completa en IndexedDB.", error);
      db.close();
      db = null;
    }
  }
  try {
    writeLocalSnapshot(games);
    return "localstorage";
  } catch (error) {
    throw new Error("No se pudo guardar la copia completa. No se han confirmado los cambios: " + error.message);
  }
}

function readLocal() {
  try {
    const value = localStorage.getItem("gt-games");
    return value ? JSON.parse(value) : [];
  } catch (error) {
    console.error("No se pudo leer el almacenamiento local.", error);
    return [];
  }
}

async function persist(items) {
  if (db) {
    try {
      await writeIDB(items);
      return "indexeddb";
    } catch (error) {
      console.error("IndexedDB no disponible; se intenta almacenamiento local.", error);
      db.close();
      db = null;
    }
  }
  try {
    writeLocalSnapshot(items);
    return "localstorage";
  } catch (error) {
    throw new Error("No se han podido guardar los datos en este dispositivo. Exporta una copia de seguridad si tienes datos importantes.");
  }
}

async function save() {
  return persist(games);
}

function mergeStarterGames(existing) {
  const titles = new Set(
    existing.map((game) => String(game.title || "").trim().toLocaleLowerCase("es"))
  );
  const missing = seed.filter((game) =>
    !titles.has(game.title.trim().toLocaleLowerCase("es"))
  );
  return { games: [...existing, ...missing], added: missing.length };
}

async function init() {
  try {
    db = await openDB();
    const legacy = readLocal();
    const localSnapshot = readLocalSnapshot();
    let storageMode = null;
    try { storageMode = localStorage.getItem(STORAGE_MODE_KEY); } catch {}
    if (storageMode === "localstorage" && !localSnapshot) {
      throw new Error("El almacenamiento alternativo está marcado como activo, pero su copia de recuperación no se puede leer.");
    }
    const useLocalSnapshot = storageMode === "localstorage" && Boolean(localSnapshot);
    const stored = db ? await readIDB() : [];
    const savedSettings = useLocalSnapshot ? null : await readSettings();
    dataCleared = useLocalSnapshot
      ? localSnapshot.dataCleared === true
      : savedSettings?.dataCleared === true || (() => { try { return localStorage.getItem("gt-data-cleared") === "true"; } catch { return false; } })();
    const source = useLocalSnapshot
      ? localSnapshot.games
      : stored.length ? stored : dataCleared ? [] : legacy.length ? legacy : seed;
    const merged = useLocalSnapshot || dataCleared
      ? { games: source, added: 0 }
      : mergeStarterGames(source);
    games = merged.games;
    const gamesBeforeNotesMigration = JSON.stringify(games);
    games.forEach(migrateStructuredNotes);
    const notesMigrationChanged = gamesBeforeNotesMigration !== JSON.stringify(games);
    let savedCatalogs = useLocalSnapshot ? localSnapshot.catalogs : savedSettings?.catalogs;
    if (!savedCatalogs) { try { savedCatalogs = JSON.parse(localStorage.getItem("gt-catalogs") || "null"); } catch {} }
    try {
      rankings = (useLocalSnapshot ? localSnapshot.rankings : savedSettings?.rankings) || JSON.parse(localStorage.getItem("gt-rankings") || "[]");
    } catch { rankings = []; }
    if (!Array.isArray(rankings)) rankings = [];
    catalogs = mergeCatalogs(savedCatalogs);
    const catalogsBeforeSync = JSON.stringify(catalogs);
    const gamesBeforePlatformNormalization = JSON.stringify(games);
    normalizePlatformCatalog();
    syncLegacyCatalogs();
    const catalogsChanged = catalogsBeforeSync !== JSON.stringify(catalogs);
    const gamesChanged = gamesBeforePlatformNormalization !== JSON.stringify(games);
    names = Object.fromEntries(catalogItems("statuses", true).map(item => [item.id, item.label]));

    if (useLocalSnapshot && db) {
      await writeSnapshotIDB(games, { id: "main", catalogs, rankings, dataCleared });
      localStorage.removeItem(STORAGE_MODE_KEY);
      localStorage.removeItem("gt-snapshot");
    } else {
      if (!stored.length || merged.added || gamesChanged || notesMigrationChanged) await persist(games);
      if (!savedCatalogs || catalogsChanged) await saveSettings();
    }
  } catch (error) {
    console.error("Error inicializando Game Tracker.", error);
    if (db) db.close();
    db = null;
    let storageMode = null;
    try { storageMode = localStorage.getItem(STORAGE_MODE_KEY); } catch {}
    const localSnapshot = readLocalSnapshot();
    if (storageMode === "localstorage" && !localSnapshot) {
      games = [];
      catalogs = mergeCatalogs(null);
      rankings = [];
      names = Object.fromEntries(catalogItems("statuses", true).map(item => [item.id, item.label]));
      showMessage("No se puede leer la copia de recuperación local. No introduzcas ni modifiques datos hasta resolverlo.");
    } else {
      const stored = readLocal();
      try { dataCleared = localSnapshot ? localSnapshot.dataCleared === true : localStorage.getItem("gt-data-cleared") === "true"; } catch { dataCleared = localSnapshot?.dataCleared === true; }
      games = localSnapshot
        ? localSnapshot.games
        : dataCleared && !stored.length ? [] : mergeStarterGames(stored.length ? stored : seed).games;
      try {
        let savedCatalogs = localSnapshot?.catalogs || null;
        if (!savedCatalogs) { try { savedCatalogs = JSON.parse(localStorage.getItem("gt-catalogs") || "null"); } catch {} }
        rankings = localSnapshot?.rankings || [];
        if (!localSnapshot) { try { rankings = JSON.parse(localStorage.getItem("gt-rankings") || "[]"); } catch { rankings = []; } }
        if (!Array.isArray(rankings)) rankings = [];
        catalogs = mergeCatalogs(savedCatalogs);
        const gamesBeforePlatformNormalization = JSON.stringify(games);
        normalizePlatformCatalog();
        syncLegacyCatalogs();
        names = Object.fromEntries(catalogItems("statuses", true).map(item => [item.id, item.label]));
        if (!localSnapshot || gamesBeforePlatformNormalization !== JSON.stringify(games)) writeLocalSnapshot(games);
      } catch (storageError) {
        showMessage("No se ha podido activar el almacenamiento. No introduzcas datos hasta resolverlo.");
      }
    }
  }
  render();
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

const statusIcons = { untracked:"🎮", backlog:"📋", wishlist:"⭐", queued:"⏳", playing:"🕹️", paused:"⏸️", completed:"🏆", dropped:"🚫" };
function gamePassBadge(game){
 if(game?.gamePassCatalogIncluded!==true)return "";
 return '<span class="gamepass-badge gp-included" title="Disponible actualmente en Xbox Game Pass">Game Pass included</span>';
}
function readXboxPriceCache(){
 try{const value=JSON.parse(localStorage.getItem(XBOX_PRICE_CACHE_KEY)||"null");return value&&typeof value==="object"&&!Array.isArray(value)?value:{};}catch{return {};}
}
function writeXboxPriceCache(cache){localStorage.setItem(XBOX_PRICE_CACHE_KEY,JSON.stringify(cache));}
function xboxPriceRecord(game,cache=readXboxPriceCache()){const record=cache[String(game?.id??"")];return record&&record.libraryTitle===game?.title?record:null;}
function formatXboxPrice(value){const amount=Number(value);return Number.isFinite(amount)?new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR"}).format(amount):"";}
function xboxPlatformSupport(game){const platforms=[...asList(game?.platforms),...asList(game?.platform)].map(value=>String(value||"").trim()).filter(Boolean);if(!platforms.length)return null;return platforms.some(value=>/xbox/i.test(value));}
function xboxPriceCheckedLabel(record){const date=record?.checkedAt?new Date(record.checkedAt):null;return date&&!Number.isNaN(date.getTime())?date.toLocaleString("es-ES"):"";}
function xboxPriceContent(record,game){
 if(!record)return '<p class="muted-note">Pendiente de consultar. Usa «Actualizar precios» en Administración → Xbox Game Pass.</p>';
 if(record.status==="ok"&&record.price){
  const current=formatXboxPrice(record.price.currentPrice),regular=formatXboxPrice(record.price.regularPrice),discount=Number(record.price.discountPercent)||0;
  const storeTitle=record.title&&record.title!==game?.title?'<small class="xbox-store-edition">Edición en tienda: '+esc(record.title)+'</small>':"";
  const regularMarkup=Number(record.price.regularPrice)>Number(record.price.currentPrice)?'<s>'+esc(regular)+'</s>':"";
  const link=isSafeExternalUrl(record.storeUrl)?'<a class="xbox-store-link" href="'+esc(record.storeUrl)+'" target="_blank" rel="noopener noreferrer">Abrir Microsoft Store ↗</a>':"";
  return '<div class="xbox-price-offer"><div class="xbox-price-main"><strong class="xbox-price-value">'+esc(current)+'</strong>'+(discount>0?'<span class="xbox-price-discount">−'+discount+'%</span>':"")+'</div><div class="xbox-price-regular">'+regularMarkup+'</div>'+storeTitle+link+'<small class="xbox-price-checked">Consultado: '+esc(xboxPriceCheckedLabel(record))+'</small></div>';
 }
 const messages={"not-found":"No se ha encontrado una coincidencia en Microsoft Store España.","ambiguous":"Hay varias ediciones posibles. No se ha elegido ninguna automáticamente.","price-unavailable":"El juego aparece en la tienda, pero Microsoft no publica un precio disponible.","error":"No se pudo consultar el precio. Puedes volver a intentarlo."};
 return '<p class="muted-note">'+esc(messages[record.status]||"Precio no disponible.")+'</p>'+(record.status==="error"&&record.error?'<small class="xbox-price-error">'+esc(record.error)+'</small>':"")+(record.checkedAt?'<small class="xbox-price-checked">Último intento: '+esc(xboxPriceCheckedLabel(record))+'</small>':"");
}
function wishlistPriceBadge(game){if(game?.status!=="wishlist")return "";const record=xboxPriceRecord(game);if(record?.status!=="ok"||!record.price)return "";const discount=Number(record.price.discountPercent)||0;return '<span class="wishlist-price-badge" title="Precio consultado en Microsoft Store España">'+esc(formatXboxPrice(record.price.currentPrice))+(discount>0?' · −'+discount+'%':"")+'</span>';}
function detailXboxPriceSection(game){if(game?.status!=="wishlist")return "";return '<section class="detail-section detail-xbox-price"><h3>Precio en Microsoft Store España</h3>'+xboxPriceContent(xboxPriceRecord(game),game)+'</section>';}

function detailSourceRatings(game){
 const entries=[];
 if(game?.aggregatedRating!==null&&game?.aggregatedRating!==undefined&&game.aggregatedRating!==""&&Number.isFinite(Number(game.aggregatedRating)))entries.push('<span class="detail-source-rating"><small>Crítica</small><b>'+esc(Number(game.aggregatedRating).toFixed(1))+'/100</b></span>');
 if(game?.igdbRating!==null&&game?.igdbRating!==undefined&&game.igdbRating!==""&&Number.isFinite(Number(game.igdbRating)))entries.push('<span class="detail-source-rating"><small>IGDB</small><b>'+esc(Number(game.igdbRating).toFixed(1))+'/100</b></span>');
 return entries.length?'<div class="detail-source-ratings" aria-label="Valoraciones externas">'+entries.join("")+'</div>':"";
}
function renderGenrePicker(selected=[],inputName="game-genre"){const chosen=new Set(asList(selected).map(value=>String(value).toLocaleLowerCase("es")));return catalogItems("genres",true).filter(item=>item.active||chosen.has(item.id.toLocaleLowerCase("es"))||chosen.has(item.label.toLocaleLowerCase("es"))).map(item=>'<label class="genre-choice"><input type="checkbox" name="'+esc(inputName)+'" value="'+esc(item.id)+'" '+(chosen.has(item.id.toLocaleLowerCase("es"))||chosen.has(item.label.toLocaleLowerCase("es"))?"checked":"")+'><span>'+esc(item.label)+'</span></label>').join("")||'<p class="muted-note">No hay géneros activos en el catálogo.</p>';}
function setGenreSelection(values){$("#genre-picker").innerHTML=renderGenrePicker(values);}
function statusIcon(status) { return statusIcons[status] || "🎮"; }

function card(game) {
  const cover = game.cover
    ? '<div class="cover"><img src="' + esc(game.cover) + '" alt="Portada de ' + esc(game.title) + '" loading="lazy" onerror="this.parentElement.textContent=\'Sin portada\'"></div>'
    : '<div class="cover">' + esc(game.title.slice(0, 2).toUpperCase()) + "</div>";
  const releaseYear = Number(game.releaseYear) || Number(String(game.releaseDate || "").slice(0, 4));
  const displayYear = Number.isInteger(releaseYear) && releaseYear >= 1950 && releaseYear <= 2100 ? releaseYear : null;
  const meta = [
    asList(game.genres).join(" · "),
    game.company || ""
  ].filter(Boolean).join(" · ");
  const cardRatings = [
    game.aggregatedRating != null && game.aggregatedRating !== "" && Number.isFinite(Number(game.aggregatedRating))
      ? { label: "Crítica", value: Number(game.aggregatedRating) } : null,
    game.igdbRating != null && game.igdbRating !== "" && Number.isFinite(Number(game.igdbRating))
      ? { label: "IGDB", value: Number(game.igdbRating) } : null
  ].filter(Boolean);
  const notesPreview = cardRatings.length
    ? '<div class="card-notes" aria-label="Valoraciones externas">' + cardRatings.map(rating =>
        '<div class="card-note-row" title="' + esc(rating.label + ": " + rating.value.toFixed(1) + "/100") + '"><b>' + esc(rating.label) + '</b><span>' + esc(rating.value.toFixed(1) + "/100") + '</span></div>'
      ).join("") + '</div>'
    : "";
  const progressValue = Math.max(0,Math.min(100,Number(game.progress)||0));
  const progress = '<div class="game-progress"><div class="progress-label"><span>Avance</span><b>' + progressValue + '%</b></div><div class="progress-track"><span style="width:' + progressValue + '%"></span></div></div>';
  const statusKey=game.status||"untracked",statusLabel=names[game.status]||"Sin estado";
  return '<article class="card game-card status-' + esc(statusKey) + '" data-game-card="' + esc(game.id) + '" tabindex="0" role="link" aria-label="Abrir ficha de ' + esc(game.title) + '">' + cover +
    '<div class="info"><div class="card-topline"><div class="card-heading"><div class="title"><span class="game-title-name">' + esc(game.title) + '</span>' + (displayYear ? '<span class="game-release-year"> (' + displayYear + ')</span>' : '') + '</div>' +
    '<div class="meta">' + esc(meta || "Ficha pendiente de completar") + '</div></div></div>' +
    '<div class="bottom card-rating-line">' + (game.rating != null ? '<span class="rating">★ ' + Number(game.rating).toFixed(1) + '</span>' : '<span></span>') + notesPreview + '</div>' + gamePassBadge(game) + wishlistPriceBadge(game) + progress +
    '<div class="bottom card-footer"><span class="meta hours-value">⏱ ' + (Number(game.hours)||0).toFixed(1) + ' h</span>' +
    '<span class="card-footer-actions"><button type="button" class="small danger card-delete-button" data-del="' + esc(game.id) + '" aria-label="Eliminar ' + esc(game.title) + '" title="Eliminar juego"><svg class="card-delete-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2.5 4.5h11M6 4.5V3h4v1.5m-6 0 .6 9h4.8l.6-9M6.5 7v4M9.5 7v4"/></svg></button>' +
    '<span class="card-status-icon status-' + esc(statusKey) + '" role="img" aria-label="Estado: ' + esc(statusLabel) + '" title="Estado: ' + esc(statusLabel) + '">' + statusIcon(statusKey) + '</span></span></div></div></article>';
}

function statusStat(key) {
  const count = games.filter((game) => (game.status || "untracked") === key).length;
  return '<button type="button" class="status-stat status-' + key + '" data-shortcut="' + key +
    '" aria-label="Ver juegos: ' + esc(key === "completed" ? "TERMINADOS" : names[key]) + '"><span class="status-stat-heading"><span class="status-stat-icon" aria-hidden="true">' + statusIcon(key) + '</span>' +
    '<span class="status-name">' + esc(names[key]) + '</span></span><strong>' + count +
    '</strong><span class="status-hint">Ver colección</span></button>';
}

function dashboard() {
  const playing = games.filter((game) => game.status === "playing")
    .sort((a, b) => String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || "")));
  const collectionGames = games.filter(game => game.status !== "wishlist");
  const rated = collectionGames.filter((game) => game.rating != null);
  const average = rated.length
    ? (rated.reduce((sum, game) => sum + Number(game.rating), 0) / rated.length).toFixed(1)
    : "—";
  return '<div class="dashboard-view"><div class="section"><h2>Tu colección por estados</h2><span>' + games.length + ' juegos</span></div>' +
    '<div class="status-grid">' + Object.keys(names).map(statusStat).join("") + '</div>' +
    '<div class="quick-metrics">' +
    '<div class="quick-metric"><small>VALORACIÓN MEDIA</small><strong>★ ' + average + '</strong><span>' + rated.length + ' juegos valorados</span></div>' +
    '<div class="quick-metric"><small>HORAS REGISTRADAS</small><strong>' +
    collectionGames.reduce((sum, game) => sum + (Number(game.hours) || 0), 0).toFixed(1) + ' h</strong><span>En tu colección</span></div></div>' +
    '<div class="section"><h2>Jugando ahora</h2><span>' + playing.length + ' en curso</span></div>' +
    (playing.length ? '<div class="grid">' + playing.map(card).join("") + '</div>' :
      '<div class="empty"><b>No tienes juegos en curso</b>Cuando cambies el estado de un juego a «Jugando», aparecerá aquí.</div>') +
    '</div>';
}

function normalizeLibrarySearch(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es").trim();
}
function matchesLibraryQuery(game, query) {
  if (!query) return true;
  const haystack = normalizeLibrarySearch([
    game.title, ...asList(game.genres), game.platform, ...asList(game.platforms),
    ...asList(game.companies), game.company, game.developer, game.publisher, game.notes, ...asList(game.noteEntries).flatMap(note => [note.title, note.text]), game.summary, game.storyline
  ].filter(Boolean).join(" "));
  return normalizeLibrarySearch(query).split(/\s+/).filter(Boolean).every(term => haystack.includes(term));
}
function sortLibraryGames(items, sort) {
  const copy = [...items];
  const byTitle = (a, b) => String(a.title || "").localeCompare(String(b.title || ""), "es", { sensitivity: "base" });
  if (sort === "title-desc") return copy.sort((a, b) => byTitle(b, a));
  if (sort === "rating") return copy.sort((a, b) => (b.rating == null ? -1 : Number(b.rating)) - (a.rating == null ? -1 : Number(a.rating)) || byTitle(a, b));
  if (sort === "hours") return copy.sort((a, b) => (Number(b.hours) || 0) - (Number(a.hours) || 0) || byTitle(a, b));
  if (sort === "progress") return copy.sort((a, b) => (Number(b.progress) || 0) - (Number(a.progress) || 0) || byTitle(a, b));
  if (sort === "updated") return copy.sort((a, b) => String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || "")) || byTitle(a, b));
  return copy.sort(byTitle);
}

function libraryFilterValues(getter) { return [...new Set(games.flatMap(game=>asList(getter(game)).map(value=>String(value??"").trim()).filter(Boolean)))].sort((a,b)=>a.localeCompare(b,"es",{sensitivity:"base",numeric:true})); }
function libraryAdvancedFiltersMarkup() {
 const selected=libraryFilters.advanced||{}, defs=[
  ["genre","Género",game=>game.genres],["platform","Plataforma jugada",game=>game.platform],["company","Compañía",game=>asList(game.companies).length?game.companies:game.company],["developer","Desarrolladora",game=>game.developer],["publisher","Distribuidora",game=>game.publisher],["difficulty","Dificultad",game=>game.difficulty],
  ["franchise","Franquicia",game=>asList(game.franchises).length?game.franchises:game.franchise],["collection","Colección / serie",game=>asList(game.collections).length?game.collections:game.gameSeries],["gameMode","Modo de juego",game=>game.gameModes],["theme","Tema",game=>game.themes],["perspective","Perspectiva",game=>game.playerPerspectives],["supportedPlatform","Plataforma compatible",game=>game.platforms],["gameEngine","Motor",game=>game.gameEngines],["keyword","Palabra clave",game=>game.keywords],["gameType","Tipo de juego IGDB",game=>game.gameType],["gameStatus","Estado IGDB",game=>game.gameStatus],["ageRating","Clasificación por edades",game=>asList(game.ageRatings).flatMap(item=>typeof item==="string"?[item]:[item?.label,item?.rating,item?.system].filter(Boolean))]
 ];
 const select=(key,label)=>'<label>'+label+'<select data-library-advanced-filter="'+key+'"><option value="">Todos</option>'+libraryFilterValues(defs.find(item=>item[0]===key)[2]).map(value=>'<option value="'+esc(value)+'" '+(normalizeCatalogText(selected[key])===normalizeCatalogText(value)?"selected":"")+'>'+esc(value)+'</option>').join("")+'</select></label>';
 const range=(key,label,min,max,step)=>'<label>'+label+'<input type="number" data-library-advanced-range="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+esc(selected[key]||"")+'" placeholder="Sin límite"></label>';
 const tab=(id,label)=>'<button type="button" class="ranking-filter-tab '+((libraryFilters.activeTab||"general")===id?"active":"")+'" data-library-filter-tab="'+id+'" role="tab" aria-selected="'+((libraryFilters.activeTab||"general")===id)+'">'+label+'</button>';
 const panel=(id,content)=>'<div class="ranking-filter-panel" data-library-filter-panel="'+id+'" role="tabpanel" '+((libraryFilters.activeTab||"general")===id?"":"hidden")+'>'+content+'</div>';
 return '<section class="ranking-filter-box library-advanced-filter-box"><button type="button" class="ranking-filter-toggle" data-library-filters-toggle aria-expanded="'+(libraryFilters.collapsed!==true)+'" aria-controls="library-filters-body"><span><b>Filtros avanzados</b><small>Combina criterios como en Rankings</small></span><span class="ranking-filter-chevron" aria-hidden="true">'+(libraryFilters.collapsed===true?"⌄":"⌃")+'</span></button><div id="library-filters-body" '+(libraryFilters.collapsed===true?"hidden":"")+'><div class="ranking-filter-tabs" role="tablist" aria-label="Tipos de filtros de biblioteca">'+tab("general","General")+tab("catalog","Catálogo")+tab("rating","Valoración y horas")+tab("igdb","IGDB")+tab("other","Otros")+'</div>'+
 panel("general",'<div class="ranking-form-grid">'+select("platform","Plataforma jugada")+'</div>')+
 panel("catalog",'<div class="ranking-form-grid">'+["genre","company","developer","publisher","difficulty"].map(key=>select(key,defs.find(item=>item[0]===key)[1])).join("")+'</div>')+
 panel("rating",'<div class="ranking-range-grid">'+range("ratingMin","Valoración mínima",0,10,0.1)+range("ratingMax","Valoración máxima",0,10,0.1)+range("hoursMin","Horas mínimas",0,99999,0.5)+range("hoursMax","Horas máximas",0,99999,0.5)+'</div>')+
 panel("igdb",'<div class="ranking-form-grid">'+["franchise","collection","gameMode","theme","perspective","supportedPlatform","gameEngine","keyword","gameType","gameStatus","ageRating"].map(key=>select(key,defs.find(item=>item[0]===key)[1])).join("")+'</div><div class="ranking-range-grid">'+range("igdbRatingMin","Nota IGDB mínima",0,100,0.1)+range("igdbRatingMax","Nota IGDB máxima",0,100,0.1)+range("aggregatedRatingMin","Nota crítica mínima",0,100,0.1)+range("aggregatedRatingMax","Nota crítica máxima",0,100,0.1)+'</div>')+
 panel("other",'<div class="ranking-range-grid">'+range("yearMin","Año desde",1950,2100,1)+range("yearMax","Año hasta",1950,2100,1)+'</div>')+'</div></section>';
}
function matchesLibraryAdvancedFilters(game,filters={}) {
 const values={genre:game.genres,platform:[game.platform],company:asList(game.companies).length?game.companies:[game.company],developer:[game.developer],publisher:[game.publisher],difficulty:[game.difficulty],franchise:asList(game.franchises).length?game.franchises:[game.franchise],collection:asList(game.collections).length?game.collections:[game.gameSeries],gameMode:game.gameModes,theme:game.themes,perspective:game.playerPerspectives,supportedPlatform:game.platforms,gameEngine:game.gameEngines,keyword:game.keywords,gameType:[game.gameType],gameStatus:[game.gameStatus],ageRating:asList(game.ageRatings).flatMap(item=>typeof item==="string"?[item]:[item?.label,item?.rating,item?.system].filter(Boolean))};
 for(const [key,raw] of Object.entries(values))if(filters[key]&&!asList(raw).some(value=>normalizeCatalogText(value)===normalizeCatalogText(filters[key])))return false;
 for(const [minKey,maxKey,raw] of [["ratingMin","ratingMax",game.rating],["hoursMin","hoursMax",game.hours],["yearMin","yearMax",game.releaseYear||String(game.releaseDate||"").slice(0,4)],["igdbRatingMin","igdbRatingMax",game.igdbRating],["aggregatedRatingMin","aggregatedRatingMax",game.aggregatedRating]]){const min=filters[minKey]==null||filters[minKey]===""?null:Number(filters[minKey]),max=filters[maxKey]==null||filters[maxKey]===""?null:Number(filters[maxKey]);if(min===null&&max===null)continue;const value=raw==null||raw===""?null:Number(raw);if(value===null||!Number.isFinite(value)||(min!==null&&value<min)||(max!==null&&value>max))return false;}
 return true;
}
function library() {
 const statusValue=libraryFilters.status,gamePassValue=libraryFilters.gamePass,statsFilter=libraryFilters.stats;
 const statusButtons='<div class="filter-group" role="group" aria-label="Filtrar por estado"><span class="filter-caption">Estado</span><div class="filter-chips"><button type="button" class="filter-chip" data-library-status="" aria-pressed="'+(!statusValue)+'">Todos</button>'+Object.keys(names).map(key=>'<button type="button" class="filter-chip" data-library-status="'+esc(key)+'" aria-pressed="'+(statusValue===key)+'">'+esc(names[key])+'</button>').join("")+'</div></div>';
 const gamePassButtons='<div class="filter-group" role="group" aria-label="Filtrar por disponibilidad en Game Pass"><span class="filter-caption">Xbox Game Pass</span><div class="filter-chips"><button type="button" class="filter-chip" data-library-gamepass="" aria-pressed="'+(!gamePassValue)+'">Todos</button><button type="button" class="filter-chip" data-library-gamepass="included" aria-pressed="'+(gamePassValue==="included")+'">Game Pass included</button></div></div>';
 const filtered=sortLibraryGames(games.filter(game=>(!statusValue||game.status===statusValue)&&(!gamePassValue||game.gamePassCatalogIncluded===true)&&matchesStatsFilter(game,statsFilter)&&matchesLibraryAdvancedFilters(game,libraryFilters.advanced||{})),"title");
 const activeFilter=statsFilter?'<div class="active-stat-filter"><span>Filtro estadístico: <b>'+esc(statFilterLabel(statsFilter))+'</b></span><button type="button" class="small" data-clear-stats-filter>Quitar filtro</button></div>':"";
 return '<div class="library-tools"><div class="toolbar"><input id="search" placeholder="Buscar título, género, plataforma o estudio..." aria-label="Buscar en la biblioteca" autocomplete="off"><select id="filter" aria-label="Estado seleccionado" hidden><option value="">Todos los estados</option>'+Object.keys(names).map(key=>'<option value="'+esc(key)+'" '+(statusValue===key?'selected':'')+'>'+esc(names[key])+'</option>').join("")+'</select><select id="gamepass-filter" aria-label="Game Pass incluido" hidden><option value="">Todos</option><option value="included" '+(gamePassValue==="included"?"selected":"")+'>Game Pass included</option></select><select id="sort" aria-label="Ordenar juegos"><option value="title">Título A–Z</option><option value="title-desc">Título Z–A</option><option value="rating">Mejor valoración</option><option value="hours">Más horas jugadas</option><option value="progress">Mayor progreso</option><option value="updated">Actualizados recientemente</option></select></div>'+statusButtons+gamePassButtons+libraryAdvancedFiltersMarkup()+'</div>'+activeFilter+'<p class="muted-note" id="library-result-count">'+filtered.length+' juegos encontrados</p><div id="list" class="grid">'+filtered.map(card).join("")+'</div>';
}

const STATS_PANEL_ORDER_KEY="gt-stat-panel-order";
const STATS_PANEL_COLLAPSED_KEY="gt-stat-panel-collapsed";
function readStatsPanelOrder(){try{const value=JSON.parse(localStorage.getItem(STATS_PANEL_ORDER_KEY)||"[]");return Array.isArray(value)?value.filter((key,index)=>typeof key==="string"&&value.indexOf(key)===index):[];}catch{return [];}}
function readStatsPanelCollapsed(){try{const value=JSON.parse(localStorage.getItem(STATS_PANEL_COLLAPSED_KEY)||"{}");return value&&typeof value==="object"&&!Array.isArray(value)?value:{};}catch{return {};}}
function statsPanel(key,title,content){
 const collapsed=readStatsPanelCollapsed()[key]===true;
 return '<section class="panel stats-panel" data-stat-panel="'+esc(key)+'"><div class="stats-panel-header"><h2>'+esc(title)+'</h2><div class="stats-panel-actions"><button type="button" class="stats-panel-action" data-stat-move="up" aria-label="Mover '+esc(title)+' hacia arriba" title="Mover hacia arriba">↑</button><button type="button" class="stats-panel-action" data-stat-move="down" aria-label="Mover '+esc(title)+' hacia abajo" title="Mover hacia abajo">↓</button><button type="button" class="stats-panel-action stats-collapse-action" data-stat-toggle="'+esc(key)+'" aria-expanded="'+(!collapsed)+'" aria-label="'+(collapsed?'Mostrar ':'Ocultar ')+esc(title)+'" title="'+(collapsed?'Mostrar ':'Ocultar ')+esc(title)+'" aria-controls="stats-body-'+esc(key)+'">'+(collapsed?'⌄':'⌃')+'</button></div></div><div class="stats-panel-body" id="stats-body-'+esc(key)+'"'+(collapsed?' hidden':'')+'>'+content+'</div></section>';
}
function applyStatsPanelOrder(){const grid=document.querySelector(".statistics-grid");if(!grid)return;const panels=[...grid.querySelectorAll("[data-stat-panel]")],byKey=new Map(panels.map(panel=>[panel.dataset.statPanel,panel])),saved=readStatsPanelOrder(),ordered=[...saved.filter(key=>byKey.has(key)),...panels.map(panel=>panel.dataset.statPanel).filter(key=>!saved.includes(key))];ordered.forEach(key=>{const panel=byKey.get(key);if(panel)grid.append(panel);});}
function persistStatsPanelOrder(){const grid=document.querySelector(".statistics-grid");if(!grid)return;try{localStorage.setItem(STATS_PANEL_ORDER_KEY,JSON.stringify([...grid.querySelectorAll("[data-stat-panel]")].map(panel=>panel.dataset.statPanel)));}catch(error){console.warn("No se pudo guardar el orden de estadísticas.",error);showMessage("No se pudo guardar el orden de estadísticas: "+error.message);}}
function syncStatsMoveButtons(){const panels=[...document.querySelectorAll(".statistics-grid > [data-stat-panel]")];panels.forEach((panel,index)=>{const up=panel.querySelector('[data-stat-move="up"]'),down=panel.querySelector('[data-stat-move="down"]');if(up)up.disabled=index===0;if(down)down.disabled=index===panels.length-1;});}
function moveStatsPanel(panel,direction){if(!panel||!panel.parentElement)return;const sibling=direction==="up"?panel.previousElementSibling:panel.nextElementSibling;if(!sibling)return;if(direction==="up")panel.parentElement.insertBefore(panel,sibling);else panel.parentElement.insertBefore(sibling,panel);persistStatsPanelOrder();syncStatsMoveButtons();}

function statistics() {
 const collectionGames=games.filter(game=>game.status!=="wishlist");
 const countBy=(selector)=>{
  const counts=new Map();
  collectionGames.forEach(game=>{
   const unique=new Map();
   (selector(game)||[]).forEach(value=>{const label=String(value||"").trim().replace(/\s+/g," ");if(!label)return;const key=normalizeCatalogText(label);if(!unique.has(key))unique.set(key,label);});
   unique.forEach((label,key)=>{const entry=counts.get(key)||{label,count:0};entry.count+=1;counts.set(key,entry);});
  });
  return [...counts.values()].map(entry=>[entry.label,entry.count]).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],"es"));
 };
 const panel=(key,title,entries,emptyText,type,limit=Infinity)=>{
  const rows=entries.slice(0,limit),max=Math.max(1,...rows.map(entry=>entry[1]));
  const content=rows.length?rows.map(entry=>'<button type="button" class="distribution-row stat-row-button" data-stat-filter="'+esc(type)+'" data-stat-value="'+esc(entry[0])+'"'+(type==="genre"?' data-genre-filter="'+esc(entry[0])+'"':"")+' aria-label="Ver juegos: '+esc(entry[0])+'"><span class="distribution-label"><span>'+esc(entry[0])+'</span><b>'+entry[1]+'</b></span><span class="bar"><span style="width:'+(entry[1]/max*100)+'%"></span></span></button>').join(""):'<p class="muted-note">'+emptyText+'</p>';
  return statsPanel(key,title,content);
 };
 const statusEntries=Object.keys(names).map(key=>[key,games.filter(game=>(game.status||"untracked")===key).length]).filter(entry=>entry[1]>0).sort((a,b)=>b[1]-a[1]);
 const statusPalette={untracked:"#a78bfa",backlog:"#a1a1aa",wishlist:"#fbbf24",queued:"#2dd4bf",playing:"#60a5fa",paused:"#fbbf24",completed:"#4ade80",dropped:"#f87171"};const fallbackStatusPalette=["#fb923c","#64748b","#38bdf8","#c084fc"];const getStatusColor=(key,index)=>statusPalette[key]||fallbackStatusPalette[index%fallbackStatusPalette.length];
 let statusAngle=0;
 const statusSegments=statusEntries.map((entry,index)=>{const start=statusAngle;statusAngle+=entry[1]/Math.max(1,games.length)*360;return getStatusColor(entry[0],index)+" "+start.toFixed(2)+"deg "+statusAngle.toFixed(2)+"deg";});
 const statusChart=statusEntries.length?'<div class="status-chart"><div class="status-donut" role="img" aria-label="Distribución de juegos por estado" style="background:conic-gradient('+statusSegments.join(",")+')"><div><strong>'+games.length+'</strong><span>juegos</span></div></div><div class="status-legend">'+statusEntries.map((entry,index)=>'<div><i style="background:'+getStatusColor(entry[0],index)+'"></i>'+statLink("status",entry[0],names[entry[0]])+'<b>'+entry[1]+'</b></div>').join("")+'</div></div>':'<p class="muted-note">Todavía no hay estados registrados.</p>';
 const genres=countBy(game=>asList(game.genres).length?asList(game.genres):["Sin asignar"]);
 const developers=countBy(game=>game.developer?[catalogLabel("developers",game.developer)]:["Sin asignar"]);
 const companies=countBy(game=>{const values=asList(game.companies).length?asList(game.companies):[game.company];return values.filter(Boolean).length?values.filter(Boolean).map(value=>catalogLabel("companies",value)):["Sin asignar"];});
 const publishers=countBy(game=>game.publisher?[catalogLabel("publishers",game.publisher)]:["Sin asignar"]);
 const playedPlatforms=countBy(game=>statValues(game,"playedPlatform"));
 const supportedPlatforms=countBy(game=>statValues(game,"supportedPlatform"));
 const difficulties=countBy(game=>statValues(game,"difficulty"));
 const completedYears=countBy(game=>statValues(game,"completedYear"));
 const publishedYears=countBy(game=>statValues(game,"releaseYear")).sort((a,b)=>a[0]==="Sin asignar"?1:b[0]==="Sin asignar"?-1:Number(b[0])-Number(a[0]));
 const rated=collectionGames.filter(game=>game.rating!=null&&game.rating!==""&&Number.isFinite(Number(game.rating)));
 const average=rated.length?(rated.reduce((sum,game)=>sum+Number(game.rating),0)/rated.length).toFixed(1):"—";
 const totalHours=collectionGames.reduce((sum,game)=>sum+(Number(game.hours)||0),0);
 const ratedBands=[["9–10",rated.filter(game=>Number(game.rating)>=9).length],["7–8,9",rated.filter(game=>Number(game.rating)>=7&&Number(game.rating)<9).length],["5–6,9",rated.filter(game=>Number(game.rating)>=5&&Number(game.rating)<7).length],["0–4,9",rated.filter(game=>Number(game.rating)<5).length],["Sin asignar",collectionGames.length-rated.length]].filter(entry=>entry[1]>0);
 const overview='<div class="stats-overview">'+
 '<button type="button" class="overview-card stat-overview-link" data-stat-filter="collection" data-stat-value="En colección"><small>JUEGOS EN COLECCIÓN</small><strong>'+collectionGames.length+'</strong><span>'+games.filter(game=>game.status==="wishlist").length+' en deseados · Ver juegos</span></button>'+
 '<button type="button" class="overview-card stat-overview-link" data-stat-filter="rated" data-stat-value="Valorados"><small>VALORACIÓN MEDIA</small><strong>'+average+'<em>/10</em></strong><span>'+rated.length+' valorados · Ver juegos</span></button>'+
 '<button type="button" class="overview-card stat-overview-link" data-stat-filter="hasHours" data-stat-value="Con horas registradas"><small>HORAS REGISTRADAS</small><strong>'+totalHours.toFixed(1)+'<em>h</em></strong><span>Ver juegos con horas</span></button>'+
 '<button type="button" class="overview-card stat-overview-link" data-stat-filter="status" data-stat-value="completed"><small>COMPLETADOS</small><strong>'+collectionGames.filter(game=>game.status==="completed").length+'</strong><span>Ver juegos completados</span></button></div>';
 return overview+'<div class="statistics-grid">'+
 statsPanel("status","Distribución por estado",statusChart)+
 panel("genres","Géneros",genres,"Añade géneros a tus juegos.","genre")+
 panel("companies","Compañías",companies,"Añade compañías a tus juegos.","company")+
 panel("developers","Desarrolladoras",developers,"Añade desarrolladoras a tus juegos.","developer")+
 panel("publishers","Distribuidoras",publishers,"Añade distribuidoras a tus juegos.","publisher")+
 panel("played-platforms","Plataforma jugada",playedPlatforms,"Registra la plataforma principal o revisa los juegos sin plataforma asignada.","playedPlatform")+
 panel("supported-platforms","Plataformas compatibles",supportedPlatforms,"IGDB todavía no aporta plataformas compatibles para tus juegos.","supportedPlatform")+
 panel("difficulties","Dificultad",difficulties,"No hay dificultades registradas.","difficulty")+
 panel("completed-years","Completados por año",completedYears,"Añade fechas de finalización.","completedYear")+
 panel("published-years","Año de publicación",publishedYears,"No hay años de publicación registrados.","releaseYear")+
 panel("ratings","Tus valoraciones",ratedBands,"Todavía no has valorado juegos.","ratingBand",5)+'</div>';
}
function render() {
  const titles = { dashboard: "Resumen", library: "Mi biblioteca", rankings: "Rankings", statistics: "Estadísticas", assistant: "Asistente IA", admin:"Administración" };
  $("#heading").textContent = titles[view];
  $("#content").innerHTML = view === "dashboard" ? dashboard() : view === "library" ? library() : view === "rankings" ? rankingsView() : view === "statistics" ? statistics() : view === "assistant" ? agentAssistantView() : administration();
  if(["library","rankings","statistics"].includes(view)) $("#content").insertAdjacentHTML("afterbegin", '<div class="agent-context-shortcut"><span>¿Quieres explorar estos datos?</span><button type="button" class="secondary" data-view="assistant">Consultar al asistente IA ✦</button></div>');
  document.querySelectorAll("[data-view]").forEach((button) => {
    const active = button.dataset.view === view;
    button.classList.toggle("active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  if(view!=="admin")activeAdminMenuSection="";
  if(view==="admin"){refreshBackupPanel();if(activeAdminMenuSection==="maintenance")refreshCacheDiagnostics();}
  if(view==="statistics"){applyStatsPanelOrder();syncStatsMoveButtons();}
}

async function removeEmbeddedImages(){
 const affected=embeddedImageCount();
 if(!affected)return showMessage("No hay imágenes incrustadas que eliminar.");
 if(!confirm("Se eliminarán "+affected+" imágenes guardadas dentro de los datos. Las portadas con URL online se conservarán. ¿Continuar?"))return;
 const previous=games;
 games=games.map(game=>typeof game.cover==="string"&&/^(data:image\/|blob:)/i.test(game.cover)?{...game,cover:""}:game);
 try{await save();render();showMessage("Se han eliminado "+affected+" imágenes incrustadas.");}
 catch(error){games=previous;showMessage("No se pudieron eliminar las imágenes: "+error.message);}
}
async function readCacheDiagnostics(){
 const cacheNames="caches" in window?(await caches.keys()).filter(key=>key.startsWith("game-tracker-")):[];
 const cacheEntries=await Promise.all(cacheNames.map(async name=>(await caches.open(name)).keys().then(keys=>keys.length)));
 let storage=null;
 try{storage=await navigator.storage?.estimate?.()||null;}catch{}
 let registrations=[];
 try{
  if(navigator.serviceWorker?.getRegistrations){
   const appPath=new URL("./",location.href).pathname;
   registrations=(await navigator.serviceWorker.getRegistrations()).filter(registration=>{
    const scope=new URL(registration.scope);
    return scope.origin===location.origin&&(scope.pathname===appPath||scope.pathname.startsWith(appPath));
   });
  }
 }catch{}
 return {cacheNames,cacheEntries:cacheEntries.reduce((sum,count)=>sum+count,0),registrations:registrations.length,usage:storage?.usage,quota:storage?.quota};
}
async function refreshCacheDiagnostics(){
 const target=$("#cache-diagnostics");if(!target)return;
 target.textContent="Consultando cachés y almacenamiento…";
 try{
  const info=await readCacheDiagnostics();
  const storageText=Number.isFinite(info.usage)?"Uso estimado del almacenamiento del sitio: "+formatBytes(info.usage)+(Number.isFinite(info.quota)?" de "+formatBytes(info.quota):"")+".":"El navegador no facilita una estimación del almacenamiento.";
  target.innerHTML='<p><b>'+info.cacheNames.length+' cachés técnicas</b> · '+info.cacheEntries+' recursos offline · '+info.registrations+' registro(s) de Service Worker.</p><p>'+esc(storageText)+'</p><p class="field-help">'+(info.cacheNames.length?info.cacheNames.map(esc).join(" · "):"No hay cachés de Game Tracker detectadas.")+'</p>';
 }catch(error){target.textContent="No se pudo consultar la caché: "+error.message;}
}
async function clearAndRefreshApp(){
 if(!confirm("Se borrarán las cachés técnicas de Game Tracker y se retirará su Service Worker para forzar una instalación limpia al recargar. No se borrarán juegos, catálogos, rankings ni preferencias. Necesitarás conexión para descargar de nuevo los archivos. ¿Continuar?"))return;
 try{
  const keys="caches" in window?await caches.keys():[];
  const owned=keys.filter(key=>key.startsWith("game-tracker-"));
  await Promise.all(owned.map(key=>caches.delete(key)));
  let unregistered=0;
  if(navigator.serviceWorker?.getRegistrations){
   const appPath=new URL("./",location.href).pathname;
   const registrations=(await navigator.serviceWorker.getRegistrations()).filter(registration=>{
    const scope=new URL(registration.scope);
    return scope.origin===location.origin&&(scope.pathname===appPath||scope.pathname.startsWith(appPath));
   });
   const results=await Promise.all(registrations.map(registration=>registration.unregister()));
   unregistered=results.filter(Boolean).length;
  }
  showMessage("Caché técnica limpiada ("+owned.length+" cachés) y "+unregistered+" Service Worker retirados. Recargando…");
  window.setTimeout(()=>window.location.reload(),700);
 }catch(error){showMessage("No se pudo completar la limpieza: "+error.message);await refreshCacheDiagnostics();}
}
async function clearAppCache(){
 if(!("caches" in window))return showMessage("Este navegador no permite gestionar la caché de la aplicación.");
 if(!confirm("Se borrarán las copias offline de Game Tracker. La aplicación volverá a descargarlas al navegar con conexión. ¿Continuar?"))return;
 try{const keys=await caches.keys(),owned=keys.filter(key=>key.startsWith("game-tracker-"));await Promise.all(owned.map(key=>caches.delete(key)));await refreshCacheDiagnostics();showMessage("Caché offline borrada. Se reconstruirá al usar la aplicación online.");}
 catch(error){showMessage("No se pudo borrar la caché: "+error.message);}
}
async function clearAllData(){
 if(!confirm("ATENCIÓN: se eliminarán todos los juegos, catálogos y rankings de este dispositivo. Exporta antes una copia JSON. ¿Quieres continuar?"))return;
 if(prompt("Para confirmar definitivamente, escribe BORRAR:")!=="BORRAR")return showMessage("Operación cancelada.");
 const previous={games,catalogs,rankings,dataCleared};
 games=[];catalogs=mergeCatalogs(null);rankings=[];dataCleared=true;
 try{await save();await saveSettings();try{localStorage.setItem("gt-data-cleared","true");localStorage.removeItem("gt-games");localStorage.removeItem("gt-catalogs");localStorage.removeItem("gt-rankings");}catch{}names=Object.fromEntries(catalogItems("statuses",true).map(item=>[item.id,item.label]));render();showMessage("Se han borrado todos los datos de este dispositivo.");}
 catch(error){games=previous.games;catalogs=previous.catalogs;rankings=previous.rankings;dataCleared=previous.dataCleared;showMessage("No se pudieron borrar los datos: "+error.message);}
}
const NOTE_TYPES = [
  { id: "objective", label: "Objetivo", hasStatus: true, active: true },
  { id: "personal", label: "Nota personal", hasStatus: false, active: true },
  { id: "strategy", label: "Estrategia", hasStatus: false, active: true },
  { id: "collectible", label: "Coleccionables", hasStatus: true, active: true },
  { id: "reference", label: "Guía / referencia", hasStatus: false, active: true }
];
function getNoteTypes() {
  return Array.isArray(catalogs?.noteTypes) && catalogs.noteTypes.length ? catalogs.noteTypes : NOTE_TYPES;
}
function localDateISO(date = new Date()) {
  const year = date.getFullYear(), month = String(date.getMonth() + 1).padStart(2, "0"), day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}
function applyBusinessRules(game) {
  const progress = game.progress == null || game.progress === "" ? null : Number(game.progress);
  if (progress != null && Number.isFinite(progress) && progress > 0 && !game.startedAt) game.startedAt = localDateISO();
  if (game.status === "playing" && !game.startedAt) game.startedAt = localDateISO();
  if (progress === 100) game.status = "completed";
  if (game.status === "completed" && !game.completedAt) game.completedAt = localDateISO();
  return game;
}
function validateGameDates(game) {
  return !(game.startedAt && game.completedAt && game.startedAt > game.completedAt);
}
function normalizeNote(note) {
  if (!note || typeof note !== "object" || Array.isArray(note)) return null;
  const types = getNoteTypes();
  const type = types.some(item => item.id === note.type) ? note.type : (types.find(item => item.id === "personal" && item.active !== false)?.id || types.find(item => item.active !== false)?.id || "personal");
  const config = types.find(item => item.id === type) || { hasStatus: false };
  const title = String(note.title || "").trim(), text = String(note.text || "").trim();
  if (!title && !text) return null;
  const normalized = { id: String(note.id || crypto.randomUUID()), type, title, text };
  if (config.hasStatus) {
    normalized.status = note.status === "completed" || note.status === "done" ? "completed" : "pending";
    if (normalized.status === "completed") normalized.completedAt = note.completedAt || localDateISO();
    else if (note.completedAt) normalized.completedAt = note.completedAt;
  }
  return normalized;
}
function migrateStructuredNotes(game) {
  if (Array.isArray(game.noteEntries)) {
    game.noteEntries = game.noteEntries.map(normalizeNote).filter(Boolean);
    return;
  }
  const entries = [];
  asList(game.objectives).forEach(item => {
    const title = typeof item === "string" ? item : item?.title;
    if (title) entries.push(normalizeNote({ id: item?.id, type: "objective", title, text: "", status: item?.done ? "completed" : "pending" }));
  });
  if (typeof game.notes === "string" && game.notes.trim()) entries.push(normalizeNote({ type: "personal", title: "Nota personal", text: game.notes.trim() }));
  game.noteEntries = entries.filter(Boolean);
}
function renderNoteItems(game) {
  const notes = Array.isArray(game.noteEntries) ? game.noteEntries : [];
  return notes.length ? '<div class="structured-note-list">' + notes.map(note => {
    const config = getNoteTypes().find(item => item.id === note.type) || getNoteTypes().find(item => item.id === "personal") || NOTE_TYPES[1];
    return '<article class="structured-note" data-note-id="' + esc(note.id) + '"><div class="structured-note-heading"><div><small>' + esc(config.label) + '</small><h4>' + esc(note.title) + '</h4></div>' + (config.hasStatus ? '<span class="note-status ' + esc(note.status || "pending") + '">' + (note.status === "completed" ? "Finalizado" : "Pendiente") + '</span>' : '') + '</div>' + (note.text ? '<p>' + esc(note.text) + '</p>' : '') + '<div class="structured-note-actions">' + (config.hasStatus ? '<button type="button" class="small" data-note-toggle="' + esc(note.id) + '">' + (note.status === "completed" ? "Reabrir" : "Finalizar") + '</button>' : '') + '<button type="button" class="small" data-note-edit="' + esc(note.id) + '">Editar</button><button type="button" class="small" data-note-delete="' + esc(note.id) + '">Eliminar</button></div></article>';
  }).join("") + '</div>' : '<p class="empty">Todavía no hay notas. Añade la primera.</p>';
}
function noteEditorMarkup(note = {}) {
  const types = getNoteTypes().filter(item => item.active !== false || item.id === note.type);
  const config = types.find(item => item.id === note.type) || types.find(item => item.id === "personal" && item.active !== false) || types.find(item => item.active !== false) || NOTE_TYPES[1];
  return '<form id="structured-note-form" class="structured-note-form"><input type="hidden" id="structured-note-id" value="' + esc(note.id || "") + '"><label>Tipo<select id="structured-note-type">' + types.map(item => '<option value="' + esc(item.id) + '" ' + (item.id === config.id ? "selected" : "") + '>' + esc(item.label) + '</option>').join("") + '</select></label><label>Título<input id="structured-note-title" maxlength="120" required value="' + esc(note.title || "") + '"></label><label>Texto<textarea id="structured-note-text" rows="4" maxlength="4000">' + esc(note.text || "") + '</textarea></label><label id="structured-note-status-wrap" ' + (config.hasStatus ? "" : "hidden") + '>Estado<select id="structured-note-status"><option value="pending" ' + (note.status !== "completed" ? "selected" : "") + '>Pendiente</option><option value="completed" ' + (note.status === "completed" ? "selected" : "") + '>Finalizado</option></select></label><div class="actions"><button type="button" class="secondary" data-note-cancel>Cancelar</button><button type="submit" class="primary">Guardar nota</button></div></form>';
}
function parseObjectives(value, previous = []) {
  return String(value || "").split("\n").map(line => line.trim()).filter(Boolean).map(line => {
    const done = /^[✓✔xX]\s*/.test(line);
    const title = line.replace(/^[✓✔xX○◯-]\s*/, "").trim();
    const old = previous.find(item => item.title === title);
    return { id: old?.id || crypto.randomUUID(), title, done };
  }).filter(item => item.title);
}
function parseResources(value, previous = []) {
  return String(value || "").split("\n").map(line => line.trim()).filter(Boolean).map(line => {
    const [type, title, url, ...description] = line.split("|").map(part => part.trim());
    const old = previous.find(item => item.url === url);
    return { id: old?.id || crypto.randomUUID(), type: type || "Otro", title: title || url, url: url || "", description: description.join(" | ") };
  });
}
function isSafeExternalUrl(value) {
  try { const url = new URL(value); return ["http:", "https:"].includes(url.protocol); }
  catch { return false; }
}
function editIconMarkup(label){return '<svg class="edit-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M11.7 2.3a1.4 1.4 0 0 1 2 2l-8.8 8.8-3.1.8.8-3.1zM9.9 4.1l2 2"/></svg>';}
function actionIconMarkup(kind){if(kind==="add")return '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 2.5v11M2.5 8h11"/></svg>';if(kind==="activate")return '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="m3 8.2 3.1 3.1L13 4.5"/></svg>';if(kind==="delete")return '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2.5 4.5h11M6 4.5V3h4v1.5m-6 0 .6 9h4.8l.6-9M6.5 7v4M9.5 7v4"/></svg>';return '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="6"/><path d="M4 8h8"/></svg>';}
function catalogDisplayValue(key,value){const catalogKeys={platform:"platforms",difficulty:"difficulties",developer:"developers",company:"companies",publisher:"publishers",genre:"genres",genres:"genres"};if(key==="status")return names[value]||catalogLabel("statuses",value)||String(value||"");const catalogKey=catalogKeys[key];if(!catalogKey)return value;if(Array.isArray(value))return value.map(item=>catalogLabel(catalogKey,item)).join(", ");return catalogLabel(catalogKey,value);}
const IGDB_READ_ONLY_FIELDS=new Set(["developer","company","publisher","releaseYear","releaseDate","cover","summary","storyline","igdbRating","igdbRatingCount","aggregatedRating","aggregatedRatingCount","totalRating","totalRatingCount","franchise","gameSeries","franchises","collections","screenshots","gameModes","themes","playerPerspectives","platforms","ageRatings","videos","websites","gameEngines","keywords","gameType","gameStatus"]);
function setIGDBFieldsReadOnly(readOnly){
 const titleInput=$("#title");if(titleInput){titleInput.readOnly=readOnly;if(readOnly)titleInput.setAttribute("aria-readonly","true");else titleInput.removeAttribute("aria-readonly");}

 const section=document.querySelector('[data-form-section="igdb"]');if(!section)return;
 section.querySelectorAll('input:not([type="hidden"]),textarea,select').forEach(control=>{
  if(control.tagName==="SELECT")control.disabled=readOnly;else control.readOnly=readOnly;
  if(readOnly)control.setAttribute("aria-readonly","true");else control.removeAttribute("aria-readonly");
 });
 const notice=$("#igdb-readonly-notice");if(notice)notice.hidden=!readOnly;
}
function detailValue(label,value,key=""){
 if((value==null||value===""||(Array.isArray(value)&&!value.length))&&!key)return "";
 const displayValue=key?catalogDisplayValue(key,value):value;
 const shown=displayValue==null||displayValue===""||(Array.isArray(displayValue)&&!displayValue.length)?"Sin especificar":Array.isArray(displayValue)?displayValue.join(", "):String(displayValue);
 const currentGame=key?games.find(item=>item.id===$("#detail-dialog").dataset.gameId):null;
 const locked=Boolean(currentGame?.igdbId&&IGDB_READ_ONLY_FIELDS.has(key));
 const editButton=key&&!locked?'<button type="button" class="icon-button inline-edit-trigger" data-inline-edit="'+esc(key)+'" aria-label="Editar '+esc(label)+'" title="Editar '+esc(label)+'">'+editIconMarkup(label)+'</button>':"";
 return '<div class="detail-field" '+(key?'data-detail-key="'+esc(key)+'"':"") + '><small>'+esc(label)+'</small><div class="detail-value-row"><b data-detail-value>'+esc(shown)+'</b>'+editButton+"</div></div>";
}
function detailRatingControl(game){const hasRating=game.rating!=null&&game.rating!=="";const value=hasRating?Math.max(0,Math.min(10,Number(game.rating)||0)):0;const label=hasRating?Number(value.toFixed(1))+"/10":"Sin valorar";return '<div class="detail-field" data-detail-key="rating"><small>Valoración personal</small><div class="detail-value-row"><b id="detail-rating-value">'+esc(label)+'</b></div><input id="detail-rating" class="progress-slider" type="range" min="0" max="10" step="0.1" value="'+value+'" aria-label="Valoración personal"><div class="progress-scale"><span>0</span><span>10</span></div></div>';}
function detailHoursControl(game){const value=Math.max(0,Number(game.hours)||0),max=hoursRangeFor(value);return '<div class="detail-field detail-hours-field" data-detail-key="hours"><small>Horas jugadas</small><div class="detail-hours-value"><input id="detail-hours-number" type="number" min="0" max="1000000" step="0.5" value="'+value+'" aria-label="Horas jugadas"><span>h</span></div><input id="detail-hours-slider" class="progress-slider" type="range" min="0" max="'+max+'" step="0.5" value="'+value+'" aria-label="Barra de horas jugadas"><div class="progress-scale"><span>0 h</span><span id="detail-hours-max-label">'+max.toLocaleString("es-ES")+' h</span></div></div>';}
function detailLinks(label,items){
 const links=asList(items).filter(item=>item&&isSafeExternalUrl(typeof item==="string"?item:item.url)).map(item=>{
  const url=typeof item==="string"?item:item.url,name=typeof item==="string"?item:(item.name||url),category=typeof item==="object"?(item.category||""):"";
  return '<span class="detail-link-item"><a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(name)+' ↗</a>'+(category?'<small>'+esc(category)+'</small>':"")+'</span>';
 });
 return links.length?'<div class="detail-field"><small>'+esc(label)+'</small><div class="detail-link-list">'+links.join("")+'</div></div>':"";
}
function renderAgeRatings(items){
 const entries=asList(items).map(item=>typeof item==="string"?{label:item}:item).filter(item=>item&&(item.label||item.system||item.rating||item.synopsis));
 if(!entries.length)return "";
 return '<div class="detail-field detail-age-ratings"><small>Clasificación por edades</small><div class="detail-age-rating-list">'+entries.map(item=>{
  const title=item.label||[item.system,item.rating].filter(Boolean).join(": ")||"Clasificación";
  const cover=isSafeExternalUrl(item.coverUrl||"")?'<img src="'+esc(item.coverUrl)+'" alt="" loading="lazy">':"";
  return '<article class="detail-age-rating">'+cover+'<div><b>'+esc(title)+'</b>'+(item.synopsis?'<p>'+esc(item.synopsis)+'</p>':"")+'</div></article>';
 }).join("")+'</div></div>';
}
function renderScreenshotGallery(screenshots,title){
 const entries=normalizeScreenshotList(screenshots);
 if(!entries.length)return "";
 return '<section class="igdb-screenshot-gallery"><h3>Capturas de pantalla</h3><div class="igdb-screenshot-grid">'+entries.map((item,index)=>{
  const thumbnail=item.url.replace(/t_screenshot_huge\//,"t_screenshot_med/");
  return '<a class="igdb-screenshot-link" href="'+esc(item.url)+'" target="_blank" rel="noopener noreferrer" aria-label="Abrir captura '+(index+1)+' de '+esc(title)+'"><img src="'+esc(thumbnail)+'" alt="Captura '+(index+1)+' de '+esc(title)+'" loading="lazy" decoding="async"></a>';
 }).join("")+'</div></section>';
}

const inlineEditConfig={
 developer:{type:"text",maxLength:100,placeholder:"Desarrolladora"},
 company:{type:"text",maxLength:100,placeholder:"Compañía"},
 publisher:{type:"text",maxLength:100,placeholder:"Distribuidora"},
 releaseDate:{type:"text",maxLength:20,placeholder:"AAAA-MM-DD o año"},
 platform:{type:"select",options:()=>catalogItems("platforms",true).map(item=>[item.id,item.label])},
 genres:{type:"multiselect"},
 status:{type:"select",options:()=>catalogItems("statuses",true).map(item=>[item.id,item.label])},
 difficulty:{type:"select",options:()=>[["","Sin especificar"],...catalogItems("difficulties",true).map(item=>[item.id,item.label])]},
 rating:{type:"number",min:0,max:10,step:0.1,placeholder:"0–10"},
 hours:{type:"number",min:0,step:0.5,placeholder:"Horas"},
 startedAt:{type:"date"},
 completedAt:{type:"date"}
};
function openInlineEditor(field){
 if(!field||field.querySelector("[data-inline-editor]"))return;
 const key=field.dataset.detailKey,config=inlineEditConfig[key],game=games.find(item=>item.id===$("#detail-dialog").dataset.gameId);if(!config||!game||(game.igdbId&&IGDB_READ_ONLY_FIELDS.has(key)))return;
 const form=document.createElement("form");form.className="inline-editor";form.dataset.inlineEditor=key;
 let input;
 if(config.type==="select"){
  input=document.createElement("select");
  config.options().forEach(([value,label])=>{const option=document.createElement("option");option.value=value;option.textContent=label;input.append(option);});
 }else if(config.type==="multiselect"){
  input=document.createElement("div");input.className="inline-genre-picker";input.innerHTML='<div class="genre-picker">'+renderGenrePicker(game.genres,"detail-game-genre")+'</div>';
 }else{input=document.createElement("input");input.type=config.type;if(config.min!=null)input.min=config.min;if(config.max!=null)input.max=config.max;if(config.step)input.step=config.step;if(config.maxLength)input.maxLength=config.maxLength;if(config.placeholder)input.placeholder=config.placeholder;}
 if(config.type!=="multiselect"){input.name="value";input.setAttribute("aria-label","Nuevo valor");}
 const current=game[key];if(config.type!=="multiselect")input.value=current??"";
 const actions=document.createElement("div");actions.className="inline-editor-actions";
 const saveButton=document.createElement("button");saveButton.type="submit";saveButton.className="primary";saveButton.textContent="Guardar";
 const cancelButton=document.createElement("button");cancelButton.type="button";cancelButton.className="secondary";cancelButton.textContent="Cancelar";cancelButton.dataset.inlineCancel="true";
 actions.append(saveButton,cancelButton);form.append(input,actions);field.append(form);(config.type==="multiselect"?input.querySelector("input"):input)?.focus();
}
async function saveInlineEditor(form){
 const key=form.dataset.inlineEditor,game=games.find(item=>item.id===$("#detail-dialog").dataset.gameId),input=form.elements.value,config=inlineEditConfig[key];if(!game||!config||(game.igdbId&&IGDB_READ_ONLY_FIELDS.has(key)))return;
 const raw=key==="genres"?[...form.querySelectorAll('input[name="detail-game-genre"]:checked')].map(node=>catalogs.genres.find(item=>item.id===node.value)?.label||node.value):input.value.trim();let next=raw;
 if(key==="genres")next=[...new Set(raw)];
 if(config.type==="number"&&raw!==""){next=Number(raw);if(!Number.isFinite(next)||(config.min!=null&&next<config.min)||(config.max!=null&&next>config.max)){showMessage("El valor introducido no está dentro del rango permitido.");input.focus();return;}}
 if(config.type==="number"&&raw==="")next=null;
 if(key==="releaseDate"&&raw&&!/^(\d{4}|\d{4}-\d{2}(-\d{2})?)$/.test(raw)){showMessage("Introduce un año o una fecha con formato AAAA-MM-DD.");input.focus();return;}
 const previous=game[key],previousUpdatedAt=game.updatedAt,previousNames=names,previousCatalogs=JSON.parse(JSON.stringify(catalogs)),previousGenresCustomized=game.genresCustomized,previousRuleFields={status:game.status,startedAt:game.startedAt,completedAt:game.completedAt};game[key]=next;if(key==="genres")game.genresCustomized=true;applyBusinessRules(game);if(!validateGameDates(game)){game[key]=previous;showMessage("La fecha de inicio no puede ser posterior a la fecha de finalización.");return;}game.updatedAt=new Date().toISOString();
 if(key==="status")names=Object.fromEntries(catalogItems("statuses",true).map(item=>[item.id,item.label]));
 if(["developer","company","publisher"].includes(key))syncLegacyCatalogs();
 try{await saveSnapshot();showGameDetails(game.id,$("#detail-dialog").dataset.activeTab);showMessage("Cambio guardado.");}
 catch(error){game[key]=previous;Object.assign(game,previousRuleFields);if(key==="genres")game.genresCustomized=previousGenresCustomized;game.updatedAt=previousUpdatedAt;catalogs=previousCatalogs;names=previousNames;showMessage("No se pudo guardar el cambio: "+error.message);}
}

function showGameDetails(id,tab){
 const game=games.find(x=>x.id===id);if(!game)return;
 const dlg=$("#detail-dialog"),sameGame=dlg.dataset.gameId===id;
 let active=tab||(dlg.open&&sameGame?dlg.dataset.activeTab:"play");
 if(active==="info")active="info";
 const objectives=game.objectives||[],annexes=(game.annexes||game.resources||[]).filter(x=>isSafeExternalUrl(x.url)),progress=Math.max(0,Math.min(100,Number(game.progress)||0));
 migrateStructuredNotes(game);
 dlg.dataset.gameId=id;dlg.dataset.activeTab=active;
 const companyValues=asList(game.companies).length?asList(game.companies):[game.company].filter(Boolean);
 const igdbFields=[detailValue("Desarrolladora",game.developer,"developer"),detailValue("Compañía",game.company,"company"),detailValue("Compañías relacionadas",companyValues),detailValue("Distribuidora",game.publisher,"publisher"),detailValue("Lanzamiento",game.releaseDate||game.releaseYear,"releaseDate"),detailValue("Géneros",game.genres,"genres"),detailValue("Modos de juego",game.gameModes),detailValue("Temas",game.themes),detailValue("Perspectiva",game.playerPerspectives),detailValue("Plataformas compatibles",game.platforms),detailValue("Franquicias",asList(game.franchises).length?asList(game.franchises):game.franchise),detailValue("Colecciones",asList(game.collections).length?asList(game.collections):game.gameSeries),detailValue("Nota IGDB",game.igdbRating==null?"":Number(game.igdbRating).toFixed(1)+"/100"),detailValue("Votos IGDB",game.igdbRatingCount),detailValue("ID IGDB",game.igdbId)].filter(Boolean).join("");
 const extendedFields=[renderStorylineTranslation(game),detailValue("Nota de crítica",game.aggregatedRating==null?"":Number(game.aggregatedRating).toFixed(1)+"/100"),detailValue("Votos de crítica",game.aggregatedRatingCount),detailValue("Nota total",game.totalRating==null?"":Number(game.totalRating).toFixed(1)+"/100"),detailValue("Votos totales",game.totalRatingCount),renderAgeRatings(game.ageRatings),detailValue("Motores",game.gameEngines),detailValue("Palabras clave",game.keywords),detailValue("Tipo IGDB",game.gameType),detailValue("Estado de publicación",game.gameStatus),detailLinks("Sitios web",game.websites),detailLinks("Vídeos",game.videos)].filter(Boolean).join("");
 const types=["Guía","Mapa","Secretos","Coleccionables","Vídeo","Wiki","Trucos","Otro"];
 const tabs=[["play","Partida","tab-personal"],["info","IGDB","tab-igdb"],["annexes","Anexos","tab-other"],["notes","Notas","tab-personal"],["xbox","Xbox","tab-xbox"]];
 $("#detail-content").innerHTML=
 '<div class="detail-title status-'+esc(game.status||"untracked")+'"><div><h2>'+esc(game.title)+'</h2>'+detailSourceRatings(game)+gamePassBadge(game)+'<span class="pill status-pill '+esc(game.status||"untracked")+'"><span class="status-icon" aria-hidden="true">'+statusIcon(game.status||"untracked")+'</span> '+esc(names[game.status]||"Sin estado")+'</span></div><button type="button" class="icon-button action-icon-button" data-edit="'+esc(id)+'" aria-label="Editar ficha" title="Editar ficha">'+editIconMarkup("Editar ficha")+'</button></div>'+
 '<nav class="detail-tabs">'+tabs.map(([k,l,c])=>'<button type="button" class="detail-tab '+c+' '+(active===k?'active':'')+'" data-detail-tab="'+k+'">'+l+'</button>').join("")+'</nav>'+
 '<section class="detail-panel '+(active==="info"?"active":"")+'" data-detail-panel="info">'+(game.cover?'<img class="detail-cover" src="'+esc(game.cover)+'" alt="Portada de '+esc(game.title)+'">':"")+renderScreenshotGallery(game.screenshots,game.title)+(game.summary?'<div class="detail-summary-block"><p class="detail-summary">'+esc(game.summary)+'</p><button type="button" class="secondary" id="detail-summary-translate">'+(game.summaryEs?"Mostrar traducción":"Traducir al español")+'</button><div id="detail-summary-translation" hidden>'+(game.summaryEs?'<p class="detail-summary">'+esc(game.summaryEs)+'</p>':'')+'</div></div>':'<p class="muted-note">Añade una sinopsis para completar la ficha.</p>')+'<div class="detail-fields">'+(igdbFields||'<p class="muted-note">Sin información IGDB disponible.</p>')+'</div>'+(extendedFields?'<details class="detail-extra"><summary>Más datos de IGDB</summary><div class="detail-fields">'+extendedFields+'</div></details>':"")+'</section>'+
 '<section class="detail-panel '+(active==="play"?"active":"")+'" data-detail-panel="play"><div class="detail-section"><div class="progress-label"><h3>Progreso de la partida</h3><b id="detail-progress-value">'+(game.progress==null?"Sin registrar":progress+"%")+'</b></div><input id="detail-progress" class="progress-slider" type="range" min="0" max="100" step="1" value="'+progress+'" aria-label="Porcentaje de progreso"><div class="progress-scale"><span>0%</span><span>100%</span></div><div class="progress-track progress-large"><span id="detail-progress-fill" style="width:'+progress+'%"></span></div></div><div class="detail-fields">'+[detailValue("Plataforma jugada",game.platform||"Sin especificar","platform"),detailValue("Estado",names[game.status],"status"),detailValue("Dificultad",game.difficulty,"difficulty"),detailRatingControl(game),detailHoursControl(game),detailValue("Inicio",game.startedAt,"startedAt"),detailValue("Finalización",game.completedAt,"completedAt")].filter(Boolean).join("")+'</div></section>'+
 '<section class="detail-panel '+(active==="xbox"?"active":"")+'" data-detail-panel="xbox">'+(game.gamePassCatalogIncluded===true?'<section class="detail-section gamepass-availability-section"><h3>Xbox Game Pass</h3><p><span class="gamepass-badge gp-included">Game Pass included</span></p><p class="muted-note">Incluido actualmente en el catálogo de consola de Xbox Game Pass para España.</p></section>':'<section class="detail-section gamepass-availability-section"><h3>Xbox Game Pass</h3><p class="muted-note">No hay una inclusión confirmada actualmente en el catálogo de consola de Xbox Game Pass para España.</p></section>')+detailXboxPriceSection(game)+'<section class="detail-section xbox-profile-section"><h3>Perfil Xbox</h3><p class="muted-note">La conexión con tu perfil Xbox todavía no está disponible. Esta sección queda preparada para mostrar datos reales de tu cuenta cuando exista una integración.</p><div class="xbox-placeholder">Todavía no hay datos de Xbox para este juego.</div></section></section>'+
 '<section class="detail-panel '+(active==="annexes"?"active":"")+'" data-detail-panel="annexes"><div class="annex-heading"><div><h3>Anexos</h3><p class="muted-note">Enlaces organizados por tipo para consultar cuando juegues.</p></div><button type="button" class="icon-button add-icon-button" id="annex-add-toggle" aria-label="Añadir anexo" title="Añadir anexo">'+actionIconMarkup("add")+'</button></div><form id="annex-form" class="annex-form" hidden><input type="hidden" id="annex-id"><div class="two"><label>Tipo<select id="annex-type">'+types.map(t=>'<option>'+t+'</option>').join("")+'</select></label><label>Título<input id="annex-title" required maxlength="100" placeholder="Ej. Guía completa"></label></div><label>URL<input id="annex-url" type="url" required placeholder="https://..."></label><label>Descripción opcional<input id="annex-description" maxlength="240"></label><div class="actions"><button type="button" class="secondary" id="annex-cancel">Cancelar</button><button type="submit" class="primary">Guardar anexo</button></div></form>'+(annexes.length?'<div class="resource-list">'+annexes.map(x=>'<article class="resource-item"><a href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer"><span><b>'+esc(x.title||x.url)+'</b><small>'+esc(x.type||"Otro")+(x.description?" · "+esc(x.description):"")+'</small></span><span>↗ Abrir</span></a><span class="annex-actions"><button class="icon-button" type="button" data-annex-edit="'+esc(x.id)+'" aria-label="Editar anexo" title="Editar anexo">'+editIconMarkup("Editar anexo")+'</button><button class="small" type="button" data-annex-delete="'+esc(x.id)+'">Eliminar</button></span></article>').join("")+'</div>':'<p class="empty">Todavía no hay anexos. Añade el primero.</p>')+'</section>'+
 '<section class="detail-panel '+(active==="notes"?"active":"")+'" data-detail-panel="notes"><div class="annex-heading"><div><h3>Notas</h3><p class="muted-note">Objetivos, estrategias, notas personales y referencias.</p></div><button type="button" class="icon-button add-icon-button" data-note-add aria-label="Añadir nota" title="Añadir nota">'+actionIconMarkup("add")+'</button></div><div id="structured-note-editor"></div><div id="structured-note-list">'+renderNoteItems(game)+'</div></section>';
 const detailTitle=dlg.querySelector(".detail-title");
 if(detailTitle){const assistantButton=document.createElement("button");assistantButton.type="button";assistantButton.className="secondary detail-agent-shortcut";assistantButton.dataset.agentGameAsk=id;assistantButton.textContent="Preguntar al asistente ✦";detailTitle.append(assistantButton);}
 if(!dlg.open)dlg.showModal();
}
function asList(value, separators = /[|;,]/) {
  if (Array.isArray(value)) return value;
  if (value == null || value === "") return [];
  if (typeof value === "string") {
    const text = value.trim();
    if (!text) return [];
    try { const parsed = JSON.parse(text); if (Array.isArray(parsed)) return parsed; } catch {}
    return text.split(separators).map(item => item.trim()).filter(Boolean);
  }
  return [value];
}
function readStructuredArray(selector, fallback = []) {
  const field = $(selector);
  if (!field?.value) return asList(fallback);
  try {
    const parsed = JSON.parse(field.value);
    return Array.isArray(parsed) ? parsed : asList(fallback);
  } catch {
    return asList(fallback);
  }
}
function normalizeScreenshotList(value) {
  return asList(value).map(item => {
    const rawUrl = typeof item === "string" ? item : item?.url;
    if (!rawUrl) return null;
    try {
      const url = new URL(String(rawUrl).startsWith("//") ? "https:" + rawUrl : rawUrl);
      if (url.protocol !== "https:" || url.hostname !== "images.igdb.com") return null;
      return {
        ...(item && typeof item === "object" ? item : {}),
        url: url.href,
        imageId: item?.imageId || item?.image_id || "",
        width: Number.isFinite(item?.width) ? item.width : null,
        height: Number.isFinite(item?.height) ? item.height : null
      };
    } catch {
      return null;
    }
  }).filter(Boolean);
}

function form(game) {
  $("#game-form").reset();
  $("#id").value = game?.id || "";
  $("#igdbId").value = game?.igdbId || "";
  const legacyLocalGenres = Boolean(game?.igdbId && game?.genresCustomized == null && !asList(game?.igdbGenres).length && asList(game?.genres).length);
  $("#genres-customized").value = game?.genresCustomized === true || legacyLocalGenres ? "true" : "false";
  $("#igdb-genres-original").value = JSON.stringify(asList(game?.igdbGenres));
  $("#igdb-companies").value = JSON.stringify(asList(game?.companies));
  $("#igdb-franchises").value = JSON.stringify(asList(game?.franchises));
  $("#igdb-collections").value = JSON.stringify(asList(game?.collections));
  $("#igdb-age-ratings").value = JSON.stringify(asList(game?.ageRatings));
  $("#igdb-websites").value = JSON.stringify(asList(game?.websites));
  $("#igdb-videos").value = JSON.stringify(asList(game?.videos));
  $("#igdb-screenshots").value = JSON.stringify(normalizeScreenshotList(game?.screenshots));

  $("#genre-restore").hidden = !($("#genres-customized").value === "true" && asList(game?.igdbGenres).length);
  $("#igdb-query").value = "";
  $("#igdb-results").innerHTML = "";
  igdbResults = [];
  $("#dlg-title").textContent = game ? "Editar juego" : "Añadir juego";
  $("#status").innerHTML = catalogOptions("statuses",game?.status || "backlog");
  $("#platform").innerHTML = catalogOptions("platforms",game?.platform || "Sin especificar");
  $("#difficulty").innerHTML = catalogOptions("difficulties",game?.difficulty || "",true);
  ["title", "rating", "hours", "cover", "notes", "developer", "releaseYear", "startedAt", "completedAt", "company", "publisher", "releaseDate", "summary", "igdbRating", "igdbRatingCount", "franchise", "gameSeries", "storyline", "aggregatedRating", "aggregatedRatingCount", "totalRating", "totalRatingCount", "gameType", "gameStatus"].forEach((key) => {
    if (game && game[key] != null) $("#" + key).value = game[key];
  });
  setGenreSelection(game?.genres || []);
  ["gameModes","themes","playerPerspectives","platforms"].forEach(key=>{if($("#"+key))$("#"+key).value=asList(game?.[key]).join(", ");});
  $("#websites").value=asList(game?.websites).map(x=>typeof x==="string"?x:(x?.url||"")).join("\n");
  $("#ageRatings").value=asList(game?.ageRatings).map(x=>typeof x==="string"?x:[x.system,x.rating].filter(Boolean).join(": ")).join("\n");
  $("#videos").value=asList(game?.videos).map(x=>typeof x==="string"?x:(x?.url||"")).join("\n");
  ["gameEngines","keywords"].forEach(key=>$("#"+key).value=asList(game?.[key]).join(", "));
  $("#progress").value = game?.progress ?? "";
  $("#rating-slider").value = game?.rating ?? 0;
  $("#progress-slider").value = game?.progress ?? 0;
  configureHoursSlider(Number(game?.hours)||0);
  if($("#summary-original"))$("#summary-original").value=game?.summaryOriginal||"";
  $("#objectives").value = asList(game?.objectives).map(item => (item.done ? "✓ " : "○ ") + (item.title || item)).join("\n");
  $("#resources").value = asList(game?.annexes || game?.resources).map(item => [item.type || "Otro",item.title || item.url || "",item.url || "",item.description || ""].join(" | ")).join("\n");
  $("#developer-options").innerHTML = catalogItems("developers").map(item=>'<option value="'+esc(item.label)+'"></option>').join("");
  $("#company-options").innerHTML = catalogItems("companies").map(item=>'<option value="'+esc(item.label)+'"></option>').join("");
  $("#publisher-options").innerHTML = catalogItems("publishers").map(item=>'<option value="'+esc(item.label)+'"></option>').join("");
  setIGDBFieldsReadOnly(Boolean(game?.igdbId));
  $("#dlg").showModal();
}

async function submit(event) {
  event.preventDefault();
  const id = $("#id").value || crypto.randomUUID();
  const old = games.find((game) => game.id === id);
  const ratingText = $("#rating").value;
  const hoursText = $("#hours").value;
  const summary = $("#summary").value.trim();
  const selectedGenres = [...document.querySelectorAll('input[name="game-genre"]:checked')].map(input=>catalogs.genres.find(item=>item.id===input.value)?.label || input.value);
  const hasCurrentTranslation = Boolean(old?.summaryEs && old.summaryTranslatedFrom === summary && old.summary === summary);
  const updated = {
    ...(old || {}),
    id,
    igdbId: $("#igdbId").value || null,
    title: $("#title").value.trim(),
    platform: $("#platform").value,
    developer: $("#developer").value.trim(),
    company: $("#company").value.trim(), companies: (()=>{try{const values=JSON.parse($("#igdb-companies").value||"[]");return Array.isArray(values)&&values.length?values.filter(value=>typeof value==="string"&&value.trim()).map(value=>value.trim()):asList(old?.companies);}catch{return asList(old?.companies);}})(), publisher: $("#publisher").value.trim(), releaseDate: $("#releaseDate").value.trim(), summary, summaryEs: hasCurrentTranslation ? old.summaryEs : "", summaryTranslatedFrom: hasCurrentTranslation ? old.summaryTranslatedFrom : "", summaryOriginal: $("#summary-original")?.value || old?.summaryOriginal || "",
    gameModes: $("#gameModes").value.split(",").map(x=>x.trim()).filter(Boolean), themes: $("#themes").value.split(",").map(x=>x.trim()).filter(Boolean), playerPerspectives: $("#playerPerspectives").value.split(",").map(x=>x.trim()).filter(Boolean), platforms: $("#platforms").value.split(",").map(x=>x.trim()).filter(Boolean),
    igdbRating: $("#igdbRating").value===""?null:Number($("#igdbRating").value), igdbRatingCount: $("#igdbRatingCount").value===""?null:Number($("#igdbRatingCount").value), aggregatedRating: $("#aggregatedRating").value===""?null:Number($("#aggregatedRating").value), aggregatedRatingCount: $("#aggregatedRatingCount").value===""?null:Number($("#aggregatedRatingCount").value), totalRating: $("#totalRating").value===""?null:Number($("#totalRating").value), totalRatingCount: $("#totalRatingCount").value===""?null:Number($("#totalRatingCount").value), franchise: $("#franchise").value.trim(), gameSeries: $("#gameSeries").value.trim(), storyline: $("#storyline").value.trim(), ageRatings: $("#ageRatings").value.split("\n").map(line=>{const parts=line.split(":");return {system:(parts.shift()||"").trim(),rating:parts.join(":").trim()||null};}).filter(item=>item.system||item.rating), videos: $("#videos").value.split("\n").map(url=>url.trim()).filter(Boolean).map(url=>({name:url,url})), gameEngines: $("#gameEngines").value.split(",").map(x=>x.trim()).filter(Boolean), keywords: $("#keywords").value.split(",").map(x=>x.trim()).filter(Boolean), gameType: $("#gameType").value.trim(), gameStatus: $("#gameStatus").value.trim(), websites: $("#websites").value.split("\n").map(x=>x.trim()).filter(Boolean).map(url=>({name:url,url})),
    releaseYear: $("#releaseYear").value === "" ? null : Number($("#releaseYear").value),
    difficulty: $("#difficulty").value,
    startedAt: $("#startedAt").value,
    completedAt: $("#completedAt").value,
    status: $("#status").value,
    genres: [...new Set(selectedGenres)],
    igdbGenres: (() => { try { return JSON.parse($("#igdb-genres-original").value || "[]"); } catch { return old?.igdbGenres || []; } })(),
    genresCustomized: $("#genres-customized").value === "true" || (!$("#igdbId").value && selectedGenres.length > 0),
    rating: ratingText === "" ? null : Number(ratingText),
    hours: hoursText === "" ? null : Number(hoursText),
    progress: $("#progress").value === "" ? null : Number($("#progress").value),
    objectives: Array.isArray(old?.objectives) ? old.objectives : [],
    noteEntries: Array.isArray(old?.noteEntries) ? old.noteEntries : undefined,
    resources: parseResources($("#resources").value, old?.resources || []),
    annexes: parseResources($("#resources").value, old?.annexes || old?.resources || []),
    cover: $("#cover").value.trim(),
    notes: old?.notes || "",
    createdAt: old?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  applyBusinessRules(updated);
  const structuredIGDB = {
    franchises: readStructuredArray("#igdb-franchises", old?.franchises),
    collections: readStructuredArray("#igdb-collections", old?.collections),
    ageRatings: readStructuredArray("#igdb-age-ratings", old?.ageRatings),
    websites: readStructuredArray("#igdb-websites", old?.websites),
    videos: readStructuredArray("#igdb-videos", old?.videos),
    screenshots: normalizeScreenshotList(readStructuredArray("#igdb-screenshots", old?.screenshots))
  };
  for (const [key, values] of Object.entries(structuredIGDB)) {
    if (values.length) updated[key] = values;
  }

  migrateStructuredNotes(updated);
  if (!validateGameDates(updated)) return showMessage("La fecha de inicio no puede ser posterior a la fecha de finalización.");
  if (!updated.title) return showMessage("Escribe el título del juego.");
  if (updated.rating != null && (updated.rating < 0 || updated.rating > 10)) {
    return showMessage("La valoración debe estar entre 0 y 10.");
  }
  if (updated.progress != null && (!Number.isInteger(updated.progress) || updated.progress < 0 || updated.progress > 100)) {
    return showMessage("El progreso debe ser un número entero entre 0 y 100.");
  }
  if (updated.resources.some(item => !isSafeExternalUrl(item.url))) {
    return showMessage("Hay una URL no válida. Utiliza una dirección http o https completa.");
  }
  const possibleDuplicate=findDuplicateMatchForGame(updated,old?.id);
  if(possibleDuplicate&&!confirm("POSIBLE DUPLICADO\n\n«"+updated.title+"» se parece a «"+possibleDuplicate.game.title+"» ("+possibleDuplicate.reason+").\n\nPuedes revisar las fichas desde Administración → Revisar duplicados. ¿Quieres añadirlo de todas formas?"))return;
  const previous = games, previousCatalogs = JSON.parse(JSON.stringify(catalogs));
  games = old ? games.map((game) => game.id === id ? updated : game) : [...games, updated];
  syncLegacyCatalogs();
  try {
    await saveSnapshot();
    $("#dlg").close();
    render();
    showMessage("Juego guardado correctamente.");
    if (!old && updated.igdbId) void enrichNewIGDBGame(updated);
  } catch (error) {
    games = previous;
    catalogs = previousCatalogs;
    showMessage(error.message);
  }
}


async function enrichNewIGDBGame(game) {
  const tasks = [];
  tasks.push((async () => {
    try {
      const response = await fetch(IGDB_API_URL + "/gamepass/refresh", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ games: [{ id: String(game.id), title: String(game.title || "").trim() }] })
      });
      const data = await response.json();
      const result = Array.isArray(data.results) ? data.results[0] : null;
      if (!response.ok || data.totalGames !== 1 || !data.checkedAt || data.results.length !== 1 ||
          String(result?.id) !== String(game.id) || typeof result.included !== "boolean" ||
          !Array.isArray(result.platforms) || !Array.isArray(result.productIds)) {
        throw new Error(data?.error || "Respuesta incompleta de Game Pass.");
      }
      const current = games.find(item => item.id === game.id);
      if (!current || current.title !== game.title) return false;
      const previous = games;
      games = games.map(item => item.id === game.id ? {
        ...item, gamePassCatalogIncluded: result.included,
        gamePassCatalogPlatforms: result.platforms, gamePassCatalogProductIds: result.productIds,
        gamePassCatalogCheckedAt: data.checkedAt
      } : item);
      try { await save(); } catch (error) { games = previous; throw error; }
      return true;
    } catch (error) {
      console.warn("No se pudo consultar Game Pass para el juego recién añadido:", game.title, error);
      return false;
    }
  })());

  if (xboxPlatformSupport(game) === true) {
    tasks.push((async () => {
      const cache = readXboxPriceCache();
      try {
        const response = await fetch(IGDB_API_URL + "/store/price", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: String(game.title || "").trim() })
        });
        const data = await response.json();
        if (!response.ok || !["ok", "not-found", "ambiguous", "price-unavailable"].includes(data?.status)) {
          throw new Error(data?.error || "Respuesta incompleta de Microsoft Store.");
        }
        cache[String(game.id)] = { ...data, libraryTitle: game.title, checkedAt: data.checkedAt || new Date().toISOString() };
      } catch (error) {
        cache[String(game.id)] = { status: "error", libraryTitle: game.title, checkedAt: new Date().toISOString(), error: error.message || "No se pudo consultar Microsoft Store." };
        console.warn("No se pudo consultar el precio Xbox del juego recién añadido:", game.title, error);
      }
      try { writeXboxPriceCache(cache); }
      catch (error) { console.warn("No se pudo guardar la consulta de precio Xbox:", error); }
      return true;
    })());
  }

  const results = await Promise.all(tasks);
  if (results.some(Boolean)) {
    render();
    showMessage("Ficha guardada y datos de Game Pass/precio consultados en segundo plano.");
  }
}

async function searchIGDB() {
  const query = $("#igdb-query").value.trim();
  if (query.length < 2) {
    showMessage("Escribe al menos 2 caracteres para buscar.");
    return;
  }
  const button = $("#igdb-search");
  const resultsBox = $("#igdb-results");
  button.disabled = true;
  button.textContent = "Buscando…";
  resultsBox.innerHTML = '<p class="search-status">Consultando el catálogo de IGDB…</p>';
  try {
    const response = await fetch(IGDB_API_URL + "/search?q=" + encodeURIComponent(query), {
      headers: { "Accept": "application/json" }
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "No se pudo completar la búsqueda.");
    igdbResults = Array.isArray(data.results) ? data.results : [];
    if (!igdbResults.length) {
      resultsBox.innerHTML = '<p class="search-status">No se han encontrado juegos. Prueba con otro nombre.</p>';
      return;
    }
    resultsBox.innerHTML = igdbResults.map((game, index) => {
      const cover = game.cover
        ? '<img src="' + esc(game.cover) + '" alt="" loading="lazy">'
        : '<div class="igdb-no-cover">Sin portada</div>';
      const details = [
        game.releaseYear || "",
        (game.platforms || []).slice(0, 3).join(", "),
        (game.genres || []).slice(0, 2).join(", ")
      ].filter(Boolean).join(" · ");
      return '<article class="igdb-result">' + cover +
        '<div class="igdb-result-info"><b>' + esc(game.title) + '</b><small>' +
        esc(details || "Ficha disponible en IGDB") + '</small></div>' +
        '<button type="button" class="small" data-igdb-index="' + index + '">Usar ficha</button></article>';
    }).join("");
  } catch (error) {
    resultsBox.innerHTML = '<p class="search-status error">' + esc(error.message || "Error al buscar en IGDB.") + '</p>';
  } finally {
    button.disabled = false;
    button.textContent = "Buscar online";
  }
}

async function applyIGDBGame(index) {
  const game = igdbResults[index];
  if (!game) return;
  const normalizedTitle = String(game.title || "").trim().toLocaleLowerCase("es");
  const existing = games.find((item) =>
    (game.igdbId && String(item.igdbId) === String(game.igdbId)) ||
    String(item.title || "").trim().toLocaleLowerCase("es") === normalizedTitle
  );

  if (existing) {
    $("#id").value = existing.id;
    $("#rating").value = existing.rating ?? "";
    $("#hours").value = existing.hours ?? "";
    $("#notes").value = existing.notes || "";
    $("#status").value = existing.status || "untracked";
    $("#difficulty").value = existing.difficulty || "";
    $("#startedAt").value = existing.startedAt || "";
    $("#completedAt").value = existing.completedAt || "";
    $("#progress").value = existing.progress ?? "";
    $("#objectives").value = (existing.objectives || []).map(item => (item.done ? "✓ " : "○ ") + item.title).join("\n");
    $("#resources").value = (existing.annexes || existing.resources || []).map(item => [item.type,item.title,item.url,item.description || ""].join(" | ")).join("\n");
    $("#igdbId").value = game.igdbId || existing.igdbId || "";
    showMessage("El juego ya estaba en tu biblioteca. Se conservarán tus datos personales.");
  } else {
    $("#id").value = "";
    $("#igdbId").value = game.igdbId || "";
  }

  $("#title").value = game.title || "";
  $("#developer").value = (game.developers || [])[0] || (existing?.developer || "");
  $("#releaseYear").value = game.releaseYear || "";
  const igdbGenres=asList(game.genres);
  for(const label of igdbGenres){if(!catalogItems("genres",true).some(item=>item.label.toLocaleLowerCase("es")===String(label).toLocaleLowerCase("es")))catalogs.genres.push({id:String(label),label:String(label),active:true});}
  if(igdbGenres.length)try{await saveSettings();}catch(error){showMessage("No se pudieron guardar los géneros de IGDB: "+error.message);}
  $("#igdb-genres-original").value=JSON.stringify(igdbGenres);
  const preserveExistingGenres=Boolean(existing&&asList(existing.genres).length);
  const customized=existing?.genresCustomized===true||(preserveExistingGenres&&existing?.genresCustomized!==false);
  $("#genres-customized").value=customized?"true":"false";
  $("#genre-restore").hidden=!(customized&&igdbGenres.length);
  setGenreSelection(customized?existing.genres:igdbGenres);
  $("#cover").value = existing?.cover || game.cover || "";
  const igdbDeveloper=(game.developers||[])[0]||existing?.developer||"";
  const incomingCompanies=asList(game.companies);
  $("#igdb-companies").value=JSON.stringify(incomingCompanies.length?incomingCompanies:asList(existing?.companies));
  const structuredMetadata = {
    franchises: asList(game.franchises).length ? asList(game.franchises) : asList(existing?.franchises),
    collections: asList(game.collections).length ? asList(game.collections) : asList(existing?.collections),
    ageRatings: asList(game.ageRatings).length ? asList(game.ageRatings) : asList(existing?.ageRatings),
    websites: asList(game.websites).length ? asList(game.websites) : asList(existing?.websites),
    videos: asList(game.videos).length ? asList(game.videos) : asList(existing?.videos),
    screenshots: normalizeScreenshotList(asList(game.screenshots).length ? game.screenshots : existing?.screenshots)
  };
  for (const [key, values] of Object.entries(structuredMetadata)) {
    const field = $("#igdb-" + key.replace(/[A-Z]/g, match => "-" + match.toLowerCase()));
    if (field) field.value = JSON.stringify(values);
  }

  const metadata={company:game.company||existing?.company||igdbDeveloper,publisher:game.publisher||existing?.publisher,releaseDate:game.releaseDate||existing?.releaseDate,summary:game.summary||existing?.summary,storyline:game.storyline||existing?.storyline,igdbRating:game.igdbRating??existing?.igdbRating,igdbRatingCount:game.igdbRatingCount??existing?.igdbRatingCount,aggregatedRating:game.aggregatedRating??existing?.aggregatedRating,aggregatedRatingCount:game.aggregatedRatingCount??existing?.aggregatedRatingCount,totalRating:game.totalRating??existing?.totalRating,totalRatingCount:game.totalRatingCount??existing?.totalRatingCount,franchise:game.franchise||asList(game.franchises)[0]||existing?.franchise,gameSeries:game.gameSeries||asList(game.collections)[0]||existing?.gameSeries,gameType:game.gameType||existing?.gameType,gameStatus:game.gameStatus||existing?.gameStatus};
  for(const [key,value] of Object.entries(metadata)) if(value!=null && $("#"+key)) $("#"+key).value=value;
  $("#summary-original").value=existing?.summaryOriginal||existing?.summary||game.summary||"";
  for(const key of ["gameModes","themes","playerPerspectives","gameEngines","keywords"]) if($("#"+key)) $("#"+key).value=(game[key]||existing?.[key]||[]).join(", ");
  $("#platforms").value=(game.platforms||existing?.platforms||[]).join(", ");
  $("#ageRatings").value=(game.ageRatings||existing?.ageRatings||[]).map(item=>typeof item==="string"?item:[item.system,item.rating].filter(Boolean).join(": ")).join("\n");
  $("#videos").value=(game.videos||existing?.videos||[]).map(item=>typeof item==="string"?item:(item.url||"")).join("\n");
  $("#websites").value=(game.websites||existing?.websites||[]).map(item=>typeof item==="string"?item:(item.url||"")).join("\n");

  if (!existing) {
    $("#status").value = "backlog";
    $("#platform").value = "Sin especificar";
  }
  const platforms = game.platforms || [];
  const platformOptions = [...$("#platform").options];
  const matched = platformOptions.find((option) =>
    option.value !== "Sin especificar" &&
    platforms.some((platform) => platform.toLowerCase().includes(option.value.toLowerCase()))
  );
  if (matched) $("#platform").value = matched.value;
  else if (platforms.length && !existing) $("#platform").value = "Otra";

  setIGDBFieldsReadOnly(Boolean($("#igdbId").value));
   $("#igdb-results").innerHTML = '<p class="search-status success">Ficha cargada. Los metadatos IGDB quedan en solo lectura; tus datos personales y los géneros siguen siendo editables. Pulsa «Guardar juego» para asociar la ficha.</p>';
}

function rankingNumericValue(value) {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}
function rankingHasScore(game, mode) {
  if (mode === "hours") return Number(game.hours) > 0;
  if (mode === "releaseYear") return Number(game.releaseYear) > 0;
  if (mode === "rating") return rankingNumericValue(game.rating) !== null;
  if (mode === "igdbRating") return rankingNumericValue(game.igdbRating) !== null;
  if (mode === "aggregatedRating") return rankingNumericValue(game.aggregatedRating) !== null;
  return true;
}
function rankingScore(game, mode) {
  if (mode === "hours") return Number(game.hours) || 0;
  if (mode === "releaseYear") return Number(game.releaseYear) || 0;
  if (mode === "igdbRating") return rankingNumericValue(game.igdbRating);
  if (mode === "aggregatedRating") return rankingNumericValue(game.aggregatedRating);
  return rankingNumericValue(game.rating);
}
function rankingIGDBValues(game,key) {
  const values = {
    franchise: asList(game.franchises).length ? game.franchises : [game.franchise],
    collection: asList(game.collections).length ? game.collections : [game.gameSeries],
    gameMode: game.gameModes,
    theme: game.themes,
    perspective: game.playerPerspectives,
    supportedPlatform: game.platforms,
    gameEngine: game.gameEngines,
    keyword: game.keywords,
    gameType: game.gameType,
    gameStatus: game.gameStatus,
    ageRating: asList(game.ageRatings).flatMap(item => typeof item === "string" ? [item] : [item?.label,item?.rating,item?.system].filter(Boolean))
  };
  return asList(values[key]).filter(Boolean);
}
function rankingMatchesFilters(game, filters = {}) {
  if (game.status === "wishlist") return false;
  if (filters.status && game.status !== filters.status) return false;
  if (filters.platform && normalizeCatalogText(game.platform) !== normalizeCatalogText(filters.platform)) return false;
  if (filters.genre && !(game.genres || []).some(value => normalizeCatalogText(value) === normalizeCatalogText(filters.genre))) return false;
  const companies = asList(game.companies).length ? asList(game.companies) : [game.company];
  if (filters.company && !companies.some(value => normalizeCatalogText(value) === normalizeCatalogText(filters.company))) return false;
  if (filters.developer && normalizeCatalogText(game.developer) !== normalizeCatalogText(filters.developer)) return false;
  if (filters.publisher && normalizeCatalogText(game.publisher) !== normalizeCatalogText(filters.publisher)) return false;
  if (filters.difficulty && normalizeCatalogText(game.difficulty) !== normalizeCatalogText(filters.difficulty)) return false;
  for (const key of ["franchise","collection","gameMode","theme","perspective","supportedPlatform","gameEngine","keyword","gameType","gameStatus","ageRating"]) {
    if (filters[key] && !rankingIGDBValues(game,key).some(value => normalizeCatalogText(value) === normalizeCatalogText(filters[key]))) return false;
  }
  const ranges = [
    [filters.ratingMin, filters.ratingMax, game.rating],
    [filters.hoursMin, filters.hoursMax, game.hours],
    [filters.yearMin, filters.yearMax, game.releaseYear],
    [filters.igdbRatingMin, filters.igdbRatingMax, game.igdbRating],
    [filters.aggregatedRatingMin, filters.aggregatedRatingMax, game.aggregatedRating]
  ];
  for (const [minimum, maximum, raw] of ranges) {
    if (minimum === "" || minimum == null) { /* no lower bound */ }
    else if (raw == null || raw === "" || Number(raw) < Number(minimum)) return false;
    if (maximum !== "" && maximum != null && (raw == null || raw === "" || Number(raw) > Number(maximum))) return false;
  }
  return true;
}
function rankingMinimumVotes(game, ranking) {
  const countKey = ranking.mode === "aggregatedRating" ? "aggregatedRatingCount" : ranking.mode === "igdbRating" ? "igdbRatingCount" : null;
  if (!countKey) return true;
  const configured = Number(ranking.minimumVotes);
  const minimum = Number.isFinite(configured) && configured >= 0 ? Math.floor(configured) : 10;
  if (minimum === 0) return true;
  const count = rankingNumericValue(game[countKey]);
  return count !== null && count >= minimum;
}
function rankingEntries(ranking) {
  const matches = game => rankingMatchesFilters(game, ranking.filters || {});
  let entries = ranking.mode === "manual"
    ? (ranking.gameIds || []).map(id => games.find(game => game.id === id)).filter(Boolean).filter(matches)
    : games.filter(game => matches(game) && rankingHasScore(game, ranking.mode) && rankingMinimumVotes(game, ranking))
    .sort((a,b) => {
      const diff = rankingScore(b,ranking.mode) - rankingScore(a,ranking.mode);
      return diff || a.title.localeCompare(b.title,"es");
    });
  const limit = Number(ranking.limit) || 0;
  return limit > 0 ? entries.slice(0,limit) : entries;
}
function rankingValue(game, mode) {
  if (mode === "hours") return (Number(game.hours)||0).toFixed(1) + " h";
  if (mode === "releaseYear") return game.releaseYear || "—";
  if (mode === "igdbRating" || mode === "aggregatedRating") {
    const score = rankingScore(game, mode);
    return score === null ? "—" : score.toFixed(1) + "/100";
  }
  const score = rankingScore(game, mode);
  return score === null ? "—" : score.toFixed(1) + "/10";
}
function rankingsView() {
  const valuesFor = (key, getter) => [...new Set(games.flatMap(game => asList(getter(game))).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),"es",{sensitivity:"base",numeric:true}));
  const genreValues = valuesFor("genres", game => game.genres || []);
  const platformValues = valuesFor("platforms", game => game.platform);
  const companyValues = valuesFor("companies", game => asList(game.companies).length ? game.companies : [game.company]);
  const developerValues = valuesFor("developers", game => game.developer);
  const publisherValues = valuesFor("publishers", game => game.publisher);
  const difficultyValues = valuesFor("difficulties", game => game.difficulty);
  const igdbFilterOptions = {
    franchise: valuesFor("franchises", game => asList(game.franchises).length ? game.franchises : [game.franchise]),
    collection: valuesFor("collections", game => asList(game.collections).length ? game.collections : [game.gameSeries]),
    gameMode: valuesFor("gameModes", game => game.gameModes),
    theme: valuesFor("themes", game => game.themes),
    perspective: valuesFor("playerPerspectives", game => game.playerPerspectives),
    supportedPlatform: valuesFor("supportedPlatforms", game => game.platforms),
    gameEngine: valuesFor("gameEngines", game => game.gameEngines),
    keyword: valuesFor("keywords", game => game.keywords),
    gameType: valuesFor("gameTypes", game => game.gameType),
    gameStatus: valuesFor("gameStatuses", game => game.gameStatus),
    ageRating: valuesFor("ageRatings", game => asList(game.ageRatings).flatMap(item => typeof item === "string" ? [item] : [item?.label,item?.rating,item?.system].filter(Boolean)))
  };
  const options = (values, selected = "") => values.map(value=>'<option value="'+esc(value)+'" '+(normalizeCatalogText(value)===normalizeCatalogText(selected)?"selected":"")+'>'+esc(value)+'</option>').join("");
  const statusOptions = catalogItems("statuses",true).map(item=>'<option value="'+esc(item.id)+'">'+esc(item.label)+'</option>').join("");
  const genreOptions = options(genreValues);
  const platformOptions = options(platformValues);
  const companyOptions = options(companyValues);
  const developerOptions = options(developerValues);
  const publisherOptions = options(publisherValues);
  const difficultyOptions = options(difficultyValues);
  let filtersCollapsed = false;
  try { filtersCollapsed = localStorage.getItem("gt-ranking-filters-collapsed") === "true"; } catch {}
  let activeFilterTab = "general";
  try { activeFilterTab = localStorage.getItem("gt-ranking-filter-tab") || "general"; } catch {}
  if (!["general","catalog","rating","other","igdb"].includes(activeFilterTab)) activeFilterTab = "general";
  const cards = rankings.map((ranking, rankingIndex) => {
    const entries = rankingEntries(ranking);
    const collapsed = ranking.collapsed === true;
    const rankingBodyId = "ranking-body-" + ranking.id;
    const modeLabel = {rating:"Valoración personal",igdbRating:"Nota IGDB",aggregatedRating:"Nota crítica",hours:"Horas jugadas",releaseYear:"Año de lanzamiento",manual:"Orden manual"}[ranking.mode] || "Valoración personal";
    const rows = entries.length ? entries.map((game,index) => {
      const secondaryScores = [
        ranking.mode === "igdbRating" || rankingNumericValue(game.igdbRating) === null ? "" : '<span class="ranking-secondary-score" data-ranking-score-source="igdb"><small>IGDB</small><b>'+esc(Number(game.igdbRating).toFixed(1))+'</b></span>',
        ranking.mode === "aggregatedRating" || rankingNumericValue(game.aggregatedRating) === null ? "" : '<span class="ranking-secondary-score" data-ranking-score-source="critica"><small>Crítica</small><b>'+esc(Number(game.aggregatedRating).toFixed(1))+'</b></span>',
        ranking.mode === "rating" || rankingNumericValue(game.rating) === null ? "" : '<span class="ranking-secondary-score" data-ranking-score-source="personal"><small>Mi nota</small><b>'+esc(Number(game.rating).toFixed(1))+'</b></span>',
        ranking.mode === "igdbRating" && rankingNumericValue(game.igdbRatingCount) !== null ? '<span class="ranking-secondary-score" data-ranking-votes-source="igdb"><small>Votos</small><b>'+esc(Number(game.igdbRatingCount).toLocaleString("es-ES"))+'</b></span>' : "",
        ranking.mode === "aggregatedRating" && rankingNumericValue(game.aggregatedRatingCount) !== null ? '<span class="ranking-secondary-score" data-ranking-votes-source="critica"><small>Votos</small><b>'+esc(Number(game.aggregatedRatingCount).toLocaleString("es-ES"))+'</b></span>' : ""
      ].filter(Boolean).join("");
      return '<div class="ranking-row" data-ranking-game="'+esc(game.id)+'" tabindex="0" role="link" aria-label="Abrir ficha de '+esc(game.title)+'"><span class="ranking-position">'+String(index+1).padStart(2,"0")+'</span>'+
      '<div class="ranking-game"><b>'+esc(game.title)+'</b><small>'+esc((game.genres||[]).join(" · ") || "Sin género")+'</small></div>'+
      '<div class="ranking-score-group"><strong class="ranking-score">'+esc(rankingValue(game,ranking.mode))+'</strong>'+(secondaryScores ? '<div class="ranking-secondary-scores">'+secondaryScores+'</div>' : '')+'</div>'+
      (ranking.mode==="manual" ? '<span class="ranking-actions"><button class="small" data-ranking-up="'+esc(ranking.id)+'" data-game-id="'+esc(game.id)+'" aria-label="Subir '+esc(game.title)+'">↑</button> <button class="small" data-ranking-down="'+esc(ranking.id)+'" data-game-id="'+esc(game.id)+'" aria-label="Bajar '+esc(game.title)+'">↓</button> <button class="small" data-ranking-remove="'+esc(ranking.id)+'" data-game-id="'+esc(game.id)+'" aria-label="Quitar '+esc(game.title)+'">×</button></span>' : '')+
      '</div>';
    }).join("") : '<p class="muted-note">'+(ranking.mode==="manual"?"Añade juegos a esta clasificación desde el selector inferior.":"No hay juegos que cumplan estos criterios todavía.")+'</p>';
    const manualAdd = ranking.mode==="manual" ? '<div class="ranking-add"><select data-ranking-select="'+esc(ranking.id)+'"><option value="">Selecciona un juego…</option>'+games.filter(game=>!(ranking.gameIds||[]).includes(game.id)&&rankingMatchesFilters(game,ranking.filters||{})).sort((a,b)=>a.title.localeCompare(b.title,"es")).map(game=>'<option value="'+esc(game.id)+'">'+esc(game.title)+'</option>').join("")+'</select><button type="button" class="icon-button add-icon-button" data-ranking-add-game="'+esc(ranking.id)+'" aria-label="Añadir juego al ranking" title="Añadir juego al ranking">'+actionIconMarkup("add")+'</button></div>' : '';
     return '<section class="panel ranking-card" data-ranking-card="'+esc(ranking.id)+'"><div class="ranking-head"><div><h2>'+esc(ranking.name)+'</h2><small>'+modeLabel+(ranking.mode!=="manual" ? ' · '+[ranking.filters?.genre,ranking.filters?.platform,names[ranking.filters?.status]].filter(Boolean).join(" · ") : '')+'</small></div><div class="ranking-card-controls"><button type="button" class="small ranking-order-button" data-ranking-move="up" data-ranking-id="'+esc(ranking.id)+'" aria-label="Mover ranking '+esc(ranking.name)+' hacia arriba" title="Mover hacia arriba" '+(rankingIndex===0?'disabled':'')+'>↑</button><button type="button" class="small ranking-order-button" data-ranking-move="down" data-ranking-id="'+esc(ranking.id)+'" aria-label="Mover ranking '+esc(ranking.name)+' hacia abajo" title="Mover hacia abajo" '+(rankingIndex===rankings.length-1?'disabled':'')+'>↓</button><button type="button" class="small ranking-collapse-button" data-ranking-toggle="'+esc(ranking.id)+'" aria-expanded="'+(!collapsed)+'" aria-controls="'+esc(rankingBodyId)+'" aria-label="'+(collapsed?'Expandir ':'Contraer ')+esc(ranking.name)+'" title="'+(collapsed?'Expandir':'Contraer')+'">'+(collapsed?'⌄':'⌃')+'</button><button type="button" class="icon-button ranking-delete-button" data-ranking-delete="'+esc(ranking.id)+'" aria-label="Eliminar ranking '+esc(ranking.name)+'" title="Eliminar ranking">'+actionIconMarkup("delete")+'</button></div></div><div class="ranking-card-body" id="'+esc(rankingBodyId)+'"'+(collapsed?' hidden':'')+'><div class="ranking-list">'+rows+'</div>'+manualAdd+'</div></section>';
  }).join("");
  const tab = (id,label) => '<button type="button" class="ranking-filter-tab '+(activeFilterTab===id?'active':'')+'" data-ranking-filter-tab="'+id+'" role="tab" aria-selected="'+(activeFilterTab===id)+'">'+label+'</button>';
  const panel = (id,content) => '<div class="ranking-filter-panel" data-ranking-filter-panel="'+id+'" role="tabpanel" '+(activeFilterTab===id?'':'hidden')+'>'+content+'</div>';
  const range = (id,label,min,max,step) => '<div class="ranking-range"><span>'+label+'</span><label>Mín. <input id="ranking-'+id+'-min" type="number" min="'+min+'" max="'+max+'" step="'+step+'" inputmode="decimal" placeholder="Sin mínimo"></label><label>Máx. <input id="ranking-'+id+'-max" type="number" min="'+min+'" max="'+max+'" step="'+step+'" inputmode="decimal" placeholder="Sin máximo"></label></div>';
  return '<p class="admin-intro">Crea clasificaciones automáticas que se actualizan con tu colección o rankings manuales cuyo orden decides tú. Puedes tener tantos como quieras.</p>'+
    '<section class="panel ranking-builder"><h2>Crear un ranking</h2><form id="ranking-form" class="ranking-form">'+
    '<label>Nombre<input id="ranking-name" required maxlength="60" placeholder="Ej. Mis mejores metroidvania"></label>'+
    '<div class="ranking-form-grid ranking-basic-fields"><label>Tipo<select id="ranking-mode"><option value="rating">Mejor valoración personal</option><option value="aggregatedRating">Mejor nota de crítica</option><option value="igdbRating">Mejor nota IGDB</option><option value="hours">Más horas jugadas</option><option value="releaseYear">Año de lanzamiento</option><option value="manual">Orden manual</option></select></label>'+
    '<label>Puestos<select id="ranking-limit"><option value="5">Top 5</option><option value="10">Top 10</option><option value="20">Top 20</option><option value="0">Todos</option></select></label><label>Mínimo de valoraciones (crítica / IGDB)<input id="ranking-min-votes" type="number" min="0" max="10000000" step="1" value="10" inputmode="numeric"><small>Solo se aplica a estos rankings. Usa 0 para desactivarlo.</small></label></div>'+
    '<section class="ranking-filter-box"><button type="button" class="ranking-filter-toggle" data-ranking-filters-toggle aria-expanded="'+(!filtersCollapsed)+'" aria-controls="ranking-filters-body"><span><b>Filtros avanzados</b><small>Combina criterios para afinar tu clasificación</small></span><span class="ranking-filter-chevron" aria-hidden="true">'+(filtersCollapsed?'⌄':'⌃')+'</span></button>'+
    '<div id="ranking-filters-body" '+(filtersCollapsed?'hidden':'')+'><div class="ranking-filter-tabs" role="tablist" aria-label="Tipos de filtros">'+tab("general","General")+tab("catalog","Catálogo")+tab("rating","Valoración y horas")+tab("igdb","IGDB")+tab("other","Otros")+'</div>'+
    panel("general",'<div class="ranking-form-grid"><label>Estado<select id="ranking-status"><option value="">Todos los estados</option>'+statusOptions+'</select></label><label>Plataforma jugada<select id="ranking-platform"><option value="">Todas las plataformas</option>'+platformOptions+'</select></label></div>')+
    panel("catalog",'<div class="ranking-form-grid"><label>Género<select id="ranking-genre"><option value="">Todos los géneros</option>'+genreOptions+'</select></label><label>Compañía<select id="ranking-company"><option value="">Todas</option>'+companyOptions+'</select></label><label>Desarrolladora<select id="ranking-developer"><option value="">Todas</option>'+developerOptions+'</select></label><label>Distribuidora<select id="ranking-publisher"><option value="">Todas</option>'+publisherOptions+'</select></label></div>')+
    panel("rating",'<div class="ranking-range-grid">'+range("rating","Valoración personal (0–10)",0,10,0.1)+range("hours","Horas jugadas",0,99999,0.5)+'</div>')+
    panel("igdb",'<div class="ranking-form-grid">'+Object.entries({franchise:"Franquicia",collection:"Colección / serie",gameMode:"Modo de juego",theme:"Tema",perspective:"Perspectiva",supportedPlatform:"Plataforma compatible",gameEngine:"Motor",keyword:"Palabra clave",gameType:"Tipo de juego",gameStatus:"Estado IGDB",ageRating:"Clasificación por edades"}).map(([key,label])=>'<label>'+label+'<select id="ranking-'+key+'"><option value="">Todos</option>'+options(igdbFilterOptions[key])+'</select></label>').join("")+'</div><div class="ranking-range-grid">'+range("igdbRating","Nota IGDB (0–100)",0,100,0.1)+range("aggregatedRating","Nota crítica (0–100)",0,100,0.1)+'</div>')+
    panel("other",'<div class="ranking-form-grid"><label>Dificultad<select id="ranking-difficulty"><option value="">Cualquier dificultad</option>'+difficultyOptions+'</select></label></div>'+range("year","Año de lanzamiento",1970,2100,1))+
    '</div></section><button class="primary" type="submit">＋ Crear ranking</button></form></section>'+
    (cards ? '<div class="ranking-grid">'+cards+'</div>' : '<div class="empty"><b>Aún no tienes rankings</b>Crea uno arriba. Puedes empezar con uno automático o construir tu propio top manual.</div>');
}

function storageBytes(){
 try{return new Blob([JSON.stringify({games,catalogs,rankings})]).size;}catch{return 0;}
}
function formatBytes(bytes){if(bytes<1024)return bytes+" B";if(bytes<1024*1024)return (bytes/1024).toFixed(1)+" KB";return (bytes/1024/1024).toFixed(2)+" MB";}
function embeddedImageCount(){return games.filter(game=>typeof game.cover==="string"&&/^(data:image\/|blob:)/i.test(game.cover)).length;}
let bulkEditPreview = null;
const bulkEditFieldLabels = {
 status:"Estado", platform:"Plataforma elegida", difficulty:"Dificultad",
 company:"Compañía", developer:"Desarrolladora", publisher:"Distribuidora",
 rating:"Valoración personal", hours:"Horas jugadas", progress:"Progreso",
 releaseYear:"Año de lanzamiento", genres:"Género", platforms:"Plataforma (metadatos)"
};
function bulkEditValueControl(field) {
 const select=(key,emptyLabel)=>'<select id="bulk-edit-value" required><option value="">'+emptyLabel+'</option>'+catalogItems(key).sort((a,b)=>a.label.localeCompare(b.label,"es")).map(item=>'<option value="'+esc(item.id)+'">'+esc(item.label)+'</option>').join("")+'</select>';
 if(field==="status")return select("statuses","Selecciona el estado");
 if(field==="platform")return select("platforms","Selecciona la plataforma");
 if(field==="difficulty")return select("difficulties","Selecciona la dificultad");
 if(field==="genres")return select("genres","Selecciona un género");
 if(field==="platforms")return select("platforms","Selecciona una plataforma");
 if(field==="rating")return '<input id="bulk-edit-value" type="number" min="0" max="10" step="0.1" required placeholder="0 a 10">';
 if(field==="hours")return '<input id="bulk-edit-value" type="number" min="0" max="99999" step="0.1" required placeholder="Horas (ej. 25,5)">';
 if(field==="progress")return '<input id="bulk-edit-value" type="number" min="0" max="100" step="1" required placeholder="0 a 100">';
 if(field==="releaseYear")return '<input id="bulk-edit-value" type="number" min="1970" max="2100" step="1" required placeholder="Año">';
 const catalogKey={company:"companies",developer:"developers",publisher:"publishers"}[field];
 const listId=catalogKey?"bulk-edit-"+catalogKey+"-options":"";
 const options=catalogKey?'<datalist id="'+listId+'">'+catalogItems(catalogKey,true).map(item=>'<option value="'+esc(item.label)+'"></option>').join("")+'</datalist>':"";
 return '<input id="bulk-edit-value" type="text" maxlength="120" required placeholder="Nuevo valor" '+(listId?'list="'+listId+'"':"")+'>'+options;
}
function bulkEditInvalidatePreview() {
 bulkEditPreview=null;
 const result=$("#bulk-edit-preview-result"),apply=$("#bulk-edit-apply");
 if(result){result.hidden=true;result.innerHTML="";}
 if(apply)apply.disabled=true;
}
function bulkEditValidateValue(field,raw) {
 if(["company","developer","publisher","releaseYear","platforms"].includes(field)&&games.some(game=>bulkIGDBSelectedIds.has(game.id)&&game.igdbId))throw new Error("Los metadatos IGDB de juegos asociados son de solo lectura. Desmarca esos juegos para editar manualmente solo registros no vinculados.");
 const value=String(raw??"").trim();
 if(!value)throw new Error("Selecciona o escribe el nuevo valor.");
 if(["status","platform","difficulty","genres","platforms"].includes(field)){
  const key={status:"statuses",platform:"platforms",difficulty:"difficulties",genres:"genres",platforms:"platforms"}[field];
  if(!catalogItems(key).some(item=>item.id===value))throw new Error("El valor elegido ya no está disponible en el catálogo.");
  return value;
 }
 if(["rating","hours","progress","releaseYear"].includes(field)){
  if(!/^\d+(?:[.,]\d+)?$/.test(value))throw new Error("Introduce un número válido.");
  const number=Number(value.replace(",","."));
  const limits={rating:[0,10],hours:[0,99999],progress:[0,100],releaseYear:[1970,2100]}[field];
  if(!Number.isFinite(number)||number<limits[0]||number>limits[1])throw new Error("El valor está fuera del rango permitido.");
  if(["progress","releaseYear"].includes(field)&&!Number.isInteger(number))throw new Error("Introduce un número entero.");
  return number;
 }
 if(value.length>120)throw new Error("El texto no puede superar 120 caracteres.");
 return value;
}
function bulkEditPreviewAction() {
 try {
  const field=$("#bulk-edit-field").value,value=bulkEditValidateValue(field,$("#bulk-edit-value").value);
  const operation=["genres","platforms"].includes(field)?($("#bulk-edit-array-operation")?.value||"replace"):"replace";
  const ids=games.filter(game=>bulkIGDBSelectedIds.has(game.id)&&String(game.title||"").trim()).map(game=>game.id);
  if(!ids.length){bulkEditInvalidatePreview();return showMessage("Marca al menos un juego en la selección.");}
  bulkEditPreview={ids,field,value,operation};
  const operationLabel={replace:"sustituir la lista por",add:"añadir",remove:"quitar"}[operation];
  const result=$("#bulk-edit-preview-result");
  result.innerHTML='<p><b>'+ids.length+' juegos seleccionados</b>. Se actualizará <b>'+esc(bulkEditFieldLabels[field])+'</b>: '+esc(operationLabel)+' <b>'+esc(String(value))+'</b>.</p><ul>'+games.filter(game=>ids.includes(game.id)).map(game=>'<li>'+esc(game.title)+'</li>').join("")+'</ul><p class="field-help">La operación se aplicará exclusivamente a los juegos marcados. El resto de los datos de cada ficha se conservará.</p>';
  result.hidden=false;$("#bulk-edit-apply").disabled=false;
 }catch(error){bulkEditInvalidatePreview();showMessage(error.message);}
}
async function bulkEditApplyAction() {
 if(!bulkEditPreview)return;
 const {ids,field,value,operation}=bulkEditPreview;
 const current=games.filter(game=>bulkIGDBSelectedIds.has(game.id)&&String(game.title||"").trim()).map(game=>game.id);
 let currentValue;
 try{currentValue=bulkEditValidateValue(field,$("#bulk-edit-value")?.value);}catch(error){bulkEditInvalidatePreview();return showMessage(error.message);}
 const currentOperation=["genres","platforms"].includes(field)?($("#bulk-edit-array-operation")?.value||"replace"):"replace";
 if(JSON.stringify(current)!==JSON.stringify(ids)||$("#bulk-edit-field").value!==field||currentValue!==value||currentOperation!==operation){
  bulkEditInvalidatePreview();return showMessage("La selección, el campo o el valor han cambiado. Genera una nueva vista previa.");
 }
 const catalogKey={status:"statuses",platform:"platforms",difficulty:"difficulties",genres:"genres",platforms:"platforms",company:"companies",developer:"developers",publisher:"publishers"}[field];
 const valueLabel=catalogKey?catalogLabel(catalogKey,value):String(value);
 if(!confirm("Vas a actualizar "+bulkEditFieldLabels[field]+" en "+ids.length+" juegos con el valor «"+valueLabel+"». La vista previa muestra exactamente cuáles. ¿Aplicar cambios?"))return;
 const previousGames=games,previousCatalogs=JSON.parse(JSON.stringify(catalogs));
 try {
  games=games.map(game=>{
   if(!ids.includes(game.id))return game;
   const updated={...game,updatedAt:new Date().toISOString()};
   if(field==="genres"||field==="platforms"){
    const currentValues=asList(game[field]),normalized=valueLabel;
    if(operation==="replace")updated[field]=[normalized];
    else if(operation==="add")updated[field]=currentValues.some(item=>String(item).toLocaleLowerCase("es")===normalized.toLocaleLowerCase("es"))?currentValues:[...currentValues,normalized];
    else updated[field]=currentValues.filter(item=>String(item).toLocaleLowerCase("es")!==normalized.toLocaleLowerCase("es"));
   }else updated[field]=field==="platform"?normalizePlatform(valueLabel):value;
   return updated;
  });
  syncLegacyCatalogs();names=Object.fromEntries(catalogItems("statuses",true).map(item=>[item.id,item.label]));
  await saveSnapshot();bulkEditInvalidatePreview();render();
  showMessage("Cambio aplicado a "+ids.length+" juegos. Los demás datos se han conservado.");
 }catch(error){
  games=previousGames;catalogs=previousCatalogs;names=Object.fromEntries(catalogItems("statuses",true).map(item=>[item.id,item.label]));
  showMessage("No se pudo aplicar la edición masiva: "+error.message);
 }
}
function syncBulkUpdateMode() {
 const mode=$("#bulk-update-mode")?.value||"igdb";
 const igdb=$("#bulk-update-igdb-panel"),manual=$("#bulk-update-manual-panel");
 if(igdb)igdb.hidden=mode!=="igdb";
 if(manual)manual.hidden=mode!=="manual";
 if(mode!=="manual")bulkEditInvalidatePreview();
}
function igdbBulkFilterOptions(key,placeholder) {
 return '<option value="">'+esc(placeholder)+'</option>'+catalogItems(key,true).filter(item=>item.active).sort((a,b)=>a.label.localeCompare(b.label,"es")).map(item=>'<option value="'+esc(item.id)+'">'+esc(item.label)+'</option>').join("");
}
function igdbBulkFilteredGames() {
 const status=$("#igdb-bulk-filter-status")?.value||"";
 const platform=$("#igdb-bulk-filter-platform")?.value||"";
 const genre=$("#igdb-bulk-filter-genre")?.value||"";
 const query=($("#igdb-bulk-filter-query")?.value||"").trim().toLocaleLowerCase("es");
 return games.filter(game=>{
  if(!String(game.title||"").trim())return false;
  if(status&&game.status!==status)return false;
  if(platform&&normalizePlatform(game.platform)!==platform&&!asList(game.platforms).map(normalizePlatform).includes(platform))return false;
  if(genre&&!asList(game.genres).some(value=>String(value).toLocaleLowerCase("es")===genre.toLocaleLowerCase("es")))return false;
  if(query&&!([game.title,game.developer,game.company,game.publisher].some(value=>String(value||"").toLocaleLowerCase("es").includes(query))))return false;
  return true;
 });
}
function renderIGDBBulkSelection() {
 const list=$("#igdb-bulk-games-list");
 if(!list)return;
 const visible=igdbBulkFilteredGames();
 const validIds=new Set(games.map(game=>game.id));
 bulkIGDBSelectedIds=new Set([...bulkIGDBSelectedIds].filter(id=>validIds.has(id)));
 list.innerHTML=visible.map(game=>'<label class="igdb-bulk-game"><input type="checkbox" data-igdb-bulk-game="'+esc(game.id)+'" '+(bulkIGDBSelectedIds.has(game.id)?"checked":"")+'><span><b>'+esc(game.title)+'</b><small>'+esc([names[game.status]||game.status||"Sin estado",game.platform||"Sin plataforma",asList(game.genres).join(", ")].filter(Boolean).join(" · "))+'</small></span></label>').join("")||'<p class="muted-note">No hay juegos que coincidan con estos filtros.</p>';
 const selected=games.filter(game=>bulkIGDBSelectedIds.has(game.id)&&String(game.title||"").trim());
 if($("#igdb-bulk-selection-count"))$("#igdb-bulk-selection-count").textContent=selected.length+" seleccionados · "+visible.length+" visibles";
 if($("#igdb-bulk-start"))$("#igdb-bulk-start").disabled=selected.length===0;
 if($("#igdb-bulk-select-visible"))$("#igdb-bulk-select-visible").disabled=visible.length===0;
 if($("#igdb-bulk-clear-selection"))$("#igdb-bulk-clear-selection").disabled=selected.length===0;
}
function igdbBulkPanel() {
 const visible=igdbBulkFilteredGames(),selectedCount=games.filter(game=>bulkIGDBSelectedIds.has(game.id)&&String(game.title||"").trim()).length;
 const fields=Object.entries(bulkEditFieldLabels).map(([key,label])=>'<option value="'+key+'">'+label+'</option>').join("");
 return '<section class="panel igdb-bulk-panel"><h2>Actualización masiva</h2><p class="muted-note">Filtra tu biblioteca, marca los juegos y elige cómo quieres actualizar sus fichas.</p><p class="muted-note">'+games.length+' juegos</p>'+
 '<div class="igdb-bulk-filters"><label>Estado<select id="igdb-bulk-filter-status">'+igdbBulkFilterOptions("statuses","Todos los estados")+'</select></label><label>Plataforma<select id="igdb-bulk-filter-platform">'+igdbBulkFilterOptions("platforms","Todas las plataformas")+'</select></label><label>Género<select id="igdb-bulk-filter-genre">'+igdbBulkFilterOptions("genres","Todos los géneros")+'</select></label><label>Buscar juego o estudio<input id="igdb-bulk-filter-query" type="search" maxlength="100" placeholder="Título, desarrolladora o compañía"></label></div>'+
 '<div class="igdb-bulk-selection-toolbar"><span id="igdb-bulk-selection-count" class="muted-note">'+selectedCount+' seleccionados · '+visible.length+' visibles</span><div class="toolbar"><button type="button" class="secondary" id="igdb-bulk-select-visible" '+(visible.length?'':'disabled')+'>Seleccionar visibles</button><button type="button" class="secondary" id="igdb-bulk-clear-selection" '+(selectedCount?'':'disabled')+'>Limpiar selección</button></div></div><div id="igdb-bulk-games-list" class="igdb-bulk-games-list" aria-label="Juegos disponibles para actualizar">'+visible.map(game=>'<label class="igdb-bulk-game"><input type="checkbox" data-igdb-bulk-game="'+esc(game.id)+'" '+(bulkIGDBSelectedIds.has(game.id)?"checked":"")+'><span><b>'+esc(game.title)+'</b><small>'+esc([names[game.status]||game.status||"Sin estado",game.platform||"Sin plataforma",asList(game.genres).join(", ")].filter(Boolean).join(" · "))+'</small></span></label>').join("")+'</div>'+
 '<div class="bulk-update-mode"><label>Modo de actualización<select id="bulk-update-mode"><option value="igdb">Actualizar datos online desde IGDB</option><option value="manual">Cambiar un campo manualmente</option></select></label></div>'+
 '<div id="bulk-update-igdb-panel"><p class="field-help">Primero se consultarán los juegos seleccionados y se mostrará una comparación campo por campo. No se guardará ningún cambio hasta que lo confirmes. Tus datos personales (estado, plataforma jugada, valoración, horas, progreso, dificultad, fechas, objetivos y notas) nunca se incluyen en esta actualización.</p><div class="toolbar"><button class="primary" id="igdb-bulk-start" '+(selectedCount?'':'disabled')+'>Consultar seleccionados y preparar vista previa</button><button class="secondary" id="igdb-bulk-cancel" hidden>Cancelar consulta</button></div><p id="igdb-bulk-progress" class="search-status" role="status" aria-live="polite">Marca uno o varios juegos para consultar IGDB.</p><div id="igdb-bulk-preview" class="igdb-bulk-preview" hidden aria-live="polite"></div></div><div id="bulk-update-manual-panel" hidden><div class="bulk-edit-target"><label>Campo que quieres cambiar<select id="bulk-edit-field">'+fields+'</select></label><label>Nuevo valor<span id="bulk-edit-value-wrap">'+bulkEditValueControl("status")+'</span></label></div><div id="bulk-edit-array-operation-wrap" class="bulk-edit-target" hidden><label>Operación sobre la lista<select id="bulk-edit-array-operation"><option value="replace">Sustituir la lista completa</option><option value="add">Añadir este valor</option><option value="remove">Quitar este valor</option></select></label></div><div class="toolbar"><button type="button" class="secondary" id="bulk-edit-preview">Vista previa</button><button type="button" class="primary" id="bulk-edit-apply" disabled>Aplicar cambios</button></div><div id="bulk-edit-preview-result" class="bulk-edit-preview" hidden aria-live="polite"></div><p class="field-help">Solo se modifica el campo elegido. En géneros y plataformas puedes sustituir la lista, añadir un valor o quitarlo. En los demás campos se reemplaza el valor existente. La operación afecta exclusivamente a los juegos marcados.</p></div></section>';
}
const ADMIN_SECTION_ORDER_KEY="gt-admin-section-order";

function cloneGameValue(value){return value===undefined?undefined:JSON.parse(JSON.stringify(value));}
function duplicateTitleKey(value){
 let text=String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("es").replace(/[^a-z0-9]+/g," ").trim();
 const parts=text.split(" "),last=parts[parts.length-1];
 const romanValues={i:1,ii:2,iii:3,iv:4,v:5,vi:6,vii:7,viii:8,ix:9,x:10,xi:11,xii:12,xiii:13,xiv:14,xv:15,xvi:16,xvii:17,xviii:18,xix:19,xx:20};
 if(last&&romanValues[last])parts[parts.length-1]=String(romanValues[last]);
 return parts.join(" ");
}

function duplicateMatchReason(a,b){
 const aIgdb=String(a.igdbId||"").trim(),bIgdb=String(b.igdbId||"").trim();
 if(aIgdb&&bIgdb&&aIgdb===bIgdb)return {score:100,reason:"Mismo identificador IGDB"};
 const normalize=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("es").replace(/[^a-z0-9]+/g," ").trim();
 const ta=normalize(a.title),tb=normalize(b.title);
 if(!ta||!tb)return null;
 if(ta===tb)return {score:98,reason:"Título equivalente tras normalizar espacios, signos y mayúsculas"};
 if(duplicateTitleKey(ta)===duplicateTitleKey(tb))return {score:94,reason:"Posible variante de numeración romana y arábiga"};
 return null;
}
function findDuplicateMatchForGame(game,excludeId){
 return games.filter(existing=>String(existing.id)!==String(excludeId||game.id))
  .map(existing=>({game:existing,...(duplicateMatchReason(game,existing)||{})}))
  .filter(match=>match.score)
  .sort((a,b)=>b.score-a.score)[0]||null;
}

function findDuplicateCandidates(){
 const pairs=new Map(),addPair=(a,b,score,reason)=>{
  if(a.id===b.id)return;
  const ids=[String(a.id),String(b.id)].sort(),key=ids.join("::"),old=pairs.get(key);
  if(!old||score>old.score)pairs.set(key,{a,b,score,reason});
 };
 for(let i=0;i<games.length;i++)for(let j=i+1;j<games.length;j++){
  const a=games[i],b=games[j],aIgdb=String(a.igdbId||"").trim(),bIgdb=String(b.igdbId||"").trim();
  if(aIgdb&&bIgdb&&aIgdb===bIgdb){addPair(a,b,100,"Mismo identificador IGDB");continue;}
  const ta=String(a.title||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("es").replace(/[^a-z0-9]+/g," ").trim();
  const tb=String(b.title||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("es").replace(/[^a-z0-9]+/g," ").trim();
  if(!ta||!tb)continue;
  if(ta===tb)addPair(a,b,98,"Título equivalente tras normalizar espacios, signos y mayúsculas");
  else if(duplicateTitleKey(ta)===duplicateTitleKey(tb))addPair(a,b,94,"Posible variante de numeración romana y arábiga");
 }
 return [...pairs.values()].sort((x,y)=>y.score-x.score||String(x.a.title).localeCompare(String(y.a.title),"es"));
}
function duplicateFieldLabel(key){
 const labels={title:"Título",status:"Estado",platform:"Plataforma principal",platforms:"Otras plataformas",genres:"Géneros",developer:"Desarrolladora",company:"Compañía",publisher:"Distribuidora",rating:"Valoración personal",hours:"Horas jugadas",progress:"Progreso",notes:"Notas personales",objectives:"Objetivos",annexes:"Anexos",resources:"Recursos",cover:"Portada",summary:"Sinopsis",summaryEs:"Sinopsis traducida",igdbId:"ID de IGDB",releaseYear:"Año de lanzamiento",releaseDate:"Fecha de lanzamiento",difficulty:"Dificultad",startedAt:"Fecha de inicio",completedAt:"Fecha de finalización",gamePassStatus:"Estado de Game Pass"};
 return labels[key]||key;
}
function duplicateValueEmpty(value){return value===undefined||value===null||value===""||(Array.isArray(value)&&value.length===0);}
function duplicateValuesEqual(a,b){return JSON.stringify(a)===JSON.stringify(b);}
function duplicateConflicts(primary,secondary){
 const keys=new Set([...Object.keys(primary),...Object.keys(secondary)]);
 return [...keys].filter(key=>!["id","title","createdAt","updatedAt"].includes(key)&&!Array.isArray(primary[key])&&!Array.isArray(secondary[key])&&!duplicateValueEmpty(primary[key])&&!duplicateValueEmpty(secondary[key])&&!duplicateValuesEqual(primary[key],secondary[key]));
}
function mergeDuplicateRecord(primary,secondary,choices={}){
 const merged={...cloneGameValue(secondary),...cloneGameValue(primary)};
 const keys=new Set([...Object.keys(primary),...Object.keys(secondary)]);
 for(const key of keys){
  const p=primary[key],s=secondary[key];
  if(duplicateValueEmpty(p)&&!duplicateValueEmpty(s)){merged[key]=cloneGameValue(s);continue;}
  if(Array.isArray(p)||Array.isArray(s)){
   const combined=[...(Array.isArray(p)?p:[]),...(Array.isArray(s)?s:[])],seen=new Set();
   merged[key]=combined.filter(item=>{const signature=JSON.stringify(item);if(seen.has(signature))return false;seen.add(signature);return true;});
   continue;
  }
  if(!duplicateValueEmpty(p)&&!duplicateValueEmpty(s)&&!duplicateValuesEqual(p,s)&&choices[key]==="secondary")merged[key]=cloneGameValue(s);
 }
 const attachments=[...(Array.isArray(primary.annexes)?primary.annexes:[]),...(Array.isArray(primary.resources)?primary.resources:[]),...(Array.isArray(secondary.annexes)?secondary.annexes:[]),...(Array.isArray(secondary.resources)?secondary.resources:[])];
 const attachmentMap=new Map();attachments.forEach(item=>{const key=JSON.stringify(item);if(!attachmentMap.has(key))attachmentMap.set(key,item);});
 if(attachmentMap.size){merged.annexes=[...attachmentMap.values()];merged.resources=[...attachmentMap.values()];}
 merged.id=primary.id;merged.title=primary.title;
 merged.createdAt=[primary.createdAt,secondary.createdAt].filter(Boolean).sort()[0]||primary.createdAt||secondary.createdAt;
 merged.updatedAt=new Date().toISOString();
 return merged;
}
function duplicateReviewPanel(){
 const pairs=findDuplicateCandidates();
 const list=pairs.slice(0,40).map(pair=>'<div class="duplicate-candidate"><div><b>'+esc(pair.a.title)+'</b><span> ↔ </span><b>'+esc(pair.b.title)+'</b><small>'+esc(pair.reason)+' · '+pair.score+'/100</small></div><button type="button" class="secondary" data-duplicate-review data-duplicate-a="'+esc(pair.a.id)+'" data-duplicate-b="'+esc(pair.b.id)+'">Comparar fichas</button></div>').join("");
 return '<section class="panel duplicate-review-panel"><h2>Revisar duplicados</h2><p class="muted-note">Se comparan identificadores IGDB y títulos normalizados. Las coincidencias son sugerencias: nunca se fusiona nada automáticamente.</p><div class="duplicate-summary"><strong>'+pairs.length+'</strong><span>posibles parejas · '+games.length+' juegos analizados</span></div>'+(pairs.length?'<div class="duplicate-candidates">'+list+'</div>':'<div class="empty">No se han detectado posibles duplicados en la biblioteca actual.</div>')+'<div id="duplicate-review-detail"></div><div class="duplicate-backup-tools"><button type="button" class="secondary" data-duplicate-restore>Restaurar última copia previa a una fusión</button><small>Antes de cada fusión se guarda una copia completa de juegos, catálogos y rankings en el almacenamiento local.</small></div></section>';
}
function renderDuplicateReview(idA,idB){
 const a=games.find(game=>String(game.id)===idA),b=games.find(game=>String(game.id)===idB),target=$("#duplicate-review-detail");
 if(!a||!b||!target)return;
 const primaryId=target.querySelector("#duplicate-primary")?.value||idA;
 const primary=String(a.id)===primaryId?a:b,secondary=primary===a?b:a,conflicts=duplicateConflicts(primary,secondary);
 const conflictRows=conflicts.map(key=>'<label class="duplicate-conflict"><span>'+esc(duplicateFieldLabel(key))+'</span><select data-duplicate-conflict="'+esc(key)+'"><option value="primary">Conservar '+esc(primary.title)+'</option><option value="secondary">Conservar '+esc(secondary.title)+'</option></select><small>Ambas fichas tienen valores distintos. Debes elegir cuál conservar.</small></label>').join("");
 const plan=mergeDuplicateRecord(primary,secondary);
 const filled=Object.keys(plan).filter(key=>!duplicateValueEmpty(plan[key])).length;
 target.innerHTML='<div class="duplicate-detail"><div class="duplicate-detail-head"><h3>Comparación de fichas</h3><button type="button" class="secondary" data-duplicate-close>Cerrar</button></div><label class="duplicate-primary-choice">Registro principal (conservará su identificador y título)<select id="duplicate-primary"><option value="'+esc(a.id)+'" '+(primary===a?"selected":"")+'>'+esc(a.title)+'</option><option value="'+esc(b.id)+'" '+(primary===b?"selected":"")+'>'+esc(b.title)+'</option></select></label><div class="duplicate-records"><div><b>'+esc(primary.title)+'</b><small>'+esc(primary.id)+'</small><span>'+Object.keys(primary).length+' campos</span></div><div><b>'+esc(secondary.title)+'</b><small>'+esc(secondary.id)+'</small><span>'+Object.keys(secondary).length+' campos</span></div></div><p class="muted-note">Los campos vacíos se completan desde la otra ficha. Las listas se combinan sin repetir elementos. Los conflictos individuales requieren tu elección.</p>'+(conflicts.length?'<h4>Resolver conflictos ('+conflicts.length+')</h4><div class="duplicate-conflicts">'+conflictRows+'</div>':'<p class="duplicate-no-conflicts">No hay conflictos entre campos individuales.</p>')+'<p class="field-help">La fusión conservará '+filled+' campos con información. Se actualizarán las referencias de rankings y se retirará el registro secundario solo después de guardar una copia completa.</p><button type="button" class="primary" data-duplicate-merge data-duplicate-a="'+esc(a.id)+'" data-duplicate-b="'+esc(b.id)+'">Preparar fusión</button></div>';
}
async function saveDuplicateMergeBackup(){
 const backup={id:"merge-"+Date.now(),createdAt:new Date().toISOString(),games:cloneGameValue(games),catalogs:cloneGameValue(catalogs),rankings:cloneGameValue(rankings),dataCleared};
 if(db&&db.objectStoreNames.contains(BACKUP_STORE_NAME)){
  await new Promise((resolve,reject)=>{
   const tx=db.transaction(BACKUP_STORE_NAME,"readwrite"),store=tx.objectStore(BACKUP_STORE_NAME);
   store.put(backup);
   const request=store.getAll();
   request.onsuccess=()=>request.result.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).slice(10).forEach(item=>store.delete(item.id));
   request.onerror=()=>{try{tx.abort();}catch{}};
   tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error("No se pudo guardar la copia previa a la fusión."));tx.onabort=()=>reject(tx.error||new Error("Se canceló la copia previa."));
  });
  localStorage.setItem("gt-last-duplicate-merge-backup",backup.id);
 }else{
  localStorage.setItem("gt-last-duplicate-merge-backup-data",JSON.stringify(backup));
  localStorage.setItem("gt-last-duplicate-merge-backup",backup.id);
 }
 return backup;
}
async function restoreDuplicateMergeBackup(){
 try{
  let backup=null,id=localStorage.getItem("gt-last-duplicate-merge-backup");
  if(db&&id&&db.objectStoreNames.contains(BACKUP_STORE_NAME))backup=await new Promise((resolve,reject)=>{const req=db.transaction(BACKUP_STORE_NAME,"readonly").objectStore(BACKUP_STORE_NAME).get(id);req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error);});
  if(!backup){const raw=localStorage.getItem("gt-last-duplicate-merge-backup-data");if(raw)backup=JSON.parse(raw);}
  if(!backup)return showMessage("No hay una copia previa a una fusión disponible.");
  if(!confirm("Se restaurará la copia del "+new Date(backup.createdAt).toLocaleString("es-ES")+". La biblioteca y configuración actuales serán sustituidas. ¿Continuar?"))return;
  const previous={games,catalogs,rankings,dataCleared,names};
  games=cloneGameValue(backup.games);catalogs=mergeCatalogs(backup.catalogs);rankings=cloneGameValue(backup.rankings);dataCleared=backup.dataCleared===true;
  names=Object.fromEntries(catalogItems("statuses",true).map(item=>[item.id,item.label]));
  try{await saveSnapshot();render();showMessage("Copia previa restaurada: "+games.length+" juegos.");}
  catch(error){games=previous.games;catalogs=previous.catalogs;rankings=previous.rankings;dataCleared=previous.dataCleared;names=previous.names;throw error;}
 }catch(error){showMessage("No se pudo restaurar la copia: "+error.message);}
}
async function executeDuplicateMerge(idA,idB){
 const a=games.find(game=>String(game.id)===idA),b=games.find(game=>String(game.id)===idB);
 if(!a||!b)return showMessage("Las fichas ya no están disponibles. Actualiza la revisión.");
 const target=$("#duplicate-review-detail"),primaryId=target.querySelector("#duplicate-primary")?.value||idA,primary=String(a.id)===primaryId?a:b,secondary=primary===a?b:a;
 const choices=Object.fromEntries([...target.querySelectorAll("[data-duplicate-conflict]")].map(select=>[select.dataset.duplicateConflict,select.value]));
 const merged=mergeDuplicateRecord(primary,secondary,choices);
 const preview="Registro principal: "+primary.title+"\\nRegistro que se retirará: "+secondary.title+"\\nCampos en conflicto: "+Object.keys(choices).length+"\\nSe combinarán listas, anexos, objetivos y metadatos.\\nSe actualizarán las referencias de rankings.\\nSe guardará una copia completa antes de modificar la biblioteca.";
 if(!confirm("CONFIRMAR FUSIÓN\\n\\n"+preview+"\\n\\nEsta acción no se puede deshacer desde la ficha. ¿Continuar?"))return;
 const previous={games:cloneGameValue(games),catalogs:cloneGameValue(catalogs),rankings:cloneGameValue(rankings)};
 try{
  await saveDuplicateMergeBackup();
  games=games.filter(game=>String(game.id)!==String(secondary.id)).map(game=>String(game.id)===String(primary.id)?merged:game);
  rankings=rankings.map(ranking=>({...ranking,gameIds:[...new Set((ranking.gameIds||[]).map(id=>String(id)===String(secondary.id)?primary.id:id))]}));
  syncLegacyCatalogs();names=Object.fromEntries(catalogItems("statuses",true).map(item=>[item.id,item.label]));
  bulkIGDBSelectedIds.delete(secondary.id);
  await saveSnapshot();
  render();
  showMessage("Fusión completada. Se ha conservado «"+primary.title+"» y guardado un backup previo.");
 }catch(error){
  games=previous.games;catalogs=previous.catalogs;rankings=previous.rankings;names=Object.fromEntries(catalogItems("statuses",true).map(item=>[item.id,item.label]));
  try{await saveSnapshot();}catch(rollbackError){console.error("No se pudo restaurar el estado anterior tras un fallo de fusión.",rollbackError);}
  showMessage("No se pudo completar la fusión: "+error.message+". Se ha intentado restaurar el estado anterior.");
 }
}

const ADMIN_CATALOG_GROUPS={statuses:"Estados",platforms:"Consolas y plataformas",genres:"Géneros",difficulties:"Dificultades",tags:"Etiquetas",noteTypes:"Tipos de notas"};
function readGamePassSyncState(){try{const value=JSON.parse(localStorage.getItem(GAMEPASS_SYNC_STATE_KEY)||"null");return value&&typeof value==="object"?value:{};}catch{return {};}}
function renderXboxPriceRows(){
 const cache=readXboxPriceCache();
 if(!games.length)return '<p class="empty">No hay juegos en la biblioteca.</p>';
 return '<div class="xbox-price-list">'+games.slice().sort((a,b)=>String(a.title||"").localeCompare(String(b.title||""),"es")).map(game=>{
  const record=xboxPriceRecord(game,cache),support=xboxPlatformSupport(game);
  const content=record?xboxPriceContent(record,game):support===false?'<p class="muted-note">No consta compatibilidad Xbox en las plataformas del juego.</p>':'<p class="muted-note">Pendiente de consulta.</p>';
  return '<article class="xbox-price-row" data-xbox-price-row="'+esc(game.id)+'"><div class="xbox-price-game"><b>'+esc(game.title)+'</b><small>'+esc(names[game.status]||"Sin estado")+'</small></div><div class="xbox-price-result">'+content+'</div></article>';
 }).join("")+'</div>';
}
function xboxPriceCacheSummary(){
 const cache=readXboxPriceCache(),records=games.map(game=>xboxPriceRecord(game,cache)).filter(Boolean);
 const priced=records.filter(record=>record.status==="ok").length,unresolved=records.length-priced;
 return records.length?priced+" con precio · "+unresolved+" sin precio confirmado · "+records.length+" consultados":games.length+" juegos en biblioteca · sin consultas todavía";
}
function refreshXboxPricePanel(){
 const rows=$("#xbox-price-results");if(rows)rows.innerHTML=renderXboxPriceRows();
 const summary=$("#xbox-price-sync-status");if(summary)summary.textContent=xboxPriceCacheSummary();
}
function gamePassSyncPanel(){const state=readGamePassSyncState();const last=state.checkedAt?new Date(state.checkedAt):null;const date=last&&!Number.isNaN(last.getTime())?last.toLocaleString("es-ES"):"Todavía no se ha ejecutado";const summary=Number.isFinite(state.includedGames)&&Number.isFinite(state.totalGames)?state.includedGames+" de "+state.totalGames+" juegos incluidos":"";return '<section class="panel gamepass-sync-panel"><h2>Xbox Game Pass</h2><p class="muted-note">Consulta el catálogo público de España y actualiza toda tu biblioteca. No requiere iniciar sesión en Microsoft y no modifica tus datos personales. La fuente se cachea durante 6 horas para evitar consultas innecesarias.</p><button type="button" class="primary" id="gamepass-sync-run">Actualizar Game Pass ahora</button><p class="field-help" id="gamepass-sync-last">Última actualización: '+esc(date)+(summary?" · "+esc(summary):"")+'</p><p class="field-help">La etiqueta «Game Pass included» se basa en el catálogo de consola Xbox; los títulos disponibles solo en PC no se marcan. Si la consulta falla, se conserva la última información guardada.</p><div class="panel xbox-price-panel"><h2>Precios de Microsoft Store España</h2><p class="muted-note">Consulta el precio digital de los juegos disponibles en Xbox Store España. Se muestran precio actual, precio habitual, descuento y enlace de compra. No incluye tiendas físicas ni el valor de Game Pass. Los resultados se guardan en este dispositivo durante 30 minutos.</p><button type="button" class="primary" id="xbox-price-sync-run">Actualizar precios de todos los juegos</button><p class="field-help" id="xbox-price-sync-progress" aria-live="polite"></p><p class="field-help" id="xbox-price-sync-status">'+esc(xboxPriceCacheSummary())+'</p><div id="xbox-price-results">'+renderXboxPriceRows()+'</div></div></section>';}
const CATALOG_DIAGNOSTIC_GROUPS={platforms:"Plataformas",developers:"Desarrolladoras",companies:"Compañías",publishers:"Distribuidoras"};
const ADMIN_SECTION_LABELS={"gamepass-sync":"Xbox Game Pass","catalog-diagnostics":"Diagnóstico de catálogos","bulk-update":"Actualización masiva","import-export":"Importar y exportar datos","backup-manager":"Copias de seguridad",maintenance:"Mantenimiento y almacenamiento",duplicates:"Revisar duplicados",...ADMIN_CATALOG_GROUPS};
function adminMoveControls(label){
 return '<span class="admin-order-controls"><button type="button" class="icon-button admin-move-button" data-admin-move="up" aria-label="Mover '+esc(label)+' hacia arriba" title="Mover hacia arriba">↑</button><button type="button" class="icon-button admin-move-button" data-admin-move="down" aria-label="Mover '+esc(label)+' hacia abajo" title="Mover hacia abajo">↓</button></span>';
}
function getAdminSectionOrder(){
 const valid=Object.keys(ADMIN_SECTION_LABELS);let saved=[];
 try{
  const parsed=JSON.parse(localStorage.getItem(ADMIN_SECTION_ORDER_KEY)||"[]");
  if(Array.isArray(parsed))saved=parsed.filter((key,index)=>valid.includes(key)&&parsed.indexOf(key)===index);
 }catch{}
 const legacyOrder=saved.filter(key=>Object.hasOwn(ADMIN_CATALOG_GROUPS,key));
 const hasGlobalOrder=saved.some(key=>["bulk-update","import-export","maintenance","duplicates"].includes(key));
 if(!hasGlobalOrder)return ["gamepass-sync","bulk-update","backup-manager","import-export","maintenance","duplicates","catalog-diagnostics",...legacyOrder,...Object.keys(ADMIN_CATALOG_GROUPS).filter(key=>!legacyOrder.includes(key))];
 return [...saved,...valid.filter(key=>!saved.includes(key))];
}
function persistAdminSectionOrder(){
 const order=[...document.querySelectorAll("#admin-sections > [data-admin-section]")].map(node=>node.dataset.adminSection);
 try{localStorage.setItem(ADMIN_SECTION_ORDER_KEY,JSON.stringify(order));return true;}
 catch(error){console.warn("No se pudo guardar el orden de Administración.",error);showMessage("No se pudo guardar el orden de las secciones: "+error.message);return false;}
}
function syncAdminMoveButtons(){
 const panels=[...document.querySelectorAll("#admin-sections > [data-admin-section]")];
 panels.forEach((panel,index)=>{
  const up=panel.querySelector('[data-admin-move="up"]'),down=panel.querySelector('[data-admin-move="down"]');
  if(up)up.disabled=index===0;
  if(down)down.disabled=index===panels.length-1;
 });
}
function moveAdminSection(panel,direction){
 if(!panel||!panel.parentElement)return;
 const sibling=direction==="up"?panel.previousElementSibling:panel.nextElementSibling;
 if(!sibling)return;
 if(direction==="up")panel.parentElement.insertBefore(panel,sibling);
 else panel.parentElement.insertBefore(sibling,panel);
 persistAdminSectionOrder();syncAdminMoveButtons();
}
let draggedAdminSection=null;
document.addEventListener("dragstart",event=>{
 const panel=event.target instanceof Element?event.target.closest("#admin-sections > [data-admin-section]"):null;
 if(!panel)return;
 draggedAdminSection=panel;
 if(event.dataTransfer){event.dataTransfer.effectAllowed="move";event.dataTransfer.setData("text/plain",panel.dataset.adminSection);}
 panel.classList.add("is-dragging");
});
document.addEventListener("dragover",event=>{
 const target=event.target instanceof Element?event.target.closest("#admin-sections > [data-admin-section]"):null;
 if(!draggedAdminSection||!target||target===draggedAdminSection)return;
 event.preventDefault();
 const rect=target.getBoundingClientRect(),after=event.clientY>rect.top+rect.height/2;
 target.parentElement.insertBefore(draggedAdminSection,after?target.nextSibling:target);
});
document.addEventListener("drop",event=>{
 if(!draggedAdminSection)return;
 event.preventDefault();
 draggedAdminSection.classList.remove("is-dragging");
 draggedAdminSection=null;
 persistAdminSectionOrder();syncAdminMoveButtons();
});
document.addEventListener("dragend",()=>{
 if(draggedAdminSection)draggedAdminSection.classList.remove("is-dragging");
 draggedAdminSection=null;
});
function adminSortableBlock(key,content){
 const label=ADMIN_SECTION_LABELS[key],controls=adminMoveControls(label);
 if(Object.hasOwn(ADMIN_CATALOG_GROUPS,key)){
  content=content.replace('<div class="admin-sortable-toolbar catalog-order-toolbar">'+controls+'</div>',"");
  content=content.replace('<summary class="catalog-summary"><h2>'+label+'</h2>','<summary class="catalog-summary"><h2>'+label+'</h2>'+controls);
 }else{
  const heading=content.match(/<h2>([\s\S]*?)<\/h2>/);
  if(heading){
   content=content.replace(heading[0],'<details class="admin-section-accordion" open><summary class="admin-section-summary admin-panel-heading"><h2>'+heading[1]+'</h2>'+controls+'<span class="accordion-chevron" aria-hidden="true">⌄</span></summary><div class="admin-section-body">');
   content=content.replace(/<\/section>\s*$/,'</div></details></section>');
  }
 }
 return '<div class="admin-sortable-block" data-admin-section="'+key+'" draggable="true">'+content+'</div>';
}
function catalogAdminBlock(key){
 const label=ADMIN_CATALOG_GROUPS[key];
 const items=key==="noteTypes"?getNoteTypes():catalogItems(key,true);
 return '<section class="panel catalog-panel"><details class="catalog-accordion" data-catalog-section="'+key+'" '+(openCatalogSections.has(key)?'open':'')+'><summary class="catalog-summary"><h2>'+label+'</h2><span class="accordion-chevron" aria-hidden="true">⌄</span></summary><div class="catalog-body"><div class="catalog-head"><span class="muted-note">'+items.length+' valores</span><button type="button" class="icon-button add-icon-button" data-catalog-add="'+key+'" aria-label="Añadir valor" title="Añadir valor">'+actionIconMarkup("add")+'</button></div>'+
 (items.map(item=>'<div class="catalog-item"><span class="'+(item.active?"":"inactive")+'">'+esc(item.label)+(key==="noteTypes"?'<small class="catalog-item-meta">'+(item.hasStatus?"Pendiente / Finalizado":"Sin estado")+'</small>':"")+'</span><span><button type="button" class="icon-button catalog-edit-icon" data-catalog-edit="'+key+'" data-catalog-id="'+esc(item.id)+'" aria-label="Editar '+esc(item.label)+'" title="Editar '+esc(item.label)+'">'+editIconMarkup("Editar "+item.label)+'</button> <button type="button" class="icon-button catalog-toggle-icon" data-catalog-toggle="'+key+'" data-catalog-id="'+esc(item.id)+'" aria-label="'+(item.active?"Desactivar ":"Activar ")+esc(item.label)+'" title="'+(item.active?"Desactivar ":"Activar ")+esc(item.label)+'">'+actionIconMarkup(item.active?"deactivate":"activate")+'</button></span></div>').join("")||'<p class="muted-note">Sin valores personalizados.</p>')+'</div></details></section>';
}
function buildCatalogDiagnostics(){
 const specs={
  platforms:[["platform","Plataforma principal"],["platforms","Plataformas compatibles IGDB"]],
  developers:[["developer","Desarrolladora"]],
  companies:[["companies","Compañías"]],
  publishers:[["publisher","Distribuidora"]]
 };
 const report={games:games.length,catalogs:{}};
 for(const [key,fields] of Object.entries(specs)){
  const entries=catalogItems(key,true),byName=new Map(),references=[],usage=new Map();
  entries.forEach(item=>{
   const normalized=normalizeCatalogText(item.label);
   if(!byName.has(normalized))byName.set(normalized,[]);
   byName.get(normalized).push(item);
  });
  games.forEach(game=>{
   fields.forEach(([field,label])=>{
    const values=field==="companies"?(asList(game.companies).length?asList(game.companies):[game.company]):field==="platforms"?asList(game.platforms):[game[field]];
    values.filter(value=>value!==undefined&&value!==null&&String(value).trim()!=="").forEach(value=>{
     const raw=String(value).trim().replace(/\s+/g," ");
     const rawNormalized=normalizeCatalogText(raw);
     const external=field==="platforms";
     const normalized=normalizeCatalogText(field==="platform"||field==="platforms"?normalizePlatform(raw):raw);
     const match=external?null:entries.find(item=>normalizeCatalogText(item.id)===normalized||normalizeCatalogText(item.label)===normalized);
     references.push({raw,normalized,rawNormalized,field:label,game:game.title||"Juego sin título",gameId:game.id,match,external});
     if(match&&!external)usage.set(match.id,(usage.get(match.id)||0)+1);
    });
   });
  });
  const duplicates=[...byName.entries()].filter(([,items])=>items.length>1).map(([normalized,items])=>({normalized,items}));
  const unmatched=references.filter(item=>!item.external&&!item.match);
  const inactive=references.filter(item=>!item.external&&item.match&&item.match.active===false);
  const externalReferences=references.filter(item=>item.external);
  const unused=entries.filter(item=>!usage.has(item.id));
  const variants=new Map();
  references.filter(item=>!item.external).forEach(item=>{
   if(!variants.has(item.normalized))variants.set(item.normalized,new Map());
   variants.get(item.normalized).set(item.rawNormalized,item.raw);
  });
  const spellingVariants=[...variants.entries()].filter(([,values])=>values.size>1).map(([normalized,values])=>({normalized,values:[...values.values()]}));
  const fieldCounts=Object.fromEntries(fields.map(([,label])=>[label,references.filter(item=>item.field===label).length]));
  report.catalogs[key]={label:CATALOG_DIAGNOSTIC_GROUPS[key],entries:entries.length,references:references.length,fieldCounts,externalReferences:externalReferences.length,duplicates,unmatched,inactive,unused,spellingVariants};
 }
 return report;
}
function catalogDiagnosticsPanel(){
 return '<section class="panel catalog-diagnostics-panel"><h2>Diagnóstico de catálogos</h2><p class="muted-note">Analiza localmente plataformas, desarrolladoras, compañías y distribuidoras. Es una revisión de solo lectura: no cambia fichas ni catálogos y no envía datos fuera de este dispositivo.</p><button type="button" class="secondary" id="catalog-diagnostics-run">Ejecutar diagnóstico</button><div id="catalog-diagnostics-results" aria-live="polite"></div></section>';
}
function renderCatalogDiagnostics(){
 const target=$("#catalog-diagnostics-results");if(!target)return;
 const report=buildCatalogDiagnostics();
 const sections=Object.entries(report.catalogs).map(([key,data])=>{
  const issues=data.duplicates.length+data.unmatched.length+data.inactive.length+data.spellingVariants.length;
  const rows=[
   ["Nombres duplicados en el catálogo",data.duplicates.map(group=>group.items.map(item=>item.label+" ["+item.id+"]").join(" · "))],
   ["Referencias sin correspondencia",data.unmatched.map(item=>item.game+": "+item.field+" = "+item.raw)],
   ["Referencias a valores inactivos",data.inactive.map(item=>item.game+": "+item.field+" = "+item.raw)],
   ["Variantes de escritura en fichas",data.spellingVariants.map(group=>group.values.join(" / "))],
   ["Valores del catálogo sin uso",data.unused.map(item=>item.label)]
  ].filter(([,items])=>items.length);
  const fieldSummary=Object.entries(data.fieldCounts||{}).map(([field,count])=>field+": "+count).join(" · ");
  const externalInfo=data.externalReferences?'<p class="field-help">'+data.externalReferences+' referencias de plataformas compatibles IGDB: metadatos externos, no se contrastan con el catálogo personal ni cuentan como incidencias o uso del catálogo.</p>':"";
  return '<section class="catalog-diagnostic-group"><h3>'+esc(data.label)+'</h3><p class="muted-note">'+data.entries+' valores de catálogo · '+data.references+' referencias en juegos · '+issues+' grupos con incidencias'+(fieldSummary?" · "+esc(fieldSummary):"")+'</p>'+externalInfo+(rows.length?rows.map(([label,items])=>'<div class="catalog-diagnostic-result"><b>'+esc(label)+' ('+items.length+')</b><ul>'+items.slice(0,30).map(value=>'<li>'+esc(value)+'</li>').join("")+'</ul>'+(items.length>30?'<small>Se muestran 30 de '+items.length+'.</small>':'')+'</div>').join(""):'<p class="muted-note">No se han detectado incidencias en este grupo.</p>')+'</section>';
 }).join("");
 target.innerHTML='<div class="duplicate-summary"><strong>'+report.games+'</strong><span>juegos analizados · datos procesados localmente</span></div>'+sections+'<p class="field-help">Este informe no guarda cambios. Las variantes son coincidencias por mayúsculas/minúsculas y espacios; no se consideran equivalentes automáticamente.</p>';
}
function appearancePanel() {
 const selected = readAppearanceMode();
 return '<section class="panel appearance-panel"><h2>Apariencia</h2><p class="muted-note">Elige cómo quieres ver Game Tracker. La preferencia se guarda en este dispositivo.</p><label for="appearance-mode">Modo de visualización<select id="appearance-mode" aria-label="Modo de visualización"><option value="app" '+(selected==="app"?'selected':'')+'>Vista de la app</option><option value="dark" '+(selected==="dark"?'selected':'')+'>Oscuro</option><option value="light" '+(selected==="light"?'selected':'')+'>Claro</option><option value="system" '+(selected==="system"?'selected':'')+'>Sistema</option></select></label><p class="field-help">«Vista de la app» mantiene el aspecto predeterminado de Game Tracker. «Sistema» sigue automáticamente el modo claro u oscuro de tu dispositivo.</p></section>';
}


// Copias de seguridad programadas: las carpetas locales se escriben solo con permiso explícito.
const BACKUP_CONFIG_ID="scheduled-config";
const BACKUP_DEFAULTS={baseName:"GameTracker_Backup",frequency:"daily",retention:10,localEnabled:false,lastLocalBackupAt:null};
let backupCheckTimer=null;
function backupStoreRequest(mode,operation){
 return new Promise((resolve,reject)=>{
  if(!db||!db.objectStoreNames.contains(SCHEDULED_BACKUP_STORE))return reject(new Error("El almacenamiento de copias no está disponible."));
  const tx=db.transaction(SCHEDULED_BACKUP_STORE,mode),store=tx.objectStore(SCHEDULED_BACKUP_STORE);
  let result;
  try{result=operation(store);}catch(error){reject(error);return;}
  tx.oncomplete=()=>resolve(result?.result??result);
  tx.onerror=()=>reject(tx.error||new Error("No se pudo acceder al historial de copias."));
  tx.onabort=()=>reject(tx.error||new Error("Se canceló la operación de copias."));
 });
}
async function readBackupConfig(){
 if(!db)return {...BACKUP_DEFAULTS};
 return new Promise((resolve,reject)=>{
  const req=db.transaction(SCHEDULED_BACKUP_STORE,"readonly").objectStore(SCHEDULED_BACKUP_STORE).get(BACKUP_CONFIG_ID);
  req.onsuccess=()=>resolve({...BACKUP_DEFAULTS,...(req.result||{})});
  req.onerror=()=>reject(req.error||new Error("No se pudo leer la configuración de copias."));
 });
}
async function writeBackupConfig(config){
 if(!db)throw new Error("IndexedDB no está disponible para guardar la configuración.");
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(SCHEDULED_BACKUP_STORE,"readwrite");
  tx.objectStore(SCHEDULED_BACKUP_STORE).put({...config,id:BACKUP_CONFIG_ID});
  tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error("No se pudo guardar la configuración."));
  tx.onabort=()=>reject(tx.error||new Error("Se canceló la configuración."));
 });
}
async function readBackupHistory(){
 if(!db)return [];
 return new Promise((resolve,reject)=>{
  const req=db.transaction(SCHEDULED_BACKUP_STORE,"readonly").objectStore(SCHEDULED_BACKUP_STORE).getAll();
  req.onsuccess=()=>resolve((req.result||[]).filter(item=>item.type==="backup-record").sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))));
  req.onerror=()=>reject(req.error||new Error("No se pudo leer el historial."));
 });
}
async function writeBackupRecord(record){
 if(!db)throw new Error("IndexedDB no está disponible.");
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(SCHEDULED_BACKUP_STORE,"readwrite");
  tx.objectStore(SCHEDULED_BACKUP_STORE).put({...record,type:"backup-record"});
  tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error("No se pudo guardar el registro de copia."));
  tx.onabort=()=>reject(tx.error||new Error("Se canceló el registro de copia."));
 });
}
async function deleteBackupRecord(id){
 if(!db)return;
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(SCHEDULED_BACKUP_STORE,"readwrite");tx.objectStore(SCHEDULED_BACKUP_STORE).delete(id);
  tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error("No se pudo eliminar el registro."));
 });
}
function backupHashPayload(){
 return JSON.stringify({version:3,games,catalogs,rankings});
}
async function sha256Hex(value){
 if(!globalThis.crypto?.subtle)throw new Error("Este navegador no dispone de SHA-256 seguro.");
 const bytes=new TextEncoder().encode(value);
 const digest=await crypto.subtle.digest("SHA-256",bytes);
 return [...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,"0")).join("");
}
function backupFrequencyMs(frequency){
 return ({daily:86400000,weekly:604800000,monthly:2592000000})[frequency]||86400000;
}
function backupDatePrefix(date=new Date()){
 return date.getFullYear()+String(date.getMonth()+1).padStart(2,"0")+String(date.getDate()).padStart(2,"0");
}
function backupSafeBaseName(value){
 const name=String(value||"GameTracker_Backup").trim().replace(/[\\/:*?"<>|]+/g,"-").replace(/\s+/g,"_").replace(/^\.+|\.+$/g,"").slice(0,80);
 return name||"GameTracker_Backup";
}
function backupFileName(baseName,date=new Date(),suffix=""){
 return backupDatePrefix(date)+"_"+backupSafeBaseName(baseName)+(suffix?"_"+suffix:"")+".json";
}
function backupPrettyDate(value){
 if(!value)return "Nunca";
 const date=new Date(value);return Number.isNaN(date.getTime())?"—":date.toLocaleString("es-ES");
}
async function getLatestBackupRecord(destination){
 return (await readBackupHistory()).find(record=>record.destination===destination)||null;
}
async function chooseBackupFolder(){
 if(typeof window.showDirectoryPicker!=="function"){
  showMessage("Este navegador no permite seleccionar una carpeta para copias automáticas. Puedes descargar una copia JSON manualmente.");
  return;
 }
 try{
  const handle=await window.showDirectoryPicker({id:"game-tracker-backups",mode:"readwrite"});
  const config=await readBackupConfig();config.directoryHandle=handle;config.folderName=handle.name||"Carpeta seleccionada";config.localEnabled=true;
  await writeBackupConfig(config);render();showMessage("Carpeta de copias configurada: "+config.folderName+".");
 }catch(error){if(error.name!=="AbortError")showMessage("No se pudo seleccionar la carpeta: "+error.message);}
}
async function ensureBackupFolderPermission(handle,request=false){
 if(!handle)throw new Error("Selecciona primero una carpeta de destino.");
 let permission=await handle.queryPermission({mode:"readwrite"});
 if(permission!=="granted"&&request&&typeof handle.requestPermission==="function")permission=await handle.requestPermission({mode:"readwrite"});
 if(permission!=="granted")throw new Error("El navegador no ha concedido permiso de escritura. Pulsa «Elegir carpeta» y vuelve a intentarlo.");
}
async function createLocalBackup({manual=false,requestPermission=false}={}){
 const config=await readBackupConfig();
 if(!config.directoryHandle){
  if(manual){downloadBlob(new Blob([JSON.stringify(createFullBackupPayload(),null,2)],{type:"application/json"}),backupFileName(config.baseName));showMessage("Copia JSON descargada. Para automatizar copias en una carpeta, selecciona un destino compatible.");return {status:"downloaded"};}
  return {status:"no-folder"};
 }
 if(!manual&&!config.localEnabled)return {status:"disabled"};
 await ensureBackupFolderPermission(config.directoryHandle,requestPermission);
 const hash=await sha256Hex(backupHashPayload());
 const latest=await getLatestBackupRecord("local");
 if(latest?.hash===hash){
  let latestFileMatches=false;
  try{
   const previousHandle=await config.directoryHandle.getFileHandle(latest.fileName);
   const previousFile=await previousHandle.getFile();
   const previousPayload=JSON.parse(await previousFile.text());
   const previousHash=await sha256Hex(JSON.stringify({version:3,games:previousPayload.games,catalogs:previousPayload.catalogs,rankings:previousPayload.rankings}));
   latestFileMatches=previousHash===hash;
  }catch{latestFileMatches=false;}
  if(latestFileMatches){
   config.lastLocalCheckAt=new Date().toISOString();await writeBackupConfig(config);
   if(manual)showMessage("No se ha creado una copia: los datos son idénticos a la última copia. No ocupa una plaza.");
   return {status:"unchanged"};
  }
  await deleteBackupRecord(latest.id);
 }
 const now=new Date(),date=backupDatePrefix(now),base=backupSafeBaseName(config.baseName);
 let fileName=backupFileName(base,now);
 try{await config.directoryHandle.getFileHandle(fileName);}
 catch{}
 const existing=await config.directoryHandle.getFileHandle(fileName).then(()=>true).catch(()=>false);
 if(existing)fileName=backupFileName(base,now,now.toTimeString().slice(0,8).replace(/:/g,""));
 const payload=createFullBackupPayload();
 const fileHandle=await config.directoryHandle.getFileHandle(fileName,{create:true});
 const writable=await fileHandle.createWritable();
 try{await writable.write(new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}));await writable.close();}
 catch(error){try{await writable.abort();}catch{}throw error;}
 const file=await fileHandle.getFile();
 const record={id:"backup-"+crypto.randomUUID(),destination:"local",fileName,createdAt:now.toISOString(),hash,size:file.size};
 await writeBackupRecord(record);
 const history=await readBackupHistory(),localRecords=history.filter(item=>item.destination==="local").sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
 const retention=Math.max(1,Math.min(50,Math.floor(Number(config.retention)||10)));
 for(const old of localRecords.slice(retention)){
  try{await config.directoryHandle.removeEntry(old.fileName);}catch(error){console.warn("No se pudo eliminar una copia antigua:",old.fileName,error);}
  await deleteBackupRecord(old.id);
 }
 config.lastLocalBackupAt=record.createdAt;config.lastLocalCheckAt=record.createdAt;await writeBackupConfig(config);
 if(manual)showMessage("Copia local creada: "+fileName+". Se conservan "+Math.min(retention,localRecords.length)+" copias.");
 return {status:"created",record};
}
async function saveBackupSettingsFromForm(){
 const config=await readBackupConfig();
 config.baseName=backupSafeBaseName($("#backup-name").value);
 config.frequency=$("#backup-frequency").value;
 config.retention=Math.max(1,Math.min(50,Math.floor(Number($("#backup-retention").value)||10)));
 const supportsFolderAccess=typeof window.showDirectoryPicker==="function";
 config.localEnabled=supportsFolderAccess?$("#backup-local-enabled").checked:false;
 if(config.localEnabled&&!config.directoryHandle)throw new Error("Selecciona una carpeta local antes de activar las copias automáticas.");
 await writeBackupConfig(config);render();showMessage("Configuración de copias guardada.");
}
async function renderBackupHistory(){
 const target=$("#backup-history");if(!target)return;
 try{
  const history=await readBackupHistory();
  const local=history.filter(item=>item.destination==="local");
  target.innerHTML=local.length?local.slice(0,10).map(item=>'<div class="backup-history-row"><div><b>'+esc(item.fileName)+'</b><small>'+esc(backupPrettyDate(item.createdAt))+' · '+esc(formatBytes(item.size||0))+'</small></div><div class="backup-history-actions"><span class="backup-destination">Local</span><button type="button" class="small" data-backup-restore="'+esc(item.id)+'">Restaurar</button></div></div>').join(""):'<p class="muted-note">Todavía no hay copias automáticas registradas.</p>';
 }catch(error){target.textContent="No se pudo cargar el historial: "+error.message;}
}
async function restoreScheduledBackup(recordId){
 try{
  const record=(await readBackupHistory()).find(item=>item.id===recordId&&item.destination==="local");
  const config=await readBackupConfig();
  if(!record||!config.directoryHandle)throw new Error("No se encuentra la copia o la carpeta local ya no está disponible.");
  await ensureBackupFolderPermission(config.directoryHandle,true);
  const handle=await config.directoryHandle.getFileHandle(record.fileName);
  const file=await handle.getFile();
  const parsed=JSON.parse(await file.text());
  if(!parsed||Number(parsed.version)<3||!Array.isArray(parsed.games)||!parsed.catalogs||!Array.isArray(parsed.rankings))throw new Error("El archivo no es una copia completa válida de Game Tracker.");
  if(!confirm("Vas a restaurar «"+record.fileName+"» ("+parsed.games.length+" juegos). Se sustituirán los datos actuales. Antes se creará una copia preventiva del estado actual. ¿Continuar?"))return;
  await createLocalBackup({manual:true,requestPermission:true});
  await importData(file,{confirmed:true});
 }catch(error){showMessage("No se pudo restaurar la copia: "+error.message);}
}
function backupManagerPanel(){
  const config=backupPanelConfig||BACKUP_DEFAULTS;
  const supported=typeof window.showDirectoryPicker==="function";
  const localMessage=supported
   ?"La programación se ejecuta cuando Game Tracker está abierto y el navegador permite escribir en la carpeta seleccionada."
   :"En iPhone/iPad con Safari no se pueden seleccionar carpetas para copias automáticas. Descarga el JSON y guárdalo en Archivos o iCloud Drive. Para restaurarlo, pulsa «Restaurar desde JSON».";
  return '<section id="backup-manager-panel" class="panel backup-manager-panel"><div class="backup-panel-heading"><div><h2>Copias de seguridad</h2><p class="muted-note">Crea copias completas de juegos, catálogos y rankings. Se compara el contenido mediante SHA-256 antes de guardar.</p></div><span class="backup-status-pill">'+(supported?(config.localEnabled?"Local activado":"Local desactivado"):"Copias manuales")+'</span></div><div class="backup-settings-grid"><label>Nombre base<input id="backup-name" maxlength="80" value="'+esc(config.baseName||BACKUP_DEFAULTS.baseName)+'" placeholder="GameTracker_Backup"><small>El nombre final incluirá automáticamente AAAAMMDD_.</small></label><label>Frecuencia<select id="backup-frequency"><option value="daily" '+(config.frequency==="daily"?"selected":"")+'>Diaria</option><option value="weekly" '+(config.frequency==="weekly"?"selected":"")+'>Semanal</option><option value="monthly" '+(config.frequency==="monthly"?"selected":"")+'>Mensual</option></select></label><label>Número de copias activas<input id="backup-retention" type="number" min="1" max="50" value="'+esc(config.retention||10)+'"><small>Entre 1 y 50 copias por destino cuando se usa una carpeta compatible.</small></label></div><div class="backup-destination-card"><div><b>'+(supported?"Destino local":"Copia local manual")+'</b><p class="muted-note">'+(supported?(config.folderName?"Carpeta: "+esc(config.folderName):"No hay ninguna carpeta seleccionada."):"El archivo se descargará en el dispositivo.")+'</p><small>'+localMessage+'</small></div><div class="toolbar"><button type="button" class="secondary" id="backup-choose-folder" '+(supported?"":"hidden")+'>Elegir carpeta</button><button type="button" class="secondary" id="backup-local-now">'+(supported?"Crear copia local ahora":"Descargar copia JSON")+'</button></div></div><div class="backup-summary"><span>Última copia local</span><b>'+esc(backupPrettyDate(config.lastLocalBackupAt))+'</b><span>Próxima comprobación</span><b>'+(supported&&config.localEnabled?"Al abrir o volver a la app, y cada 5 minutos mientras esté activa.":"No disponible en este navegador")+'</b></div><div class="toolbar"><label class="backup-toggle" '+(supported?"":"hidden")+'><input id="backup-local-enabled" type="checkbox" '+(config.localEnabled?"checked":"")+'> Activar copias locales automáticas</label><button type="button" class="primary" id="backup-save-settings">Guardar configuración</button><button type="button" class="secondary" id="backup-download-json" '+(supported?"":"hidden")+'>Descargar copia JSON</button><button type="button" class="secondary" id="backup-import-json">Restaurar desde JSON</button></div><input id="import-file" type="file" accept=".json,.csv,.xlsx,.xls,.txt,.xml,application/json,text/csv,text/plain,application/xml,text/xml,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden><h3>Historial reciente</h3><div id="backup-history" class="backup-history"><p class="muted-note">Cargando historial…</p></div></section>';
}
let backupPanelConfig=null;
async function refreshBackupPanel(){
 try{
  backupPanelConfig=await readBackupConfig();
  if(view==="admin"){
   const panel=$("[data-admin-section='backup-manager']");
   if(panel){
    const name=$("#backup-name"),frequency=$("#backup-frequency"),retention=$("#backup-retention"),enabled=$("#backup-local-enabled");
    if(name)name.value=backupPanelConfig.baseName||BACKUP_DEFAULTS.baseName;
    if(frequency)frequency.value=backupPanelConfig.frequency||"daily";
    if(retention)retention.value=backupPanelConfig.retention||10;
    if(enabled)enabled.checked=backupPanelConfig.localEnabled===true;
    const folder=panel.querySelector(".backup-destination-card .muted-note");
    if(folder)folder.textContent=backupPanelConfig.folderName?"Carpeta: "+backupPanelConfig.folderName:"No hay ninguna carpeta seleccionada.";
    const last=panel.querySelector(".backup-summary b");
    if(last)last.textContent=backupPrettyDate(backupPanelConfig.lastLocalBackupAt);
    await renderBackupHistory();
   }
  }
 }catch(error){console.warn("No se pudo actualizar el panel de copias:",error);}
}
async function checkScheduledBackup(){
 try{
  const config=await readBackupConfig();
  if(!config.localEnabled||!config.directoryHandle)return;
  const last=(config.lastLocalCheckAt||config.lastLocalBackupAt)?new Date(config.lastLocalCheckAt||config.lastLocalBackupAt).getTime():0;
  if(Date.now()-last<backupFrequencyMs(config.frequency))return;
  const result=await createLocalBackup({manual:false,requestPermission:false});
  if(result.status==="created")await refreshBackupPanel();
 }catch(error){console.warn("Comprobación de copia automática no completada:",error.message);}
}
function startBackupScheduler(){
 if(backupCheckTimer)clearInterval(backupCheckTimer);
 checkScheduledBackup();
 backupCheckTimer=setInterval(checkScheduledBackup,300000);
 document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")checkScheduledBackup();});
 window.addEventListener("focus",checkScheduledBackup);
}

const ADMIN_MENU_SECTIONS = [
 {key:"app-settings",label:"Configuración de aplicación",description:"Apariencia, tema y preferencias generales.",icon:"⚙"},
 {key:"data",label:"Administración de datos",description:"Estados, plataformas, géneros, dificultades, etiquetas y tipos de notas.",icon:"▤"},
 {key:"import-export",label:"Importación y exportación",description:"Intercambia tu biblioteca en JSON, CSV, Excel y PDF.",icon:"⇄"},
 {key:"updates",label:"Actualizaciones",description:"Consulta y actualiza metadatos de tus juegos desde IGDB.",icon:"↻"},
 {key:"services",label:"Servicios e integraciones",description:"Xbox Game Pass y diagnóstico de catálogos externos.",icon:"⌁"},
 {key:"backups",label:"Copias de seguridad",description:"Configura, descarga y restaura tus copias.",icon:"▣"},
 {key:"maintenance",label:"Mantenimiento",description:"Revisión de duplicados, almacenamiento e imágenes.",icon:"⌘"},
 {key:"help",label:"Documentación y ayuda",description:"Guías, funcionalidades, tutoriales, preguntas frecuentes e información técnica.",icon:"?"}
];
function adminContentBlock(key,content){return '<div class="admin-content-block" data-admin-section="'+key+'">'+content+'</div>';}
function administration(){
 const selected=ADMIN_MENU_SECTIONS.find(section=>section.key===activeAdminMenuSection);
 if(!selected)return '<p class="admin-intro">Administra tu aplicación y tu colección desde un único lugar. Elige una sección para ver sus herramientas.</p><div class="admin-menu-grid" aria-label="Secciones de Administración">'+ADMIN_MENU_SECTIONS.map(section=>'<button type="button" class="admin-menu-card" data-admin-menu-open="'+section.key+'"><span class="admin-menu-icon" aria-hidden="true">'+section.icon+'</span><span class="admin-menu-copy"><b>'+section.label+'</b><small>'+section.description+'</small></span><span class="admin-menu-arrow" aria-hidden="true">›</span></button>').join('')+'</div>';
 const content={
  "app-settings":()=>adminContentBlock("app-settings",'<section id="admin-appearance">'+appearancePanel()+'</section>'),
  help:()=>adminContentBlock("help",helpCenterMarkup()),
  data:()=>Object.keys(ADMIN_CATALOG_GROUPS).map(key=>adminContentBlock(key,catalogAdminBlock(key))).join(""),
  "import-export":()=>adminContentBlock("import-export",'<section class="panel import-export-panel"><h2>Importar y exportar datos</h2><p class="muted-note">Gestiona tu biblioteca e intercambia tu colección en formatos habituales.</p><div class="toolbar export-toolbar"><button class="secondary" data-export="json">Exportar JSON</button><button class="secondary" data-export="csv">Exportar CSV</button><button class="secondary" data-export="xlsx">Exportar Excel</button><button class="secondary" data-export="pdf">Exportar PDF</button><button class="primary" id="import-btn">Importar archivo</button><input id="import-file" type="file" accept=".json,.csv,.xlsx,.xls,.txt,.xml,application/json,text/csv,text/plain,application/xml,text/xml,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></div></section>'),
  updates:()=>adminContentBlock("bulk-update",igdbBulkPanel()),
  services:()=>'<div class="admin-subsection-stack">'+adminContentBlock("gamepass-sync",gamePassSyncPanel())+adminContentBlock("catalog-diagnostics",catalogDiagnosticsPanel())+'</div>',
  backups:()=>adminContentBlock("backup-manager",backupManagerPanel()),
  maintenance:()=>'<div class="admin-subsection-stack">'+adminContentBlock("duplicates",duplicateReviewPanel())+adminContentBlock("maintenance",'<section class="panel maintenance-panel"><h2>Mantenimiento y almacenamiento</h2><p class="muted-note">Tamaño estimado de los datos: <b>'+formatBytes(storageBytes())+'</b> · Juegos: '+games.length+' · Imágenes incrustadas: '+embeddedImageCount()+'</p><div id="cache-diagnostics" class="cache-diagnostics" aria-live="polite">Consultando cachés y almacenamiento…</div><div class="toolbar"><button class="secondary" data-maintenance="diagnostics">Actualizar diagnóstico</button><button class="secondary" data-maintenance="images">Eliminar imágenes incrustadas</button><button class="secondary" data-maintenance="cache">Borrar caché offline</button><button class="primary" data-maintenance="refresh">Limpiar caché y actualizar aplicación</button><button class="danger" data-maintenance="all">Borrar todos los datos</button></div><p class="field-help">La limpieza técnica elimina únicamente cachés de Game Tracker y su registro de Service Worker. No borra juegos, catálogos, rankings ni preferencias. Necesita conexión para descargar de nuevo los archivos. Las portadas alojadas en Internet se conservan.</p></section>')+'</div>'
 };
 return '<div class="admin-section-view"><button type="button" class="secondary admin-back-button" data-admin-menu-back>← Volver a Administración</button><header class="admin-section-heading"><div><h2>'+selected.label+'</h2><p>'+selected.description+'</p></div></header><div class="admin-section-content" data-admin-menu-content="'+selected.key+'">'+content[selected.key]()+'</div></div>';
}
let bulkIGDBCancelled = false;
let bulkIGDBSelectedIds = new Set();
let bulkIGDBPreview = [];
let bulkIGDBPreviewStats = { requested: 0, notFound: 0, errors: 0 };
function normalizeIGDBTitle(value) {
 return String(value || "").normalize("NFD").replace(/\p{Diacritic}/gu,"").toLocaleLowerCase("es").replace(/[^a-z0-9]+/g," ").trim();
}
function mergeIGDBMetadata(existing, online) {
 const updated={...existing};
 const developer=asList(online.developers)[0];
 const fields={
  igdbId:online.igdbId,
  developer:developer,
  companies:asList(online.companies),
  company:online.company||developer,
  publisher:online.publisher,
  releaseYear:online.releaseYear,
  releaseDate:online.releaseDate,
  
  summary:online.summary,
  storyline:online.storyline,
  igdbRating:online.igdbRating,
  igdbRatingCount:online.igdbRatingCount,
  aggregatedRating:online.aggregatedRating,
  aggregatedRatingCount:online.aggregatedRatingCount,
  totalRating:online.totalRating,
  totalRatingCount:online.totalRatingCount,
  franchise:online.franchise,
  gameSeries:online.gameSeries,
  franchises:asList(online.franchises),
  collections:asList(online.collections),
  screenshots:normalizeScreenshotList(online.screenshots),
  gameModes:asList(online.gameModes),
  themes:asList(online.themes),
  playerPerspectives:asList(online.playerPerspectives),
  platforms:asList(online.platforms),
  ageRatings:Array.isArray(online.ageRatings)?online.ageRatings:[],
  videos:Array.isArray(online.videos)?online.videos:[],
  websites:Array.isArray(online.websites)?online.websites:[],
  gameEngines:asList(online.gameEngines),
  keywords:asList(online.keywords),
  gameType:online.gameType,
  gameStatus:online.gameStatus
 };
 const incomingGenres=asList(online.genres);
 if(incomingGenres.length){
  updated.igdbGenres=incomingGenres;
  const keepLocal=existing.genresCustomized===true||(existing.genresCustomized!==false&&asList(existing.genres).length>0);
  if(keepLocal){updated.genres=asList(existing.genres);updated.genresCustomized=true;}
  else{updated.genres=incomingGenres;updated.genresCustomized=false;}
 }
 for(const [key,value] of Object.entries(fields)){
  const present=Array.isArray(value)?value.length>0:value!==undefined&&value!==null&&value!=="";
  if(present)updated[key]=value;
 }
 if(!existing.cover&&online.cover)updated.cover=online.cover;
 if(fields.summary && fields.summary!==existing.summary){
  updated.summaryOriginal=fields.summary;
  if(existing.summaryEs && existing.summaryTranslatedFrom===existing.summary) {
   updated.summaryEs="";
   updated.summaryTranslatedFrom="";
  }
 }
 updated.updatedAt=new Date().toISOString();
 return updated;
}
const IGDB_PREVIEW_FIELDS = [
 ["igdbId","Identificador IGDB"],["developer","Desarrolladora"],["companies","Compañías relacionadas"],["company","Compañía (compatibilidad)"],["publisher","Distribuidora"],
 ["releaseYear","Año de lanzamiento"],["releaseDate","Fecha de lanzamiento"],["cover","Portada"],["summary","Sinopsis original"],["summaryOriginal","Sinopsis original (copia)"],["summaryEs","Traducción al español"],["summaryTranslatedFrom","Origen de la traducción"],
 ["storyline","Argumento"],["igdbRating","Valoración IGDB"],["igdbRatingCount","Votos IGDB"],
 ["aggregatedRating","Valoración agregada"],["aggregatedRatingCount","Votos de valoración agregada"],["totalRating","Valoración total"],["totalRatingCount","Votos de valoración total"],
 ["franchise","Franquicia principal"],["gameSeries","Colección principal"],["franchises","Franquicias"],["collections","Colecciones"],["screenshots","Capturas de pantalla"],["gameModes","Modos de juego"],["themes","Temas"],["playerPerspectives","Perspectivas"],["platforms","Plataformas compatibles"],
 ["ageRatings","Clasificación por edades"],["videos","Vídeos"],["websites","Sitios web"],["gameEngines","Motores gráficos"],["keywords","Palabras clave"],
 ["gameType","Tipo de juego"],["gameStatus","Estado de publicación IGDB"],["igdbGenres","Géneros originales IGDB"],["genres","Géneros de la ficha"]
];
function igdbPreviewText(value) {
 if(value===undefined||value===null||value==="")return "—";
 if(Array.isArray(value))return value.length?value.map(item=>typeof item==="object"?JSON.stringify(item):String(item)).join(", "):"—";
 if(typeof value==="object")return JSON.stringify(value);
 return String(value);
}
function renderIGDBPreview() {
 const root=$("#igdb-bulk-preview");
 if(!root)return;
 const totalChanges=bulkIGDBPreview.reduce((sum,item)=>sum+item.changes.length,0);
 const checked=bulkIGDBPreview.reduce((sum,item)=>sum+item.changes.filter(change=>change.selected).length,0);
 const cards=bulkIGDBPreview.map(item=>'<section class="igdb-preview-game"><h4>'+esc(item.title)+'</h4>'+item.changes.map(change=>'<label class="igdb-preview-field"><input type="checkbox" data-igdb-preview-game="'+esc(item.gameId)+'" data-igdb-preview-field="'+esc(change.field)+'" '+(change.selected?'checked':'')+'><span><b>'+esc(change.label)+'</b><small><span class="igdb-preview-before">Actual: '+esc(igdbPreviewText(change.before))+'</span><span class="igdb-preview-after">IGDB: '+esc(igdbPreviewText(change.after))+'</span></small></span></label>').join("")+'</section>').join("");
 root.innerHTML='<div class="igdb-preview-heading"><div><h3>Revisión de cambios</h3><p class="field-help">'+bulkIGDBPreview.length+' juegos con cambios · '+totalChanges+' campos detectados · '+checked+' campos seleccionados. Desmarca cualquier dato que quieras conservar.</p></div></div>'+
 (cards||'<p class="muted-note">No se han encontrado cambios para aplicar.</p>')+
 '<div class="toolbar"><button type="button" class="primary" id="igdb-bulk-apply" '+(checked?'':'disabled')+'>Aplicar campos seleccionados ('+checked+')</button><button type="button" class="secondary" id="igdb-bulk-discard">Descartar vista previa</button></div>';
 root.hidden=false;
}
async function refreshIGDBLibrary() {
 const button=$("#igdb-bulk-start"),cancel=$("#igdb-bulk-cancel"),progress=$("#igdb-bulk-progress"),root=$("#igdb-bulk-preview");
 if(!button||button.disabled)return;
 const eligible=games.filter(game=>bulkIGDBSelectedIds.has(game.id)&&String(game.title||"").trim());
 if(!eligible.length){renderIGDBBulkSelection();return showMessage("Selecciona al menos un juego para consultar.");}
 bulkIGDBCancelled=false;bulkIGDBPreview=[];bulkIGDBPreviewStats={requested:eligible.length,notFound:0,errors:0};
 if(root){root.hidden=true;root.replaceChildren();}
 button.disabled=true;button.textContent="Consultando…";cancel.hidden=false;
 let processed=0;
 try{
  for(const game of eligible){
   if(bulkIGDBCancelled)break;
   processed++;
   progress.textContent="Consultando "+processed+" de "+eligible.length+": "+game.title;
   try{
    const response=await fetch(IGDB_API_URL+"/search?q="+encodeURIComponent(game.title),{headers:{"Accept":"application/json"}});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"Error HTTP "+response.status);
    const results=Array.isArray(data.results)?data.results:[];
    const match=game.igdbId
      ?results.find(item=>String(item.igdbId)===String(game.igdbId))
      :results.find(item=>normalizeIGDBTitle(item.title)===normalizeIGDBTitle(game.title));
    if(!match){bulkIGDBPreviewStats.notFound++;continue;}
    const candidate=mergeIGDBMetadata(game,match);
    const changes=IGDB_PREVIEW_FIELDS.map(([field,label])=>{
      const before=game[field],after=candidate[field];
      if(JSON.stringify(before??null)===JSON.stringify(after??null))return null;
      return {field,label,before:before===undefined?null:JSON.parse(JSON.stringify(before)),after:after===undefined?null:JSON.parse(JSON.stringify(after)),selected:true};
    }).filter(Boolean);
    if(changes.length)bulkIGDBPreview.push({gameId:game.id,title:game.title,changes});
   }catch(error){bulkIGDBPreviewStats.errors++;console.warn("No se pudo consultar IGDB:",game.title,error);}
   if(processed<eligible.length&&!bulkIGDBCancelled)await new Promise(resolve=>setTimeout(resolve,200));
  }
  renderIGDBPreview();
  const stopped=bulkIGDBCancelled?" Consulta cancelada.":"";
  progress.textContent="Consulta terminada: "+processed+" de "+eligible.length+". "+bulkIGDBPreview.length+" juegos con cambios, "+bulkIGDBPreviewStats.notFound+" sin coincidencia y "+bulkIGDBPreviewStats.errors+" errores."+stopped+" Revisa los campos antes de aplicarlos.";
  if(!bulkIGDBPreview.length)showMessage("No hay cambios IGDB para revisar. "+bulkIGDBPreviewStats.notFound+" sin coincidencia; "+bulkIGDBPreviewStats.errors+" errores.");
 }catch(error){
  progress.textContent="No se pudo preparar la vista previa: "+error.message;
  showMessage("Error al consultar IGDB: "+error.message);
 }finally{
  bulkIGDBCancelled=false;
  if($("#igdb-bulk-start")){$("#igdb-bulk-start").disabled=false;$("#igdb-bulk-start").textContent="Consultar seleccionados y preparar vista previa";}
  if($("#igdb-bulk-cancel"))$("#igdb-bulk-cancel").hidden=true;
 }
}
async function applyIGDBPreview() {
 const root=$("#igdb-bulk-preview");
 if(!root)return;
 const selected=[...root.querySelectorAll("[data-igdb-preview-field]:checked")];
 if(!selected.length)return showMessage("No has seleccionado ningún campo para aplicar.");
 const staleSelection=selected.some(checkbox=>{
  const game=games.find(item=>item.id===checkbox.dataset.igdbPreviewGame);
  const preview=bulkIGDBPreview.find(item=>item.gameId===checkbox.dataset.igdbPreviewGame);
  const change=preview?.changes.find(item=>item.field===checkbox.dataset.igdbPreviewField);
  return !game||!change||JSON.stringify(game[change.field]??null)!==JSON.stringify(change.before??null);
 });
 if(staleSelection)return showMessage("La biblioteca ha cambiado desde la consulta. Descarta esta vista previa y vuelve a consultar antes de aplicar.");
 const accepted=new Map();
 for(const checkbox of selected){
  const gameId=checkbox.dataset.igdbPreviewGame,field=checkbox.dataset.igdbPreviewField;
  const preview=bulkIGDBPreview.find(item=>item.gameId===gameId);
  const change=preview?.changes.find(item=>item.field===field);
  if(!change)continue;
  if(!accepted.has(gameId))accepted.set(gameId,{});
  accepted.get(gameId)[field]=change.after;
 }
 const previous=games;
 const working=games.map(game=>{
  const changes=accepted.get(game.id);
  if(!changes)return game;
  return {...game,...changes,updatedAt:new Date().toISOString()};
 });
 try{
  games=working;
  await save();
  await saveSnapshot();
  const updated=accepted.size,fields=selected.length;
  bulkIGDBPreview=[];bulkIGDBPreviewStats={requested:0,notFound:0,errors:0};
  render();
  showMessage("Actualización IGDB aplicada: "+updated+" juegos y "+fields+" campos aceptados. Los campos desmarcados se conservaron.");
 }catch(error){
  games=previous;
  try{await save();}catch(rollbackError){console.error("No se pudo revertir la actualización IGDB.",rollbackError);}
  showMessage("No se pudo guardar la actualización IGDB: "+error.message+". Se han conservado los datos anteriores.");
 }
}
function discardIGDBPreview() {
 bulkIGDBPreview=[];
 bulkIGDBPreviewStats={requested:0,notFound:0,errors:0};
 const root=$("#igdb-bulk-preview");
 if(root){root.hidden=true;root.replaceChildren();}
 const progress=$("#igdb-bulk-progress");
 if(progress)progress.textContent="Vista previa descartada. No se ha modificado ningún juego.";
}
async function catalogAction(action,key,id) {
 if(["developers","companies","publishers"].includes(key))return showMessage("Este dato procede de IGDB y no se administra como catálogo personal.");
 const list=catalogs[key]||(key==="noteTypes"?(catalogs.noteTypes=getNoteTypes().map(item=>({...item}))):[]);const item=list.find(x=>x.id===id);
 let previousLabel=null;let previousHasStatus=null;let changedGames=[];
 if(action==="add"||action==="edit"){
  const value=prompt(action==="add"?"Nombre del nuevo valor:":"Nuevo nombre:",item?.label||"");if(value===null)return;
  const rawLabel=String(value).trim().replace(/\s+/g," ");
  const label=key==="platforms"?normalizePlatform(rawLabel):rawLabel;if(!label)return showMessage("El nombre no puede estar vacío.");
  if(list.some(x=>normalizeCatalogText(x.label)===normalizeCatalogText(label)&&x.id!==id))return showMessage("Ese valor ya existe.");
  let hasStatus=item?.hasStatus===true;
  if(key==="noteTypes"){
   const statusChoice=prompt("¿Este tipo de nota debe tener estado Pendiente / Finalizado? Escribe sí o no:",hasStatus?"sí":"no");
   if(statusChoice===null)return;
   const answer=statusChoice.trim().toLocaleLowerCase("es");
   if(!["si","sí","no","true","false","1","0"].includes(answer))return showMessage("Responde sí o no para indicar si el tipo lleva estado.");
   hasStatus=["si","sí","true","1"].includes(answer);
  }
  if(action==="add"){let newId=label.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");if(key==="statuses"||key==="noteTypes"){const base=newId||(key==="statuses"?"estado":"tipo-nota");newId=base;let n=2;while(list.some(x=>x.id===newId))newId=base+"-"+n++;}else newId=label;list.push({id:newId,label,active:true,...(key==="noteTypes"?{hasStatus}:{})});}
  else {previousLabel=item.label;previousHasStatus=item.hasStatus;if(key==="companies"){const oldNames=new Set([String(item.id),String(item.label)].map(value=>value.toLocaleLowerCase("es")));changedGames=games.filter(game=>oldNames.has(String(game.company||"").toLocaleLowerCase("es")));changedGames.forEach(game=>game.company=label);}item.label=label;if(key==="noteTypes")item.hasStatus=hasStatus;}
 }else if(item){
  if(key==="noteTypes"&&item.active&&list.filter(entry=>entry.active).length<=1)return showMessage("Debe quedar al menos un tipo de nota activo.");
  if(item.active&&key==="statuses"&&games.some(g=>g.status===id)&&!confirm("Hay juegos con este estado. Se desactivará, pero seguirá conservado en sus fichas. ¿Continuar?"))return;
  if(item.active&&key==="companies"&&games.some(game=>String(game.company||"").toLocaleLowerCase("es")===String(item.label).toLocaleLowerCase("es"))&&!confirm("Hay juegos asociados a esta compañía. Se desactivará en el catálogo, pero no se eliminará de sus fichas. ¿Continuar?"))return;
  item.active=!item.active;
 }
 try{if(changedGames.length)await save();await saveSettings();names=Object.fromEntries(catalogItems("statuses",true).map(x=>[x.id,x.label]));render();showMessage("Catálogo actualizado.");}
 catch(e){if(previousLabel!==null&&item){changedGames.forEach(game=>game.company=previousLabel);item.label=previousLabel;if(key==="noteTypes")item.hasStatus=previousHasStatus;try{await save();await saveSettings();}catch(rollbackError){console.error("No se pudo completar la reversión del cambio de catálogo.",rollbackError);}}showMessage("No se pudo guardar: "+e.message);}
}
document.addEventListener("change", event => {
 const select=event.target.closest("#appearance-mode");
 if(!select)return;
 const next=select.value;
 if(!APPEARANCE_MODE_VALUES.includes(next))return;
 try{localStorage.setItem(APPEARANCE_MODE_KEY,next);applyAppearanceMode(next);showMessage("Apariencia actualizada.");}
 catch(error){select.value=readAppearanceMode();showMessage("No se pudo guardar la preferencia de apariencia: "+error.message);}
});

function showMessage(message) {
  let notice = $("#app-notice");
  if (!notice) {
    notice = document.createElement("div");
    notice.id = "app-notice";
    notice.setAttribute("role", "status");
    notice.style.cssText = "position:fixed;z-index:20;left:50%;bottom:82px;transform:translateX(-50%);max-width:90vw;padding:12px 16px;border:1px solid #55506d;border-radius:10px;background:#242236;color:#fff;box-shadow:0 8px 30px #0008;text-align:center";
    document.body.appendChild(notice);
  }
  notice.textContent = message;
  notice.hidden = false;
  clearTimeout(showMessage.timer);
  showMessage.timer = setTimeout(() => { notice.hidden = true; }, 3500);
}

const exportColumns=["id","title","status","platform","platforms","genres","igdbGenres","genresCustomized","companies","developer","company","publisher","releaseYear","releaseDate","rating","hours","progress","difficulty","startedAt","completedAt","cover","summary","summaryEs","summaryOriginal","summaryTranslatedFrom","storyline","notes","franchise","gameSeries","franchises","collections","screenshots","gameModes","themes","playerPerspectives","igdbId","igdbRating","igdbRatingCount","aggregatedRating","aggregatedRatingCount","totalRating","totalRatingCount","ageRatings","videos","gameEngines","keywords","gameType","gameStatus","objectives","noteEntries","annexes","websites","createdAt","updatedAt"];
const complexColumns=new Set(["genres","igdbGenres","platforms","companies","franchises","collections","screenshots","objectives","noteEntries","annexes","websites","ageRatings","videos","gameEngines","keywords"]);
function downloadBlob(blob,filename){const url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download=filename;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1200);}
function toCSV(items){const cell=(v,k)=>{let x=complexColumns.has(k)&&Array.isArray(v)?(["objectives","noteEntries","annexes","ageRatings","videos","websites","screenshots"].includes(k)?JSON.stringify(v):v.join("|")):v==null?"":typeof v==="object"?JSON.stringify(v):String(v);return '"'+String(x).replace(/"/g,'""')+'"';};return [exportColumns.join(","),...items.map(g=>exportColumns.map(k=>cell(g[k],k)).join(","))].join("\r\n");}
function createFullBackupPayload(){return {version:3,exportedAt:new Date().toISOString(),games:cloneGameValue(games),catalogs:cloneGameValue(catalogs),rankings:cloneGameValue(rankings)};}
function exportData(format="json"){
 if(format==="json"){downloadBlob(new Blob([JSON.stringify(createFullBackupPayload(),null,2)],{type:"application/json"}),"game-tracker-backup.json");return;}
 if(format==="csv"){downloadBlob(new Blob(["\ufeff"+toCSV(games)],{type:"text/csv;charset=utf-8"}),"game-tracker-games.csv");return;}
 if(format==="xlsx"){ensureXLSX().then(()=>{const rows=games.map(g=>Object.fromEntries(exportColumns.map(k=>[k,complexColumns.has(k)&&g[k]!=null?JSON.stringify(g[k]):g[k]??""])));const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows,{header:exportColumns}),"Juegos");XLSX.writeFile(wb,"game-tracker-games.xlsx");}).catch(e=>showMessage("No se pudo preparar Excel: "+e.message));return;}
 if(format==="pdf"){const rows=games.map(g=>'<tr><td>'+esc(g.title)+'</td><td>'+esc(names[g.status]||"Sin estado")+'</td><td>'+esc((g.genres||[]).join(", "))+'</td><td>'+esc(g.platform||"")+'</td><td>'+esc(g.rating??"—")+'</td><td>'+esc(Number(g.hours||0).toFixed(1))+'</td></tr>').join("");const w=window.open("","_blank");if(!w)return showMessage("Permite las ventanas emergentes para generar el PDF.");w.document.write('<!doctype html><html lang="es"><meta charset="utf-8"><title>Game Tracker</title><style>body{font:12px Arial;padding:24px;color:#222}table{width:100%;border-collapse:collapse}th,td{padding:7px;border:1px solid #ccc;text-align:left}th{background:#eee}</style><h1>Game Tracker · Mi colección</h1><p>'+games.length+' juegos · '+new Date().toLocaleDateString("es-ES")+'</p><table><thead><tr><th>Juego</th><th>Estado</th><th>Géneros</th><th>Plataforma</th><th>Nota</th><th>Horas</th></tr></thead><tbody>'+rows+'</tbody></table><script>window.onload=()=>window.print()<\/script></html>');w.document.close();}
}
let xlsxPromise=null;
function ensureXLSX(){return window.XLSX?Promise.resolve():Promise.reject(new Error("La biblioteca Excel local no está disponible. Actualiza la aplicación cuando tengas conexión."));}
function detectCSVDelimiter(text){const line=(text.split(/\r?\n/,1)[0]||"");let quoted=false,counts={",":0,";":0,"\t":0};for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'&&line[i+1]==='"'){i++;continue;}if(c==='"')quoted=!quoted;else if(!quoted&&Object.prototype.hasOwnProperty.call(counts,c))counts[c]++;}return Object.entries(counts).sort((a,b)=>b[1]-a[1])[0][1]?Object.entries(counts).sort((a,b)=>b[1]-a[1])[0][0]:",";}
function parseCSV(text) {
 text=String(text).replace(/^\uFEFF/,"").replace(/\r\n/g,"\n").replace(/\r/g,"\n");
 const delimiter=detectCSVDelimiter(text);
 const rows=[];
 let row=[],cell="",state="start";
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(state==="quoted"){
   if(c==='"'&&text[i+1]==='"'){cell+='"';i++;}
   else if(c==='"')state="after-quote";
   else cell+=c;
   continue;
  }
  if(state==="after-quote"){
   if(c===delimiter){row.push(cell);cell="";state="start";}
   else if(c==="\n"){row.push(cell);rows.push(row);row=[];cell="";state="start";}
   else throw Error("El CSV contiene caracteres después de cerrar comillas.");
   continue;
  }
  if(state==="start"&&c==='"'){state="quoted";continue;}
  if(c==='"')throw Error("El CSV contiene comillas dentro de un campo sin delimitar.");
  if(c===delimiter){row.push(cell);cell="";state="start";continue;}
  if(c==="\n"){row.push(cell);rows.push(row);row=[];cell="";state="start";continue;}
  cell+=c;state="unquoted";
 }
 if(state==="quoted")throw Error("El CSV contiene comillas sin cerrar.");
 if(cell.length||row.length||state!=="start"){row.push(cell);rows.push(row);}
 if(!rows.length)return [];
 const headers=rows.shift().map(value=>value.trim());
 if(!headers.length||headers.some(header=>!header))throw Error("El CSV contiene una columna sin nombre.");
 const normalizedHeaders=headers.map(normalizeHeader);
 if(new Set(normalizedHeaders).size!==normalizedHeaders.length)throw Error("El CSV contiene nombres de columna duplicados.");
 return rows.filter(values=>values.some(value=>value.trim())).map((values,index)=>{
  if(values.length>headers.length)throw Error("La fila "+(index+2)+" contiene más columnas que la cabecera.");
  return Object.fromEntries(headers.map((header,i)=>[header,values[i]??""]));
 });
}
const importAliases={igdbGenres:["igdbgenres","generos igdb","géneros originales igdb"],genresCustomized:["genrescustomized","generos personalizados","géneros personalizados"],summaryEs:["summaryes","sinopsis traducida","resumen en español"],summaryOriginal:["summaryoriginal","sinopsis original"],summaryTranslatedFrom:["summarytranslatedfrom","sinopsis traducida desde"],gamePassStatus:["gamepassstatus","game pass status","disponibilidad game pass","estado game pass"],gamePassPlan:["gamepassplan","game pass plan","modalidad game pass","plan game pass"],gamePassLastChecked:["gamepasslastchecked","game pass last checked","ultima comprobacion game pass","última comprobación game pass"],title:["title","titulo","nombre","juego","game","game name","name"],status:["status","estado"],platform:["platform","plataforma","console","consola","system"],genres:["genres","generos","genero","genre","categoria","categories"],developer:["developer","desarrolladora","desarrollador","studio","estudio"],company:["company","compania","compañia"],companies:["companies","companias","compañias","compañías relacionadas","empresas"],franchises:["franchises","franquicias"],collections:["collections","colecciones","series"],screenshots:["screenshots","capturas","capturas de pantalla"],publisher:["publisher","distribuidora","editor","publisher name"],releaseYear:["releaseyear","year","anio","año","lanzamiento"],rating:["rating","nota","valoracion","puntuacion","score"],hours:["hours","horas","played hours","tiempo jugado"],progress:["progress","progreso","avance","percent","porcentaje"],difficulty:["difficulty","dificultad"],cover:["cover","portada","image","imagen","cover url","image url","cover image"],notes:["notes","notas","comentarios","review","resena","reseña"],summary:["summary","descripcion","description"],releaseDate:["releasedate","fecha lanzamiento"],gameModes:["gamemodes","game modes","modos de juego","modo de juego"],themes:["themes","temas"],playerPerspectives:["playerperspectives","player perspectives","perspectiva del jugador","perspectivas"],platforms:["platforms","plataformas","lista de plataformas"],websites:["websites","sitios web","webs"],storyline:["storyline","argumento"],ageRatings:["ageratings","clasificacion por edades"],videos:["videos","trailers"],gameEngines:["gameengines","motores"],keywords:["keywords","palabras clave"],aggregatedRating:["aggregatedrating","valoracion critica"],aggregatedRatingCount:["aggregatedratingcount","votos critica"],totalRating:["totalrating","valoracion total"],totalRatingCount:["totalratingcount","votos totales"],gameType:["gametype","tipo de juego igdb"],gameStatus:["gamestatus","estado publicacion igdb"],objectives:["objectives","objetivos"],annexes:["annexes","resources","anexos","recursos"]};
function normalizeHeader(value){return String(value??"").trim().toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"");}
function mapImportedFields(row){const result={};for(const [key,value] of Object.entries(row||{})){const normalized=normalizeHeader(key);const target=Object.keys(importAliases).find(field=>importAliases[field].some(alias=>normalizeHeader(alias)===normalized))||key;if(result[target]===undefined||result[target]==="")result[target]=value;}return result;}
function normalizeImportedGame(row){
 if(!row||typeof row!=="object"||Array.isArray(row))throw Error("Hay una fila que no contiene un objeto de juego válido.");
 const g=mapImportedFields(row);
 Object.keys(g).forEach(k=>{if(typeof g[k]==="string"&&!g[k].trim())delete g[k];});
 for(const k of complexColumns)if(typeof g[k]==="string"&&g[k].trim()){
  try{g[k]=JSON.parse(g[k]);}
  catch{if(["genres","igdbGenres","platforms","companies","franchises","collections","websites"].includes(k))g[k]=g[k].split(/[|;,]/).map(x=>x.trim()).filter(Boolean);else if(k==="videos")g[k]=g[k].split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map(url=>({name:url,url}));else throw Error("El campo "+k+" contiene datos estructurados que no son JSON válido.");}
 }
 ["genres","igdbGenres","platforms","companies","franchises","collections","screenshots","gameModes","themes","playerPerspectives","gameEngines","keywords","ageRatings","videos"].forEach(k=>{if(g[k]!==undefined)g[k]=asList(g[k]);});
 if(g.noteEntries!==undefined)g.noteEntries=asList(g.noteEntries).map(normalizeNote).filter(Boolean);
  if(g.genresCustomized!==undefined)g.genresCustomized=g.genresCustomized===true||String(g.genresCustomized).toLocaleLowerCase("es")==="true"||String(g.genresCustomized)==="1";
 if(g.platform)g.platform=normalizePlatform(g.platform);
 if(g.platforms!==undefined)g.platforms=[...new Set(asList(g.platforms).map(normalizePlatform).filter(Boolean))];
 if(g.websites!==undefined)g.websites=asList(g.websites).map(x=>typeof x==="string"?{name:x,url:x}:x).filter(x=>x&&typeof x==="object");
 if(g.videos!==undefined)g.videos=asList(g.videos).map(x=>typeof x==="string"?{name:x,url:x}:x).filter(x=>x&&typeof x==="object");
 if(g.screenshots!==undefined)g.screenshots=normalizeScreenshotList(g.screenshots);

 if(g.objectives!==undefined)g.objectives=asList(g.objectives).map(x=>typeof x==="string"?{id:crypto.randomUUID(),title:x,done:false}:x).filter(x=>x&&typeof x==="object"&&typeof x.title==="string");
 if(g.annexes!==undefined||g.resources!==undefined){
  g.annexes=asList(g.annexes||g.resources).filter(x=>x&&typeof x==="object"&&!Array.isArray(x));
  if(!Array.isArray(g.resources)&&g.annexes.length)g.resources=g.annexes;
 }
 const numericRules={rating:[0,10],hours:[0,1000000],progress:[0,100],releaseYear:[1950,2100],igdbRating:[0,100],igdbRatingCount:[0,100000000],aggregatedRating:[0,100],aggregatedRatingCount:[0,100000000],totalRating:[0,100],totalRatingCount:[0,100000000]};
 for(const [key,[min,max]] of Object.entries(numericRules)){
  if(g[key]===undefined||g[key]===null)continue;
  const value=typeof g[key]==="string"?g[key].trim():g[key];
  if(value===""||!Number.isFinite(Number(value)))throw Error("El campo "+key+" debe contener un número válido.");
  const number=Number(value);
  if(number<min||number>max)throw Error("El campo "+key+" está fuera del rango permitido ("+min+"–"+max+").");
  if(["igdbRatingCount","aggregatedRatingCount","totalRatingCount"].includes(key)&&!Number.isInteger(number))throw Error("El campo "+key+" debe ser un número entero.");
  g[key]=number;
 }
 if(!validateGameDates(g))throw Error("La fecha de inicio no puede ser posterior a la fecha de finalización.");
 if(!g.title||!String(g.title).trim())throw Error("Hay un juego sin título. No se ha importado ningún dato.");
 g.title=String(g.title).trim();g.id=String(g.id||crypto.randomUUID()).trim();
 if(!g.id)throw Error("Hay un juego con identificador vacío.");
 return g;
}
function validateIncomingGames(items){
 const ids=new Set(),titles=new Set();
 for(const game of items){
  const id=String(game.id),title=String(game.title).trim().toLocaleLowerCase("es");
  if(ids.has(id))throw Error("El archivo contiene identificadores repetidos: "+id+". No se ha modificado la biblioteca.");
  if(titles.has(title))throw Error("El archivo contiene títulos repetidos: "+game.title+". Revisa los duplicados antes de importar.");
  ids.add(id);titles.add(title);
 }
}
function parseTXT(text){return text.replace(/^\uFEFF/,"").split(/\r?\n/).map(line=>line.trim().replace(/^(?:[-*•]\s+|\d+[.)]\s+)/,"").trim()).filter(Boolean).map(title=>({title}));}
function parseXML(text){const doc=new DOMParser().parseFromString(text,"application/xml");if(doc.querySelector("parsererror"))throw Error("El XML no tiene una estructura válida.");const nodes=[...doc.querySelectorAll("game, videojuego, item")];if(!nodes.length)throw Error("El XML no contiene elementos game, videojuego o item.");return nodes.map(node=>{const row={};[...node.children].forEach(child=>{row[child.localName||child.nodeName]=child.textContent.trim();});if(!row.title&&!row.name&&!row.titulo&&!row.nombre){const attr=node.getAttribute("title")||node.getAttribute("name");if(attr)row.title=attr;}return row;});}
async function readImportFile(file){const n=file.name.toLowerCase();if(n.endsWith(".json")||file.type==="application/json"){const p=JSON.parse(await file.text()),arr=Array.isArray(p)?p:p.games;if(!Array.isArray(arr))throw Error("El JSON no contiene una lista de juegos.");return {games:arr.map(normalizeImportedGame).filter(Boolean),backup:Array.isArray(p.games)?p:null};}if(n.endsWith(".csv")||file.type==="text/csv")return {games:parseCSV(await file.text()).map(normalizeImportedGame).filter(Boolean),backup:null};if(n.endsWith(".txt")||file.type==="text/plain")return {games:parseTXT(await file.text()).map(normalizeImportedGame).filter(Boolean),backup:null};if(n.endsWith(".xml")||file.type==="application/xml"||file.type==="text/xml")return {games:parseXML(await file.text()).map(normalizeImportedGame).filter(Boolean),backup:null};if(n.endsWith(".xlsx")||n.endsWith(".xls")){await ensureXLSX();const wb=XLSX.read(await file.arrayBuffer(),{type:"array"}),sheet=wb.Sheets[wb.SheetNames[0]];if(!sheet)throw Error("El Excel no contiene ninguna hoja.");return {games:XLSX.utils.sheet_to_json(sheet,{defval:""}).map(normalizeImportedGame).filter(Boolean),backup:null};}throw Error("Formato no compatible. Usa JSON, CSV, Excel, TXT o XML.");}
async function importData(file, options = {}) {
  const oldGames = games, oldCatalogs = catalogs, oldRankings = rankings, oldDataCleared = dataCleared;
  try {
    const { games: incoming, backup } = await readImportFile(file);
    validateIncomingGames(incoming);
    const isFullBackup = Boolean(backup && Number(backup.version) >= 3 && backup.catalogs && typeof backup.catalogs === "object" && Array.isArray(backup.rankings));
    if (!incoming.length && !isFullBackup) throw Error("No se han encontrado juegos válidos.");

    if (isFullBackup) {
      if (incoming.length !== backup.games.length) throw Error("La copia contiene juegos incompletos o inválidos. No se ha modificado la biblioteca.");
      const ids = new Set();
      for (const game of incoming) {
        if (!game.id || ids.has(game.id)) throw Error("La copia contiene identificadores de juego duplicados o vacíos.");
        ids.add(game.id);
      }
      const restoredCatalogs = mergeCatalogs(backup.catalogs);
      const validStatuses = new Set(restoredCatalogs.statuses.map(item => item.id));
      const restoredGames = incoming.map(game => ({
        ...game,
        status: validStatuses.has(game.status) ? game.status : "untracked"
      }));
      const restoredRankings = backup.rankings
        .filter(item => item && typeof item.name === "string" && ["rating", "hours", "releaseYear", "manual"].includes(item.mode))
        .map(item => ({ ...item, filters: item.filters || {}, gameIds: Array.isArray(item.gameIds) ? item.gameIds : [] }));
      const sample = restoredGames.slice(0, 5).map(game => "• " + game.title).join("\n");
      if (options.confirmed !== true && !confirm("RESTAURAR COPIA COMPLETA · " + file.name +
        "\nJuegos de la copia: " + restoredGames.length +
        "\nCatálogos y rankings: también se restaurarán." +
        "\n\nEsta operación sustituirá la biblioteca y configuración actuales. No se podrán combinar automáticamente." +
        "\n\nPrimeros juegos:\n" + (sample || "• Biblioteca vacía") +
        (restoredGames.length > 5 ? "\n… y " + (restoredGames.length - 5) + " más" : "") +
        "\n\n¿Continuar?")) return;
      games = restoredGames;
      catalogs = restoredCatalogs;
      syncLegacyCatalogs();
      rankings = restoredRankings;
      dataCleared = true;
      names = Object.fromEntries(catalogItems("statuses", true).map(item => [item.id, item.label]));
      try {
        await saveSnapshot();
      } catch (error) {
        games = oldGames; catalogs = oldCatalogs; rankings = oldRankings; dataCleared = oldDataCleared;
        names = Object.fromEntries(catalogItems("statuses", true).map(item => [item.id, item.label]));
        throw error;
      }
      render();
      showMessage("Copia completa restaurada: " + games.length + " juegos, catálogos y rankings.");
      return;
    }

    const importCatalogs = backup?.catalogs ? mergeCatalogs(backup.catalogs) : catalogs;
    if(!backup){
      const possibleDuplicates=incoming.flatMap(item=>games.map(existing=>({item,existing,match:duplicateMatchReason(item,existing)})).filter(pair=>pair.match&&String(pair.item.id)!==String(pair.existing.id)&&String(pair.item.title||"").trim().toLocaleLowerCase("es")!==String(pair.existing.title||"").trim().toLocaleLowerCase("es"))).slice(0,8);
      if(possibleDuplicates.length){
        const summary=possibleDuplicates.map(pair=>"• "+pair.item.title+" ↔ "+pair.existing.title+" ("+pair.match.reason+")").join("\n");
        if(!confirm("POSIBLES DUPLICADOS EN LA IMPORTACIÓN\n\n"+summary+"\n\nLa importación podría añadir juegos ya existentes. Podrás revisarlos después en Administración → Revisar duplicados. ¿Continuar de todas formas?"))return;
      }
    }
    const importNames = Object.fromEntries((importCatalogs?.statuses || []).map(item => [item.id, item.label]));
    incoming.forEach(item => {
      if (item.status && !Object.prototype.hasOwnProperty.call(importNames, item.status)) item.status = "untracked";
    });
    const map = new Map(games.map(game => [String(game.id), game]));
    const titles = new Map(games.map(game => [String(game.title || "").trim().toLocaleLowerCase("es"), String(game.id)]));
    let added = 0, updated = 0;
    incoming.forEach(item => {
      const key = item.title.toLocaleLowerCase("es"), id = map.has(item.id) ? item.id : titles.get(key);
      if (id) { map.set(id, { ...map.get(id), ...item, id }); updated++; }
      else { map.set(item.id, { ...item, status: importNames[item.status] ? item.status : "untracked" }); titles.set(key, item.id); added++; }
    });
    const sample = incoming.slice(0, 5).map(item => "• " + item.title).join("\n");
    if (!confirm("VISTA PREVIA · " + file.name +
      "\nJuegos válidos: " + incoming.length +
      "\nNuevos: " + added +
      "\nCoincidentes que se actualizarán: " + updated +
      "\n\nPrimeros juegos:\n" + sample + (incoming.length > 5 ? "\n… y " + (incoming.length - 5) + " más" : "") +
      "\n\n¿Continuar? Los demás datos se conservarán.")) return;
    if (backup?.catalogs) catalogs = importCatalogs;
    if (backup && Array.isArray(backup.rankings)) rankings = backup.rankings
      .filter(item => item && typeof item.name === "string" && ["rating", "hours", "releaseYear", "manual"].includes(item.mode))
      .map(item => ({ ...item, filters: item.filters || {}, gameIds: Array.isArray(item.gameIds) ? item.gameIds : [] }));
    names = Object.fromEntries(catalogItems("statuses", true).map(item => [item.id, item.label]));
    games = [...map.values()];
    syncLegacyCatalogs();
    await saveSnapshot();
    render();
    showMessage("Importación completada: " + added + " nuevos y " + updated + " actualizados.");
  } catch (error) {
    games = oldGames; catalogs = oldCatalogs; rankings = oldRankings; dataCleared = oldDataCleared;
    names = Object.fromEntries(catalogItems("statuses", true).map(item => [item.id, item.label]));
    showMessage("No se pudo importar: " + error.message);
  } finally {
    const input = $("#import-file");
    if (input) input.value = "";
  }
}

let xboxPriceSyncRunning=false;
async function runXboxPriceSync(button){
 if(xboxPriceSyncRunning)return;
 if(!games.length)return showMessage("No hay juegos en tu biblioteca para consultar precios.");
 const cache=readXboxPriceCache(),now=Date.now();
 const eligible=games.filter(game=>xboxPlatformSupport(game)!==false);
 const targets=eligible.filter(game=>{
  const record=xboxPriceRecord(game,cache),checked=record?.checkedAt?new Date(record.checkedAt).getTime():0;
  return !record||record.status==="error"||!Number.isFinite(checked)||now-checked>=XBOX_PRICE_CACHE_TTL_MS;
 });
 if(!targets.length){refreshXboxPricePanel();return showMessage(eligible.length?"Los precios de los juegos Xbox ya se consultaron en los últimos 30 minutos.":"No hay juegos con compatibilidad Xbox identificada en la biblioteca.");}
 xboxPriceSyncRunning=true;
 let index=0,completed=0,priced=0,unavailable=0,errors=0;
 const progress=$("#xbox-price-sync-progress");
 if(button){button.disabled=true;button.textContent="Actualizando precios…";}
 const updateProgress=()=>{if(progress)progress.textContent="Consultando precios: "+completed+" de "+targets.length+" · "+priced+" con precio · "+unavailable+" sin precio confirmado · "+errors+" errores.";refreshXboxPricePanel();};
 const worker=async()=>{
  while(index<targets.length){
   const game=targets[index++];
   try{
    const response=await fetch(IGDB_API_URL+"/store/price",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title:String(game.title||"").trim()})});
    let data;try{data=await response.json();}catch{throw new Error("El servicio devolvió una respuesta no válida.");}
    if(!response.ok)throw new Error(data?.error||"No se pudo consultar Microsoft Store.");
    if(!["ok","not-found","ambiguous","price-unavailable"].includes(data?.status))throw new Error("La respuesta de precios está incompleta.");
    cache[String(game.id)]={...data,libraryTitle:game.title,checkedAt:data.checkedAt||new Date().toISOString()};
    if(data.status==="ok")priced++;else unavailable++;
   }catch(error){cache[String(game.id)]={status:"error",libraryTitle:game.title,checkedAt:new Date().toISOString(),error:error.message};errors++;}
   completed++;
   try{writeXboxPriceCache(cache);}catch(error){errors++;console.warn("No se pudo guardar la caché de precios Xbox.",error);}
   updateProgress();
  }
 };
 try{
  await Promise.all(Array.from({length:Math.min(3,targets.length)},()=>worker()));
  if(progress)progress.textContent="Consulta finalizada: "+completed+" juegos procesados.";
  refreshXboxPricePanel();
  showMessage("Precios Xbox actualizados: "+priced+" con precio, "+unavailable+" sin precio confirmado y "+errors+" errores.");
 }finally{
  xboxPriceSyncRunning=false;
  const currentButton=$("#xbox-price-sync-run");
  if(currentButton){currentButton.disabled=false;currentButton.textContent="Actualizar precios de todos los juegos";}
 }
}
let gamePassSyncRunning = false;
async function runGamePassCatalogSync(button) {
 if(gamePassSyncRunning)return;
 if(!games.length)return showMessage("No hay juegos en tu biblioteca para actualizar.");
 gamePassSyncRunning=true;
 if(button){button.disabled=true;button.textContent="Actualizando catálogo…";}
 try{
  const response=await fetch(IGDB_API_URL+"/gamepass/refresh",{
   method:"POST",
   headers:{"Content-Type":"application/json"},
   body:JSON.stringify({games:games.map(game=>({id:String(game.id),title:String(game.title||"").trim()}))})
  });
  let data;
  try{data=await response.json();}catch{throw new Error("El servicio devolvió una respuesta no válida.");}
  if(!response.ok)throw new Error(data?.error||"No se pudo consultar el catálogo.");
  if(!Array.isArray(data.results)||data.results.length!==games.length||data.totalGames!==games.length||!data.checkedAt)throw new Error("La respuesta del catálogo está incompleta. No se ha modificado la biblioteca.");
  const byId=new Map();
  for(const result of data.results){
   const id=String(result?.id??"");
   if(!id||byId.has(id)||typeof result.included!=="boolean"||!Array.isArray(result.platforms)||!Array.isArray(result.productIds))throw new Error("La respuesta contiene resultados duplicados o incompletos. No se ha modificado la biblioteca.");
   byId.set(id,result);
  }
  if(games.some(game=>!byId.has(String(game.id))))throw new Error("Faltan juegos en la respuesta. No se ha modificado la biblioteca.");
  const previous=games;
  games=games.map(game=>{
   const result=byId.get(String(game.id));
   return {...game,gamePassCatalogIncluded:result.included,gamePassCatalogPlatforms:result.platforms,gamePassCatalogProductIds:result.productIds,gamePassCatalogCheckedAt:data.checkedAt};
  });
  try{await save();}catch(error){games=previous;throw error;}
  try{localStorage.setItem(GAMEPASS_SYNC_STATE_KEY,JSON.stringify({checkedAt:data.checkedAt,totalGames:data.totalGames,includedGames:data.includedGames,market:data.market,source:"Microsoft Xbox Game Pass catalog"}));}
  catch(error){console.warn("No se pudo guardar el resumen de sincronización de Game Pass.",error);}
  render();
  showMessage("Game Pass actualizado: "+data.includedGames+" de "+data.totalGames+" juegos incluidos en el catálogo de España.");
 }catch(error){
  showMessage("No se pudo actualizar Game Pass: "+error.message);
 }finally{
  gamePassSyncRunning=false;
  const currentButton=$("#gamepass-sync-run");
  if(currentButton){currentButton.disabled=false;currentButton.textContent="Actualizar Game Pass ahora";}
 }
}

document.addEventListener("click", async (event) => {
  const adminMenuOpen=event.target.closest("[data-admin-menu-open]");
  if(adminMenuOpen){activeAdminMenuSection=adminMenuOpen.dataset.adminMenuOpen;render();return;}
  if(event.target.closest("[data-admin-menu-back]")){activeAdminMenuSection="";render();return;}
  const libraryFilterToggle=event.target.closest("[data-library-filters-toggle]");
  if(libraryFilterToggle){const collapsed=libraryFilterToggle.getAttribute("aria-expanded")==="true";libraryFilterToggle.setAttribute("aria-expanded",String(!collapsed));$("#library-filters-body").hidden=collapsed;libraryFilterToggle.querySelector(".ranking-filter-chevron").textContent=collapsed?"⌄":"⌃";libraryFilters.collapsed=collapsed;try{localStorage.setItem(LIBRARY_FILTERS_KEY,JSON.stringify(libraryFilters));}catch{}return;}
  const libraryFilterTab=event.target.closest("[data-library-filter-tab]");
  if(libraryFilterTab){const selected=libraryFilterTab.dataset.libraryFilterTab;libraryFilters.activeTab=selected;document.querySelectorAll("[data-library-filter-tab]").forEach(button=>{const active=button.dataset.libraryFilterTab===selected;button.classList.toggle("active",active);button.setAttribute("aria-selected",String(active));});document.querySelectorAll("[data-library-filter-panel]").forEach(panel=>{panel.hidden=panel.dataset.libraryFilterPanel!==selected;});try{localStorage.setItem(LIBRARY_FILTERS_KEY,JSON.stringify(libraryFilters));}catch{}return;}
  const statusChip = event.target.closest("[data-library-status]");
  const gamePassChip = event.target.closest("[data-library-gamepass]");
  if (statusChip || gamePassChip) {
    if (statusChip) $("#filter").value = statusChip.dataset.libraryStatus;
    if (gamePassChip) $("#gamepass-filter").value = gamePassChip.dataset.libraryGamepass;
    saveLibraryFilters();
    syncLibraryFilterButtons();
    $("#filter").dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }

  const statFilter=event.target.closest("[data-stat-filter]");
  if(statFilter){setStatsFilter(statFilter.dataset.statFilter,statFilter.dataset.statValue);libraryFilters.status="";libraryFilters.gamePass="";view="library";render();$("#search").value="";$("#filter").value="";$("#gamepass-filter").value="";saveLibraryFilters();syncLibraryFilterButtons();$("#filter").dispatchEvent(new Event("input",{bubbles:true}));showMessage("Biblioteca filtrada: "+statFilterLabel(libraryFilters.stats));return;}
  if(event.target.closest("[data-clear-stats-filter]")){setStatsFilter("","");render();return;}
  if(event.target.closest("#genre-restore")){let original=[];try{original=JSON.parse($("#igdb-genres-original").value||"[]");}catch{}setGenreSelection(original);$("#genres-customized").value="false";$("#genre-restore").hidden=true;showMessage("Se han restaurado los géneros originales de IGDB. Guarda la ficha para aplicar el cambio.");return;}
  const addGenre=event.target.closest("[data-genre-add]");
  if(addGenre){const input=$("#genre-new-name"),label=input.value.trim();if(!label)return showMessage("Escribe el nombre del género.");const existing=catalogItems("genres",true).find(item=>item.label.toLocaleLowerCase("es")===label.toLocaleLowerCase("es"));if(!existing){catalogs.genres.push({id:label,label,active:true});try{await saveSettings();}catch(error){catalogs.genres.pop();return showMessage("No se pudo guardar el género: "+error.message);}}const selected=[...document.querySelectorAll('input[name="game-genre"]:checked')].map(node=>node.value);selected.push(existing?.id||label);setGenreSelection(selected);if($("#igdbId").value){$("#genres-customized").value="true";let original=[];try{original=JSON.parse($("#igdb-genres-original").value||"[]");}catch{}$("#genre-restore").hidden=!original.length;}input.value="";showMessage("Género añadido al catálogo y seleccionado.");return;}
  const shortcut = event.target.closest("[data-shortcut]");
  if (shortcut) {
    view = "library";
    render();
    $("#filter").value = shortcut.dataset.shortcut;
    $("#filter").dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }
  const rankingFiltersToggle = event.target.closest("[data-ranking-filters-toggle]");
  if (rankingFiltersToggle) {
    const collapsed = rankingFiltersToggle.getAttribute("aria-expanded") === "true";
    const body = document.getElementById("ranking-filters-body");
    if (body) body.hidden = collapsed;
    rankingFiltersToggle.setAttribute("aria-expanded",String(!collapsed));
    const chevron = rankingFiltersToggle.querySelector(".ranking-filter-chevron");
    if (chevron) chevron.textContent = collapsed ? "⌄" : "⌃";
    try { localStorage.setItem("gt-ranking-filters-collapsed",String(collapsed)); } catch {}
    return;
  }
  const rankingFilterTab = event.target.closest("[data-ranking-filter-tab]");
  if (rankingFilterTab) {
    const selected = rankingFilterTab.dataset.rankingFilterTab;
    document.querySelectorAll("[data-ranking-filter-tab]").forEach(button => {
      const active = button.dataset.rankingFilterTab === selected;
      button.classList.toggle("active",active);
      button.setAttribute("aria-selected",String(active));
    });
    document.querySelectorAll("[data-ranking-filter-panel]").forEach(panel => { panel.hidden = panel.dataset.rankingFilterPanel !== selected; });
    try { localStorage.setItem("gt-ranking-filter-tab",selected); } catch {}
    return;
  }
  const rankingForm = event.target.closest("#ranking-form");
  if (rankingForm) {
    event.preventDefault();
    const name = $("#ranking-name").value.trim();
    const mode = $("#ranking-mode").value;
    if (!name) return showMessage("Escribe un nombre para el ranking.");
    const readRange = id => ({min:$("#ranking-"+id+"-min").value,max:$("#ranking-"+id+"-max").value});
    const rating=readRange("rating"),hours=readRange("hours"),year=readRange("year"),igdbRating=readRange("igdbRating"),aggregatedRating=readRange("aggregatedRating");
    for (const [label,range] of [["valoración",rating],["horas",hours],["año",year],["nota IGDB",igdbRating],["nota crítica",aggregatedRating]]) if(range.min!==""&&range.max!==""&&Number(range.min)>Number(range.max)) return showMessage("El mínimo de "+label+" no puede superar al máximo.");
    rankings.push({id:crypto.randomUUID(),name,mode,limit:Number($("#ranking-limit").value)||0,minimumVotes:Math.max(0,Math.floor(Number($("#ranking-min-votes").value)||0)),filters:{genre:$("#ranking-genre").value,platform:$("#ranking-platform").value,status:$("#ranking-status").value,company:$("#ranking-company").value,developer:$("#ranking-developer").value,publisher:$("#ranking-publisher").value,difficulty:$("#ranking-difficulty").value,franchise:$("#ranking-franchise").value,collection:$("#ranking-collection").value,gameMode:$("#ranking-gameMode").value,theme:$("#ranking-theme").value,perspective:$("#ranking-perspective").value,supportedPlatform:$("#ranking-supportedPlatform").value,gameEngine:$("#ranking-gameEngine").value,keyword:$("#ranking-keyword").value,gameType:$("#ranking-gameType").value,gameStatus:$("#ranking-gameStatus").value,ageRating:$("#ranking-ageRating").value,ratingMin:rating.min,ratingMax:rating.max,hoursMin:hours.min,hoursMax:hours.max,yearMin:year.min,yearMax:year.max,igdbRatingMin:igdbRating.min,igdbRatingMax:igdbRating.max,aggregatedRatingMin:aggregatedRating.min,aggregatedRatingMax:aggregatedRating.max},gameIds:[]});
    try { await saveSettings(); render(); showMessage("Ranking creado."); } catch(error) { rankings.pop(); showMessage("No se pudo guardar: "+error.message); }
    return;
  }
  const rankingDelete=event.target.closest("[data-ranking-delete]");
  if(rankingDelete){if(!confirm("¿Eliminar este ranking?"))return;const old=rankings;rankings=rankings.filter(item=>item.id!==rankingDelete.dataset.rankingDelete);try{await saveSettings();render();showMessage("Ranking eliminado.");}catch(error){rankings=old;showMessage("No se pudo guardar: "+error.message);}return;}
   const rankingCardMove=event.target.closest("[data-ranking-move]");
   if(rankingCardMove){
    const index=rankings.findIndex(item=>item.id===rankingCardMove.dataset.rankingId);
    const direction=rankingCardMove.dataset.rankingMove==="up"?-1:1,next=index+direction;
    if(index>=0&&next>=0&&next<rankings.length){
     const previous=rankings;rankings=[...rankings];[rankings[index],rankings[next]]=[rankings[next],rankings[index]];
     try{await saveSettings();render();}catch(error){rankings=previous;showMessage("No se pudo guardar el orden de los rankings: "+error.message);}
    }
    return;
   }
   const rankingToggle=event.target.closest("[data-ranking-toggle]");
   if(rankingToggle){
    const ranking=rankings.find(item=>item.id===rankingToggle.dataset.rankingToggle);
    if(!ranking)return;
    const previous=ranking.collapsed===true;ranking.collapsed=!previous;
    try{
     await saveSettings();
     const body=document.getElementById("ranking-body-"+ranking.id);
     if(body)body.hidden=ranking.collapsed;
     rankingToggle.setAttribute("aria-expanded",String(!ranking.collapsed));
     rankingToggle.setAttribute("aria-label",(ranking.collapsed?"Expandir ":"Contraer ")+ranking.name);
     rankingToggle.title=ranking.collapsed?"Expandir":"Contraer";
     rankingToggle.textContent=ranking.collapsed?"⌄":"⌃";
    }catch(error){ranking.collapsed=previous;showMessage("No se pudo guardar el estado del ranking: "+error.message);}
    return;
   }
  const rankingAdd=event.target.closest("[data-ranking-add-game]");
  if(rankingAdd){const ranking=rankings.find(item=>item.id===rankingAdd.dataset.rankingAddGame);const select=rankingAdd.closest(".ranking-card")?.querySelector("[data-ranking-select]");if(ranking&&select?.value){ranking.gameIds=[...(ranking.gameIds||[]),select.value];await saveSettings();render();}else showMessage("Selecciona un juego para añadirlo.");return;}
  const rankingRemove=event.target.closest("[data-ranking-remove]");
  if(rankingRemove){const ranking=rankings.find(item=>item.id===rankingRemove.dataset.rankingRemove);if(ranking){ranking.gameIds=ranking.gameIds.filter(id=>id!==rankingRemove.dataset.gameId);await saveSettings();render();}return;}
  const rankingMove=event.target.closest("[data-ranking-up], [data-ranking-down]");
  if(rankingMove){const rankingId=rankingMove.getAttribute("data-ranking-up")||rankingMove.getAttribute("data-ranking-down");const ranking=rankings.find(item=>item.id===rankingId);if(ranking){const ids=[...(ranking.gameIds||[])];const index=ids.indexOf(rankingMove.getAttribute("data-game-id"));const direction=rankingMove.hasAttribute("data-ranking-up")?-1:1;const next=index+direction;if(index>=0&&next>=0&&next<ids.length){[ids[index],ids[next]]=[ids[next],ids[index]];ranking.gameIds=ids;await saveSettings();render();}}return;}
  const duplicateReview=event.target.closest("[data-duplicate-review]");
  if(duplicateReview){renderDuplicateReview(duplicateReview.dataset.duplicateA,duplicateReview.dataset.duplicateB);return;}
  if(event.target.closest("[data-duplicate-close]")){$("#duplicate-review-detail").innerHTML="";return;}
  if(event.target.closest("[data-duplicate-restore]")){await restoreDuplicateMergeBackup();return;}
  const duplicateMerge=event.target.closest("[data-duplicate-merge]");
  if(duplicateMerge){await executeDuplicateMerge(duplicateMerge.dataset.duplicateA,duplicateMerge.dataset.duplicateB);return;}
  const statsToggle=event.target.closest("[data-stat-toggle]");
  if(statsToggle){
   const key=statsToggle.dataset.statToggle,collapsed=readStatsPanelCollapsed(),next=statsToggle.getAttribute("aria-expanded")==="true";
   collapsed[key]=next;
   try{localStorage.setItem(STATS_PANEL_COLLAPSED_KEY,JSON.stringify(collapsed));}catch(error){return showMessage("No se pudo guardar el estado del panel: "+error.message);}
   const body=document.getElementById("stats-body-"+key);if(body)body.hidden=next;
   statsToggle.setAttribute("aria-expanded",String(!next));const panelTitle=statsToggle.closest("[data-stat-panel]")?.querySelector("h2")?.textContent||"panel";statsToggle.textContent=next?"⌄":"⌃";statsToggle.setAttribute("aria-label",(next?"Mostrar ":"Ocultar ")+panelTitle);statsToggle.title=(next?"Mostrar ":"Ocultar ")+panelTitle;return;
  }
  const statsMove=event.target.closest("[data-stat-move]");
  if(statsMove){moveStatsPanel(statsMove.closest("[data-stat-panel]"),statsMove.dataset.statMove);return;}
  const adminMove=event.target.closest("[data-admin-move]");
  if(adminMove){event.preventDefault();event.stopPropagation();moveAdminSection(adminMove.closest("[data-admin-section]"),adminMove.dataset.adminMove);return;}
  if(event.target.closest("#bulk-edit-preview")){bulkEditPreviewAction();return;}
  if(event.target.closest("#bulk-edit-apply")){await bulkEditApplyAction();return;}
  if(event.target.closest("#gamepass-sync-run")){await runGamePassCatalogSync(event.target.closest("#gamepass-sync-run"));return;}
   if(event.target.closest("#xbox-price-sync-run")){await runXboxPriceSync(event.target.closest("#xbox-price-sync-run"));return;}
  if(event.target.closest("#catalog-diagnostics-run")){renderCatalogDiagnostics();return;}
  const addCatalog=event.target.closest("[data-catalog-add]"); if(addCatalog){await catalogAction("add",addCatalog.dataset.catalogAdd);return;}
  const editCatalog=event.target.closest("[data-catalog-edit]"); if(editCatalog){await catalogAction("edit",editCatalog.dataset.catalogEdit,editCatalog.dataset.catalogId);return;}
  const toggleCatalog=event.target.closest("[data-catalog-toggle]"); if(toggleCatalog){await catalogAction("toggle",toggleCatalog.dataset.catalogToggle, toggleCatalog.dataset.catalogId);return;}
  const nav = event.target.closest("[data-view]");
  if (nav) {
    event.preventDefault();
    view = nav.dataset.view;
    render();
    return;
  }
  const detailTab=event.target.closest("[data-detail-tab]"); if(detailTab){showGameDetails($("#detail-dialog").dataset.gameId,detailTab.dataset.detailTab);return;}
  if(event.target.closest("#annex-add-toggle")){$("#annex-form").hidden=false;$("#annex-title").focus();return;}
  if(event.target.closest("#annex-cancel")){$("#annex-form").reset();$("#annex-form").hidden=true;$("#annex-id").value="";return;}
  const annexEdit=event.target.closest("[data-annex-edit]"); if(annexEdit){const g=games.find(x=>x.id===$("#detail-dialog").dataset.gameId),item=(g?.annexes||g?.resources||[]).find(x=>x.id===annexEdit.dataset.annexEdit);if(item){$("#annex-id").value=item.id;$("#annex-type").value=item.type||"Otro";$("#annex-title").value=item.title||"";$("#annex-url").value=item.url||"";$("#annex-description").value=item.description||"";$("#annex-form").hidden=false;}return;}
  const annexDelete=event.target.closest("[data-annex-delete]");if(annexDelete){const g=games.find(x=>x.id===$("#detail-dialog").dataset.gameId);if(g&&confirm("¿Eliminar este anexo?")){const prev=g.annexes||g.resources||[];g.annexes=prev.filter(x=>x.id!==annexDelete.dataset.annexDelete);g.resources=g.annexes;try{await save();showGameDetails(g.id,"annexes");}catch(e){g.annexes=prev;g.resources=prev;showMessage(e.message);}}return;}
  const cardTarget=event.target.closest("[data-game-card]");if(cardTarget&&!event.target.closest("button,a,input,select,textarea")){showGameDetails(cardTarget.dataset.gameCard);return;}
  const rankingTarget=event.target.closest("[data-ranking-game]");if(rankingTarget&&!event.target.closest("button,a,input,select,textarea")){showGameDetails(rankingTarget.dataset.rankingGame);return;}
  const detailButton = event.target.closest("[data-details]");
  if (detailButton) { showGameDetails(detailButton.dataset.details); return; }
  const objectiveButton = event.target.closest("[data-objective-toggle]");
  if (objectiveButton) {
    const game = games.find(item => item.id === $("#detail-dialog").dataset.gameId);
    if (game) {
      const index = Number(objectiveButton.dataset.objectiveToggle), previous = game.objectives[index]?.done;
      game.objectives[index].done = !previous;
      try { await save(); showGameDetails(game.id); }
      catch (error) { game.objectives[index].done = previous; showMessage("No se pudo guardar el objetivo: " + error.message); }
    }
    return;
  }
  const edit = event.target.closest("[data-edit]");
  if (edit) {
    const game = games.find((item) => item.id === edit.dataset.edit);
    if (game) { $("#detail-dialog").close(); form(game); }
    return;
  }
  if (event.target.closest("#detail-close")) { $("#detail-dialog").close(); return; }
  const remove = event.target.closest("[data-del]");
  if (remove) {
    const game = games.find((item) => item.id === remove.dataset.del);
    if (game && confirm("¿Eliminar " + game.title + "?")) {
      const previous = games;
      games = games.filter((item) => item.id !== game.id);
      try {
        await save();
        render();
        showMessage("Juego eliminado.");
      } catch (error) {
        games = previous;
        showMessage(error.message);
      }
    }
    return;
  }
  const igdbPick = event.target.closest("[data-igdb-index]");
  if (igdbPick) {
    await applyIGDBGame(Number(igdbPick.dataset.igdbIndex));
    return;
  }
  if (event.target.closest("#igdb-search")) {
    searchIGDB();
    return;
  }
  if (event.target.closest("#add")) form();
  if (event.target.closest("#close") || event.target.closest("#cancel")) $("#dlg").close();
  if(event.target.closest("#igdb-bulk-select-visible")){if(bulkIGDBPreview.length)discardIGDBPreview();igdbBulkFilteredGames().forEach(game=>bulkIGDBSelectedIds.add(game.id));bulkEditInvalidatePreview();renderIGDBBulkSelection();return;}
  if(event.target.closest("#igdb-bulk-clear-selection")){if(bulkIGDBPreview.length)discardIGDBPreview();bulkIGDBSelectedIds.clear();bulkEditInvalidatePreview();renderIGDBBulkSelection();return;}
  if(event.target.closest("#igdb-bulk-start")){await refreshIGDBLibrary();return;}
  if(event.target.closest("#igdb-bulk-apply")){await applyIGDBPreview();return;}
  if(event.target.closest("#igdb-bulk-discard")){discardIGDBPreview();return;}
  if(event.target.closest("#igdb-bulk-cancel")){bulkIGDBCancelled=true;event.target.disabled=true;event.target.textContent="Cancelando…";return;}
  if(event.target.closest("#backup-choose-folder")){await chooseBackupFolder();return;}
  if(event.target.closest("#backup-local-now")){try{await createLocalBackup({manual:true,requestPermission:true});await refreshBackupPanel();}catch(error){showMessage("No se pudo crear la copia local: "+error.message);}return;}
  if(event.target.closest("#backup-save-settings")){try{await saveBackupSettingsFromForm();}catch(error){showMessage("No se pudo guardar la configuración: "+error.message);}return;}
  const backupRestore=event.target.closest("[data-backup-restore]");if(backupRestore){await restoreScheduledBackup(backupRestore.dataset.backupRestore);await refreshBackupPanel();return;}
  if(event.target.closest("#backup-download-json")){const config=await readBackupConfig();downloadBlob(new Blob([JSON.stringify(createFullBackupPayload(),null,2)],{type:"application/json"}),backupFileName(config.baseName));showMessage("Copia JSON descargada.");return;}
  if(event.target.closest("#backup-import-json")){$("#import-file").click();return;}
  const maintenance=event.target.closest("[data-maintenance]");
  if(maintenance){if(maintenance.dataset.maintenance==="images")await removeEmbeddedImages();else if(maintenance.dataset.maintenance==="cache")await clearAppCache();else if(maintenance.dataset.maintenance==="diagnostics")await refreshCacheDiagnostics();else if(maintenance.dataset.maintenance==="refresh")await clearAndRefreshApp();else if(maintenance.dataset.maintenance==="all")await clearAllData();return;}
  const exportButton=event.target.closest("[data-export]"); if(exportButton){exportData(exportButton.dataset.export);return;}
  if (event.target.closest("#import-btn")) $("#import-file").click();
});

const HOURS_RANGE_STEPS=[20,50,100,200,500,1000];
function nextHoursRange(current){const next=HOURS_RANGE_STEPS.find(value=>value>current);return next||Math.max(2000,current*2);}
function hoursRangeFor(value){let max=20;while(value>=max*0.9)max=nextHoursRange(max);return max;}
function updateHoursRangeLabel(rangeInput){const scale=rangeInput.parentElement.querySelector(".progress-scale");if(scale)scale.lastElementChild.textContent=Number(rangeInput.max).toLocaleString("es-ES")+" h";}
function configureHoursSlider(value){const rangeInput=$("#hours-slider");const safeValue=Math.max(0,Number(value)||0);rangeInput.max=String(hoursRangeFor(safeValue));rangeInput.value=String(safeValue);updateHoursRangeLabel(rangeInput);}
function expandHoursSliderIfNeeded(rangeInput,value){let max=Number(rangeInput.max);while(value>=max*0.9)max=nextHoursRange(max);if(max!==Number(rangeInput.max)){rangeInput.max=String(max);rangeInput.value=String(value);updateHoursRangeLabel(rangeInput);}}
function syncRangeFromNumber(numberInput,rangeInput){const value=numberInput.value;if(value===""){rangeInput.value=rangeInput.min;return;}const numeric=Number(value);if(Number.isFinite(numeric)){if(rangeInput.id==="hours-slider")expandHoursSliderIfNeeded(rangeInput,Math.max(0,numeric));rangeInput.value=String(Math.max(Number(rangeInput.min),Math.min(Number(rangeInput.max),numeric)));}}
function bindFormRange(numberId,rangeId){const numberInput=$("#"+numberId),rangeInput=$("#"+rangeId);numberInput.addEventListener("input",()=>syncRangeFromNumber(numberInput,rangeInput));rangeInput.addEventListener("input",()=>{numberInput.value=rangeInput.value;if(rangeId==="hours-slider")expandHoursSliderIfNeeded(rangeInput,Number(rangeInput.value));});}
bindFormRange("rating","rating-slider");
bindFormRange("progress","progress-slider");
bindFormRange("hours","hours-slider");
$("#game-form").addEventListener("submit", submit);
$("#detail-content").addEventListener("submit",async event=>{if(event.target.id!=="annex-form")return;event.preventDefault();const g=games.find(x=>x.id===$("#detail-dialog").dataset.gameId);if(!g)return;const url=$("#annex-url").value.trim();if(!isSafeExternalUrl(url))return showMessage("Introduce una URL http o https válida.");const prev=g.annexes||g.resources||[],id=$("#annex-id").value||crypto.randomUUID(),item={id,type:$("#annex-type").value,title:$("#annex-title").value.trim(),url,description:$("#annex-description").value.trim()},next=prev.some(x=>x.id===id)?prev.map(x=>x.id===id?item:x):[...prev,item];g.annexes=next;g.resources=next;try{await save();showGameDetails(g.id,"annexes");showMessage("Anexo guardado.");}catch(e){g.annexes=prev;g.resources=prev;showMessage("No se pudo guardar: "+e.message);}});
let progressSaveTimer=null;
async function persistDetailProgress(showFeedback=false){
 const input=$("#detail-progress"),g=games.find(x=>x.id===$("#detail-dialog").dataset.gameId);if(!input||!g)return;
 const previous={progress:g.progress,status:g.status,startedAt:g.startedAt,completedAt:g.completedAt},next=Math.max(0,Math.min(100,Number(input.value)||0));g.progress=next;applyBusinessRules(g);
 if(!validateGameDates(g)){Object.assign(g,previous);input.value=previous.progress??0;$("#detail-progress-value").textContent=(previous.progress??0)+"%";$("#detail-progress-fill").style.width=(previous.progress??0)+"%";showMessage("La fecha de inicio no puede ser posterior a la fecha de finalización.");return;}
 try{await save();if(showFeedback)showMessage("Progreso guardado: "+next+"%.");}
 catch(error){Object.assign(g,previous);showMessage("No se pudo guardar el progreso: "+error.message);}
}

$("#detail-content").addEventListener("click", async event => {
 const add=event.target.closest("[data-note-add]");
 if(add){$("#structured-note-editor").innerHTML=noteEditorMarkup();$("#structured-note-title").focus();return;}
 if(event.target.closest("[data-note-cancel]")){$("#structured-note-editor").innerHTML="";return;}
 const editNote=event.target.closest("[data-note-edit]");
 if(editNote){const game=games.find(item=>item.id===$("#detail-dialog").dataset.gameId);const note=game?.noteEntries?.find(item=>item.id===editNote.dataset.noteEdit);if(note)$("#structured-note-editor").innerHTML=noteEditorMarkup(note);return;}
 const toggle=event.target.closest("[data-note-toggle]");
 if(toggle){const game=games.find(item=>item.id===$("#detail-dialog").dataset.gameId);const note=game?.noteEntries?.find(item=>item.id===toggle.dataset.noteToggle);if(!note)return;const previous=JSON.parse(JSON.stringify(note));note.status=note.status==="completed"?"pending":"completed";if(note.status==="completed")note.completedAt=localDateISO();else delete note.completedAt;try{await save();showGameDetails(game.id,"notes");}catch(error){Object.assign(note,previous);showMessage("No se pudo guardar la nota: "+error.message);}return;}
 const remove=event.target.closest("[data-note-delete]");
 if(remove){const game=games.find(item=>item.id===$("#detail-dialog").dataset.gameId);if(!game||!confirm("¿Eliminar esta nota?"))return;const previous=game.noteEntries;game.noteEntries=previous.filter(item=>item.id!==remove.dataset.noteDelete);try{await save();showGameDetails(game.id,"notes");}catch(error){game.noteEntries=previous;showMessage("No se pudo eliminar la nota: "+error.message);}}
});
$("#detail-content").addEventListener("change",event=>{if(event.target.id==="structured-note-type"){const type=getNoteTypes().find(item=>item.id===event.target.value);$("#structured-note-status-wrap").hidden=!type?.hasStatus;}});
$("#detail-content").addEventListener("submit",async event=>{const form=event.target.closest("#structured-note-form");if(!form)return;event.preventDefault();const game=games.find(item=>item.id===$("#detail-dialog").dataset.gameId);if(!game)return;const id=$("#structured-note-id").value,old=game.noteEntries.find(item=>item.id===id),type=$("#structured-note-type").value,config=getNoteTypes().find(item=>item.id===type);const note=normalizeNote({id:id||crypto.randomUUID(),type,title:$("#structured-note-title").value,text:$("#structured-note-text").value,status:config?.hasStatus?$("#structured-note-status").value:undefined,completedAt:old?.completedAt});if(!note||!note.title){showMessage("Escribe un título para la nota.");return;}const previous=game.noteEntries;game.noteEntries=old?previous.map(item=>item.id===id?note:item):[...previous,note];try{await save();showGameDetails(game.id,"notes");showMessage("Nota guardada.");}catch(error){game.noteEntries=previous;showMessage("No se pudo guardar la nota: "+error.message);}});
$("#detail-content").addEventListener("click",event=>{
 const edit=event.target.closest("[data-inline-edit]");if(edit){openInlineEditor(edit.closest(".detail-field"));return;}
 const cancel=event.target.closest("[data-inline-cancel]");if(cancel){cancel.closest("[data-inline-editor]")?.remove();return;}
});
$("#detail-content").addEventListener("submit",async event=>{const form=event.target.closest("[data-inline-editor]");if(!form)return;event.preventDefault();await saveInlineEditor(form);});
$("#detail-content").addEventListener("input",event=>{if(event.target.id!=="detail-progress")return;$("#detail-progress-value").textContent=event.target.value+"%";$("#detail-progress-fill").style.width=event.target.value+"%";clearTimeout(progressSaveTimer);progressSaveTimer=setTimeout(()=>persistDetailProgress(false),450);});
$("#detail-content").addEventListener("change",async event=>{if(event.target.id!=="detail-progress")return;clearTimeout(progressSaveTimer);await persistDetailProgress(true);showGameDetails($("#detail-dialog").dataset.gameId,"play");});
$("#detail-content").addEventListener("pointerup",event=>{if(event.target.id!=="detail-progress")return;clearTimeout(progressSaveTimer);progressSaveTimer=setTimeout(()=>persistDetailProgress(false),150);});
let detailHoursSaveTimer=null;
function syncDetailHoursControls(value){const number=$("#detail-hours-number"),range=$("#detail-hours-slider");if(!number||!range)return;const safe=Math.max(0,Number(value)||0);number.value=String(safe);expandHoursSliderIfNeeded(range,safe);range.value=String(safe);updateHoursRangeLabel(range);const label=$("#detail-hours-max-label");if(label)label.textContent=Number(range.max).toLocaleString("es-ES")+" h";}
async function persistDetailHours(showFeedback=false){const number=$("#detail-hours-number"),game=games.find(item=>item.id===$("#detail-dialog").dataset.gameId);if(!number||!game)return;const raw=number.value,next=raw===""?0:Number(raw);if(!Number.isFinite(next)||next<0||next>1000000){showMessage("Las horas deben estar entre 0 y 1.000.000.");return;}const previous=game.hours;game.hours=next;try{await save();if(showFeedback)showMessage("Horas jugadas guardadas: "+next+" h.");}catch(error){game.hours=previous;syncDetailHoursControls(previous||0);showMessage("No se pudieron guardar las horas: "+error.message);}}
let ratingSaveTimer=null;
async function persistDetailRating(showFeedback=false){
 const input=$("#detail-rating"),game=games.find(item=>item.id===$("#detail-dialog").dataset.gameId);if(!input||!game)return;
 const previous=game.rating,next=Math.round(Number(input.value)*10)/10;if(!Number.isFinite(next)||next<0||next>10){showMessage("La valoración debe estar entre 0 y 10.");return;}
 game.rating=next;
 try{await save();if(showFeedback)showMessage("Valoración guardada: "+next.toFixed(1)+"/10.");}
 catch(error){game.rating=previous;input.value=previous==null?0:previous;$("#detail-rating-value").textContent=previous==null?"Sin valorar":Number(previous).toFixed(1)+"/10";showMessage("No se pudo guardar la valoración: "+error.message);}
}
$("#detail-content").addEventListener("input",event=>{if(event.target.id==="detail-hours-number"||event.target.id==="detail-hours-slider"){syncDetailHoursControls(event.target.value);clearTimeout(detailHoursSaveTimer);detailHoursSaveTimer=setTimeout(()=>persistDetailHours(false),450);return;}if(event.target.id!=="detail-rating")return;$("#detail-rating-value").textContent=Number(event.target.value).toFixed(1)+"/10";clearTimeout(ratingSaveTimer);ratingSaveTimer=setTimeout(()=>persistDetailRating(false),450);});
$("#detail-content").addEventListener("change",async event=>{if(event.target.id==="detail-hours-number"||event.target.id==="detail-hours-slider"){clearTimeout(detailHoursSaveTimer);await persistDetailHours(true);showGameDetails($("#detail-dialog").dataset.gameId,"play");return;}if(event.target.id!=="detail-rating")return;clearTimeout(ratingSaveTimer);await persistDetailRating(true);showGameDetails($("#detail-dialog").dataset.gameId,"play");});
$("#detail-content").addEventListener("pointerup",event=>{if(event.target.id==="detail-hours-slider"){clearTimeout(detailHoursSaveTimer);detailHoursSaveTimer=setTimeout(()=>persistDetailHours(false),150);return;}if(event.target.id!=="detail-rating")return;clearTimeout(ratingSaveTimer);ratingSaveTimer=setTimeout(()=>persistDetailRating(false),150);});
async function translateSummary(){
 const field=$("#summary"),button=$("#summary-translate"),original=field?.value.trim();if(!original)return showMessage("Escribe o carga una sinopsis antes de traducirla.");
 if(original.length>4500)return showMessage("La sinopsis supera el límite gratuito recomendado de 4.500 caracteres. Reduce el texto para traducirla.");
 const label=button.textContent;button.disabled=true;button.textContent="Traduciendo…";
 try{
  const chunks=[];let remaining=original;
  while(remaining.length){if(remaining.length<=400){chunks.push(remaining);break;}let cut=remaining.lastIndexOf(". ",400);if(cut<180)cut=remaining.lastIndexOf(" ",400);if(cut<1)cut=400;else if(remaining[cut]===".")cut+=1;chunks.push(remaining.slice(0,cut).trim());remaining=remaining.slice(cut).trim();}
  const translated=[];
  for(const chunk of chunks){const url="https://api.mymemory.translated.net/get?q="+encodeURIComponent(chunk)+"&langpair=autodetect|es";const response=await fetch(url,{headers:{Accept:"application/json"}});if(!response.ok)throw new Error("Servicio no disponible ("+response.status+").");const data=await response.json();if(data.responseStatus!==200||!data.responseData?.translatedText)throw new Error(data.responseDetails||"No se pudo traducir.");translated.push(data.responseData.translatedText);}
  $("#summary-original").value=original;field.value=translated.join(" ");showMessage("Traducción preparada. Revisa el texto y guarda la ficha para conservarla.");
 }catch(error){showMessage("No se pudo traducir: "+error.message+". La sinopsis original se ha conservado.");}
 finally{button.disabled=false;button.textContent=label;}
}
document.addEventListener("click",event=>{if(event.target.closest("#summary-translate"))translateSummary();});

function renderStorylineTranslation(game){
 const original=String(game.storyline||"").trim();if(!original)return detailValue("Argumento","");
 const translated=game.storylineEs&&game.storylineTranslatedFrom===original?'<p class="detail-summary">'+esc(game.storylineEs)+'</p>':"";
 return '<div class="detail-field detail-summary-block"><small>Argumento</small><p class="detail-summary">'+esc(original)+'</p><button type="button" class="secondary" id="detail-storyline-translate">'+(translated?"Mostrar traducción":"Traducir al español")+'</button><div id="detail-storyline-translation" hidden>'+translated+'</div></div>';
}
async function translateIGDBTextToSpanish(original){
 const chunks=[];let remaining=original;
 while(remaining.length){if(remaining.length<=400){chunks.push(remaining);break;}let cut=remaining.lastIndexOf(". ",400);if(cut<180)cut=remaining.lastIndexOf(" ",400);if(cut<1)cut=400;else if(remaining[cut]===".")cut+=1;chunks.push(remaining.slice(0,cut).trim());remaining=remaining.slice(cut).trim();}
 const translated=[];
 for(const chunk of chunks){const url="https://api.mymemory.translated.net/get?q="+encodeURIComponent(chunk)+"&langpair=autodetect|es";const response=await fetch(url,{headers:{Accept:"application/json"}});if(!response.ok)throw new Error("Servicio no disponible ("+response.status+").");const data=await response.json();if(data.responseStatus!==200||!data.responseData?.translatedText)throw new Error(data.responseDetails||"No se pudo traducir.");translated.push(data.responseData.translatedText);}
 return translated.join(" ");
}
async function translateDetailStoryline(){
 const id=$("#detail-dialog").dataset.gameId,game=games.find(item=>item.id===id),button=$("#detail-storyline-translate"),output=$("#detail-storyline-translation");
 if(!game||!button||!output)return;
 const original=String(game.storyline||"").trim();
 if(game.storylineEs&&game.storylineTranslatedFrom===original){output.hidden=false;button.textContent="Traducción disponible";return;}
 if(!original)return showMessage("Este juego no tiene argumento para traducir.");
 if(original.length>4500)return showMessage("El argumento supera el límite gratuito recomendado de 4.500 caracteres.");
 const label=button.textContent;button.disabled=true;button.textContent="Traduciendo…";
 try{
  game.storylineEs=await translateIGDBTextToSpanish(original);game.storylineTranslatedFrom=original;
  await save();
  const translatedNode=document.createElement("p");translatedNode.className="detail-summary";translatedNode.textContent=game.storylineEs;output.replaceChildren(translatedNode);output.hidden=false;button.textContent="Traducción disponible";showMessage("Traducción del argumento guardada. El original se mantiene intacto.");
 }catch(error){showMessage("No se pudo traducir el argumento: "+error.message+". El original se conserva.");button.textContent=label;}
 finally{button.disabled=false;}
}
async function translateDetailSummary(){
 const id=$("#detail-dialog").dataset.gameId,game=games.find(item=>item.id===id),button=$("#detail-summary-translate"),output=$("#detail-summary-translation");
 if(!game||!button||!output)return;
 const original=(game.summary||"").trim();
 if(game.summaryEs && game.summaryTranslatedFrom===original){output.hidden=false;button.textContent="Traducción disponible";return;}if(!original)return showMessage("Este juego no tiene sinopsis para traducir.");
 if(original.length>4500)return showMessage("La sinopsis supera el límite gratuito recomendado de 4.500 caracteres.");
 const label=button.textContent;button.disabled=true;button.textContent="Traduciendo…";
 try{
  const chunks=[];let remaining=original;
  while(remaining.length){if(remaining.length<=400){chunks.push(remaining);break;}let cut=remaining.lastIndexOf(". ",400);if(cut<180)cut=remaining.lastIndexOf(" ",400);if(cut<1)cut=400;else if(remaining[cut]===".")cut+=1;chunks.push(remaining.slice(0,cut).trim());remaining=remaining.slice(cut).trim();}
  const translated=[];
  for(const chunk of chunks){const url="https://api.mymemory.translated.net/get?q="+encodeURIComponent(chunk)+"&langpair=autodetect|es";const response=await fetch(url,{headers:{Accept:"application/json"}});if(!response.ok)throw new Error("Servicio no disponible ("+response.status+").");const data=await response.json();if(data.responseStatus!==200||!data.responseData?.translatedText)throw new Error(data.responseDetails||"No se pudo traducir.");translated.push(data.responseData.translatedText);}
  game.summaryEs=translated.join(" ");game.summaryTranslatedFrom=original;
  await save();
  const translatedNode=document.createElement("p");translatedNode.className="detail-summary";translatedNode.textContent=game.summaryEs;output.replaceChildren(translatedNode);output.hidden=false;button.textContent="Traducción disponible";showMessage("Traducción guardada. La sinopsis original se mantiene intacta.");
 }catch(error){showMessage("No se pudo traducir: "+error.message+". La sinopsis original se conserva.");button.textContent=label;}
 finally{button.disabled=false;}
}
$("#detail-content").addEventListener("click",event=>{if(event.target.closest("#detail-summary-translate"))translateDetailSummary();if(event.target.closest("#detail-storyline-translate"))translateDetailStoryline();});


document.addEventListener("change", event => {
 if(event.target.matches('input[name="game-genre"]')){if($("#igdbId")?.value){$("#genres-customized").value="true";let original=[];try{original=JSON.parse($("#igdb-genres-original").value||"[]");}catch{}$("#genre-restore").hidden=!original.length;}return;}
 if(event.target.id==="bulk-update-mode"){syncBulkUpdateMode();return;}
 if(event.target.id==="bulk-edit-field"){
  bulkEditInvalidatePreview();
  const field=event.target.value,wrap=$("#bulk-edit-value-wrap"),operationWrap=$("#bulk-edit-array-operation-wrap");
  if(wrap)wrap.innerHTML=bulkEditValueControl(field);
  if(operationWrap)operationWrap.hidden=!["genres","platforms"].includes(field);
  return;
 }
 if(["bulk-edit-array-operation","bulk-edit-value"].includes(event.target.id))bulkEditInvalidatePreview();
});
document.addEventListener("input", event => {
 if(event.target.id==="bulk-edit-value")bulkEditInvalidatePreview();
});

document.addEventListener("change", event => {
 if(event.target.matches("[data-igdb-bulk-game]")){if(bulkIGDBPreview.length)discardIGDBPreview();if(event.target.checked)bulkIGDBSelectedIds.add(event.target.dataset.igdbBulkGame);else bulkIGDBSelectedIds.delete(event.target.dataset.igdbBulkGame);bulkEditInvalidatePreview();renderIGDBBulkSelection();return;}
 if(event.target.matches("[data-igdb-preview-field]")){const item=bulkIGDBPreview.find(entry=>entry.gameId===event.target.dataset.igdbPreviewGame);const change=item?.changes.find(entry=>entry.field===event.target.dataset.igdbPreviewField);if(change)change.selected=event.target.checked;renderIGDBPreview();return;}
 if(["igdb-bulk-filter-status","igdb-bulk-filter-platform","igdb-bulk-filter-genre"].includes(event.target.id)){renderIGDBBulkSelection();return;}
});
document.addEventListener("input", event => {
 if(event.target.id==="igdb-bulk-filter-query"){renderIGDBBulkSelection();return;}
});
document.addEventListener("change", (event) => {
  if (event.target.id === "import-file" && event.target.files?.[0]) importData(event.target.files[0]);
  if (event.target.id === "gamepass-filter") event.target.dispatchEvent(new Event("input", { bubbles: true }));
  if(event.target.matches("[data-library-advanced-filter],[data-library-advanced-range]"))event.target.dispatchEvent(new Event("input",{bubbles:true}));
});

document.addEventListener("input", (event) => {
  if (!["search", "filter", "sort","gamepass-filter"].includes(event.target.id) && !event.target.matches("[data-library-advanced-filter],[data-library-advanced-range]")) return;
  if (event.target.id === "filter" || event.target.id === "gamepass-filter" || event.target.matches("[data-library-advanced-filter],[data-library-advanced-range]")) {
    saveLibraryFilters();
    syncLibraryFilterButtons();
  }
  const query = $("#search")?.value || "";
  const status = $("#filter")?.value || "";
  const passStatus = $("#gamepass-filter")?.value || "";
  const sort = $("#sort")?.value || "title";
  const filtered = sortLibraryGames(games.filter((game) =>
    (!status || game.status === status) &&
    (!passStatus || game.gamePassCatalogIncluded === true) &&
    matchesStatsFilter(game,libraryFilters.stats) &&
    matchesLibraryAdvancedFilters(game,libraryFilters.advanced||{}) &&
    matchesLibraryQuery(game, query)
  ), sort);
  $("#list").innerHTML = filtered.map(card).join("") || '<div class="empty">No hay resultados. Prueba a cambiar la búsqueda o los filtros.</div>';
  if($("#library-result-count"))$("#library-result-count").textContent=filtered.length+" juegos encontrados";
});


document.addEventListener("change",event=>{
 if(event.target.id==="duplicate-primary"){
  const mergeButton=$("#duplicate-review-detail [data-duplicate-merge]");
  if(mergeButton)renderDuplicateReview(mergeButton.dataset.duplicateA,mergeButton.dataset.duplicateB);
 }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).then((registration) => registration.update()).catch((error) =>
      console.warn("No se pudo registrar el modo sin conexión.", error)
    );
  });
}


const AGENT_TOOL_LIMIT = 25;
const AGENT_DETAIL_FIELDS = Object.freeze([
  "title","status","genres","platform","platforms","company","companies",
  "developer","publisher","difficulty","hours","progress","rating",
  "igdbRating","aggregatedRating","igdbRatingCount","aggregatedRatingCount",
  "releaseYear","releaseDate","gamePassCatalogIncluded"
]);
function agentSafeGame(game, fields = AGENT_DETAIL_FIELDS) {
  const result = {};
  for (const field of fields) {
    if (!AGENT_DETAIL_FIELDS.includes(field)) continue;
    let value = game[field];
    if (field === "status") value = game.status || "untracked";
    if (field === "genres" || field === "platforms" || field === "companies") value = asList(value);
    if (field === "company" && !value) value = asList(game.companies)[0] || "";
    if (field === "companies" && !asList(value).length && game.company) value = [game.company];
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value)) {
      const safe = [...new Set(value.map(item => String(item ?? "").trim()).filter(Boolean))].slice(0, 20);
      if (safe.length) result[field] = safe;
    } else if (typeof value === "number" || typeof value === "boolean" || typeof value === "string") {
      result[field] = value;
    }
  }
  if (result.status) result.statusLabel = catalogLabel("statuses", result.status);
  return result;
}
function agentValidateArgs(args, allowed, required = []) {
  if (!args || typeof args !== "object" || Array.isArray(args)) throw new Error("Los argumentos deben ser un objeto.");
  for (const key of Object.keys(args)) if (!allowed.includes(key)) throw new Error("Argumento no permitido: " + key);
  for (const key of required) if (args[key] === undefined || args[key] === null || args[key] === "") throw new Error("Falta el argumento: " + key);
}
function agentLimit(value, fallback = 10) {
  if (value === undefined) return fallback;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > AGENT_TOOL_LIMIT) throw new Error("limit debe ser un entero entre 1 y " + AGENT_TOOL_LIMIT + ".");
  return number;
}
function agentResult(data, limitApplied = false) {
  return { source: "biblioteca_local", queriedAt: new Date().toISOString(), limitApplied, data };
}
function agentUniqueValues(game, type) {
  return [...new Set(statValues(game, type).map(value => String(value).trim()).filter(Boolean))];
}
function agentDistribution(sourceGames, type) {
  const counts = new Map();
  sourceGames.forEach(game => {
    const values = agentUniqueValues(game,type);
    const seen = new Set(values.map(normalizeCatalogText));
    seen.forEach(key => {
      const label = values.find(value => normalizeCatalogText(value) === key) || key;
      const item = counts.get(key) || { label, count: 0 };
      item.count += 1;
      counts.set(key, item);
    });
  });
  return [...counts.values()].sort((a,b) => b.count-a.count || a.label.localeCompare(b.label,"es")).map(item => ({ label:item.label, count:item.count }));
}
function runGameTrackerAgentTool(name, args = {}) {
  const toolNames = ["get_library_overview","search_games","get_game_details","get_statistics","get_rankings","recommend_from_library"];
  if (!toolNames.includes(name)) throw new Error("Herramienta desconocida.");
  let data;
  let limitApplied = false;
  if (name === "get_library_overview") {
    agentValidateArgs(args, []);
    const byStatus = {};
    catalogItems("statuses", true).forEach(item => { byStatus[item.id] = 0; });
    games.forEach(game => { const key = game.status || "untracked"; byStatus[key] = (byStatus[key] || 0) + 1; });
    const collection = games.filter(game => game.status !== "wishlist");
    const rated = collection.filter(game => game.rating != null && game.rating !== "" && Number.isFinite(Number(game.rating)));
    const hours = collection.reduce((sum, game) => sum + (Number(game.hours) > 0 ? Number(game.hours) : 0), 0);
    data = {
      totalGames: games.length,
      collectionGames: collection.length,
      wishlistGames: games.filter(game => game.status === "wishlist").length,
      ratedGames: rated.length,
      averagePersonalRating: rated.length ? Number((rated.reduce((sum,game)=>sum+Number(game.rating),0)/rated.length).toFixed(2)) : null,
      totalRecordedHours: Number(hours.toFixed(1)),
      byStatus: Object.entries(byStatus).filter(([,count])=>count>0).map(([id,count])=>({id,label:catalogLabel("statuses",id),count}))
    };
  } else if (name === "search_games") {
    agentValidateArgs(args, ["query","status","genre","platform","company","developer","publisher","limit"]);
    const query = String(args.query || "").trim();
    if (query.length > 100) throw new Error("query no puede superar 100 caracteres.");
    const limit = agentLimit(args.limit);
    const matches = games.filter(game => {
      if (query && !normalizeCatalogText(game.title).includes(normalizeCatalogText(query))) return false;
      if (args.status && (game.status || "untracked") !== args.status) return false;
      if (args.genre && !asList(game.genres).some(value=>normalizeCatalogText(value)===normalizeCatalogText(args.genre))) return false;
      if (args.platform && normalizeCatalogText(game.platform)!==normalizeCatalogText(args.platform)) return false;
      const companies=asList(game.companies).length?asList(game.companies):[game.company];
      if (args.company && !companies.some(value=>normalizeCatalogText(value)===normalizeCatalogText(args.company))) return false;
      if (args.developer && normalizeCatalogText(game.developer)!==normalizeCatalogText(args.developer)) return false;
      if (args.publisher && normalizeCatalogText(game.publisher)!==normalizeCatalogText(args.publisher)) return false;
      return true;
    }).sort((a,b)=>String(a.title||"").localeCompare(String(b.title||""),"es",{sensitivity:"base"}));
    limitApplied = matches.length > limit;
    data = { totalMatches: matches.length, items: matches.slice(0,limit).map(game=>({id:game.id,...agentSafeGame(game,["title","status","genres","platform","rating","hours"])})) };
  } else if (name === "get_game_details") {
    agentValidateArgs(args, ["id","fields"], ["id"]);
    if (typeof args.id !== "string" || args.id.length > 120) throw new Error("id no válido.");
    const game = games.find(item => item.id === args.id);
    if (!game) throw new Error("No se ha encontrado el juego.");
    let fields = AGENT_DETAIL_FIELDS;
    if (args.fields !== undefined) {
      if (!Array.isArray(args.fields) || args.fields.length > 12 || args.fields.some(field=>!AGENT_DETAIL_FIELDS.includes(field))) throw new Error("fields contiene campos no permitidos.");
      fields = args.fields;
    }
    data = { id: game.id, ...agentSafeGame(game,fields) };
  } else if (name === "get_statistics") {
    agentValidateArgs(args, ["type","limit"]);
    const types = ["status","genre","company","developer","publisher","playedPlatform","supportedPlatform","difficulty","completedYear","releaseYear","ratingBand","rated","hasHours","collection"];
    if (args.type !== undefined && !types.includes(args.type)) throw new Error("type estadístico no permitido.");
    const selected = args.type ? [args.type] : types;
    const limit = agentLimit(args.limit,15);
    const distributions = {};
    selected.forEach(type=>{
      const source = type === "status" ? games : games.filter(game=>game.status!=="wishlist");
      const entries = agentDistribution(source,type);
      distributions[type] = entries.slice(0,limit);
      if(entries.length>limit) limitApplied=true;
    });
    data = { collectionGames:games.filter(game=>game.status!=="wishlist").length, distributions };
  } else if (name === "get_rankings") {
    agentValidateArgs(args, ["rankingId","limit"]);
    const limit = agentLimit(args.limit,10);
    const selected = args.rankingId ? rankings.filter(item=>item.id===args.rankingId) : rankings;
    if (args.rankingId && !selected.length) throw new Error("No se ha encontrado ese ranking.");
    data = selected.slice(0,10).map(ranking=>{
      const entries=rankingEntries(ranking);
      if(entries.length>limit) limitApplied=true;
      return {id:ranking.id,name:String(ranking.name||"Ranking"),mode:ranking.mode||"rating",totalEntries:entries.length,items:entries.slice(0,limit).map((game,index)=>({position:index+1,id:game.id,...agentSafeGame(game,["title","status","genres","rating","igdbRating","aggregatedRating","hours","releaseYear"])}))};
    });
  } else if (name === "recommend_from_library") {
    agentValidateArgs(args, ["genre","status","minimumRating","platform","includeWishlist","limit"]);
    const limit = agentLimit(args.limit,5);
    if(args.genre!==undefined && (typeof args.genre!=="string"||args.genre.length>60)) throw new Error("genre no válido.");
    if(args.minimumRating!==undefined && (!Number.isFinite(Number(args.minimumRating))||Number(args.minimumRating)<0||Number(args.minimumRating)>10)) throw new Error("minimumRating debe estar entre 0 y 10.");
    if(args.includeWishlist!==undefined && typeof args.includeWishlist!=="boolean") throw new Error("includeWishlist debe ser booleano.");
    const candidates=games.filter(game=>{
      if(!args.includeWishlist && game.status==="wishlist") return false;
      if(args.status && (game.status||"untracked")!==args.status) return false;
      if(args.genre && !asList(game.genres).some(value=>normalizeCatalogText(value)===normalizeCatalogText(args.genre))) return false;
      if(args.platform && normalizeCatalogText(game.platform)!==normalizeCatalogText(args.platform)) return false;
      if(args.minimumRating!==undefined && (game.rating==null||game.rating===""||Number(game.rating)<Number(args.minimumRating))) return false;
      return true;
    }).map(game=>{
      const rating=game.rating==null||game.rating===""?null:Number(game.rating);
      return {game,score:rating===null?0:rating,reason:rating===null?"Coincide con los criterios; no tiene valoración personal.":"Valoración personal: "+rating+"/10"};
    }).sort((a,b)=>b.score-a.score||String(a.game.title||"").localeCompare(String(b.game.title||""),"es",{sensitivity:"base"}));
    limitApplied=candidates.length>limit;
    data={criteria:{genre:args.genre||null,status:args.status||null,platform:args.platform||null,minimumRating:args.minimumRating??null,includeWishlist:args.includeWishlist===true},totalCandidates:candidates.length,items:candidates.slice(0,limit).map(item=>({id:item.game.id,...agentSafeGame(item.game,["title","status","genres","platform","rating","hours"]),reason:item.reason}))};
  }
  return agentResult(data,limitApplied);
}


const AGENT_CHAT_STORAGE_KEY="gt-ai-conversation-v1";
function agentLoadStoredChat(){
 try{
  const saved=JSON.parse(localStorage.getItem(AGENT_CHAT_STORAGE_KEY)||"null");
  if(!saved||saved.version!==1)return {conversation:[],remoteMessages:[]};
  const conversation=Array.isArray(saved.conversation)?saved.conversation.filter(item=>item&&["user","assistant"].includes(item.role)&&typeof item.text==="string").slice(-40).map(item=>({role:item.role,text:item.text.slice(0,1200),...(item.mode==="local"?{mode:"local"}:{}),...(Array.isArray(item.items)?{items:item.items.slice(0,12)}:{}),...(typeof item.retryLocalQuestion==="string"?{retryLocalQuestion:item.retryLocalQuestion.slice(0,300)}:{})})):[];
  const remoteMessages=Array.isArray(saved.remoteMessages)?saved.remoteMessages.filter(item=>item&&["user","assistant"].includes(item.role)&&typeof item.content==="string").slice(-4).map(item=>({role:item.role,content:item.content.slice(0,1200)})):[];
  return {conversation,remoteMessages};
 }catch{return {conversation:[],remoteMessages:[]};}
}
const agentStoredChat=agentLoadStoredChat();
const agentConversation=agentStoredChat.conversation;
const agentRemoteMessages=agentStoredChat.remoteMessages;
function agentPersistChat(){
 try{
  while(agentConversation.length>40)agentConversation.shift();
  localStorage.setItem(AGENT_CHAT_STORAGE_KEY,JSON.stringify({version:1,conversation:agentConversation,remoteMessages:agentRemoteMessages.slice(-4)}));
 }catch(error){console.warn("No se pudo guardar el historial del asistente:",error);}
}
function agentClearChat(){
 agentConversation.length=0;agentRemoteMessages.length=0;
 try{localStorage.removeItem(AGENT_CHAT_STORAGE_KEY);}catch(error){console.warn("No se pudo borrar el historial del asistente:",error);}
 agentRenderConversation();
}
let agentPending=false;
function agentConversationMarkup(){return agentConversation.map(item=>'<article class="agent-message '+(item.role==="user"?"agent-user":"agent-answer")+'"><small>'+(item.role==="user"?"TÚ":item.mode==="local"?"MODO LOCAL · SIN IA":"GAME TRACKER AI")+'</small><div>'+esc(item.text).replace(/\n/g,"<br>")+'</div>'+(item.items?.length?'<div class="agent-result-list">'+item.items.map(game=>'<button type="button" class="agent-game-result" data-agent-game="'+esc(game.id)+'"><b>'+esc(game.title)+'</b><span>'+esc(game.statusLabel||"Sin estado")+(game.rating!=null?" · ★ "+game.rating:"")+'</span></button>').join("")+'</div>':"")+(item.retryLocalQuestion?'<button type="button" class="secondary agent-local-retry" data-agent-local-retry="'+esc(item.retryLocalQuestion)+'">Probar consulta local (sin IA)</button>':"")+'</article>').join("");}
function agentRenderConversation(){const target=$(".agent-conversation");if(!target)return;target.innerHTML=agentConversationMarkup()+(agentPending?'<article class="agent-message agent-answer agent-thinking" role="status"><small>GAME TRACKER AI</small><span class="agent-thinking-dots">Analizando tu pregunta y consultando tu biblioteca…</span></article>':"");target.scrollTop=target.scrollHeight;}
function agentSetBusy(busy){agentPending=busy;const input=$("#agent-chat-input"),button=$("#agent-chat-form button[type=submit]");if(input)input.disabled=busy;if(button){button.disabled=busy;button.textContent=busy?"Pensando…":"Consultar";}}
function agentAssistantView(){
 const messages=agentConversationMarkup()+(agentPending?'<article class="agent-message agent-answer agent-thinking" role="status"><small>GAME TRACKER AI</small><span class="agent-thinking-dots">Analizando tu pregunta y consultando tu biblioteca…</span></article>':"");
 return '<section class="agent-shell"><div class="agent-hero"><div class="agent-orb">✦</div><div><span class="agent-kicker">TU COMPAÑERO DE COLECCIÓN</span><h2>Game Tracker AI</h2><p>Consulta y analiza tu biblioteca con el asistente generativo. Tus datos se consultan localmente y solo se envían los resultados necesarios.</p></div></div><div class="agent-chat-toolbar"><span class="muted-note">Historial guardado en este dispositivo</span><button type="button" class="secondary" data-agent-clear >Nueva conversación</button></div><div class="agent-capabilities"><span>Biblioteca</span><span>Estadísticas</span><span>Rankings</span><span>Recomendaciones</span></div><div class="agent-prompts"><b>Prueba a preguntarme</b><div><button type="button" data-agent-prompt="Hazme un resumen de mi biblioteca">Resumen de mi biblioteca</button><button type="button" data-agent-prompt="¿Qué juegos tengo en curso?">Juegos en curso</button><button type="button" data-agent-prompt="¿Cuáles son mis juegos mejor valorados?">Mis mejor valorados</button><button type="button" data-agent-prompt="Recomiéndame juegos de mi colección">Recomendaciones</button><button type="button" data-agent-prompt="Dame estadísticas por género">Estadísticas por género</button></div></div><div class="agent-conversation" aria-live="polite">'+(messages||'<div class="agent-empty"><span>✦</span><b>¿Qué quieres saber de tu colección?</b><p>Empieza con una de las consultas sugeridas o escribe tu pregunta.</p></div>')+'</div><form id="agent-chat-form" class="agent-chat-form"><label class="sr-only" for="agent-chat-input">Pregunta al asistente</label><input id="agent-chat-input" maxlength="300" autocomplete="off" placeholder="Pregunta sobre tus juegos…" '+(agentPending?"disabled":"")+'><button class="primary" type="submit" '+(agentPending?"disabled":"")+'>'+(agentPending?"Pensando…":"Consultar")+'</button></form><p class="agent-disclaimer">Solo lectura · IA generativa protegida · El modo local se identifica expresamente cuando se utiliza</p></section>';
}
function agentAskLocal(raw){
 const question=String(raw||"").trim();if(!question)return;agentConversation.push({role:"user",text:question});
 const q=normalizeLibrarySearch(question);let answer="Puedo consultar tu biblioteca, fichas, estadísticas, rankings y sugerir juegos según los datos guardados. Prueba «resumen de mi biblioteca», «juegos en curso» o «estadísticas por género».";let items=[];
 try{
 if(/resumen|biblioteca|cuantos juegos|cuántos juegos|total de juegos|horas registradas/.test(q)){const r=window.GameTrackerAgentTools.execute("get_library_overview",{}).data;answer="Tu biblioteca contiene "+r.totalGames+" juegos: "+r.collectionGames+" en colección y "+r.wishlistGames+" en deseados. Tienes "+r.ratedGames+" valorados, una media de "+(r.averagePersonalRating??"sin datos")+"/10 y "+r.totalRecordedHours+" horas registradas.\n\n"+r.byStatus.map(x=>x.label+": "+x.count).join(" · ");}
 else if(/en curso|jugando|partidas activas/.test(q)){const r=window.GameTrackerAgentTools.execute("search_games",{status:"playing",limit:25}).data;items=r.items;answer="Tienes "+r.totalMatches+" juegos en curso.";}
 else if(/mejor valorad|mayor nota|top.*(juego|valor)|favorit/.test(q)){const r=window.GameTrackerAgentTools.execute("search_games",{limit:25}).data;items=r.items.filter(x=>x.rating!=null).sort((a,b)=>b.rating-a.rating).slice(0,8);answer=items.length?"Estos son tus juegos mejor valorados según tu nota personal:":"Todavía no hay juegos con valoración personal registrada.";}
 else if(/recomiend|que juego|qué juego|siguiente juego/.test(q)){const r=window.GameTrackerAgentTools.execute("recommend_from_library",{limit:6}).data;items=r.items;answer=items.length?"Candidatos de tu colección ordenados por valoración personal. No son recomendaciones generadas por IA:":"No encuentro candidatos con los datos actuales.";}
 else if(/estad[ií]stica|genero|género/.test(q)){const type=/genero|género/.test(q)?"genre":/estado/.test(q)?"status":/compañ|compania/.test(q)?"company":/plataforma|consola/.test(q)?"playedPlatform":"genre";const rows=window.GameTrackerAgentTools.execute("get_statistics",{type,limit:12}).data.distributions[type]||[];answer="Distribución por "+({genre:"género",status:"estado",company:"compañía",playedPlatform:"plataforma jugada"}[type]||type)+":\n"+rows.map(x=>x.label+": "+x.count).join("\n");}
 else {const g=games.find(x=>q.includes(normalizeLibrarySearch(x.title)));if(g){const r=window.GameTrackerAgentTools.execute("get_game_details",{id:g.id,fields:["title","status","genres","platform","rating","hours","progress","difficulty","releaseYear"]}).data;answer=r.title+": "+(names[r.status]||"Sin estado")+". "+asList(r.genres).join(", ")+". Plataforma: "+(r.platform||"sin especificar")+". Nota personal: "+(r.rating??"sin valorar")+". Horas: "+(r.hours??"sin registrar")+". Progreso: "+(r.progress??"sin registrar")+"%.";}}
 }catch(error){answer="No he podido completar la consulta: "+error.message;}
 agentConversation.push({role:"assistant",text:answer,items,mode:"local"});agentPersistChat();agentRenderConversation();
}

const agentBridgeState={popup:null,ready:false,readyPromise:null,resolveReady:null,rejectReady:null,requests:new Map(),sequence:0};
function agentBridgeMessage(event){
 if(event.origin!==new URL(IGDB_API_URL).origin||event.source!==agentBridgeState.popup)return;
 const data=event.data||{};
 if(data.type==="gt-ai-bridge-ready"&&agentBridgeState.resolveReady){agentBridgeState.ready=true;agentBridgeState.resolveReady();agentBridgeState.resolveReady=null;agentBridgeState.rejectReady=null;agentBridgeState.readyPromise=null;return;}
 if(data.type==="gt-ai-bridge-error"&&agentBridgeState.rejectReady){agentBridgeState.rejectReady(new Error(data.message||"No se pudo autenticar el asistente."));agentBridgeState.resolveReady=null;agentBridgeState.rejectReady=null;agentBridgeState.readyPromise=null;return;}
 if(data.type==="gt-ai-bridge-response"&&agentBridgeState.requests.has(data.requestId)){
  const pending=agentBridgeState.requests.get(data.requestId);agentBridgeState.requests.delete(data.requestId);
  if(data.ok)pending.resolve(data.data);else pending.reject(new Error(data.data?.detail||data.data?.error||"El asistente no pudo responder."));
 }
}
window.addEventListener("message",agentBridgeMessage);
async function agentEnsureBridge(popup){
 if(agentBridgeState.popup&&!agentBridgeState.popup.closed){if(agentBridgeState.ready)return;if(agentBridgeState.readyPromise)return agentBridgeState.readyPromise;}
 agentBridgeState.popup=popup||window.open("about:blank","game-tracker-ai-bridge","popup,width=480,height=680");
 if(!agentBridgeState.popup)throw new Error("El navegador ha bloqueado la ventana de autenticación.");
 agentBridgeState.ready=false;
 agentBridgeState.readyPromise=new Promise((resolve,reject)=>{
  agentBridgeState.resolveReady=resolve;agentBridgeState.rejectReady=reject;
  setTimeout(()=>{if(agentBridgeState.rejectReady){agentBridgeState.rejectReady(new Error("Tiempo de espera agotado al autenticar el asistente."));agentBridgeState.resolveReady=null;agentBridgeState.rejectReady=null;agentBridgeState.readyPromise=null;}},45000);
 });
 agentBridgeState.popup.location.href=IGDB_API_URL+"/ai/bridge?origin="+encodeURIComponent(window.location.origin);
 await agentBridgeState.readyPromise;
}
function agentBridgeSend(messages){
 return new Promise((resolve,reject)=>{
  if(!agentBridgeState.popup||agentBridgeState.popup.closed||!agentBridgeState.ready){reject(new Error("La conexión segura del asistente está cerrada."));return;}
  const requestId="gt-ai-"+(++agentBridgeState.sequence);
  const timeout=setTimeout(()=>{agentBridgeState.requests.delete(requestId);reject(new Error("El asistente ha tardado demasiado en responder."));},45000);
  agentBridgeState.requests.set(requestId,{resolve:value=>{clearTimeout(timeout);resolve(value);},reject:error=>{clearTimeout(timeout);reject(error);}});
  agentBridgeState.popup.postMessage({type:"gt-ai-bridge-request",requestId,messages},new URL(IGDB_API_URL).origin);
 });
}
async function agentRemoteAsk(question){
 const messages=[...agentRemoteMessages.slice(-4),{role:"user",content:question}];
 for(let turn=0;turn<3;turn++){
  const result=await agentBridgeSend(messages);
  const message=result?.message;
  if(!message)throw new Error("Respuesta IA vacía.");
  const calls=Array.isArray(message.tool_calls)?message.tool_calls:[];
  if(calls.length){
   if(turn===2)throw new Error("La consulta necesita demasiadas operaciones internas. Prueba a dividirla en dos preguntas.");
   messages.push(message);
   for(const call of calls.slice(0,2)){
    const name=call?.function?.name;
    if(!["get_library_overview","search_games","get_game_details","get_statistics","get_rankings","recommend_from_library"].includes(name))throw new Error("El asistente ha solicitado una herramienta no permitida.");
    let args=call?.function?.arguments??{};
    try{
     if(typeof args==="string"){args=JSON.parse(args);if(typeof args==="string")args=JSON.parse(args);}
    }catch{throw new Error("Argumentos de herramienta no válidos.");}
    if(!args||typeof args!=="object"||Array.isArray(args))throw new Error("Argumentos de herramienta no válidos.");
    let output;
    try{output=window.GameTrackerAgentTools.execute(name,args);}catch(error){output={error:String(error?.message||"Consulta no válida.")};}
    let content=JSON.stringify(output);
    if(content.length>2400)content=JSON.stringify({truncated:true,message:"El resultado supera el tamaño permitido. Repite la consulta con un filtro o límite más concreto."});
    messages.push({role:"tool",tool_call_id:call.id,content});
   }
   continue;
  }
  const answer=String(message.content||"").trim()||"No he podido generar una respuesta con esos datos.";
  agentRemoteMessages.push({role:"user",content:question},{role:"assistant",content:answer});
  while(agentRemoteMessages.length>4)agentRemoteMessages.shift();
  return answer;
 }
 throw new Error("Se ha alcanzado el límite de consultas internas del asistente.");
}
function agentCloseBridge(){
 const popup=agentBridgeState.popup;
 agentBridgeState.popup=null;agentBridgeState.ready=false;agentBridgeState.readyPromise=null;
 agentBridgeState.resolveReady=null;agentBridgeState.rejectReady=null;
 for(const pending of agentBridgeState.requests.values())pending.reject(new Error("La conexión segura del asistente se ha cerrado."));
 agentBridgeState.requests.clear();
 try{if(popup&&!popup.closed)popup.close();}catch{}
}
async function agentAsk(raw){
 const question=String(raw||"").trim();if(!question||agentPending)return;
 if(view!=="assistant"){view="assistant";render();}
 agentConversation.push({role:"user",text:question});agentSetBusy(true);agentRenderConversation();
 const input=$("#agent-chat-input");if(input)input.value="";
 try{await agentEnsureBridge();const answer=await agentRemoteAsk(question);agentConversation.push({role:"assistant",text:answer});}
 catch(error){agentConversation.push({role:"assistant",text:"No he podido conectar con la IA generativa. No voy a sustituirla silenciosamente por respuestas programadas. Detalle: "+String(error?.message||"Error de conexión")+". Puedes probar una consulta local, que no utiliza ningún modelo.",retryLocalQuestion:question});}
 finally{agentCloseBridge();agentPersistChat();agentSetBusy(false);agentRenderConversation();const field=$("#agent-chat-input");if(field)field.focus({preventScroll:true});}
}

function helpCenterMarkup(){
 const base="https://github.com/mariobarragangarcia-hub/game-tracker-/blob/main/";
 const cards=[["▤","Guía de usuario","Cómo gestionar tu biblioteca, fichas, estados y valoraciones.",base+"docs/USER_GUIDE.md"],["▦","Catálogo de funcionalidades","Resumen de funciones disponibles y sus límites.",base+"docs/FEATURES.md"],["▶","Tutoriales","Pasos para importar, exportar, hacer copias y mantener la app.",base+"docs/TUTORIALS.md"],["?","Preguntas frecuentes","Almacenamiento local, instalación, copias y uso sin conexión.",base+"docs/FAQ.md"],["✦","Documentación del agente IA","Capacidades, herramientas locales, privacidad y fases.",base+"docs/AI_AGENT_ARCHITECTURE.md"],["⌘","Información técnica","Arquitectura, integraciones, versiones, pruebas y decisiones.",base+"docs/TECHNICAL_OVERVIEW.md"]];
 return '<section class="help-center"><div class="help-intro"><span class="agent-kicker">CENTRO DE AYUDA</span><h2>Documentación de Game Tracker</h2><p>Consulta cómo funciona la aplicación y dónde encontrar cada herramienta. La documentación se mantendrá sincronizada con las entregas.</p></div><div class="help-card-grid">'+cards.map(([icon,title,description,url])=>'<a class="help-card" href="'+url+'" target="_blank" rel="noopener noreferrer"><span class="help-card-icon">'+icon+'</span><b>'+title+'</b><p>'+description+'</p><span class="help-card-link">Consultar documentación ↗</span></a>').join("")+'</div><div class="panel help-shortcuts"><h3>Accesos rápidos</h3><div><button type="button" data-view="library">Mi biblioteca</button><button type="button" data-view="statistics">Estadísticas</button><button type="button" data-view="rankings">Rankings</button><button type="button" data-view="assistant">Asistente IA</button></div></div><p class="muted-note">Los enlaces abren la documentación mantenida en el repositorio del proyecto.</p></section>';
}
document.addEventListener("click",event=>{const clear=event.target.closest("[data-agent-clear]");if(clear){agentClearChat();return;}const local=event.target.closest("[data-agent-local-retry]");if(local){const question=local.dataset.agentLocalRetry;agentConversation.splice(-2,2);agentAskLocal(question);return;}const askGame=event.target.closest("[data-agent-game-ask]");if(askGame){const game=games.find(item=>item.id===askGame.dataset.agentGameAsk);if(!game)return;$("#detail-dialog").close();view="assistant";render();agentAsk("Háblame de "+game.title);return;}const p=event.target.closest("[data-agent-prompt]");if(p){agentAsk(p.dataset.agentPrompt);return;}const g=event.target.closest("[data-agent-game]");if(g)showGameDetails(g.dataset.agentGame);});
document.addEventListener("submit",event=>{const f=event.target.closest("#agent-chat-form");if(!f)return;event.preventDefault();const input=$("#agent-chat-input"),value=input?.value||"";agentAsk(value);});

init().then(()=>{startBackupScheduler();refreshBackupPanel();window.GameTrackerAgentTools=Object.freeze({execute:(name,args)=>runGameTrackerAgentTool(name,args)});});
document.addEventListener("keydown",event=>{if(event.key!=="Enter"&&event.key!==" ")return;const el=event.target.closest("[data-game-card],[data-ranking-game]");if(!el||event.target.closest("button,a,input,select,textarea"))return;event.preventDefault();showGameDetails(el.dataset.gameCard||el.dataset.rankingGame);});
