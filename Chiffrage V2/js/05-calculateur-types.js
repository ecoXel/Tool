/* Calcul : type Projet, type Preconfigure, total + mail */
  // ── Type "normal" (Forfait / TMA) ─────────────────────────
  function updateNormal() {
    const p = paramSum(); // base = paramétrage seul (installation et développement autonomes, exclus)

    // Ateliers par bloc : nombre par défaut d'après le paramétrage du bloc (sauf saisie à la main),
    // puis nb / 2 + 0,5 j (1 atelier de validation inclus par bloc) ; 0 atelier = 0 j.
    const multiBlocs = blocKeys.length > 1;
    const blocs = blocKeys.map((k, i) => {
      const pk = val(blocId('in-config', k));
      const atEl = document.getElementById(blocId('in-ateliers', k));
      if (atEl && !atelierTouched.has(k)) atEl.value = defaultAteliers(pk);
      const nb = ival(blocId('in-ateliers', k));
      const nameEl = document.getElementById(blocId('bloc-nom', k));
      const nom = multiBlocs ? ((nameEl && nameEl.value.trim()) || defaultBlocName(i)) : '';
      // 0 atelier : rien, pas même l'atelier de validation.
      return { k, nb, nom, specDays: nb > 0 ? roundUp(0.5 * (nb + 1)) : 0 };
    });
    const baseEl = document.getElementById('d-detail-base');
    if (baseEl) baseEl.textContent = 'Ateliers et paramétrages' + (multiBlocs ? ' par lot' : '') + ', base de calcul (gestion, recette, doc, VSR) : ' + fmtNum(p) + ' j de paramétrage';

    const dMep = document.getElementById('d-mep');
    if (!dMep.querySelector('#in-env')) {
      dMep.innerHTML = qtyLine('environnement(s) hors prod ; 0 uniquement en production, MEP non incluse', 'in-env', 1, 0, 10, 1, 'updateNormal()');
    }
    const nbEnv = ival('in-env');
    const mepDays = nbEnv * 0.5;

    const connForfait = val('in-connecteurs-f');
    const connTMA = val('in-connecteurs-t');
    const connDetailEl = document.getElementById('in-connecteurs-detail');
    const connDetail = connDetailEl ? styleListsForMail(getFieldRawValue(connDetailEl).trim()) : '';

    const dForm = document.getElementById('d-formation');
    if (!dForm.querySelector('#in-sessions')) {
      dForm.innerHTML = qtyLine('session(s) (une session équivaut à 3h, max 8 participants, facturée 0,5 j par session)', 'in-sessions', 0, 0, 20, 1, 'updateNormal()', 'qty-line-nowrap');
    }
    const nbSess = ival('in-sessions');
    const formDays = nbSess * 0.5;

    // Petit paramétrage (≤ 3j) : forfait plancher au lieu du calcul en %, pour les tout petits projets
    // (remplace l'ancien type "Petit projet", fusionné ici).
    const isSmallParam = p <= 3;

    // Gestion de projet : total ~20% du paramétrage, ~50/50 forfait/TMA (forfait arrondi 0,5 sup., TMA = reste)
    const gestionTotal = isSmallParam ? 0.5 : roundUp(p * 0.20);
    const gestionForfait = roundUp(gestionTotal * 0.5);
    const gestionTMA = gestionTotal - gestionForfait;

    // Ateliers : pour un petit paramétrage (total ≤ 3 j), 0 par défaut, sauf si le nombre
    // d'ateliers du bloc a été modifié à la main : on applique alors la formule.
    blocs.forEach(b => setComputed(blocId('v-spec-f', b.k), (isSmallParam && !atelierTouched.has(b.k)) ? 0 : b.specDays));

    // Installation / Développement : forfait = saisi, TMA = saisie manuelle
    const installF = val('in-install'), installT = val('in-install-tma');
    const devF = val('in-dev'), devT = val('in-dev-tma');

    // Recette : 75% forfait / 25% TMA, mini 1j forfait dès que le total dépasse 1j, sinon tout en forfait
    const recetteTotal = isSmallParam ? 0.5 : roundUp(p * 0.30);
    let recetteForfait, recetteTMA;
    if (recetteTotal <= 1) { recetteForfait = recetteTotal; recetteTMA = 0; }
    else {
      recetteForfait = Math.min(recetteTotal, Math.max(1, roundUp(recetteTotal * 0.75)));
      recetteTMA = recetteTotal - recetteForfait;
    }

    // Documentation : pour un petit paramétrage, elle est incluse dans la MEP (comme dans l'ancien "Petit projet")
    const docDays = isSmallParam ? 0 : roundUp(p * 0.10);
    const vsrDays = isSmallParam ? 0 : roundUp(p * 0.10);

    // Ces cases sont éditables à la main : on pose la valeur calculée par défaut, sauf si
    // l'utilisateur l'a déjà modifiée (setComputed), puis on relit la valeur réellement
    // affichée (calculée ou modifiée) pour les totaux et le mail.
    setComputed('v-gestion-f', gestionForfait);
    setComputed('v-gestion-t', gestionTMA);
    setComputed('v-recette-f', recetteForfait);
    setComputed('v-recette-t', recetteTMA);
    setComputed('v-mep-f', mepDays);
    setComputed('v-doc-f', docDays);
    setComputed('v-vsr-t', vsrDays);
    setComputed('v-formation-t', formDays);

    const gestionForfaitFinal = val('v-gestion-f');
    const gestionTMAFinal = val('v-gestion-t');
    const recetteForfaitFinal = val('v-recette-f');
    const recetteTMAFinal = val('v-recette-t');
    const mepDaysFinal = val('v-mep-f');
    const docDaysFinal = val('v-doc-f');
    const vsrDaysFinal = val('v-vsr-t');
    const formDaysFinal = val('v-formation-t');
    // Cases sans règle de calcul (0 par défaut), saisissables si besoin
    const mepTMA = val('v-mep-t'), docTMA = val('v-doc-t');
    const vsrForfait = val('v-vsr-f'), formForfait = val('v-formation-f');
    // Une paire de lignes (Ateliers, Paramétrage) par bloc. Avec plusieurs blocs : une ligne
    // d'en-tête par lot (nom du lot, avec le total du lot, exclue des totaux généraux), puis ses
    // deux lignes, sans séparation entre elles.
    const blocItems = [];
    blocs.forEach(b => {
      const atDetail = richMailValue(blocId('in-ateliers-detail', b.k));
      const paDetail = paramDetail(b.k);
      const atDesc = b.nb > 0
        ? '<strong>Inclus :</strong> ' + b.nb + ' atelier' + (b.nb > 1 ? 's' : '') + ' de 2h + 1 atelier de validation (0,5 j par atelier supplémentaire)'
        : '0,5 j par atelier demandé';
      // (0 atelier : pas d'atelier de validation non plus)
      // keep : la ligne reste dans le mail même à 0 j si un détail a été saisi (ex. liste d'ateliers).
      const at = { keep: !!atDetail, label: 'Ateliers', desc: atDesc + (atDetail ? '<br><span style="font-style:italic;">' + atDetail + '</span>' : ''), forfait: val(blocId('v-spec-f', b.k)), tma: val(blocId('v-spec-t', b.k)) };
      const pa = { keep: !!paDetail, label: 'Paramétrages', desc: paDetail ? '<span style="font-style:italic;">' + paDetail + '</span>' : '', forfait: val(blocId('in-config', b.k)), tma: val(blocId('in-config-tma', b.k)) };
      if (multiBlocs) {
        blocItems.push({ isLotHeader: true, keep: at.keep || pa.keep, label: escapeHtml(b.nom), forfait: at.forfait + pa.forfait, tma: at.tma + pa.tma });
        blocItems.push(Object.assign(at, { sub: true }), Object.assign(pa, { sub: true, lotEnd: true }));
      } else {
        blocItems.push(at, pa);
      }
    });

    const items = [
      { label: 'Gestion de projet', desc: '<strong>Forfait :</strong> kick-off, point interne, mail<br><strong>TMA :</strong> Comitologie client (coproj, copil, etc.)', forfait: gestionForfaitFinal, tma: gestionTMAFinal },
      ...blocItems,
      { label: 'Installation', desc: '', forfait: installF, tma: installT },
      { label: 'Développements', desc: '', forfait: devF, tma: devT },
      { keep: !!connDetail, label: 'Connecteurs', desc: connDetail, forfait: connForfait, tma: connTMA },
      { label: 'Recette et ajustements', desc: '<strong>Forfait :</strong> recette interne, présentation Key Users, traitement des bugs remontés<br><strong>TMA :</strong> accompagnement et ajustement', forfait: recetteForfaitFinal, tma: recetteTMAFinal },
      { label: 'Mise en production', desc: nbEnv > 0 ? nbEnv + ' environnement' + (nbEnv > 1 ? 's' : '') : '', forfait: mepDaysFinal, tma: mepTMA },
      { label: 'Documentation', desc: 'DEX, DAT, passation support', forfait: docDaysFinal, tma: docTMA },
      { label: 'VSR', desc: 'accompagnement et correction post-livraison', forfait: vsrForfait, tma: vsrDaysFinal },
      { label: 'Formation', desc: nbSess > 0 ? nbSess + ' session' + (nbSess > 1 ? 's' : '') + ' (une session équivaut à 3h, max 8 participants, facturée 0,5 j par session)' : '', forfait: formForfait, tma: formDaysFinal },
    ];

    updateTotalAndMail(items, 'split');
  }

  function onAteliersChange(k) {
    k = k || 1;
    atelierTouched.add(k);
    // Changer le nombre d'ateliers est une intention explicite : la case forfait reprend la
    // valeur calculée même si elle avait été saisie à la main auparavant.
    manualTouched.delete(blocId('v-spec-f', k));
    updateNormal();
  }

  // ── Type "préconfiguré" ───────────────────────────────────
  function updatePreconf() {
    const GESTION_PC = 1;
    const ATELIER_PC = 0.5;
    const PARAM_PC = 3.5;
    const RECETTE_PC = 1;
    const VSR_PC = 0;
    const PARAM_PC_DESC = 'Environnement cloud, installation préconfigurée, configuration, DEX.';

    const dConn = document.getElementById('d-connecteurs-pc');
    if (!dConn.querySelector('#in-connecteurs-pc')) {
      dConn.innerHTML = qtyLine('connecteur(s) ; 0 = aucun, 1 connecteur = 0,5 j', 'in-connecteurs-pc', 0, 0, 10, 1, 'updatePreconf()');
    }
    const nbConn = ival('in-connecteurs-pc');
    const connDays = nbConn * 0.5;
    document.getElementById('n-connecteurs-pc').firstChild.textContent = 'Connecteur' + (nbConn > 1 ? 's' : '');

    const dForm = document.getElementById('d-formation-pc');
    if (!dForm.querySelector('#in-sessions-pc')) {
      dForm.innerHTML = qtyLine('session(s) ; 0 = aucune, une session équivaut à 3h, max 8 participants, facturée 0,5 j par session', 'in-sessions-pc', 0, 0, 20, 1, 'updatePreconf()');
    }
    const nbSess = ival('in-sessions-pc');
    const formDays = nbSess * 0.5;

    setValue('v-gestion-pc', GESTION_PC);
    setValue('v-atelier-pc', ATELIER_PC);
    setValue('v-param-pc', PARAM_PC);
    setValue('v-recette-pc', RECETTE_PC);
    setValue('v-connecteurs-pc', connDays);
    setValue('v-vsr-pc', VSR_PC);
    setValue('v-formation-pc', formDays);

    const items = [
      { label: 'Gestion de projet',       desc: '1 kick-off et suivi', val: GESTION_PC, option: false },
      { label: 'Atelier spécifications',  desc: 'atelier de 2h ; cadrage du besoin client', val: ATELIER_PC, option: false },
      { label: 'Paramétrage',             desc: PARAM_PC_DESC, val: PARAM_PC, option: false },
      { label: 'Recette',                 desc: 'validation et ajustements client', val: RECETTE_PC, option: false },
      { label: 'Connecteur' + (nbConn > 1 ? 's' : ''), desc: nbConn > 0 ? nbConn + ' × 0,5 j' : '', val: connDays, option: false },
      { label: 'VSR',                     desc: '', val: VSR_PC, option: false },
      { label: 'Formation',               desc: nbSess > 0 ? nbSess + ' session' + (nbSess > 1 ? 's' : '') + ' × 0,5 j' : '', val: formDays, option: true },
    ];
    updateTotalAndMail(items);
  }

  // ── Total + mail (commun aux 3 types) ─────────────────────
  function updateTotalAndMail(items, mode) {
    if (mode === 'split') {
      const numericItems = items.filter(it => !it.isNote && !it.isLotHeader); // en-têtes de lot : déjà comptés via leurs lignes
      const totalForfait = numericItems.reduce((s, it) => s + it.forfait, 0);
      const totalTMA = numericItems.reduce((s, it) => s + it.tma, 0);
      const totalGrand = totalForfait + totalTMA;

      setValue('v-total-forfait-col', totalForfait);
      setValue('v-total-tma-col', totalTMA);
      document.getElementById('total-display-grand').textContent = fmtJour(totalGrand);
      document.getElementById('total-sub-split').textContent = fmtJour(totalForfait) + ' forfait + ' + fmtJour(totalTMA) + ' TMA';

      buildMailSplit(items, totalForfait, totalTMA);
      return;
    }

    const numericItems = items.filter(it => !it.isNote);
    const total = numericItems.reduce((s, it) => s + it.val, 0);
    const totalSansOption = numericItems.filter(it => !it.option).reduce((s, it) => s + it.val, 0);
    const hasOption = numericItems.some(it => it.option && it.val > 0);

    document.getElementById('total-display').textContent = fmtJour(total);
    document.getElementById('total-sub').textContent = hasOption
      ? fmt(totalSansOption) + ' hors formation'
      : '';

    buildMail(items, total, totalSansOption, hasOption);
  }

  // Début de la phrase d'intro du mail : "Chiffrage pour le client X, Titre, le total est de…".
  // Sans demande ouverte (calculateur utilisé seul), on retombe sur une formule générique.
  function mailIntroLead() {
    const d = currentDemandeId ? demandes.find(x => x.id === currentDemandeId) : null;
    const parts = [];
    if (d && d.client) parts.push('Chiffrage pour le client ' + escapeHtml(d.client));
    if (d && d.titre) parts.push(escapeHtml(d.titre));
    return parts.length ? parts.join(', ') + ', le total est de' : 'Concernant le chiffrage demandé, le total est de';
  }

  // ── Commentaire libre, repris tel quel dans le mail (les deux types) ──
  function mailCommentBlock() {
    const el = document.getElementById('chiffrage-comment');
    const html = el ? styleListsForMail(getFieldRawValue(el).trim()) : '';
    if (!html) return '';
    return `<p style="margin:12px 0 0;color:#222;font-family:Arial,sans-serif;font-size:13px;">${html}</p>`;
  }
