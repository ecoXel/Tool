/* Navigation, liste, filtres, tri, suivi des demandes */
  // ── Notifications non bloquantes (remplacent les alert() du navigateur) ──
  function showToast(msg, kind) {
    const zone = document.getElementById('toast-zone');
    if (!zone) return;
    const t = document.createElement('div');
    t.className = 'toast toast-' + (kind || 'info');
    t.textContent = msg;
    t.title = 'Cliquer pour fermer';
    t.onclick = () => t.remove();
    zone.appendChild(t);
    setTimeout(() => { t.classList.add('toast-out'); setTimeout(() => t.remove(), 400); }, kind === 'error' || kind === 'warn' ? 8000 : 4000);
  }

  // ── Navigation entre vues ──
  // nav : entrée de menu à surligner ; par défaut, une demande ouverte dans le calculateur
  // reste rattachée à "Demandes" (les calculateurs vierges passent 'preconf' / 'normal').
  function showView(view, nav) {
    if (view !== 'chiffrage' && currentDemandeId) leaveCurrentDemande();
    ['chiffrage', 'suivi', 'commandes', 'param'].forEach(v => {
      document.getElementById('view-' + v).classList.toggle('hidden', view !== v);
    });
    if (view === 'suivi') keepVisibleIds.clear();
    const activeNav = nav || (view === 'chiffrage' ? 'suivi' : view);
    ['suivi', 'commandes', 'preconf', 'normal', 'param'].forEach(n => {
      document.getElementById('nav-' + n).classList.toggle('active', activeNav === n);
    });
    if (view === 'suivi') renderDemandesTable();
    if (view === 'commandes') renderCommandesView();
    if (view === 'param') { const j = document.getElementById('param-jira-url'); if (j) j.value = getJiraBaseUrl(); }
  }

  // ── Rendu de la liste ──
  function truncateText(s, n) { return s && s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : (s || ''); }

  function formatDateFr(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d)) return iso;
    return d.toLocaleDateString('fr-FR') + ' ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }
  function formatDateOnlyFr(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d)) return iso;
    return d.toLocaleDateString('fr-FR');
  }

  // ── Filtres du suivi : client/demandeur (menus déroulants) + statuts (cases à cocher).
  // Par défaut les statuts "clos" (Validé/Refus/Abandonné) sont masqués pour ne pas noyer
  // la liste des demandes encore actives.
  const STATUTS_MASQUES_PAR_DEFAUT = ['Transmis', 'Validé', 'Refus', 'Abandonné', 'Archivé'];
  let filterClient = '';
  let filterDemandeur = '';
  let filterStatuts = new Set(STATUTS.filter(s => !STATUTS_MASQUES_PAR_DEFAUT.includes(s)));
  let searchQuery = '';
  // Demandes dont on vient de changer le statut depuis le tableau : elles restent affichées
  // (grisées) même si le nouveau statut est filtré, jusqu'au prochain changement de filtre ou
  // retour sur le suivi — sinon la ligne disparaît d'un coup sous la souris.
  let keepVisibleIds = new Set();

  function onClientFilterChange() {
    keepVisibleIds.clear();
    filterClient = document.getElementById('filter-client').value;
    renderDemandesTable();
  }
  function onDemandeurFilterChange() {
    keepVisibleIds.clear();
    filterDemandeur = document.getElementById('filter-demandeur').value;
    renderDemandesTable();
  }
  function onStatutFilterChange(checkbox) {
    keepVisibleIds.clear();
    if (checkbox.checked) filterStatuts.add(checkbox.value);
    else filterStatuts.delete(checkbox.value);
    updateStatutFilterToggleLabel();
    renderDemandesTable();
  }
  function onSearchInput() {
    searchQuery = document.getElementById('filter-search').value;
    renderDemandesTable();
  }
  // Recherche insensible à la casse et aux accents (client, titre, demande).
  function normalizeSearch(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }
  function matchesSearch(d, q) {
    const nq = normalizeSearch(q);
    if (!nq) return true;
    return normalizeSearch(d.client).includes(nq) || normalizeSearch(d.titre).includes(nq) || normalizeSearch(d.demande).includes(nq);
  }

  // ── Tri du tableau : clic sur un en-tête = trie par cette colonne, re-clic = inverse le sens.
  // Par défaut : date de la demande, du plus ancien au plus récent (traiter les demandes dans l'ordre d'arrivée).
  let sortColumn = 'date_creation';
  let sortDir = 'asc';
  function onSortColumnClick(col) {
    if (sortColumn === col) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
    else { sortColumn = col; sortDir = 'asc'; }
    renderDemandesTable();
  }
  function parseTotalNum(v) {
    const n = parseFloat(String(v || '').replace(',', '.'));
    return isNaN(n) ? 0 : n;
  }
  // Cellule de tableau : nombre seul (les anciennes valeurs stockées "6 jours" / "6 j" sont
  // normalisées à l'affichage) ; l'unité n'apparaît que sur les lignes Total.
  function fmtCell(v) {
    return v === undefined || v === null || String(v).trim() === '' ? '' : fmtNum(parseTotalNum(v));
  }
  function sortValue(d, col) {
    switch (col) {
      case 'client': return (d.client || '').toLowerCase();
      case 'titre': return (d.titre || truncateText(d.demande || '', 60) || '').toLowerCase();
      case 'statut': return STATUTS.indexOf(d.statut); // ordre du workflow, pas alphabétique
      case 'date_maj': return d.date_maj || '';
      case 'total_forfait': return parseTotalNum(d.total_forfait);
      case 'total_tma': return parseTotalNum(d.total_tma);
      case 'demandeur': return (d.demandeur || '').toLowerCase();
      case 'jira': return (d.jira || '').toLowerCase();
      case 'date_creation': return d.date_creation || '';
      default: return '';
    }
  }
  function compareDemandes(a, b, col, dir) {
    const va = sortValue(a, col), vb = sortValue(b, col);
    const cmp = (typeof va === 'number' && typeof vb === 'number') ? va - vb : String(va).localeCompare(String(vb), 'fr');
    return dir === 'asc' ? cmp : -cmp;
  }
  function renderSortIndicators() {
    document.querySelectorAll('.demandes-table .sort-arrow').forEach(el => {
      el.textContent = el.dataset.col === sortColumn ? (sortDir === 'asc' ? '▲' : '▼') : '';
    });
  }

  function statutFilterAll(checked) {
    filterStatuts = new Set(checked ? STATUTS : []);
    document.querySelectorAll('#statut-filter-menu input[type="checkbox"]').forEach(cb => { cb.checked = checked; });
    updateStatutFilterToggleLabel();
    renderDemandesTable();
  }

  function updateStatutFilterToggleLabel() {
    const btn = document.getElementById('statut-filter-toggle');
    if (btn) btn.textContent = `Statuts (${filterStatuts.size}/${STATUTS.length}) ▾`;
  }

  function toggleStatutFilterMenu() {
    const menu = document.getElementById('statut-filter-menu');
    const btn = document.getElementById('statut-filter-toggle');
    const opening = menu.classList.contains('hidden');
    menu.classList.toggle('hidden', !opening);
    btn.classList.toggle('open', opening);
  }
  // Ferme le menu si on clique ailleurs sur la page (mais pas sur un clic à l'intérieur du menu
  // ou sur le bouton lui-même, sinon il se refermerait avant même de pouvoir cocher une case).
  document.addEventListener('click', (e) => {
    const wrap = document.getElementById('statut-filter-dropdown');
    const menu = document.getElementById('statut-filter-menu');
    if (!wrap || !menu || menu.classList.contains('hidden')) return;
    if (!wrap.contains(e.target)) {
      menu.classList.add('hidden');
      document.getElementById('statut-filter-toggle').classList.remove('open');
    }
  });

  function renderFilterControls() {
    const selClient = document.getElementById('filter-client');
    const selDemandeur = document.getElementById('filter-demandeur');
    const menu = document.getElementById('statut-filter-menu');
    if (!selClient || !selDemandeur || !menu) return;

    const clients = Array.from(new Set(demandes.map(d => d.client).filter(Boolean))).sort((a, b) => a.localeCompare(b));
    const demandeurs = Array.from(new Set(demandes.map(d => d.demandeur).filter(Boolean))).sort((a, b) => a.localeCompare(b));

    selClient.innerHTML = '<option value="">Tous les clients</option>' +
      clients.map(c => `<option value="${escapeHtml(c)}"${c === filterClient ? ' selected' : ''}>${escapeHtml(c)}</option>`).join('');
    selDemandeur.innerHTML = '<option value="">Tous les demandeurs</option>' +
      demandeurs.map(c => `<option value="${escapeHtml(c)}"${c === filterDemandeur ? ' selected' : ''}>${escapeHtml(c)}</option>`).join('');

    // Le menu n'est construit qu'une fois : le reconstruire à chaque rendu effacerait l'état
    // coché/décoché choisi par l'utilisatrice.
    if (!menu.dataset.built) {
      menu.innerHTML = `
        <div class="statut-filter-menu-actions">
          <a onclick="statutFilterAll(true)">Tout cocher</a>
          <a onclick="statutFilterAll(false)">Tout décocher</a>
        </div>` +
        STATUTS.map(s =>
          `<label><input type="checkbox" value="${escapeHtml(s)}" ${filterStatuts.has(s) ? 'checked' : ''} onchange="onStatutFilterChange(this)">${statutDot(s)}${escapeHtml(s)}</label>`
        ).join('');
      menu.dataset.built = '1';
    }
    updateStatutFilterToggleLabel();
  }

  // Colonnes communes au Suivi des demandes et aux chiffrages transmis (Commandes) :
  // client, titre (+ repères IA / Com.), statut cliquable, dernière maj, forfait, TMA, demandeur, Jira, date.
  function demandeCoreCells(d) {
    // Le commentaire est stocké en HTML (mise en forme riche) : on l'affiche ici en texte brut,
    // sinon la puce/l'infobulle montrerait les balises telles quelles.
    const commentPlain = d.commentaire ? htmlToPlainText(d.commentaire).trim() : '';
    const commentTxt = commentPlain ? `<span class="comment-flag" title="${escapeHtml(commentPlain)}">Com.</span>` : '';
    const iaFlag = d.ia_source
      ? `<span class="ia-flag" title="${escapeHtml('Pré-rempli par l’IA' + (d.ia_justification ? ' : ' + d.ia_justification : ''))}">IA</span>`
      : '';
    return `
          <td>${escapeHtml(d.client || '')}</td>
          <td class="demande-cell"><span title="${escapeHtml(d.demande || '')}">${escapeHtml(d.titre || truncateText(d.demande || '', 60) || '(sans titre)')}</span>${iaFlag}${commentTxt}</td>
          <td class="statut-cell" onclick="editStatutInline(this, '${d.id}')" title="Cliquer pour changer le statut">${statutBadge(d.statut)}</td>
          <td title="${escapeHtml(formatDateFr(d.date_maj))}">${formatDateOnlyFr(d.date_maj)}</td>
          <td>${fmtCell(d.total_forfait)}</td>
          <td>${fmtCell(d.total_tma)}</td>
          <td>${escapeHtml(d.demandeur || '')}</td>
          <td class="jira-cell">${jiraLink(d.jira)}</td>
          <td>${formatDateOnlyFr(d.date_creation)}</td>`;
  }

  function renderDemandesTable() {
    const tbody = document.getElementById('demandes-tbody');
    const tfoot = document.getElementById('demandes-tfoot');
    if (!tbody) return;
    renderFilterControls();
    updateSyncBadge();

    const filtered = demandes.filter(d =>
      (!filterClient || d.client === filterClient) &&
      (!filterDemandeur || d.demandeur === filterDemandeur) &&
      (filterStatuts.has(d.statut) || keepVisibleIds.has(d.id)) &&
      matchesSearch(d, searchQuery)
    );
    const sorted = filtered.sort((a, b) => compareDemandes(a, b, sortColumn, sortDir));
    renderSortIndicators();
    if (!sorted.length) {
      const msg = demandes.length ? 'Aucune demande ne correspond aux filtres.' : 'Aucune demande pour l’instant.';
      tbody.innerHTML = `<tr><td colspan="10" class="empty-row">${msg}</td></tr>`;
      if (tfoot) tfoot.innerHTML = '';
      return;
    }
    tbody.innerHTML = sorted.map(d => {
      return `
        <tr class="${filterStatuts.has(d.statut) ? '' : 'row-kept'}" ondblclick="if (!event.target.closest('.demande-actions') && !event.target.closest('.jira-cell') && !event.target.closest('.statut-cell')) openDemande('${d.id}')">
          ${demandeCoreCells(d)}
          <td class="demande-actions"><div class="demande-actions-row">
            <button class="btn-icon" onclick="openDemande('${d.id}')" title="Ouvrir">${ic('ouvrir')}<span class="lbl-action">Ouvrir</span></button>
            <button class="btn-icon" onclick="duplicateDemande('${d.id}')" title="Dupliquer ce chiffrage">${ic('dupliquer')}<span class="lbl-action">Dupliquer</span></button>
            <button class="btn-icon btn-icon-danger" onclick="deleteDemande('${d.id}')" title="Supprimer">${ic('supprimer')}<span class="lbl-action">Supprimer</span></button>
          </div></td>
        </tr>`;
    }).join('');

    if (tfoot) {
      const sumForfait = sorted.reduce((acc, d) => acc + parseTotalNum(d.total_forfait), 0);
      const sumTMA = sorted.reduce((acc, d) => acc + parseTotalNum(d.total_tma), 0);
      tfoot.innerHTML = `
        <tr>
          <td colspan="4" class="foot-label">Total (${sorted.length} demande${sorted.length > 1 ? 's' : ''} affichée${sorted.length > 1 ? 's' : ''})</td>
          <td>${fmtJour(sumForfait)}</td>
          <td>${fmtJour(sumTMA)}</td>
          <td colspan="4"></td>
        </tr>`;
    }
  }

  // Clic sur le badge de statut dans le tableau de suivi : on le remplace par une liste
  // déroulante ; le choix est appliqué tout de suite, et quitter la liste sans choisir
  // remet simplement le badge.
  function editStatutInline(td, id) {
    if (td.querySelector('select')) return;
    const d = demandes.find(x => x.id === id);
    if (!d) return;
    td.innerHTML = `<select class="statut-inline-select">${STATUTS.map(s => `<option value="${escapeHtml(s)}"${s === d.statut ? ' selected' : ''}>${escapeHtml(s)}</option>`).join('')}</select>`;
    const sel = td.querySelector('select');
    let done = false;
    const finish = (apply) => {
      if (done) return;
      done = true;
      if (apply && sel.value !== d.statut) { keepVisibleIds.add(id); quickStatutChange(id, sel.value); }
      else { renderDemandesTable(); renderCommandesView(); } // la liste peut venir de l'un ou l'autre tableau
    };
    sel.addEventListener('change', () => finish(true));
    sel.addEventListener('blur', () => finish(false));
    sel.addEventListener('keydown', (e) => { if (e.key === 'Escape') finish(false); });
    sel.focus();
  }

  // ═══════════════════════════════════════════════════════════
