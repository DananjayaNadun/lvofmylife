/**
 * Shared Navigation, Soundscape Synthesizer, Chapter Progress, and Creator Mode
 */
(function () {
  const PAGES = [
    { id: "home", href: "index.html", label: "Midnight Hub" },
    { id: "fireworks", href: "fireworks.html", label: "I. Fireworks" },
    { id: "garden", href: "garden.html", label: "II. Garden" },
    { id: "bouquet", href: "bouquet.html", label: "III. Bouquet" },
    { id: "lanterns", href: "lanterns.html", label: "IV. Wishes" }
  ];

  let audioCtx = null;
  let musicGain = null;
  let musicRunning = false;
  let musicTimer = null;
  let musicPaused = false;
  try { musicPaused = localStorage.getItem("ny-music-paused") === "1"; } catch {}

  function initMusicControl() {
    if (document.getElementById("nyMusicToggle")) return;
    const button = document.createElement("button");
    button.id = "nyMusicToggle";
    button.type = "button";
    button.className = "ny-music-toggle";
    function updateButton() {
      button.innerHTML = musicPaused
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4.8c0-.8.9-1.3 1.6-.8l11 7.2c.6.4.6 1.2 0 1.6L9.6 20c-.7.5-1.6 0-1.6-.8z"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="4" width="4" height="16" rx="1.8"/><rect x="13.5" y="4" width="4" height="16" rx="1.8"/></svg>';
      button.setAttribute("aria-label", musicPaused ? "Play background music" : "Pause background music");
      button.setAttribute("aria-pressed", String(musicPaused));
      button.title = musicPaused ? "Play background music" : "Pause background music";
    }
    button.addEventListener("click", () => {
      musicPaused = !musicPaused;
      try { localStorage.setItem("ny-music-paused", musicPaused ? "1" : "0"); } catch {}
      if (musicPaused) stopMusic();
      else startMusic();
      updateButton();
    });
    updateButton();
    document.body.appendChild(button);
  }

  function showToast(msg) {
    let toast = document.querySelector(".ny-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "ny-toast";
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toast._tid);
    toast._tid = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  // Gentle procedural music-box & warm pad synthesizer (100% offline/no external MP3s)
  function startMusic() {
    if (musicPaused || musicRunning) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) {
      showToast("Audio not supported in this browser");
      return;
    }
    if (!audioCtx) audioCtx = new AudioContext();
    if (audioCtx.state === "suspended") {
      audioCtx.resume().then(() => {
        if (audioCtx.state === "running") startMusic();
      }).catch(() => {});
      return;
    }
    if (!musicGain) {
      musicGain = audioCtx.createGain();
      musicGain.connect(audioCtx.destination);
    }
    musicGain.gain.setTargetAtTime(1, audioCtx.currentTime, 0.02);
    musicRunning = true;

    // Warm romantic pentatonic progression (C maj9 -> Am9 -> F maj7 -> G6)
    const chords = [
      [261.63, 329.63, 392.0, 493.88, 587.33],
      [220.0, 261.63, 329.63, 392.0, 493.88],
      [174.61, 261.63, 329.63, 440.0, 523.25],
      [196.0, 293.66, 392.0, 493.88, 587.33]
    ];
    let step = 0;

    function playNote(freq, delay, dur, gainVal) {
      if (!audioCtx || !musicRunning) return;
      const now = audioCtx.currentTime + delay;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(musicGain);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    }

    function tick() {
      if (!musicRunning) return;
      const chord = chords[step % chords.length];
      chord.forEach((f, idx) => {
        playNote(f, idx * 0.28, 3.2, 0.022);
      });
      // Sparkle melody note
      const hi = chord[Math.floor(Math.random() * chord.length)] * 2;
      playNote(hi, 1.35, 2.4, 0.014);
      step++;
      musicTimer = setTimeout(tick, 3200);
    }
    tick();
  }

  function stopMusic(btn) {
    musicRunning = false;
    clearTimeout(musicTimer);
    if (musicGain && audioCtx) {
      musicGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.02);
    }
    if (btn) {
      btn.classList.remove("playing");
      btn.innerHTML = "♪ Sound";
    }
  }

  function buildNav(currentPageId, visitedMap) {
    const nav = document.createElement("nav");
    nav.className = "ny-nav";
    nav.setAttribute("aria-label", "Chapters");

    const linksWrap = document.createElement("div");
    linksWrap.className = "ny-nav-links";
    PAGES.forEach((p) => {
      const a = document.createElement("a");
      a.href = p.href;
      a.className = "ny-nav-link";
      if (p.id === currentPageId) a.classList.add("active");
      if (visitedMap[p.id]) a.classList.add("is-visited");
      a.innerHTML = `<span>${p.label}</span><span class="visited-dot" title="Visited"></span>`;
      linksWrap.appendChild(a);
    });
    nav.appendChild(linksWrap);

    document.body.prepend(nav);
  }

  async function openCustomizeModal() {
    let backdrop = document.getElementById("nyCustomizeBackdrop");
    if (!backdrop) {
      backdrop = document.createElement("div");
      backdrop.id = "nyCustomizeBackdrop";
      backdrop.className = "ny-modal-backdrop";
      backdrop.innerHTML = `
        <div class="ny-modal" role="dialog" aria-modal="true" aria-label="Customize 2027 Gift">
          <h2>Personalize Your 2027 Gift</h2>
          <p class="ny-modal-lead">
            Saved in your browser's Chrome IndexedDB. Use <strong>Copy Shareable Link</strong> after saving to send your personalized version directly to her, or <strong>Download config.js</strong> to bake it into Vercel permanently.
          </p>
          <div class="ny-modal-grid">
            <div class="ny-field">
              <label for="cfgHerName">Her Name</label>
              <input id="cfgHerName" type="text" placeholder="e.g., Emma" />
            </div>
            <div class="ny-field">
              <label for="cfgYourName">Your Name (Sign-off)</label>
              <input id="cfgYourName" type="text" placeholder="e.g., Alex" />
            </div>
          </div>
          <div class="ny-field">
            <label for="cfgHeroTitle">Main Midnight Headline</label>
            <input id="cfgHeroTitle" type="text" />
          </div>
          <div class="ny-field">
            <label for="cfgLetterBody">Love Letter Paragraphs (separate paragraphs with a blank line)</label>
            <textarea id="cfgLetterBody" rows="5"></textarea>
          </div>
          <div class="ny-modal-grid">
            <div class="ny-field">
              <label for="cfgSkyMsg">Garden Firefly Sky Text (Page II)</label>
              <input id="cfgSkyMsg" type="text" placeholder="for you" />
            </div>
            <div class="ny-field">
              <label for="cfgBouquetTitle">Bouquet Ribbon Card Title (Page III)</label>
              <input id="cfgBouquetTitle" type="text" />
            </div>
          </div>
          <div class="ny-field">
            <label for="cfgBouquetMsg">Bouquet Ribbon Card Message (Page III)</label>
            <textarea id="cfgBouquetMsg" rows="2"></textarea>
          </div>
          <div class="ny-modal-actions">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn-primary" id="cfgSaveBtn">Save Changes</button>
              <button type="button" class="btn-ghost" id="cfgShareBtn">Copy Shareable Link</button>
              <button type="button" class="btn-ghost" id="cfgExportBtn">Download config.js</button>
            </div>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn-ghost" id="cfgResetBtn">Reset</button>
              <button type="button" class="btn-ghost" id="cfgCloseBtn">Close</button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);

      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) backdrop.classList.remove("open");
      });
      backdrop.querySelector("#cfgCloseBtn").addEventListener("click", () => {
        backdrop.classList.remove("open");
      });

      backdrop.querySelector("#cfgSaveBtn").addEventListener("click", async () => {
        const current = await window.NYDB.getConfig();
        const updated = collectModalValues(current);
        await window.NYDB.saveConfig(updated);
        window.dispatchEvent(new CustomEvent("ny-config-updated", { detail: updated }));
        showToast("Saved to browser database!");
        backdrop.classList.remove("open");
      });

      backdrop.querySelector("#cfgShareBtn").addEventListener("click", async () => {
        const current = await window.NYDB.getConfig();
        const updated = collectModalValues(current);
        await window.NYDB.saveConfig(updated);
        window.dispatchEvent(new CustomEvent("ny-config-updated", { detail: updated }));
        const link = window.NYDB.encodeShareLink(updated);
        try {
          await navigator.clipboard.writeText(link);
          showToast("Personalized link copied to clipboard!");
        } catch {
          prompt("Copy this personalized link for her:", link);
        }
      });

      backdrop.querySelector("#cfgExportBtn").addEventListener("click", async () => {
        const current = await window.NYDB.getConfig();
        const updated = collectModalValues(current);
        const content = `window.NY_DEFAULT_CONFIG = ${JSON.stringify(updated, null, 2)};\n`;
        const blob = new Blob([content], { type: "application/javascript" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "config.js";
        a.click();
        URL.revokeObjectURL(a.href);
        showToast("Downloaded config.js — replace js/config.js before deploying!");
      });

      backdrop.querySelector("#cfgResetBtn").addEventListener("click", async () => {
        const def = await window.NYDB.resetConfig();
        populateModal(def);
        window.dispatchEvent(new CustomEvent("ny-config-updated", { detail: def }));
        showToast("Reset to default template");
      });
    }

    const cfg = await window.NYDB.getConfig();
    populateModal(cfg);
    backdrop.classList.add("open");
  }

  function populateModal(cfg) {
    document.getElementById("cfgHerName").value = cfg.herName || "";
    document.getElementById("cfgYourName").value = cfg.yourName || "";
    document.getElementById("cfgHeroTitle").value = cfg.heroTitle || "";
    document.getElementById("cfgLetterBody").value = (cfg.loveLetterBody || []).join("\n\n");
    document.getElementById("cfgSkyMsg").value = cfg.gardenSkyMessage || "for you";
    document.getElementById("cfgBouquetTitle").value = cfg.bouquetTagTitle || "";
    document.getElementById("cfgBouquetMsg").value = cfg.bouquetTagMessage || "";
  }

  function collectModalValues(base) {
    const rawParas = document.getElementById("cfgLetterBody").value
      .split(/\n\s*\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    return Object.assign({}, base, {
      herName: document.getElementById("cfgHerName").value.trim() || "My Love",
      yourName: document.getElementById("cfgYourName").value.trim() || "Yours Forever",
      heroTitle: document.getElementById("cfgHeroTitle").value.trim() || "Happy New Year 2027",
      loveLetterBody: rawParas.length ? rawParas : base.loveLetterBody,
      gardenSkyMessage: document.getElementById("cfgSkyMsg").value.trim() || "for you",
      bouquetTagTitle: document.getElementById("cfgBouquetTitle").value.trim() || base.bouquetTagTitle,
      bouquetTagMessage: document.getElementById("cfgBouquetMsg").value.trim() || base.bouquetTagMessage
    });
  }

  async function initShared(pageId) {
    const combined = window.parent !== window && new URLSearchParams(location.search).get("combined") === "1";
    if (combined) {
      document.documentElement.classList.add("combined-page");
      document.addEventListener("click", (event) => {
        const link = event.target.closest("a[href]");
        if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || link.target) return;
        const destination = PAGES.find((page) => {
          const url = new URL(link.href, location.href);
          return url.protocol === location.protocol && url.host === location.host &&
            url.pathname.slice(0, url.pathname.lastIndexOf("/") + 1) + page.href === url.pathname &&
            url.pathname.slice(0, url.pathname.lastIndexOf("/") + 1) === location.pathname.slice(0, location.pathname.lastIndexOf("/") + 1);
        });
        if (!destination) return;
        event.preventDefault();
        window.parent.postMessage({ type: "newyear:navigate", page: destination.id }, "*");
      });
    }
    // Browsers may require a first interaction before allowing audio.
    if (!combined) {
      initMusicControl();
      startMusic();
      document.addEventListener("pointerdown", startMusic, { once: true });
      document.addEventListener("keydown", startMusic, { once: true });
    } else {
      document.addEventListener("pointerdown", () => window.parent.postMessage({type:"newyear:interact"}, "*"));
      document.addEventListener("keydown", () => window.parent.postMessage({type:"newyear:interact"}, "*"));
    }
    if (window.NYDB) {
      await window.NYDB.markVisited(pageId);
      const visited = await window.NYDB.getVisited();
      if (!combined) buildNav(pageId, visited);
      return await window.NYDB.getConfig();
    }
    if (!combined) buildNav(pageId, {});
    return window.NY_DEFAULT_CONFIG || {};
  }

  window.NYShared = {
    initShared,
    startMusic,
    initMusicControl,
    showToast,
    openCustomizeModal
  };
})();
