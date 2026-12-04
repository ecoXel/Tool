/* Notes internes, capture / restauration de l etat */
  // ── Notes internes (jamais reprises dans le mail ni dans Jira) ──
  const NOTES_OPEN_LS_KEY = 'chiffrage-notes-internes-ouvertes';
  // Petit repère sur le titre replié quand des notes existent, pour ne pas les oublier.
  function updateNotesInternesFlag(d) {
    document.getElementById('notes-internes-flag').textContent = d && (d.notes_internes || '').trim() ? '●' : '';
  }
  function onNotesInternesToggle() {
    const open = document.getElementById('notes-internes-block').open;
    try { localStorage.setItem(NOTES_OPEN_LS_KEY, open ? '1' : '0'); } catch (e) {}
    if (open) autoGrow(document.getElementById('notes-internes'));
  }
  function onNotesInternesInput() {
    if (!currentDemandeId) return;
    const d = demandes.find(x => x.id === currentDemandeId);
    if (!d) return;
    d.notes_internes = document.getElementById('notes-internes').value;
    d.date_maj = new Date().toISOString();
    dirtyDemandeIds.add(d.id);
    persistLocal();
    updateSyncBadge();
    updateNotesInternesFlag(d);
  }

  function onStatutChange() {
    if (!currentDemandeId) return;
    const d = demandes.find(x => x.id === currentDemandeId);
    if (!d) return;
    d.statut = document.getElementById('ctx-statut').value;
    d.date_maj = new Date().toISOString();
    dirtyDemandeIds.add(d.id);
    syncCurrentDemandeFromCalculator();
    commitLocal();
    refreshCardMeta(d);
    publishIfConnected();
  }

  // Publie aussi dans le fichier partagé, si un fichier est connecté et déjà autorisé (aucune
  // demande de permission ici : sinon on reste en local, et le badge ● le signale).
  // Appelé à chaque "point d'enregistrement" : Enregistrer, aperçu/copie du mail, retour au suivi.
  async function publishIfConnected() {
    if (!fileHandle) return;
    try {
      if ((await fileHandle.queryPermission({ mode: 'readwrite' })) !== 'granted') return;
    } catch (e) { return; }
    await saveDemandes();
  }

  // Quitter la demande ouverte (via le menu) : enregistre le calculateur, publie, ferme la carte.
  function leaveCurrentDemande() {
    clearTimeout(autoSyncTimer);
    if (currentDemandeId) syncCurrentDemandeFromCalculator();
    commitLocal();
    publishIfConnected();
    currentDemandeId = null;
    hideDemandeContextBar();
  }
  function backToSuivi() {
    leaveCurrentDemande();
    showView('suivi');
  }

  // Plus de bouton Enregistrer : le calculateur est enregistré en local peu après chaque saisie.
  let autoSyncTimer = null;
  let loadingDemande = false; // pendant l'ouverture d'une demande, les recalculs ne sont pas des saisies
  function scheduleAutoSync() {
    if (!currentDemandeId || loadingDemande) return;
    clearTimeout(autoSyncTimer);
    autoSyncTimer = setTimeout(() => {
      if (!currentDemandeId) return;
      syncCurrentDemandeFromCalculator();
      persistLocal();
      updateSyncBadge();
      const d = demandes.find(x => x.id === currentDemandeId);
      if (d) refreshCardMeta(d);
    }, 800);
  }

  // ── Capture/restauration de l'état complet du calculateur (pour reprendre une demande plus tard) ──
  function captureFullState() {
    const fields = {};
    document.querySelectorAll('#chiffrage-body input, #chiffrage-body textarea, #chiffrage-body [contenteditable]').forEach(el => { fields[el.id] = getFieldRawValue(el); });
    return {
      currentType,
      atelierTouched: atelierTouched.has(1), // format historique (bloc 1)
      atelierTouchedBlocs: Array.from(atelierTouched),
      blocs: blocKeys.slice(),
      paramRevealed,
      manualTouched: Array.from(manualTouched),
      fields
    };
  }

  // Total stocké sur la demande : toujours un nombre seul ("11,5"), quel que soit le type
  // (le Préconf stockait auparavant le texte affiché, "6 jours").
  function readCurrentTotal(kind) {
    let el = null;
    if (currentType === 'normal') el = document.getElementById(kind === 'forfait' ? 'v-total-forfait-col' : 'v-total-tma-col');
    else if (kind === 'forfait') el = document.getElementById('total-display');
    const txt = el ? el.textContent.trim() : '';
    return txt && txt !== '—' ? fmtNum(parseTotalNum(txt)) : '';
  }

  function syncCurrentDemandeFromCalculator() {
    if (!currentDemandeId) return;
    const d = demandes.find(x => x.id === currentDemandeId);
    if (!d) return;
    const mailEl = document.getElementById('mail-render');
    const commentEl = document.getElementById('chiffrage-comment');
    const next = {
      type: currentType || '',
      etat_json: currentType ? JSON.stringify(captureFullState()) : '',
      mail_html: mailEl ? mailEl.innerHTML : '',
      // currentMailRecapText est calculé par buildMail/buildMailSplit à chaque recalcul du chiffrage
      // (donc déjà à jour ici) ; on ne le régénère pas depuis mail_html, qui a perdu la distinction
      // entre description générique (à ignorer) et description-liste (à garder).
      mail_texte: mailEl && mailEl.innerHTML ? currentMailRecapText : '',
      commentaire: commentEl ? getFieldRawValue(commentEl) : '',
      total_forfait: readCurrentTotal('forfait'),
      total_tma: readCurrentTotal('tma')
    };
    // Simple consultation (rien n'a changé) : ni date de modif, ni "à enregistrer".
    if (Object.keys(next).every(k => (d[k] || '') === next[k])) return;
    Object.assign(d, next);
    d.date_maj = new Date().toISOString();
    dirtyDemandeIds.add(currentDemandeId);
  }

  function loadDemandeIntoCalculatorState(d) {
    // Le commentaire n'est pas propre à un type de chiffrage : on le restaure toujours,
    // même si aucun calculateur n'a encore été rempli pour cette demande.
    const commentEl = document.getElementById('chiffrage-comment');
    if (commentEl) setFieldRawValue(commentEl, d.commentaire || '');

    let state = null;
    if (d.etat_json) {
      try { state = JSON.parse(d.etat_json); } catch (e) { state = null; }
    }
    if (!state || !state.currentType) return; // rien à restaurer : on laisse l'écran vierge (aucun type choisi)

    currentType = state.currentType;
    blocKeys = Array.isArray(state.blocs) && state.blocs.length ? state.blocs.map(Number) : [1];
    atelierTouched = new Set((state.atelierTouchedBlocs || []).map(Number));
    if (state.atelierTouched) atelierTouched.add(1);
    manualTouched = new Set(state.manualTouched || []);
    paramRevealed = !!state.paramRevealed;

    applyTypeChrome(currentType);

    if (paramRevealed) {
      document.getElementById('chiffrage-body').innerHTML = TEMPLATES[currentType].full();
      document.getElementById('right-actions').style.display = 'flex';
    } else {
      document.getElementById('chiffrage-body').innerHTML = TEMPLATES[currentType].gate();
      document.getElementById('right-actions').style.display = 'none';
      document.getElementById('total-block-single').classList.add('hidden');
      document.getElementById('total-block-split').classList.add('hidden');
    }

    const applyFields = () => {
      Object.keys(state.fields || {}).forEach(id => {
        const el = document.getElementById(id);
        if (el) setFieldRawValue(el, state.fields[id]);
      });
    };

    applyFields();
    update();
    // Certaines cases (nombre d'ateliers, de sessions, d'environnements...) sont créées
    // dynamiquement par update()/updateNormal() la toute première fois : au passage
    // précédent, elles n'existaient pas encore et n'ont donc pas pu recevoir leur valeur
    // sauvegardée (elles ont pris une valeur par défaut à la place). On les réapplique
    // maintenant qu'elles existent, puis on relance le calcul avec les valeurs définitives.
    applyFields();
    update();
  }

  function openDemande(id) {
    const d = demandes.find(x => x.id === id);
    if (!d) return;
    clearTimeout(autoSyncTimer);
    currentDemandeId = id;
    showView('chiffrage');
    resetCalculatorUI();
    showDemandeContextBar(d);
    loadingDemande = true;
    try { loadDemandeIntoCalculatorState(d); } finally { loadingDemande = false; }
    updateTypeZone();
  }
