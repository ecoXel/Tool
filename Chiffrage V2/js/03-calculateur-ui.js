/* Reinitialisation, choix du type, apercu mail, gate parametrage */
  // ── Reset complet ─────────────────────────────────────────
  // resetCalculatorUI() remet juste l'écran calculateur à zéro (utilisé aussi bien par le
  // bouton "Nouveau chiffrage" que par l'ouverture d'une demande, qui elle garde son contexte).
  function resetCalculatorUI() {
    currentType = null;
    atelierTouched = new Set();
    blocKeys = [1];
    paramRevealed = false;
    manualTouched = new Set();
    document.querySelectorAll('.type-btn').forEach(b => b.classList.remove('active'));
    document.getElementById('chiffrage-wrap').classList.add('hidden');
    document.getElementById('empty-state').classList.remove('hidden');
    document.getElementById('right-actions').style.display = 'none';
    document.getElementById('type-badge').style.display = 'none';
    document.querySelectorAll('footer.rappel-footer details').forEach(d => { d.classList.add('hidden'); d.open = false; });
    document.getElementById('mail-block').classList.add('hidden');
    setMailToggleLabels(false);
    document.getElementById('chiffrage-body').innerHTML = '';
    document.getElementById('total-block-single').classList.remove('hidden');
    document.getElementById('total-block-split').classList.add('hidden');
    document.getElementById('chiffrage-comment').innerHTML = '';
  }

  function resetAll() {
    // "Nouveau chiffrage" depuis la barre du haut : on quitte toute demande en cours.
    currentDemandeId = null;
    hideDemandeContextBar();
    resetCalculatorUI();
  }

  // ── Capture/réapplique les valeurs du paramétrage à la bascule gate -> tableau complet ──
  function captureParamValues() {
    const ids = ['in-install', 'in-dev', 'in-config', 'in-install-tma', 'in-dev-tma', 'in-config-tma', 'in-detail'];
    const vals = {};
    ids.forEach(id => { const el = document.getElementById(id); if (el) vals[id] = getFieldRawValue(el); });
    return vals;
  }
  function applyParamValues(vals) {
    Object.keys(vals).forEach(id => { const el = document.getElementById(id); if (el) setFieldRawValue(el, vals[id]); });
  }

  // ── Choix du type ────────────────────────────────────────
  // "Chrome" commune (badges, rappel, visibilité des blocs) factorisée pour pouvoir
  // être rejouée depuis setType() (clic utilisateur) OU depuis la restauration d'une
  // demande sauvegardée (loadDemandeIntoCalculatorState), sans dupliquer la logique.
  function applyTypeChrome(type) {
    document.querySelectorAll('.type-btn').forEach(b => b.classList.toggle('active', b.dataset.type === type));

    document.querySelectorAll('footer.rappel-footer details').forEach(d => { d.classList.add('hidden'); d.open = false; });
    document.getElementById('rappel-' + type).classList.remove('hidden');

    document.getElementById('empty-state').classList.add('hidden');
    document.getElementById('chiffrage-wrap').classList.remove('hidden');
    document.getElementById('mail-block').classList.add('hidden');
    setMailToggleLabels(false);

    const labels = { preconf: 'Préconfiguré', normal: 'Projet normal' };
    const badge = document.getElementById('type-badge');
    badge.style.display = 'inline-block';
    badge.textContent = labels[type];

    document.getElementById('total-block-single').classList.toggle('hidden', type === 'normal');
    document.getElementById('total-block-split').classList.toggle('hidden', type !== 'normal');
  }

  function renderTypeBody(type) {
    if (TEMPLATES[type].gate) {
      // type "Projet" : on ne montre que le paramétrage tant qu'il n'est pas rempli
      document.getElementById('right-actions').style.display = 'none';
      document.getElementById('total-block-single').classList.add('hidden');
      document.getElementById('total-block-split').classList.add('hidden');
      document.getElementById('chiffrage-body').innerHTML = TEMPLATES[type].gate();
    } else {
      // type "Préconf" : pas de paramétrage de base, tableau complet direct
      paramRevealed = true;
      document.getElementById('right-actions').style.display = 'flex';
      document.getElementById('chiffrage-body').innerHTML = TEMPLATES[type].full();
    }
  }

  function setType(type, btn) {
    currentType = type;
    atelierTouched = new Set();
    blocKeys = [1];
    paramRevealed = false;
    manualTouched = new Set();
    applyTypeChrome(type);
    renderTypeBody(type);
    update();
    // Demande pas encore typée : le choix est définitif, on l'enregistre tout de suite.
    if (currentDemandeId) {
      syncCurrentDemandeFromCalculator();
      commitLocal();
      updateTypeZone();
    }
  }

  // Le choix du type n'apparaît que pour une demande qui n'en a pas encore (anciennes demandes) ;
  // les calculateurs vierges ont leur type fixé par le menu.
  function updateTypeZone() {
    const d = currentDemandeId ? demandes.find(x => x.id === currentDemandeId) : null;
    document.getElementById('type-zone').classList.toggle('hidden', !(d && !d.type && !currentType));
  }

  // Menu Préconf / Projet : calculateur vierge, sans demande rattachée ni enregistrement.
  function openBlankCalculator(type) {
    if (currentDemandeId) { syncCurrentDemandeFromCalculator(); commitLocal(); publishIfConnected(); }
    resetAll();
    showView('chiffrage', type);
    setType(type);
    updateTypeZone();
  }

  // ── Bascule le gate paramétrage vers le tableau complet ────
  function revealFull() {
    const saved = captureParamValues();
    // On mémorise le champ actif et la position du curseur : le tableau complet remplace
    // tout le HTML (nouveaux éléments), donc le focus serait perdu sans ça au 1er chiffre tapé.
    const active = document.activeElement;
    const activeId = (active && saved.hasOwnProperty(active.id)) ? active.id : null;
    const selStart = activeId && typeof active.selectionStart === 'number' ? active.selectionStart : null;
    const selEnd = activeId && typeof active.selectionEnd === 'number' ? active.selectionEnd : null;

    paramRevealed = true;
    document.getElementById('chiffrage-body').innerHTML = TEMPLATES[currentType].full();
    applyParamValues(saved);
    document.getElementById('right-actions').style.display = 'flex';
    document.getElementById('total-block-single').classList.toggle('hidden', currentType === 'normal');
    document.getElementById('total-block-split').classList.toggle('hidden', currentType !== 'normal');

    if (activeId) {
      const el = document.getElementById(activeId);
      if (el) {
        suppressAutoSelect = true;
        el.focus();
        if (selStart !== null) {
          // setSelectionRange est refusé sur input[type=number] : bascule temporaire en text.
          const originalType = el.type;
          try {
            el.type = 'text';
            el.setSelectionRange(selStart, selEnd);
          } catch (e) { /* tant pis, le focus reste au bon endroit */ }
          el.type = originalType;
        }
        suppressAutoSelect = false;
      }
    }
  }

  // ── Aperçu mail à la demande ───────────────────────────────
  // Les deux boutons (en haut du tableau et sous le commentaire) affichent / masquent l'aperçu.
  function setMailToggleLabels(showing) {
    ['btn-mail-toggle', 'btn-mail-toggle-bottom'].forEach(id => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.textContent = showing ? "Masquer l'aperçu" : "Afficher l'aperçu";
      btn.classList.toggle('active-toggle', showing);
    });
  }
  function toggleMail(fromBottom) {
    const block = document.getElementById('mail-block');
    const showing = !block.classList.contains('hidden');
    if (showing) {
      block.classList.add('hidden');
      setMailToggleLabels(false);
    } else {
      block.classList.remove('hidden');
      setMailToggleLabels(true);
      // Afficher l'aperçu est le moment naturel où le chiffrage est "prêt" : on en profite pour
      // enregistrer (en local) plutôt que de compter sur le clic explicite sur Enregistrer.
      syncCurrentDemandeFromCalculator();
      commitLocal();
      publishIfConnected();
      // Les deux boutons (haut et bas) amènent à l'aperçu.
      block.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
