/**
 * Vanilla JavaScript Browser Storage (IndexedDB + localStorage fallback)
 * Stores:
 *  - 'settings': Personalized names, messages, and theme preferences
 *  - 'wishes':   2027 Sky Lantern wishes / time capsule notes
 *  - 'progress': Chapters visited by her on New Year's Eve
 */
(function () {
  const DB_NAME = "NewYear2027DB";
  const DB_VERSION = 1;
  const LS_PREFIX = "ny2027_";

  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      if (!("indexedDB" in window)) {
        resolve(null);
        return;
      }
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains("settings")) {
            db.createObjectStore("settings", { keyPath: "id" });
          }
          if (!db.objectStoreNames.contains("wishes")) {
            db.createObjectStore("wishes", { keyPath: "id", autoIncrement: true });
          }
          if (!db.objectStoreNames.contains("progress")) {
            db.createObjectStore("progress", { keyPath: "page" });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return dbPromise;
  }

  async function idbGet(storeName, key) {
    const db = await openDB();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, "readonly");
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async function idbGetAll(storeName) {
    const db = await openDB();
    if (!db) return [];
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, "readonly");
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  async function idbPut(storeName, value) {
    const db = await openDB();
    if (!db) return value;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, "readwrite");
        const req = tx.objectStore(storeName).put(value);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async function idbDelete(storeName, key) {
    const db = await openDB();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, "readwrite");
        const req = tx.objectStore(storeName).delete(key);
        req.onsuccess = () => resolve(true);
        req.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  // Decode optional shared URL hash (#share=base64) so a customized link works on her phone too!
  function readSharePayload() {
    try {
      const hash = window.location.hash || "";
      const match = hash.match(/share=([^&]+)/);
      if (!match) return null;
      const json = decodeURIComponent(escape(atob(decodeURIComponent(match[1]))));
      const parsed = JSON.parse(json);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }

  async function getConfig() {
    const base = Object.assign({}, window.NY_DEFAULT_CONFIG || {});
    let saved = null;
    try {
      const row = await idbGet("settings", "customConfig");
      if (row && row.data) saved = row.data;
    } catch {}
    if (!saved) {
      try {
        const raw = localStorage.getItem(LS_PREFIX + "config");
        if (raw) saved = JSON.parse(raw);
      } catch {}
    }
    const shared = readSharePayload();
    // If opened with a share link, persist it cleanly in her browser DB
    if (shared) {
      await saveConfig(Object.assign({}, base, saved || {}, shared));
      return Object.assign({}, base, saved || {}, shared);
    }
    return Object.assign({}, base, saved || {});
  }

  async function saveConfig(newConfig) {
    const merged = Object.assign({}, window.NY_DEFAULT_CONFIG || {}, newConfig);
    try {
      localStorage.setItem(LS_PREFIX + "config", JSON.stringify(merged));
    } catch {}
    await idbPut("settings", { id: "customConfig", data: merged, updatedAt: Date.now() });
    return merged;
  }

  async function resetConfig() {
    try {
      localStorage.removeItem(LS_PREFIX + "config");
    } catch {}
    await idbDelete("settings", "customConfig");
    return Object.assign({}, window.NY_DEFAULT_CONFIG || {});
  }

  function encodeShareLink(config) {
    const payload = {
      herName: config.herName,
      yourName: config.yourName,
      heroTitle: config.heroTitle,
      heroSubtitle: config.heroSubtitle,
      loveLetterTitle: config.loveLetterTitle,
      loveLetterBody: config.loveLetterBody,
      loveLetterSignoff: config.loveLetterSignoff,
      gardenSkyMessage: config.gardenSkyMessage,
      bouquetTagTitle: config.bouquetTagTitle,
      bouquetTagMessage: config.bouquetTagMessage
    };
    const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
    const url = new URL(window.location.href);
    url.pathname = url.pathname.replace(/[^/]*$/, "index.html");
    url.hash = "share=" + encodeURIComponent(b64);
    return url.toString();
  }

  async function getWishes() {
    const rows = await idbGetAll("wishes");
    if (rows.length > 0) return rows.sort((a, b) => b.createdAt - a.createdAt);
    try {
      const raw = localStorage.getItem(LS_PREFIX + "wishes");
      if (raw) return JSON.parse(raw);
    } catch {}
    return [];
  }

  async function addWish(text, author = "Us", color = "gold") {
    const wish = {
      text: text.trim(),
      author: author.trim() || "Us",
      color,
      createdAt: Date.now()
    };
    const id = await idbPut("wishes", wish);
    if (id != null) wish.id = id;
    else wish.id = Date.now();
    try {
      const current = await getWishes();
      if (!current.some((w) => w.id === wish.id)) current.unshift(wish);
      localStorage.setItem(LS_PREFIX + "wishes", JSON.stringify(current));
    } catch {}
    return wish;
  }

  async function deleteWish(id) {
    await idbDelete("wishes", id);
    try {
      const raw = localStorage.getItem(LS_PREFIX + "wishes");
      if (raw) {
        const filtered = JSON.parse(raw).filter((w) => w.id !== id);
        localStorage.setItem(LS_PREFIX + "wishes", JSON.stringify(filtered));
      }
    } catch {}
  }

  async function markVisited(page) {
    const entry = { page, visitedAt: Date.now() };
    await idbPut("progress", entry);
    try {
      const raw = JSON.parse(localStorage.getItem(LS_PREFIX + "progress") || "{}");
      raw[page] = Date.now();
      localStorage.setItem(LS_PREFIX + "progress", JSON.stringify(raw));
    } catch {}
  }

  async function getVisited() {
    const rows = await idbGetAll("progress");
    const map = {};
    rows.forEach((r) => {
      map[r.page] = r.visitedAt;
    });
    try {
      const raw = JSON.parse(localStorage.getItem(LS_PREFIX + "progress") || "{}");
      Object.assign(map, raw);
    } catch {}
    return map;
  }

  window.NYDB = {
    getConfig,
    saveConfig,
    resetConfig,
    encodeShareLink,
    getWishes,
    addWish,
    deleteWish,
    markVisited,
    getVisited
  };
})();
