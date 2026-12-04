/* Carte de la demande ouverte, reimport JSON Copilot */
  // ── Carte "demande ouverte" au-dessus du calculateur : tout y est modifiable sur place ──
  function showDemandeContextBar(d) {
    document.getElementById('demande-card').classList.remove('hidden');
    document.getElementById('dc-client').value = d.client || '';
    document.getElementById('dc-demandeur').value = d.demandeur || '';
    document.getElementById('dc-titre').value = d.titre || '';
    document.getElementById('dc-jira').value = d.jira || '';
    const demandeEl = document.getElementById('dc-demande');
    demandeEl.value = d.demande || '';
    autoGrow(demandeEl);
    renderDemandeurDatalist();
    refreshCardMeta(d);
    const ia = document.getElementById('dc-ia');
    ia.classList.toggle('hidden', !d.ia_source);
    ia.title = d.ia_justification ? 'Justification de l’IA : ' + d.ia_justification : '';
    const sel = document.getElementById('ctx-statut');
    sel.innerHTML = STATUTS.map(s => `<option value="${escapeHtml(s)}"${s === d.statut ? ' selected' : ''}>${escapeHtml(s)}</option>`).join('');

    // Notes internes : repliées ou dépliées selon le dernier choix (mémorisé sur ce poste).
    const notesBlock = document.getElementById('notes-internes-block');
    document.getElementById('notes-internes').value = d.notes_internes || '';
    updateNotesInternesFlag(d);
    let open = false;
    try { open = localStorage.getItem(NOTES_OPEN_LS_KEY) === '1'; } catch (e) { /* stockage indisponible : replié */ }
    notesBlock.open = open;
    if (open) autoGrow(document.getElementById('notes-internes'));
  }
  function hideDemandeContextBar() {
    document.getElementById('demande-card').classList.add('hidden');
  }
  // Dates et lien Jira (seules parties non saisies de la carte).
  function refreshCardMeta(d) {
    document.getElementById('dc-date-creation').textContent = formatDateOnlyFr(d.date_creation) || '';
    document.getElementById('dc-date-maj').textContent = formatDateFr(d.date_maj) || '';
    const link = document.getElementById('dc-jira-link');
    const avecLien = !!d.jira && !!getJiraBaseUrl();
    link.classList.toggle('hidden', !avecLien);
    if (avecLien) link.href = jiraUrl(d.jira);
  }
  // La description s'agrandit avec son contenu (pas d'ascenseur dans un si petit champ).
  function autoGrow(el) {
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 2 + 'px';
  }
  // Champ de la carte modifié (à la sortie du champ) : enregistrement local immédiat ; la
  // publication dans le fichier partagé suit les points habituels (badge, mail, sortie de la demande).
  function onCardFieldChange(field, el) {
    if (!currentDemandeId) return;
    const d = demandes.find(x => x.id === currentDemandeId);
    if (!d) return;
    const value = el.value.trim();
    if ((field === 'client' || field === 'titre') && !value) {
      showToast(field === 'client' ? 'Le client ne peut pas être vide.' : 'Le titre ne peut pas être vide : c’est ce qui s’affiche dans le tableau.', 'error');
      el.value = d[field] || '';
      return;
    }
    if (value === (d[field] || '')) return;
    d[field] = value;
    d.date_maj = new Date().toISOString();
    dirtyDemandeIds.add(d.id);
    if (field === 'demandeur') saveDemandeurSuggestion(value);
    commitLocal();
    refreshCardMeta(d);
    if (field === 'client' || field === 'titre') update(); // l'intro du mail reprend client et titre
  }

  // ── Réimport d'un JSON Copilot dans la demande ouverte ──
  // Remplacé : jours, hébergement/environnements, textes de détail, liste des ateliers,
  // description. Ajouté : justification (notes internes), points à vérifier (commentaire).
  // Jamais touché : client, titre, demandeur, statut, Jira, dates, type, lignes forcées à la main.
  // (L'installation n'en fait pas partie : saisie à la main, jamais modifiée par un import.)
  // Hors blocs du détail (traités à part : ateliers + paramétrage par bloc).
  const REIMPORT_DAYS = [['in-dev', 'Développement'], ['in-connecteurs-f', 'Connecteurs']];
  const REIMPORT_TEXTS = [['in-connecteurs-detail', 'Détail connecteurs']];
  const BLOC_BASES = ['in-config', 'in-config-tma', 'in-detail', 'in-ateliers', 'in-ateliers-detail', 'v-spec-f', 'v-spec-t', 'bloc-nom'];

  // Lignes d'aperçu pour un bloc : ancien bloc ok (ou undefined si nouveau) → valeurs prévues set (bloc nk).
  function blocDiffLines(oldF, ok, set, nk, label) {
    const out = [];
    const lbl = (base) => base + (label ? ' (' + escapeHtml(label) + ')' : '');
    const has = (b) => set[blocId(b, nk)] !== undefined;
    const oldVal = (b) => ok === undefined ? undefined : oldF[blocId(b, ok)];
    if (has('in-config')) {
      const a = parseTotalNum(oldVal('in-config')), b = parseTotalNum(set[blocId('in-config', nk)]);
      if (a !== b || ok === undefined) out.push(`<li><b>${lbl('Paramétrages')}</b> : ${ok === undefined ? 'nouveau lot, ' : fmtNum(a) + ' j → '}<b>${fmtNum(b)} j</b></li>`);
    }
    if (has('in-ateliers')) {
      const a = oldVal('in-ateliers') !== undefined ? parseInt(oldVal('in-ateliers'), 10) : null, b = parseInt(set[blocId('in-ateliers', nk)], 10);
      if (a !== b) out.push(`<li><b>${lbl('Ateliers')}</b> : ${ok === undefined ? '' : (a === null ? 'par défaut' : a) + ' → '}<b>${b}</b></li>`);
    }
    [['in-detail', 'Détail des paramétrages'], ['in-ateliers-detail', 'Liste des ateliers']].forEach(([b, name]) => {
      if (!has(b)) return;
      const a = htmlToPlainText(oldVal(b) || '').trim(), v = htmlToPlainText(set[blocId(b, nk)] || '').trim();
      if (a !== v && (ok !== undefined || v)) out.push(`<li><b>${lbl(name)}</b> : ${v ? (a ? 'modifié' : 'ajouté') : 'vidé'}</li>`);
    });
    return out;
  }
  let reimportPending = null; // { r, source, plan } prêt à appliquer

  function openReimport() {
    document.getElementById('reimport-text').value = '';
    document.getElementById('reimport-preview').innerHTML = '';
    document.getElementById('btn-apply-reimport').disabled = true;
    document.querySelector('input[name="reimport-mode"][value="ecraser"]').checked = true;
    reimportPending = null;
    document.getElementById('reimport-panel').classList.remove('hidden');
    document.getElementById('reimport-text').focus();
  }
  function closeReimport() {
    reimportPending = null;
    document.getElementById('reimport-panel').classList.add('hidden');
  }
  async function onReimportFile(evt) {
    const f = evt.target.files && evt.target.files[0];
    evt.target.value = '';
    if (!f) return;
    document.getElementById('reimport-text').value = await f.text();
    previewReimport(f.name);
  }

  function stateFields(d) {
    try { const st = JSON.parse(d.etat_json || '{}'); return { st, fields: st.fields || {} }; } catch (e) { return { st: {}, fields: {} }; }
  }

  // Calcule ce que le réimport changerait, et l'affiche (flèches avant → après).
  // Texte brut d'un champ riche, avec des puces "- " (format attendu par l'agent).
  function richToAiText(html) {
    return htmlToPlainText(html || '').split('\n').map(l => l.replace(/^\s*•\s*/, '- ')).join('\n').trim();
  }

  // Chiffrage actuel au format JSON de l'agent, pour une mise à jour par Copilot.
  function currentDemandeAsAiJson(d) {
    const { st, fields: f } = stateFields(d);
    const keys = Array.isArray(st.blocs) && st.blocs.length ? st.blocs.map(Number) : [1];
    const isProjet = d.type === 'normal';
    const heb = (String(d.demande || '').match(/Hébergement : ([^—,\n]+)/) || [])[1] || '';
    const description = String(d.demande || '').replace(/\n*Hébergement : [^\n]*$/, '').trim();
    const num = (id) => parseTotalNum(f[id]);
    return {
      client: d.client || '', titre: d.titre || '', demandeur: d.demandeur || '',
      demande: description,
      type: isProjet ? 'projet' : 'preconf',
      hebergement: heb.trim(),
      environnements_hors_prod: f['in-env'] !== undefined ? parseInt(f['in-env'], 10) || 0 : 1,
      // Plusieurs blocs : "lots" ; un seul : champs à plat (format habituel de l'agent).
      lots: isProjet && keys.length > 1 ? keys.map((k, i) => ({
        nom: f[blocId('bloc-nom', k)] || defaultBlocName(i),
        parametrage_j: num(blocId('in-config', k)),
        detail_parametrage: richToAiText(f[blocId('in-detail', k)]),
        detail_ateliers: richToAiText(f[blocId('in-ateliers-detail', k)])
      })) : undefined,
      parametrage_j: isProjet && keys.length > 1 ? undefined : (isProjet ? num('in-config') : 0),
      developpement_j: isProjet ? num('in-dev') : 0,
      connecteurs_j: isProjet ? num('in-connecteurs-f') : 0,
      detail_parametrage: isProjet && keys.length > 1 ? undefined : richToAiText(f['in-detail']),
      detail_connecteurs: richToAiText(f['in-connecteurs-detail']),
      detail_ateliers: isProjet && keys.length > 1 ? undefined : richToAiText(f['in-ateliers-detail']),
      justification: d.ia_justification || '',
      points_a_verifier: ''
    };
  }

  function copyForAi() {
    if (!currentDemandeId) return;
    syncCurrentDemandeFromCalculator();
    const d = demandes.find(x => x.id === currentDemandeId);
    if (!d) return;
    const commentTxt = richToAiText(d.commentaire);
    const text = [
      'Voici un chiffrage DocuWare existant. De nouvelles informations sont arrivées (ci-dessous) :',
      'mets ce chiffrage à jour en suivant tes instructions habituelles.',
      '- Renvoie le JSON COMPLET, au même format, avec toutes les clés (y compris celles qui ne changent pas).',
      '- Garde ce qui reste valable ; ne modifie que ce que les nouvelles informations justifient.',
      '- Dans "justification", explique ce qui change par rapport à la version actuelle et pourquoi.',
      '',
      'Chiffrage actuel (total actuel : ' + (fmtCell(d.total_forfait) || '0') + ' j au forfait, ' + (fmtCell(d.total_tma) || '0') + ' j en TMA) :',
      '```json',
      JSON.stringify(currentDemandeAsAiJson(d), null, 2),
      '```',
      '',
      'Notes internes (justifications et réflexions précédentes) :',
      (d.notes_internes || '').trim() || '(aucune)',
      '',
      'Commentaire actuel (points à vérifier, remarques) :',
      commentTxt || '(aucun)',
      '',
      'Nouvelles informations :',
      ''
    ].join('\n');
    const btn = document.getElementById('btn-copy-ai');
    navigator.clipboard.writeText(text).then(() => {
      setLabel(btn, 'Copié !');
      setTimeout(() => { setLabel(btn, 'Copier pour l’IA'); }, 2000);
    }).catch(() => showToast('Copie impossible dans le presse-papiers.', 'error'));
  }

  function previewReimport(sourceName) {
    const box = document.getElementById('reimport-preview');
    const btn = document.getElementById('btn-apply-reimport');
    reimportPending = null;
    btn.disabled = true;
    const d = currentDemandeId ? demandes.find(x => x.id === currentDemandeId) : null;
    const txt = document.getElementById('reimport-text').value;
    if (!d || !txt.trim()) { box.innerHTML = ''; return; }
    const list = parseAiJsonList(txt);
    // Client/titre de la demande en secours : un JSON partiel (ex. seulement les jours) reste valable.
    const nd = list.length ? demandeFromAiResult(Object.assign({ client: d.client, titre: d.titre }, list[0]), sourceName || 'reimport') : null;
    if (!nd) { box.innerHTML = '<div class="reimport-warn">Pas de JSON Copilot exploitable dans ce texte.</div>'; return; }

    if (currentDemandeId) syncCurrentDemandeFromCalculator(); // comparer avec l'état réellement à l'écran
    const oldF = stateFields(d).fields;
    const newF = stateFields(nd).fields;
    const lines = [];
    const notes = [];
    if (list.length > 1) notes.push('Plusieurs demandes dans le texte : seule la première est utilisée.');
    const isProjet = d.type === 'normal';
    if (nd.type !== d.type) notes.push('Type « ' + (nd.type === 'preconf' ? 'Préconf' : 'Projet') + ' » du JSON ignoré : la demande reste en ' + (isProjet ? 'Projet' : 'Préconf') + '.');
    const plan = {};
    // Une clé absente du JSON ne touche à rien (Copilot peut ne renvoyer que ce qui change) ;
    // une clé présente, même vide ou à 0, remplace la valeur actuelle.
    const r = list[0];
    const has = (k) => Object.prototype.hasOwnProperty.call(r, k);
    const SOURCE_KEYS = {
      'in-config': ['parametrage_j'],
      'in-dev': ['developpement_j'], 'in-connecteurs-f': ['connecteurs_j'],
      'in-detail': ['detail_parametrage'], 'in-connecteurs-detail': ['detail_connecteurs'], 'in-ateliers-detail': ['detail_ateliers']
    };
    const provided = (id) => SOURCE_KEYS[id].some(has);
    let blocPlan = null;
    if (isProjet) {
      // ── Blocs du détail : "lots" → restructuration complète (un bloc par lot, dans l'ordre) ;
      // champs à plat → bloc 1 seulement. Les saisies manuelles d'un bloc (TMA du paramétrage et
      // des ateliers, ateliers forcés) suivent le bloc de même position.
      const oldSt = stateFields(d).st;
      const oldKeys = Array.isArray(oldSt.blocs) && oldSt.blocs.length ? oldSt.blocs.map(Number) : [1];
      const oldTouched = new Set((oldSt.atelierTouchedBlocs || []).map(Number));
      if (oldSt.atelierTouched) oldTouched.add(1);
      const oldNames = oldKeys.map((k, i) => oldKeys.length > 1 ? (oldF[blocId('bloc-nom', k)] || defaultBlocName(i)) : '');
      const hasLots = has('lots') && Array.isArray(r.lots) && r.lots.some(x => x && typeof x === 'object');
      const flatKeys = ['parametrage_j', 'detail_parametrage', 'detail_ateliers'].filter(has);
      if (hasLots) {
        const newKeys = stateFields(nd).st.blocs || [1];
        const multi = newKeys.length > 1;
        const set = {}, remove = [], remap = {}, touched = [];
        oldKeys.forEach(ok => BLOC_BASES.forEach(b => remove.push(blocId(b, ok))));
        newKeys.forEach((nk, i) => {
          const ok = oldKeys[i];
          ['in-config', 'in-detail', 'in-ateliers-detail', 'in-ateliers', 'bloc-nom'].forEach(b => {
            if (newF[blocId(b, nk)] !== undefined) set[blocId(b, nk)] = newF[blocId(b, nk)];
          });
          if (newF[blocId('in-ateliers', nk)] !== undefined) touched.push(nk);
          if (ok !== undefined) {
            ['in-config-tma', 'v-spec-t', 'v-spec-f'].forEach(b => { if (oldF[blocId(b, ok)] !== undefined) set[blocId(b, nk)] = oldF[blocId(b, ok)]; });
            remap[blocId('v-spec-f', ok)] = blocId('v-spec-f', nk);
            if (newF[blocId('in-ateliers', nk)] === undefined && oldTouched.has(ok) && oldF[blocId('in-ateliers', ok)] !== undefined) {
              set[blocId('in-ateliers', nk)] = oldF[blocId('in-ateliers', ok)];
              touched.push(nk);
            }
          }
          const label = multi ? (newF[blocId('bloc-nom', nk)] || defaultBlocName(i)) : '';
          const renamed = ok !== undefined && multi && oldKeys.length > 1 && oldNames[i] !== label;
          if (renamed) lines.push(`<li><b>Lot renommé</b> : ${escapeHtml(oldNames[i])} → <b>${escapeHtml(label)}</b></li>`);
          lines.push(...blocDiffLines(oldF, ok, set, nk, label));
        });
        oldKeys.slice(newKeys.length).forEach((ok, j) => lines.push(`<li><b>Lot supprimé</b> : ${escapeHtml(oldNames[newKeys.length + j] || 'lot ' + (newKeys.length + j + 1))}</li>`));
        blocPlan = { keys: newKeys, set, remove, remap, touched };
      } else if (flatKeys.length) {
        const set = {}, touched = [];
        if (has('parametrage_j')) set['in-config'] = newF['in-config'];
        if (has('detail_parametrage')) set['in-detail'] = newF['in-detail'];
        if (has('detail_ateliers')) {
          set['in-ateliers-detail'] = newF['in-ateliers-detail'];
          if (newF['in-ateliers'] !== undefined) { set['in-ateliers'] = newF['in-ateliers']; touched.push(1); }
        }
        lines.push(...blocDiffLines(oldF, 1, set, 1, oldNames[0]));
        blocPlan = { keys: oldKeys, set, remove: [], remap: null, touched };
      }

      REIMPORT_DAYS.filter(([id]) => provided(id)).forEach(([id, label]) => {
        const a = parseTotalNum(oldF[id]), b = parseTotalNum(newF[id]);
        plan[id] = String(b);
        if (a !== b) lines.push(`<li><b>${label}</b> : ${fmtNum(a)} j → <b>${fmtNum(b)} j</b></li>`);
      });
      if (newF['in-env'] !== undefined && has('environnements_hors_prod')) {
        const a = oldF['in-env'] !== undefined ? parseInt(oldF['in-env'], 10) : 1, b = parseInt(newF['in-env'], 10);
        plan['in-env'] = String(b);
        if (a !== b) lines.push(`<li><b>Environnements hors prod</b> : ${a} → <b>${b}</b></li>`);
      }
      REIMPORT_TEXTS.filter(([id]) => provided(id)).forEach(([id, label]) => {
        const a = htmlToPlainText(oldF[id] || '').trim(), b = htmlToPlainText(newF[id] || '').trim();
        plan[id] = newF[id] || '';
        if (a !== b) lines.push(`<li><b>${label}</b> : ${b ? (a ? 'modifié' : 'ajouté') : 'vidé'}</li>`);
      });
    }
    if (!has('demande') || !String(r.demande || '').trim()) nd.demande = ''; // description absente : on garde l'actuelle
    if (nd.demande && nd.demande !== (d.demande || '')) lines.push('<li><b>Description du besoin</b> : remplacée</li>');
    if (nd.commentaire) lines.push('<li><b>Points à vérifier</b> : ajoutés au commentaire</li>');
    if (nd.ia_justification === (d.ia_justification || '')) nd.ia_justification = ''; // même justification : rien à ajouter
    if (nd.ia_justification) lines.push('<li><b>Justification</b> : ajoutée aux notes internes</li>');

    box.innerHTML = (lines.length ? '<ul>' + lines.join('') + '</ul>' : '<div class="reimport-warn">Aucun changement par rapport à la demande actuelle.</div>')
      + notes.map(n => `<div class="reimport-warn">${escapeHtml(n)}</div>`).join('')
      + '<div class="reimport-hint">Inchangés : client, titre, demandeur, statut, Jira, installation, lignes modifiées à la main, et tout champ absent du JSON.</div>';
    if (lines.length) {
      reimportPending = { nd, plan, blocPlan, source: sourceName || ('reimport-' + new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)) };
      btn.disabled = false;
    }
  }

  function applyReimport() {
    const d = currentDemandeId ? demandes.find(x => x.id === currentDemandeId) : null;
    if (!d || !reimportPending) return;
    const { nd, plan, blocPlan, source } = reimportPending;
    const mode = document.querySelector('input[name="reimport-mode"]:checked').value;
    syncCurrentDemandeFromCalculator();
    const now = new Date();
    const nowIso = now.toISOString();

    if (mode === 'version') {
      // Photo de la version actuelle, au statut Archivé ; la demande d'origine (Jira, suivi de
      // commande…) reste la ligne "vivante" et reçoit le nouveau chiffrage.
      const archive = Object.assign({}, d, {
        id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        titre: (d.titre || '') + ' (version du ' + now.toLocaleDateString('fr-FR') + ')',
        statut: 'Archivé',
        date_maj: nowIso
      });
      demandes.push(archive);
      dirtyDemandeIds.add(archive.id);
    }

    const { st, fields } = stateFields(d);
    Object.assign(fields, plan);
    const newState = Object.assign({ currentType: d.type, manualTouched: [] }, st, { fields });
    if (blocPlan) {
      blocPlan.remove.forEach(id => { delete fields[id]; });
      Object.assign(fields, blocPlan.set);
      newState.blocs = blocPlan.keys;
      const oldTouched = new Set((st.atelierTouchedBlocs || []).map(Number));
      if (st.atelierTouched) oldTouched.add(1);
      let touched;
      if (blocPlan.remap) {
        // Restructuration : les cases ateliers forcées à la main suivent leur bloc.
        touched = new Set(blocPlan.touched);
        const oldManual = st.manualTouched || [];
        const newManual = oldManual.filter(id => !/^v-spec-f/.test(id));
        Object.keys(blocPlan.remap).forEach(o => { if (oldManual.includes(o)) newManual.push(blocPlan.remap[o]); });
        newState.manualTouched = newManual;
      } else {
        touched = new Set([...oldTouched, ...blocPlan.touched]);
      }
      newState.atelierTouchedBlocs = Array.from(touched);
      newState.atelierTouched = touched.has(1);
    }
    const blocsOfState = Array.isArray(newState.blocs) && newState.blocs.length ? newState.blocs.map(Number) : [1];
    const paramTotal = blocsOfState.reduce((sum, k) => sum + parseTotalNum(fields[blocId('in-config', k)]), 0);
    if (d.type === 'normal' && paramTotal + parseTotalNum(fields['in-install']) + parseTotalNum(fields['in-dev']) > 0) newState.paramRevealed = true;
    d.etat_json = JSON.stringify(newState);
    if (nd.demande) d.demande = nd.demande;
    if (nd.commentaire) d.commentaire = (d.commentaire ? d.commentaire + '<br>' : '') + nd.commentaire;
    if (nd.ia_justification) {
      const header = 'Réimport du ' + now.toLocaleDateString('fr-FR') + ', justification de l’IA : ' + nd.ia_justification;
      d.notes_internes = (d.notes_internes ? d.notes_internes.trimEnd() + '\n\n' : '') + header;
      d.ia_justification = nd.ia_justification;
    }
    d.ia_source = d.ia_source || source;
    d.date_maj = nowIso;
    dirtyDemandeIds.add(d.id);

    closeReimport();
    openDemande(d.id);                 // recalcule avec les nouvelles entrées
    syncCurrentDemandeFromCalculator(); // totaux et mail à jour
    commitLocal();
    publishIfConnected();
    showToast(mode === 'version' ? 'Réimport fait : l’ancienne version est gardée au statut « Archivé ».' : 'Réimport fait.', 'info');
  }
