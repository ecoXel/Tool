/* Persistance locale, IndexedDB, fichier partage (File System Access) */
  // ── Persistance locale (localStorage) : le poste de travail au quotidien ──
  // On bosse toujours en local d'abord (rapide, aucune permission navigateur à gérer) ; le
  // fichier CSV partagé n'est lu/écrit que sur action explicite ("Charger"/"Enregistrer").
  const LS_KEY = 'chiffrage-demandes-v1';
  function persistLocal() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(demandes)); } catch (e) { console.error('localStorage indisponible', e); }
  }
  function loadLocal() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) { return []; }
  }
  function commitLocal() {
    persistLocal();
    renderDemandesTable();
  }

  // ── IndexedDB : mémorise le FileSystemFileHandle d'une session à l'autre ──
  const IDB_NAME = 'chiffrage-demandes-db';
  const IDB_STORE = 'handles';
  function idbOpen() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function idbSave(key, value) {
    try {
      const db = await idbOpen();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(value, key);
        tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
      });
    } catch (e) { console.error('idbSave', e); }
  }
  async function idbLoad(key) {
    try {
      const db = await idbOpen();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch (e) { return null; }
  }

  // ── Connexion / lecture / écriture du fichier (File System Access API) ──
  function setFileStatus(msg) {
    const el = document.getElementById('file-status-text');
    if (el) el.textContent = msg;
  }

  async function verifyPermission(handle, forWrite) {
    const opts = { mode: forWrite ? 'readwrite' : 'read' };
    if ((await handle.queryPermission(opts)) === 'granted') return true;
    if ((await handle.requestPermission(opts)) === 'granted') return true;
    return false;
  }

  function updateFileButtons() {
    if (!fileApiSupported) return; // le mode fallback gère ses propres boutons
    const connected = !!fileHandle;
    document.getElementById('btn-reload-file').classList.toggle('hidden', !connected);
    document.getElementById('btn-reload-quick').classList.toggle('hidden', !connected);
    document.getElementById('btn-save-file').classList.toggle('hidden', !connected);
  }

  // On choisit le DOSSIER (et plus seulement le fichier) : c'est ce qui permet de lire la
  // boîte d'arrivée IA et d'écrire l'historique IA à côté du CSV.
  async function connectFile() {
    try {
      const dir = await window.showDirectoryPicker({ mode: 'readwrite' });
      const csvNames = [];
      for await (const [name, h] of dir.entries()) {
        if (h.kind === 'file' && /\.csv$/i.test(name) && name !== OLD_HISTORY_FILE) csvNames.push(name);
      }
      let name;
      if (csvNames.length === 1) {
        name = csvNames[0];
      } else if (csvNames.length > 1) {
        const answer = prompt('Plusieurs fichiers CSV dans ce dossier. Lequel contient les chiffrages ? (numéro)\n' + csvNames.map((n, i) => (i + 1) + '. ' + n).join('\n'), '1');
        const idx = parseInt(answer, 10) - 1;
        if (!(idx >= 0 && idx < csvNames.length)) return;
        name = csvNames[idx];
      } else {
        if (!confirm('Aucun fichier CSV dans ce dossier. Créer « ' + DEFAULT_CSV_NAME + ' » ?')) return;
        name = DEFAULT_CSV_NAME;
      }
      dirHandle = dir;
      csvFileName = name;
      fileHandle = await dir.getFileHandle(name, { create: true });
      await idbSave('dir', dir);
      await idbSave('csvName', name);
      document.getElementById('btn-reconnect-file').classList.add('hidden');
      updateFileButtons();
      await loadFromFileHandle();
    } catch (e) {
      if (e.name !== 'AbortError') { console.error(e); setFileStatus('Erreur à l’ouverture du dossier : ' + e.message); }
    }
  }

  // Dossier mémorisé et autorisé : récupère le CSV dedans (sans le recréer s'il a disparu).
  async function attachCsvFromDir() {
    try {
      fileHandle = await dirHandle.getFileHandle(csvFileName);
      return true;
    } catch (e) {
      fileHandle = null;
      setFileStatus('« ' + csvFileName + ' » introuvable dans le dossier « ' + dirHandle.name + ' ». Clique "Choisir le dossier partagé…".');
      return false;
    }
  }

  async function reconnectFile() {
    if (dirHandle) {
      if (await verifyPermission(dirHandle, true)) {
        document.getElementById('btn-reconnect-file').classList.add('hidden');
        if (await attachCsvFromDir()) { updateFileButtons(); await loadFromFileHandle(); }
      } else {
        setFileStatus('Permission refusée pour le dossier "' + dirHandle.name + '".');
      }
      return;
    }
    if (!fileHandle) return;
    const perm = await verifyPermission(fileHandle, true);
    if (perm) {
      document.getElementById('btn-reconnect-file').classList.add('hidden');
      await loadFromFileHandle();
    } else {
      setFileStatus('Permission refusée pour "' + fileHandle.name + '".');
    }
  }

  // ── "Charger depuis le fichier" (action explicite) : fusionne le contenu du fichier partagé
  // avec notre travail local en attente, sans jamais écraser une modif locale pas encore publiée.
  async function loadFromFileHandle() {
    if (!fileHandle) return;
    const already = (await fileHandle.queryPermission({ mode: 'readwrite' })) === 'granted';
    if (!already) {
      setFileStatus('Fichier "' + fileHandle.name + '" mémorisé : clique sur "Reconnecter" pour redonner l’accès.');
      document.getElementById('btn-reconnect-file').classList.remove('hidden');
      return;
    }
    try {
      const file = await fileHandle.getFile();
      const text = await file.text();
      const fileRows = text.trim() ? rowsFromCSVText(text) : [];
      demandes = buildMergedForSave(fileRows);
      persistLocal();
      setFileStatus('Chargé depuis ' + fileHandle.name + ' : ' + demandes.length + ' demande(s).');
      renderDemandesTable();
      await refreshInboxCount();
    } catch (e) {
      console.error(e);
      setFileStatus('Impossible de lire le fichier : ' + e.message);
      showToast('Impossible de lire le fichier partagé : ' + e.message, 'error');
    }
  }

  // ── "Enregistrer dans le fichier" (action explicite) : relit le fichier, fusionne avec nos
  // lignes créées/modifiées/supprimées localement, puis publie le résultat — c'est le seul
  // moment où on écrit sur le fichier partagé.
  async function saveDemandes() {
    if (fileHandle) {
      try {
        const perm = await verifyPermission(fileHandle, true);
        if (!perm) throw new Error('permission refusée');
        let onDisk = [];
        try {
          const file = await fileHandle.getFile();
          const text = await file.text();
          onDisk = text.trim() ? rowsFromCSVText(text) : [];
        } catch (e) { /* fichier neuf/vide : tant pis, on part de local seul */ }
        const merged = buildMergedForSave(onDisk);
        const writable = await fileHandle.createWritable();
        await writable.write(serializeCSV(merged));
        await writable.close();
        demandes = merged;
        dirtyDemandeIds.clear();
        deletedDemandeIds.clear();
        persistLocal();
        setFileStatus('Enregistré dans ' + fileHandle.name + ' à ' + new Date().toLocaleTimeString('fr-FR'));
        await writeHistoryFile(merged);
        renderDemandesTable();
        return true;
      } catch (e) {
        console.error(e);
        setFileStatus('Échec de l’enregistrement : ' + e.message + ' (tes changements restent en local, réessaie).');
        showToast('Échec de l’enregistrement dans le fichier partagé (' + e.message + '). Tes changements restent en local.', 'error');
      }
    } else if (!fileApiSupported) {
      setFileStatus('Non sauvegardé sur disque : pense à cliquer "Télécharger CSV" pour publier tes changements.');
    } else {
      setFileStatus('Aucun dossier connecté : clique "Choisir le dossier partagé…" pour commencer à sauvegarder.');
    }
    renderDemandesTable();
    return false;
  }

  // ── Fallback navigateurs sans File System Access API (Firefox, Safari) ──
  function setupFallbackUI() {
    document.getElementById('btn-connect-file').classList.add('hidden');
    document.getElementById('btn-reload-file').classList.add('hidden');
    document.getElementById('btn-save-file').classList.add('hidden');
    document.getElementById('btn-import-fallback').classList.remove('hidden');
    document.getElementById('btn-export-fallback').classList.remove('hidden');
    setFileStatus("Ton navigateur ne permet pas d'écrire directement sur un fichier : utilise Importer/Télécharger, et redépose le fichier téléchargé dans le dossier partagé.");
  }

  function handleCsvImport(evt) {
    const file = evt.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const fileRows = reader.result.trim() ? rowsFromCSVText(reader.result) : [];
      demandes = buildMergedForSave(fileRows); // protège nos éventuelles modifs locales pas encore exportées
      persistLocal();
      setFileStatus('CSV importé (' + file.name + '). Pense à re-télécharger après tes changements.');
      renderDemandesTable();
    };
    reader.readAsText(file, 'utf-8');
    evt.target.value = '';
  }

  function downloadCsv() {
    const blob = new Blob([serializeCSV(demandes)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'demandes_chiffrage.csv';
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
    dirtyDemandeIds.clear();
    deletedDemandeIds.clear();
    persistLocal();
    setFileStatus('CSV téléchargé : dépose-le dans le dossier partagé pour que l’équipe le voie.');
  }

  window.addEventListener('scroll', () => {
    const btn = document.getElementById('btn-top');
    if (btn) btn.classList.toggle('visible', window.scrollY > 300);
  }, { passive: true });
