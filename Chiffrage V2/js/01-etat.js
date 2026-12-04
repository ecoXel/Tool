/* Etat global, statuts, liens Jira */
  // ── État global ─────────────────────────────────────────
  let currentType = null;
  let currentMailRecapText = ''; // version compacte du mail (une ligne par poste), pour la colonne CSV mail_texte
  // Blocs du détail (lots de paramétrage) : clés numériques ; le bloc 1 garde les identifiants
  // historiques (in-config, in-detail, in-ateliers, v-spec-f…), les suivants un suffixe "-bN".
  // Une demande enregistrée avant les blocs se relit donc telle quelle comme un seul bloc.
  let blocKeys = [1];
  let atelierTouched = new Set(); // blocs dont le nombre d'ateliers a été modifié à la main
  function blocSuffix(k) { return k === 1 ? '' : '-b' + k; }
  function blocId(base, k) { return base + blocSuffix(k); }
  function defaultBlocName(i) { return i === 0 ? 'Socle' : 'Lot ' + i; }
  let paramRevealed = false; // true une fois le paramétrage rempli -> tableau complet affiché
  let manualTouched = new Set(); // ids des cases calculées que l'utilisateur a modifiées à la main

  // ── Suivi des demandes de chiffrage ──────────────────────
  const STATUTS = ['Demande', 'Attente', 'En cours', 'Dev', 'Transmis', 'Révision', 'Validé', 'Refus', 'Abandonné', 'Archivé'];
  // Regroupement par couleur : bleu (nouveau/à revoir), violet (en cours de traitement),
  // orange (en attente d'un retour), vert (validé), rouge (refusé), gris (abandonné).
  const STATUT_BADGE_CLASS = {
    'Demande': 's-new',
    'Révision': 's-new',
    'En cours': 's-progress',
    'Dev': 's-progress',
    'Attente': 's-waiting',
    'Transmis': 's-waiting',
    'Validé': 's-done',
    'Refus': 's-closed',
    'Abandonné': 's-abandoned',
    'Archivé': 's-abandoned',
  };
  function statutBadge(statut) {
    if (!statut) return '';
    const cls = STATUT_BADGE_CLASS[statut] || 's-new';
    return `<span class="statut-badge ${cls}">${escapeHtml(statut)}</span>`;
  }
  function statutDot(statut) {
    const cls = STATUT_BADGE_CLASS[statut] || 's-new';
    return `<span class="statut-dot ${cls}"></span>`;
  }
  // ── Lien vers un ticket Jira : on ne stocke que le numéro (ex: INTE-4715),
  // le lien complet est reconstruit à l'affichage à partir de l'URL de base de l'instance.
  // L'URL de base est un paramètre (onglet Paramétrage), mémorisé sur le poste ; vide par défaut (dépôt public).
  const JIRA_URL_LS_KEY = 'chiffrage-jira-base-url';
  function getJiraBaseUrl() {
    try { return localStorage.getItem(JIRA_URL_LS_KEY) || ''; } catch (e) { return ''; }
  }
  function onJiraBaseUrlChange(input) {
    let v = input.value.trim();
    if (v && !/^https?:\/\//i.test(v)) { showToast('L’URL Jira doit commencer par http:// ou https://', 'warn'); v = ''; }
    if (v && !v.endsWith('/')) v += '/';
    try { if (v) localStorage.setItem(JIRA_URL_LS_KEY, v); else localStorage.removeItem(JIRA_URL_LS_KEY); } catch (e) {}
    input.value = getJiraBaseUrl();
  }
  function jiraUrl(ticket) {
    return getJiraBaseUrl() + encodeURIComponent(ticket);
  }
  function jiraLink(ticket) {
    if (!ticket) return '';
    // Sans adresse paramétrée, un lien mènerait nulle part : on affiche le numéro seul.
    if (!getJiraBaseUrl()) return `<span title="Renseigne l’URL Jira dans Paramétrage pour obtenir le lien">${escapeHtml(ticket)}</span>`;
    return `<a href="${escapeHtml(jiraUrl(ticket))}" target="_blank" rel="noopener" class="jira-link">${escapeHtml(ticket)}</a>`;
  }
  function updateSyncBadge() {
    const el = document.getElementById('sync-badge');
    if (!el) return;
    const pending = dirtyDemandeIds.size + deletedDemandeIds.size;
    el.classList.remove('sync-ok', 'sync-pending', 'sync-local');
    if (pending > 0) {
      el.classList.add('sync-pending');
      el.textContent = String(pending);
      el.title = pending + (pending > 1 ? ' changements non enregistrés' : ' changement non enregistré') + ' dans le fichier partagé : clique pour enregistrer maintenant.';
    } else if (fileHandle) {
      el.classList.add('sync-ok');
      el.textContent = '✓';
      el.title = 'À jour avec le fichier partagé.';
    } else {
      el.classList.add('sync-local');
      el.textContent = '○';
      el.title = 'Travail local uniquement : connecte un fichier CSV partagé depuis le Suivi pour synchroniser avec l’équipe.';
    }
  }

  // Clic sur le badge de synchro : enregistre tout de suite plutôt que de renvoyer vers le Suivi
  // pour cliquer sur "Enregistrer" à part — sauf s'il n'y a justement aucun fichier connecté, où
  // il n'y a rien à enregistrer tant qu'on n'en a pas choisi un (ça, ça reste au Suivi).
  async function syncBadgeClick() {
    if (!fileHandle && fileApiSupported) { showView('param'); return; }
    if (currentDemandeId) { syncCurrentDemandeFromCalculator(); commitLocal(); }
    await saveDemandes();
  }
  let demandes = []; // liste travaillée en local (localStorage) : { id, client, demande, statut, date_creation, date_maj, type, total_forfait, total_tma, etat_json, mail_html }
  let currentDemandeId = null; // demande actuellement ouverte dans le calculateur, ou null en mode "chiffrage libre"
  let fileHandle = null; // FileSystemFileHandle du CSV connecté (navigateurs compatibles uniquement)
  // Dossier partagé contenant le CSV : donne aussi accès à la boîte d'arrivée IA et à l'historique IA.
  // (Ancien mode "fichier seul" toujours accepté au démarrage, mais sans ces deux fonctions.)
  let dirHandle = null;
  let csvFileName = '';
  const DEFAULT_CSV_NAME = 'demandes_chiffrage.csv';
  const fileApiSupported = typeof window.showDirectoryPicker === 'function';

  // Sélectionne tout le contenu d'une case numérique quand on clique/tab dedans,
  // pour que taper "10" remplace le "0" existant au lieu de s'ajouter à côté (-> "010"/"100").
  let suppressAutoSelect = false; // désactivé le temps de restaurer le curseur après un revealFull()
  document.addEventListener('focusin', function (e) {
    if (suppressAutoSelect) return;
    if (e.target.matches && e.target.matches('input[type="number"]')) {
      e.target.select();
    }
  });

  function roundUp(v) { return Math.ceil(v * 2) / 2; }
  function fmt(v) {
    if (v === 0) return '0 j';
    return v % 1 === 0 ? v + ' j' : String(v).replace('.', ',') + ' j';
  }
  function fmtNum(v) {
    if (v === 0) return '0';
    return v % 1 === 0 ? String(v) : String(v).replace('.', ',');
  }
  function fmtJour(v) {
    return fmtNum(v) + ' jour' + (v > 1 ? 's' : '');
  }
  function val(id) { const el = document.getElementById(id); return el ? (parseFloat(el.value) || 0) : 0; }
  function ival(id) { const el = document.getElementById(id); return el ? (parseInt(el.value) || 0) : 0; }
  function escapeHtml(s) {
    return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }
