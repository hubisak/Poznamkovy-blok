// Online poznamkovy blok – cisty JS, DOM, udalosti, formulare, podminky, classList/style
(() => {
  // --- DOM ---
  // nacteni prvku z HTML, abychom s nimi mohli pracovat v JS
  const loginView = document.querySelector("#loginView");
  const appView = document.querySelector("#appView");

  const loginForm = document.querySelector("#loginForm");
  const usernameInput = document.querySelector("#username");
  const passwordInput = document.querySelector("#password");
  const loginError = document.querySelector("#loginError");

  const userLabel = document.querySelector("#userLabel");
  const logoutBtn = document.querySelector("#logoutBtn");
  const themeToggle = document.querySelector("#themeToggle");

  const noteForm = document.querySelector("#noteForm");
  const noteTitle = document.querySelector("#noteTitle");
  const noteBody = document.querySelector("#noteBody");
  const noteTags = document.querySelector("#noteTags");
  const noteColor = document.querySelector("#noteColor");

  const searchInput = document.querySelector("#searchInput");
  const showHidden = document.querySelector("#showHidden");
  const onlyPinned = document.querySelector("#onlyPinned");

  const notesList = document.querySelector("#notesList");
  const stats = document.querySelector("#stats");
  const toast = document.querySelector("#toast");

  // --- State ---
  // promenne aplikace (kdo je prihlaseny, seznam poznamek, timery)
  let currentUser = null;
  let notes = [];
  let toastTimer = null;
  let draftTimer = null;

  // --- Storage helpers ---
  // klice pro localStorage (ulozeni prihlaseni, tematu, poznamek, draftu)
  const sessionKey = "npb_session_user";
  const themeKey = "npb_theme";

  // vytvori unikatni klic pro poznamky konkretniho uzivatele
  function notesKeyForUser(user) {
    return `npb_notes_${user}`;
  }

  // vytvori unikatni klic pro draft konkretniho uzivatele
  function draftKeyForUser(user) {
    return `npb_draft_${user}`;
  }

  // nacte poznamky z localStorage (pokud neni user, vrati prazdne pole)
  function loadNotes() {
    if (!currentUser) return [];
    const raw = localStorage.getItem(notesKeyForUser(currentUser));
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  // ulozi aktualni pole notes do localStorage
  function saveNotes() {
    if (!currentUser) return;
    localStorage.setItem(notesKeyForUser(currentUser), JSON.stringify(notes));
  }

  // ulozi rozpracovanou poznamku (draft) s debounce, aby se neukladalo moc casto
  function saveDraftSoon() {
    if (!currentUser) return;

    // debounce: zrus predchozi cekani a nastav nove
    if (draftTimer) clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      const draft = {
        title: noteTitle.value.trim(),
        body: noteBody.value.trim(),
        tags: noteTags.value.trim(),
        color: noteColor.value
      };
      localStorage.setItem(draftKeyForUser(currentUser), JSON.stringify(draft));
    }, 250);
  }

  // nacte draft z localStorage a vyplni formular (pokud existuje)
  function loadDraft() {
    if (!currentUser) return;
    const raw = localStorage.getItem(draftKeyForUser(currentUser));
    if (!raw) return;

    try {
      const d = JSON.parse(raw);
      if (d && typeof d === "object") {
        if (typeof d.title === "string") noteTitle.value = d.title;
        if (typeof d.body === "string") noteBody.value = d.body;
        if (typeof d.tags === "string") noteTags.value = d.tags;
        if (typeof d.color === "string") noteColor.value = d.color;
      }
    } catch {
      // kdyz je JSON rozbity, ignorujeme
    }
  }

  // --- UI helpers ---
  // zobrazí kratkou hlasku dole (toast) a po chvili ji skryje
  function showToast(message, type = "info") {
    toast.textContent = message;

    // ukazka prace se style (zmena barvy podle typu)
    if (type === "ok") toast.style.borderColor = "rgba(74, 222, 128, .45)";
    else if (type === "danger") toast.style.borderColor = "rgba(255, 77, 109, .55)";
    else toast.style.borderColor = "";

    toast.classList.remove("hidden");

    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.add("hidden");
    }, 1800);
  }

  // prepina mezi login obrazovkou a aplikaci
  function setView(isLoggedIn) {
    if (isLoggedIn) {
      loginView.classList.add("hidden");
      appView.classList.remove("hidden");
    } else {
      appView.classList.add("hidden");
      loginView.classList.remove("hidden");
    }
  }

  // formatuje datum z timestampu na hezky text
  function formatDate(ts) {
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  // rozbije tagy podle carky, oreze mezery, vyhodi prazdne, max 8
  function parseTags(str) {
    return str
      .split(",")
      .map(s => s.trim())
      .filter(Boolean)
      .slice(0, 8);
  }

  // prevede jmeno barvy na CSS promennou (pro border-left)
  function getAccentVar(color) {
    const map = {
      slate: "var(--slate)",
      blue: "var(--blue)",
      green: "var(--green)",
      amber: "var(--amber)",
      pink: "var(--pink)",
      violet: "var(--violet)",
      yellow: "var(--amber)",
      red: "var(--danger)"
    };
    return map[color] || "var(--slate)";
  }

  // --- Notes logic ---
  // vytvori objekt poznamky (id, obsah, stav pinned/hidden, datum)
  function createNoteObject({ title, body, tags, color }) {
    return {
      id: `${Date.now()}_${Math.random().toString(16).slice(2)}`,
      title,
      body,
      tags,
      color,
      pinned: false,
      hidden: false,
      createdAt: Date.now()
    };
  }

  // prida poznamku, ulozi a prekresli seznam
  function addNote(noteObj) {
    notes.unshift(noteObj);
    saveNotes();
    renderNotes();
  }

  // smaze poznamku podle id, ulozi a prekresli
  function deleteNote(noteId) {
    notes = notes.filter(n => n.id !== noteId);
    saveNotes();
    renderNotes();
  }

  // prepne hidden true/false a prekresli
  function toggleHidden(noteId) {
    const n = notes.find(x => x.id === noteId);
    if (!n) return;
    n.hidden = !n.hidden;
    saveNotes();
    renderNotes();
  }

  // prepne pinned true/false a prekresli
  function togglePinned(noteId) {
    const n = notes.find(x => x.id === noteId);
    if (!n) return;
    n.pinned = !n.pinned;
    saveNotes();
    renderNotes();
  }

  // vrati seznam poznamek podle filtru (vyhledavani, skryte, pinned) a seradi pinned nahoru
  function filteredNotes() {
    const q = searchInput.value.trim().toLowerCase();
    const allowHidden = showHidden.checked;
    const pinnedOnly = onlyPinned.checked;

    let list = notes.slice();

    // serazeni: pinned prvni, pak nejnovesi
    list.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.createdAt - a.createdAt;
    });

    // filtrovani podle stavu a vyhledavani
    list = list.filter(n => {
      if (!allowHidden && n.hidden) return false;
      if (pinnedOnly && !n.pinned) return false;

      if (!q) return true;

      const inTitle = n.title.toLowerCase().includes(q);
      const inBody = n.body.toLowerCase().includes(q);
      const inTags = (n.tags || []).join(",").toLowerCase().includes(q);

      return inTitle || inBody || inTags;
    });

    return list;
  }

  // prepocita statistiky a vypise je do panelu
  function updateStats() {
    const total = notes.length;
    const pinned = notes.filter(n => n.pinned).length;
    const hiddenCount = notes.filter(n => n.hidden).length;

    stats.innerHTML = `
      <span>Celkem: <b>${total}</b></span>
      <span>Připnuté: <b>${pinned}</b></span>
      <span>Skryté: <b>${hiddenCount}</b></span>
    `;
  }

  // kdyz nejsou poznamky, vykresli informacni karticku
  function renderEmpty() {
    const box = document.createElement("div");
    box.className = "card note";
    box.style.borderLeft = `6px solid rgba(255,255,255,.18)`;

    const h = document.createElement("h4");
    h.className = "noteTitle";
    h.textContent = "Zatím tu nic není";

    const p = document.createElement("p");
    p.className = "noteMeta";
    p.textContent = "Vytvoř první poznámku vlevo. Tip: Ctrl + Enter uloží poznámku rychle.";

    box.appendChild(h);
    box.appendChild(p);
    notesList.appendChild(box);
  }

  // vytvori jednu poznamku jako DOM element (createElement + appendChild)
  function createNoteElement(note) {
    const card = document.createElement("article");
    card.className = "card note";
    card.dataset.noteId = note.id;

    // barva pruhu vlevo podle vybrane barvy
    card.style.borderLeft = `6px solid ${getAccentVar(note.color)}`;

    // stav pinned/hidden se resi tridami
    if (note.pinned) card.classList.add("pinned");
    if (note.hidden) card.classList.add("hiddenNote");

    // header
    const header = document.createElement("div");
    header.className = "noteHeader";

    const left = document.createElement("div");

    const title = document.createElement("h4");
    title.className = "noteTitle";
    title.textContent = note.title;

    const meta = document.createElement("div");
    meta.className = "noteMeta";
    meta.textContent = `Vytvořeno: ${formatDate(note.createdAt)}`;

    left.appendChild(title);
    left.appendChild(meta);

    const right = document.createElement("div");
    if (note.pinned) {
      const badge = document.createElement("span");
      badge.className = "pinBadge";
      badge.textContent = "📌 připnuto";
      right.appendChild(badge);
    }

    header.appendChild(left);
    header.appendChild(right);

    // body
    const body = document.createElement("p");
    body.className = "noteBody";
    body.textContent = note.body;

    // placeholder pro hidden rezim (text se schova pres CSS tridu hiddenNote)
    const hiddenPh = document.createElement("div");
    hiddenPh.className = "hiddenPlaceholder";
    hiddenPh.textContent = "Poznámka je skrytá. Klikni na „Zobrazit“.";

    // tags
    const tagsWrap = document.createElement("div");
    tagsWrap.className = "tags";
    if (note.tags && note.tags.length) {
      note.tags.forEach(t => {
        const tag = document.createElement("span");
        tag.className = "tag";
        tag.textContent = `#${t}`;
        tagsWrap.appendChild(tag);
      });
    }

    // actions (tlacitka pro skryt/pin/smazat)
    const actions = document.createElement("div");
    actions.className = "noteActions";

    const btnHide = document.createElement("button");
    btnHide.className = "btn";
    btnHide.type = "button";
    btnHide.dataset.action = "toggleHidden";
    btnHide.textContent = note.hidden ? "Zobrazit" : "Skrýt";

    const btnPin = document.createElement("button");
    btnPin.className = "btn";
    btnPin.type = "button";
    btnPin.dataset.action = "togglePinned";
    btnPin.textContent = note.pinned ? "Odepnout" : "Připnout";

    const btnDel = document.createElement("button");
    btnDel.className = "btn danger";
    btnDel.type = "button";
    btnDel.dataset.action = "delete";
    btnDel.textContent = "Smazat";

    actions.appendChild(btnHide);
    actions.appendChild(btnPin);
    actions.appendChild(btnDel);

    // slozeni cele karticky
    card.appendChild(header);
    card.appendChild(body);
    card.appendChild(hiddenPh);
    if (note.tags && note.tags.length) card.appendChild(tagsWrap);
    card.appendChild(actions);

    return card;
  }

  // vykresli cely seznam poznamek podle filtru
  function renderNotes() {
    notesList.innerHTML = "";
    updateStats();

    const list = filteredNotes();

    if (list.length === 0) {
      renderEmpty();
      return;
    }

    list.forEach(n => {
      const el = createNoteElement(n);
      notesList.appendChild(el);
    });
  }

  // --- Auth ---
  // prihlaseni: nastavi currentUser, nacte poznamky, prepne view, vykresli
  function login(user) {
    currentUser = user;
    localStorage.setItem(sessionKey, currentUser);

    userLabel.textContent = currentUser;
    notes = loadNotes();
    setView(true);
    loadDraft();
    renderNotes();

    showToast(`Přihlášen jako ${currentUser}`, "ok");
  }

  // odhlaseni: vymaze session a vrati aplikaci na login
  function logout() {
    currentUser = null;
    notes = [];

    localStorage.removeItem(sessionKey);
    setView(false);

    usernameInput.value = "";
    passwordInput.value = "";
    loginError.textContent = "";
    loginError.classList.add("hidden");

    showToast("Odhlášeno", "info");
  }

  // --- Theme ---
  // nastavi light/dark pomoci classList a ulozi do localStorage
  function applyTheme(theme) {
    if (theme === "light") {
      document.body.classList.add("light");
      themeToggle.textContent = "☀️";
    } else {
      document.body.classList.remove("light");
      themeToggle.textContent = "🌙";
    }
    localStorage.setItem(themeKey, theme);
  }

  // prepinac tematu
  function toggleTheme() {
    const isLight = document.body.classList.contains("light");
    applyTheme(isLight ? "dark" : "light");
  }

  // --- Events ---
  // submit login formulare: overeni a zavolani login()
  loginForm.addEventListener("submit", (e) => {
    e.preventDefault();

    const u = usernameInput.value.trim();
    const p = passwordInput.value.trim();

    // if podminka: kdyz chybi udaje, zobraz chybu
    if (!u || !p) {
      loginError.textContent = "Vyplň uživatelské jméno i heslo.";
      loginError.classList.remove("hidden");
      showToast("Chybí údaje pro přihlášení", "danger");
      return;
    }

    loginError.classList.add("hidden");
    login(u);
  });

  // klik na odhlaseni
  logoutBtn.addEventListener("click", () => logout());

  // klik na prepinac tematu
  themeToggle.addEventListener("click", () => toggleTheme());

  // submit formulare nove poznamky: vytvorit a ulozit poznamku
  noteForm.addEventListener("submit", (e) => {
    e.preventDefault();

    if (!currentUser) {
      showToast("Nejsi přihlášen.", "danger");
      return;
    }

    const title = noteTitle.value.trim();
    const body = noteBody.value.trim();
    const tags = parseTags(noteTags.value.trim());
    const color = noteColor.value;

    if (!title || !body) {
      showToast("Nadpis i text jsou povinné.", "danger");
      return;
    }

    const note = createNoteObject({ title, body, tags, color });
    addNote(note);

    // vycisteni formulare po ulozeni
    noteTitle.value = "";
    noteBody.value = "";
    noteTags.value = "";
    noteColor.value = "slate";

    // smaz draft po ulozeni
    localStorage.removeItem(draftKeyForUser(currentUser));
    showToast("Poznámka uložena ✅", "ok");
  });

  // klavesova zkratka: Ctrl+Enter ulozi poznamku
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.key === "Enter") {
      if (!appView.classList.contains("hidden")) {
        noteForm.requestSubmit();
      }
    }
  });

  // autosave draft pri psani
  noteTitle.addEventListener("input", saveDraftSoon);
  noteBody.addEventListener("input", saveDraftSoon);
  noteTags.addEventListener("input", saveDraftSoon);
  noteColor.addEventListener("change", saveDraftSoon);

  // filtry: pri zmene prekresli seznam
  searchInput.addEventListener("input", () => renderNotes());
  showHidden.addEventListener("change", () => renderNotes());
  onlyPinned.addEventListener("change", () => renderNotes());

  // event delegation: jeden listener na notesList obslouzi kliky na tlacitka uvnitr karet
  notesList.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;

    const card = e.target.closest("[data-note-id]");
    if (!card) return;

    const id = card.dataset.noteId;
    const action = btn.dataset.action;

    if (action === "delete") {
      deleteNote(id);
      showToast("Poznámka smazána", "ok");
      return;
    }

    if (action === "toggleHidden") {
      toggleHidden(id);
      showToast("Změna skrytí hotová", "info");
      return;
    }

    if (action === "togglePinned") {
      togglePinned(id);
      showToast("Změna připnutí hotová", "info");
      return;
    }
  });

  // --- Init ---
  // pri startu: nacti theme a pripadne auto-login ze session
  function init() {
    const savedTheme = localStorage.getItem(themeKey) || "dark";
    applyTheme(savedTheme);

    const savedUser = localStorage.getItem(sessionKey);
    if (savedUser) {
      login(savedUser);
    } else {
      setView(false);
    }
  }

  init();
})();