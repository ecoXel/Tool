/* Demandeurs, nouvelle demande, import IA / JSON */
  // ── Suggestions de "demandeur" : liste qui s'enrichit toute seule, en local uniquement
  // (elle n'a pas besoin d'être partagée — c'est juste une aide à la saisie) ──
  const DEMANDEURS_LS_KEY = 'chiffrage-demandeurs-v1';
  function loadDemandeurSuggestions() {
    try { return JSON.parse(localStorage.getItem(DEMANDEURS_LS_KEY) || '[]'); } catch (e) { return []; }
  }
  function saveDemandeurSuggestion(name) {
    if (!name) return;
    const list = loadDemandeurSuggestions();
    if (!list.includes(name)) {
      list.push(name);
      list.sort((a, b) => a.localeCompare(b));
      try { localStorage.setItem(DEMANDEURS_LS_KEY, JSON.stringify(list)); } catch (e) {}
    }
  }
  function renderDemandeurDatalist() {
    const dl = document.getElementById('demandeur-suggestions');
    if (!dl) return;
    dl.innerHTML = loadDemandeurSuggestions().map(n => `<option value="${escapeHtml(n)}">`).join('');
  }

  // ── Formulaire nouvelle demande ──
  function openNewDemandeForm() {
    document.getElementById('new-demande-form').classList.remove('hidden');
    document.getElementById('nd-client').value = '';
    document.getElementById('nd-titre').value = '';
    document.getElementById('nd-demande').value = '';
    document.getElementById('nd-demandeur').value = '';
    document.querySelector('input[name="nd-type"][value="normal"]').checked = true; // Projet par défaut
    renderDemandeurDatalist();
    document.getElementById('nd-client').focus();
  }
  function cancelNewDemandeForm() {
    document.getElementById('new-demande-form').classList.add('hidden');
  }

  function createDemande() {
    const client = document.getElementById('nd-client').value.trim();
    const titre = document.getElementById('nd-titre').value.trim();
    const demandeText = document.getElementById('nd-demande').value.trim();
    const demandeur = document.getElementById('nd-demandeur').value.trim();
    const jira = ''; // le ticket Jira se renseigne plus tard, dans le bloc de la demande
    const typeInput = document.querySelector('input[name="nd-type"]:checked');
    if (!client) { showToast('Renseigne au moins le nom du client.', 'error'); return; }
    if (!titre) { showToast('Renseigne un titre : c’est ce qui s’affichera dans le tableau de suivi.', 'error'); return; }
    if (!typeInput) { showToast('Choisis le type de chiffrage (Préconf ou Projet).', 'error'); return; }
    const now = new Date().toISOString();
    const d = {
      id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      client, titre, demande: demandeText, demandeur, jira,
      statut: STATUTS[0],
      date_creation: now, date_maj: now,
      type: '', total_forfait: '', total_tma: '',
      etat_json: '', mail_html: '', mail_texte: '',
      numero_commande: '', temps_passe_forfait: '', temps_passe_tma: ''
    };
    demandes.push(d);
    dirtyDemandeIds.add(d.id);
    saveDemandeurSuggestion(demandeur);
    cancelNewDemandeForm();
    commitLocal();
    openDemande(d.id);
    setType(typeInput.value); // type fixé dès la création (et enregistré par setType)
  }

  // ═══════════════════════════════════════════════════════════
  // ── Chiffrages pré-remplis par l'IA (agent Copilot) ──
  // L'agent ne touche jamais au CSV : il dépose un petit fichier JSON par demande dans le
  // sous-dossier INBOX_DIR, à côté du CSV. L'outil les lit, crée les lignes (en calculant
  // etat_json, totaux et mail avec les règles habituelles), publie le CSV, puis supprime les
  // JSON traités. L'IA ne fournit que les entrées : textes + jours saisis.
  // Format attendu et consignes de l'agent : voir copilot-agent.md.
  // ═══════════════════════════════════════════════════════════
  const INBOX_DIR = 'chiffrages-en-attente';
  // Texte structuré façon Markdown, en .txt : Copilot n'accepte comme source ni CSV ni .md
  // (formats acceptés : doc/docx, pdf, ppt/pptx, txt, xls/xlsx, html sur SharePoint).
  const HISTORY_FILE = 'historique-ia.txt';
  const OLD_HISTORY_FILE = 'historique-ia.csv'; // ancien format, à ne pas prendre pour la base

  // Extrait le premier objet JSON du texte (tolère un ```json … ``` ou une phrase autour).
  function parseAiJson(text) {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    try { return JSON.parse(text.slice(start, end + 1)); } catch (e) { return null; }
  }

  // Comme parseAiJson, mais accepte aussi une liste [ {…}, {…} ] ou plusieurs blocs JSON
  // à la suite (Copilot répond parfois avec un bloc ```json par demande). Renvoie un tableau.
  function parseAiJsonList(text) {
    const firstObj = text.indexOf('{'), firstArr = text.indexOf('[');
    if (firstArr >= 0 && (firstObj < 0 || firstArr < firstObj)) {
      try {
        const arr = JSON.parse(text.slice(firstArr, text.lastIndexOf(']') + 1));
        if (Array.isArray(arr)) return arr.filter(x => x && typeof x === 'object');
      } catch (e) { /* on tente les autres formes */ }
    }
    const single = parseAiJson(text);
    if (single) return [single];
    // Plusieurs objets : on découpe sur les accolades de premier niveau (hors chaînes).
    const out = [];
    let depth = 0, inStr = false, esc = false, start = -1;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true;
      else if (c === '{') { if (depth === 0) start = i; depth++; }
      else if (c === '}' && depth > 0) {
        depth--;
        if (depth === 0) { try { out.push(JSON.parse(text.slice(start, i + 1))); } catch (e) { /* bloc invalide ignoré */ } }
      }
    }
    return out;
  }

  // Ajoute des demandes issues de l'IA : passage dans le calculateur pour obtenir totaux et
  // mail (comme une saisie à la main), puis enregistrement local. Renvoie les demandes créées.
  function addAiDemandes(items) {
    // Une demande peut être ouverte dans le calculateur : on garde ses changements avant de
    // réutiliser le calculateur pour les demandes importées.
    if (currentDemandeId) syncCurrentDemandeFromCalculator();
    const created = [];
    items.forEach(({ r, source }) => {
      const d = demandeFromAiResult(r, source);
      if (!d) return;
      demandes.push(d);
      dirtyDemandeIds.add(d.id);
      saveDemandeurSuggestion(d.demandeur);
      created.push(d);
    });
    created.forEach(d => { openDemande(d.id); syncCurrentDemandeFromCalculator(); });
    currentDemandeId = null;
    hideDemandeContextBar();
    showView('suivi');
    commitLocal();
    return created;
  }

  // ── Import manuel (copier-coller du JSON, ou fichier .json enregistré depuis Copilot) ──
  function openAiImportForm() {
    document.getElementById('ai-import-text').value = '';
    document.getElementById('ai-import-form').classList.remove('hidden');
    document.getElementById('ai-import-text').focus();
  }
  function closeAiImportForm() {
    document.getElementById('ai-import-form').classList.add('hidden');
  }

  // Une seule demande importée : on l'ouvre directement pour la relire ; plusieurs : on reste
  // sur le suivi, où elles apparaissent avec le repère IA.
  function finishAiImport(created, invalidCount) {
    if (!created.length) {
      showToast('Aucune demande exploitable trouvée' + (invalidCount ? ' (' + invalidCount + ' fichier(s) illisible(s))' : '') + ' : vérifie que c’est bien le JSON donné par Copilot.', 'error');
      return;
    }
    closeAiImportForm();
    if (created.length === 1 && !invalidCount) { openDemande(created[0].id); return; }
    showToast(created.length + ' demande' + (created.length > 1 ? 's importées' : ' importée') + ' (repère IA, à relire)'
      + (invalidCount ? '\n' + invalidCount + ' fichier(s) illisible(s) ignoré(s)' : ''));
  }

  function importAiPasted() {
    const list = parseAiJsonList(document.getElementById('ai-import-text').value);
    const stamp = 'collage-' + new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
    const created = addAiDemandes(list.map((r, i) => ({ r, source: stamp + (list.length > 1 ? '-' + (i + 1) : '') })));
    finishAiImport(created, 0);
  }

  async function importAiFiles(evt) {
    const files = Array.from(evt.target.files || []);
    evt.target.value = '';
    const items = [];
    let invalid = 0;
    for (const f of files) {
      const list = parseAiJsonList(await f.text());
      if (!list.length) { invalid++; continue; }
      list.forEach((r, i) => items.push({ r, source: f.name + (list.length > 1 ? '#' + (i + 1) : '') }));
    }
    finishAiImport(addAiDemandes(items), invalid);
  }

  // "2,5", "2.5 j", 2.5 → 2.5 arrondi au 0,5 supérieur ; tout le reste → 0.
  function aiDays(v) {
    const n = parseFloat(String(v === undefined || v === null ? '' : v).replace(',', '.'));
    return isFinite(n) && n > 0 ? roundUp(n) : 0;
  }

  // Texte brut de l'IA → HTML des zones de texte enrichi : lignes "- …" / "• …" en liste à puces.
  function aiTextToRichHtml(v) {
    const lines = String(v || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    let html = '', inList = false;
    lines.forEach(l => {
      const m = l.match(/^[-•*]\s+(.*)$/);
      if (m) {
        if (!inList) { html += '<ul>'; inList = true; }
        html += '<li>' + escapeHtml(m[1]) + '</li>';
      } else {
        if (inList) { html += '</ul>'; inList = false; }
        html += (html && !html.endsWith('</ul>') ? '<br>' : '') + escapeHtml(l);
      }
    });
    if (inList) html += '</ul>';
    return html;
  }

  // Lots de paramétrage du JSON : tableau "lots" s'il y en a un, sinon les champs à plat (1 lot).
  function aiLots(r) {
    const lots = Array.isArray(r.lots) ? r.lots.filter(x => x && typeof x === 'object') : [];
    return lots.length ? lots : [{ parametrage_j: r.parametrage_j, detail_parametrage: r.detail_parametrage, detail_ateliers: r.detail_ateliers }];
  }
  function aiAteliersCount(txt) {
    return String(txt || '').split(/\r?\n/).filter(l => /^\s*[-•*]\s+\S/.test(l)).length;
  }
  // Champs du calculateur pour un lot (bloc k, position i) ; ajoute k à touched si le nombre
  // d'ateliers vient de la liste.
  function aiLotFields(lot, k, i, multi, touched) {
    const f = {};
    f[blocId('in-config', k)] = String(aiDays(lot.parametrage_j));
    f[blocId('in-detail', k)] = aiTextToRichHtml(lot.detail_parametrage);
    f[blocId('in-ateliers-detail', k)] = aiTextToRichHtml(lot.detail_ateliers);
    const nb = aiAteliersCount(lot.detail_ateliers);
    if (nb > 0) { f[blocId('in-ateliers', k)] = String(Math.min(nb, 20)); if (touched) touched.push(k); }
    if (multi) f[blocId('bloc-nom', k)] = String(lot.nom || '').trim() || defaultBlocName(i);
    return f;
  }

  // Construit une demande complète à partir du JSON de l'IA (null si rien d'exploitable).
  function demandeFromAiResult(r, sourceName) {
    const str = (v) => (v === undefined || v === null ? '' : String(v).trim());
    const demandeText = str(r.demande);
    if (!str(r.client) && !str(r.titre) && !demandeText) return null;
    const type = str(r.type).toLowerCase().startsWith('pre') ? 'preconf' : 'normal';
    const fields = {};
    let paramRevealedState = true;
    let blocsState = [1];
    const touchedBlocs = [];

    // Hébergement + environnements hors prod : repris dans la description et la ligne MEP.
    // L'installation n'est jamais remplie par l'import (ni calcul ni IA) : elle se saisit à la main
    // (repère dans le rappel de calcul : cloud 0,5 j ; on-premise 2 j + 1 j par environnement hors prod).
    const hebergementRaw = str(r.hebergement || r.environnement);
    const envRaw = parseInt(r.environnements_hors_prod, 10);
    const envHorsProd = isFinite(envRaw) && envRaw >= 0 ? envRaw : null;

    if (type === 'normal') {
      fields['in-install'] = '0';
      fields['in-dev'] = String(aiDays(r.developpement_j));
      fields['in-connecteurs-f'] = String(aiDays(r.connecteurs_j));
      fields['in-connecteurs-detail'] = aiTextToRichHtml(r.detail_connecteurs);
      // Nombre d'environnements hors prod → ligne Mise en production.
      if (envHorsProd !== null) fields['in-env'] = String(Math.min(envHorsProd, 10));
      // Blocs du détail : "lots" (plusieurs lots de paramétrage) ou, à défaut, les champs à plat
      // (un seul bloc). Nombre d'ateliers d'un bloc = nombre de lignes de sa liste d'ateliers
      // (l'atelier de validation est inclus d'office) ; sinon, le nombre par défaut.
      const lots = aiLots(r);
      blocsState = lots.map((_, i) => i + 1);
      lots.forEach((lot, i) => Object.assign(fields, aiLotFields(lot, i + 1, i, lots.length > 1, touchedBlocs)));
      // Même logique que le gate : sans aucun jour saisi, on reste sur l'écran de paramétrage.
      paramRevealedState = lots.reduce((sum, lot) => sum + aiDays(lot.parametrage_j), 0) + aiDays(r.developpement_j) > 0;
    }

    const contexte = [];
    if (hebergementRaw) contexte.push('Hébergement : ' + hebergementRaw);
    if (envHorsProd !== null) contexte.push(envHorsProd + ' environnement' + (envHorsProd > 1 ? 's' : '') + ' hors prod');
    // Points à vérifier → commentaire du chiffrage (zone en bas du calculateur). Copilot peut
    // renvoyer une liste ou un texte ; une liste devient des puces.
    const points = Array.isArray(r.points_a_verifier)
      ? r.points_a_verifier.map(x => '- ' + str(x)).join('\n')
      : str(r.points_a_verifier);
    const commentaire = points ? '<b>Points à vérifier :</b><br>' + aiTextToRichHtml(points) : '';
    const now = new Date().toISOString();
    return {
      id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      client: str(r.client) || '(client à préciser)',
      titre: str(r.titre) || truncateText(demandeText, 60),
      demande: demandeText + (contexte.length ? '\n\n' + contexte.join(', ') : ''),
      demandeur: str(r.demandeur),
      jira: str(r.jira),
      statut: STATUTS[0],
      date_creation: now, date_maj: now,
      type, total_forfait: '', total_tma: '',
      etat_json: JSON.stringify({ currentType: type, atelierTouched: touchedBlocs.includes(1), atelierTouchedBlocs: touchedBlocs, blocs: blocsState, paramRevealed: paramRevealedState, manualTouched: [], fields }),
      mail_html: '', mail_texte: '', commentaire,
      numero_commande: '', temps_passe_forfait: '', temps_passe_tma: '',
      ia_source: sourceName, ia_justification: str(r.justification),
      notes_internes: str(r.justification) ? 'Justification de l’IA : ' + str(r.justification) : ''
    };
  }

  async function listInboxFiles() {
    const inbox = await dirHandle.getDirectoryHandle(INBOX_DIR, { create: true });
    const files = [];
    for await (const [name, h] of inbox.entries()) {
      if (h.kind === 'file' && /\.json$/i.test(name)) files.push(h);
    }
    return { inbox, files };
  }

  // Met à jour le bouton "N chiffrage(s) en attente d'import" (caché s'il n'y en a aucun).
  async function refreshInboxCount() {
    const btn = document.getElementById('btn-import-ia');
    let n = 0;
    if (dirHandle && fileHandle) {
      try { n = (await listInboxFiles()).files.length; } catch (e) { console.error('boîte d’arrivée IA', e); }
    }
    btn.textContent = n + ' chiffrage' + (n > 1 ? 's' : '') + ' en attente d’import : importer';
    btn.classList.toggle('hidden', n === 0);
    return n;
  }

  // Fichier inexploitable : rangé dans INBOX_DIR/erreurs pour ne pas être recompté à chaque fois
  // (copie puis suppression : l'API "déplacer" n'est pas disponible partout).
  async function moveToErrors(inbox, h) {
    try {
      const errDir = await inbox.getDirectoryHandle('erreurs', { create: true });
      const content = await (await h.getFile()).text();
      const w = await (await errDir.getFileHandle(h.name, { create: true })).createWritable();
      await w.write(content);
      await w.close();
      await inbox.removeEntry(h.name);
    } catch (e) { console.error('déplacement vers erreurs/ de ' + h.name, e); }
  }

  async function importInbox() {
    if (!dirHandle || !fileHandle) return;
    if (!(await verifyPermission(dirHandle, true))) { setFileStatus('Permission refusée sur le dossier.'); return; }
    const { inbox, files } = await listInboxFiles();
    const known = new Set(demandes.map(d => d.ia_source).filter(Boolean));
    const toImport = [], alreadyKnown = [], invalid = [];
    for (const h of files) {
      if (known.has(h.name)) { alreadyKnown.push(h.name); continue; } // déjà importé (ex : suppression ratée la dernière fois)
      let r = null;
      try { r = parseAiJson(await (await h.getFile()).text()); } catch (e) { r = null; }
      if (!r || !demandeFromAiResult(r, h.name)) { invalid.push(h.name); await moveToErrors(inbox, h); continue; }
      toImport.push({ r, source: h.name });
    }
    const imported = addAiDemandes(toImport);

    // Publication immédiate dans le CSV ; les JSON ne sont supprimés que si elle a réussi
    // (sinon ils restent là et seront reconnus comme déjà importés la prochaine fois).
    if (imported.length || alreadyKnown.length) {
      const saved = await saveDemandes();
      if (saved) {
        for (const name of imported.map(d => d.ia_source).concat(alreadyKnown)) {
          try { await inbox.removeEntry(name); } catch (e) { console.error('suppression ' + name, e); }
        }
      }
    }
    await refreshInboxCount();

    const parts = [];
    if (imported.length) parts.push(imported.length + ' chiffrage' + (imported.length > 1 ? 's importés' : ' importé') + ' (repérés IA, à relire)');
    if (invalid.length) parts.push(invalid.length + ' fichier' + (invalid.length > 1 ? 's illisibles rangés' : ' illisible rangé') + ' dans « ' + INBOX_DIR + '/erreurs » : ' + invalid.join(', '));
    if (parts.length) showToast(parts.join('\n'), invalid.length ? 'warn' : 'info');
  }

  // Historique pour l'agent Copilot, réécrit à chaque enregistrement : un texte structuré avec
  // une section par chiffrage (titre "Client — Titre"), pour que chaque chiffrage reste entier
  // quand Copilot découpe le document. Uniquement des informations lisibles (pas de JSON du
  // calculateur ni de HTML de mail) ; versions archivées exclues.
  function mdText(v) { return String(v || '').replace(/\r/g, '').trim(); }
  function mdList(html) {
    const t = htmlToPlainText(html || '').split('\n').map(l => l.trim()).filter(Boolean)
      .map(l => '- ' + l.replace(/^[•\-*]\s*/, ''));
    return t.join('\n');
  }
  function buildHistoryMarkdown(rows) {
    const list = rows.filter(d => d.type && d.statut !== 'Archivé')
      .sort((a, b) => (b.date_creation || '').localeCompare(a.date_creation || ''));
    const out = [
      '# Historique des chiffrages DocuWare',
      '',
      'Généré automatiquement par l’outil de chiffrage le ' + new Date().toLocaleString('fr-FR') + ', ' + list.length + ' chiffrage(s).',
      'Jours en jours-homme. « Jours saisis » = postes estimés (paramétrage, installation, développement, connecteurs) ;',
      'gestion de projet, spécifications/ateliers, recette, mise en production, documentation et VSR sont calculés',
      'par l’outil à partir du paramétrage et inclus dans les totaux. Le statut « Validé » signifie que le client a commandé.',
      ''
    ];
    list.forEach(d => {
      let f = {};
      try { f = (JSON.parse(d.etat_json || '{}').fields) || {}; } catch (e) { f = {}; }
      const isProjet = d.type === 'normal';
      const n = (id) => fmtNum(parseTotalNum(f[id]));
      out.push('## ' + mdText(d.client) + ' : ' + mdText(d.titre), '');
      out.push('- Statut : ' + (d.statut || 'non renseigné'));
      out.push('- Type : ' + (isProjet ? 'Projet' : 'Préconf (forfait fixe)'));
      if (d.date_creation) out.push('- Date de la demande : ' + d.date_creation.slice(0, 10));
      if (d.demandeur) out.push('- Demandeur : ' + mdText(d.demandeur));
      let st = {};
      try { st = JSON.parse(d.etat_json || '{}'); } catch (e) { st = {}; }
      const keys = Array.isArray(st.blocs) && st.blocs.length ? st.blocs.map(Number) : [1];
      const multi = isProjet && keys.length > 1;
      const nomBloc = (k, i) => f[blocId('bloc-nom', k)] || defaultBlocName(i);
      if (isProjet) {
        const totalParam = keys.reduce((sum, k) => sum + parseTotalNum(f[blocId('in-config', k)]), 0);
        const parBloc = multi ? ' (' + keys.map((k, i) => nomBloc(k, i) + ' ' + n(blocId('in-config', k))).join(' · ') + ')' : '';
        out.push('- Jours saisis : paramétrage ' + fmtNum(totalParam) + parBloc + ' · installation ' + n('in-install') + ' · développement ' + n('in-dev') + ' · connecteurs ' + n('in-connecteurs-f'));
        const at = keys.map((k, i) => f[blocId('in-ateliers', k)] ? (multi ? nomBloc(k, i) + ' ' : '') + f[blocId('in-ateliers', k)] : '').filter(Boolean);
        if (at.length) out.push('- Ateliers : ' + at.join(' · ') + ' (+ 1 atelier de validation' + (multi ? ' par lot' : '') + ')');
      }
      out.push('- Total : ' + fmtCell(d.total_forfait) + ' j au forfait' + (d.total_tma ? ' + ' + fmtCell(d.total_tma) + ' j en TMA' : ''));
      const demande = mdText(d.demande).replace(/\n{2,}/g, '\n'); // texte brut (pas du HTML)
      if (demande) out.push('', '**Demande** : ' + demande.replace(/\n/g, '  \n'));
      const sections = [];
      (isProjet ? keys : [1]).forEach((k, i) => {
        const suffix = multi ? ' (' + nomBloc(k, i) + ')' : '';
        sections.push([blocId('in-ateliers-detail', k), 'Ateliers' + suffix], [blocId('in-detail', k), 'Paramétrages' + suffix]);
      });
      sections.push(['in-connecteurs-detail', 'Connecteurs']);
      sections.forEach(([id, label]) => {
        const l = mdList(f[id]);
        if (l) out.push('', '**' + label + '** :', l);
      });
      out.push('');
    });
    return out.join('\n');
  }
  async function writeHistoryFile(rows) {
    if (!dirHandle) return;
    try {
      const fh = await dirHandle.getFileHandle(HISTORY_FILE, { create: true });
      const w = await fh.createWritable();
      await w.write(buildHistoryMarkdown(rows));
      await w.close();
    } catch (e) {
      console.error('historique IA', e); // pas bloquant : le CSV principal, lui, est bien enregistré
    }
  }

  function deleteDemande(id) {
    if (!confirm('Supprimer cette demande ? C’est irréversible.')) return;
    demandes = demandes.filter(d => d.id !== id);
    dirtyDemandeIds.delete(id);
    deletedDemandeIds.add(id);
    if (currentDemandeId === id) { currentDemandeId = null; hideDemandeContextBar(); }
    commitLocal();
  }

  // Duplique une demande (chiffrage compris) pour repartir d'une base existante : on garde
  // client, demandeur, texte, calculateur, mail et commentaire, mais la copie est une nouvelle
  // demande à part entière — statut remis au départ, dates du jour, et ni ticket Jira ni
  // suivi de commande (n° / temps passé), qui sont propres à la demande d'origine.
  function duplicateDemande(id) {
    if (!id) return;
    // Si c'est la demande ouverte, on capture d'abord l'état courant du calculateur pour
    // ne pas dupliquer une version périmée.
    if (currentDemandeId === id) syncCurrentDemandeFromCalculator();
    const src = demandes.find(x => x.id === id);
    if (!src) return;
    const now = new Date().toISOString();
    const d = Object.assign({}, src, {
      id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      titre: (src.titre || truncateText(src.demande || '', 60) || 'Sans titre') + ' (copie)',
      jira: '',
      statut: STATUTS[0],
      date_creation: now, date_maj: now,
      numero_commande: '', temps_passe_forfait: '', temps_passe_tma: '',
      ia_source: '', ia_justification: ''
    });
    demandes.push(d);
    dirtyDemandeIds.add(d.id);
    commitLocal();
    // On ouvre directement la copie, curseur dans le titre : en pratique on veut presque
    // toujours le renommer juste après.
    openDemande(d.id);
    document.getElementById('dc-titre').focus();
    document.getElementById('dc-titre').select();
  }
