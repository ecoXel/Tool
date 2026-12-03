/* Lots (blocs de parametrage), gabarits HTML par type */
  // ── Bloc "paramétrage" pour le gate du type Projet (Forfait/TMA) ──
  // Une seule ligne (Paramétrage) suffit pour débloquer le tableau ; Installation et
  // Développement restent disponibles pour ajustement une fois le tableau complet affiché.
  const PARAM_GATE_SPLIT = `
    <div class="tbl-row tbl-row-split tbl-row-header">
      <div></div>
      <div class="col-head">Forfait</div>
      <div class="col-head">TMA<span class="tma-star">*</span></div>
    </div>
    <div class="tbl-row tbl-row-split tbl-row-attached">
      <div><div class="tbl-name">Paramétrages</div></div>
      <input type="number" class="tbl-input-root" id="in-config" value="0" min="0" step="0.5" oninput="update()">
      <span class="tbl-unit">j</span>
      <input type="number" class="tbl-input-root" id="in-config-tma" value="0" min="0" step="0.5" oninput="update()">
      <span class="tbl-unit">j</span>
    </div>
    <div class="tbl-row tbl-row-split tbl-row-detail">
      <div>
        ${richTextField('in-detail', "Précise ici le contenu spécifique pour ce client (modules, spécificités techniques, etc.)")}
      </div>
    </div>
  `;

  // ── Section "Détail" du type Projet : un bloc par lot de paramétrage, chacun avec ses ateliers
  // (jours calculés : nb / 2 + 0,5, validation incluse par bloc) et son paramétrage (jours saisis).
  // Avec un seul bloc, pas d'en-tête (nom / suppression) : l'écran reste celui d'avant les blocs.
  function renderDetailBlocs() {
    const multi = blocKeys.length > 1;
    const blocs = blocKeys.map((k, i) => {
      const at = blocId('in-ateliers', k), specF = blocId('v-spec-f', k), specT = blocId('v-spec-t', k);
      const head = multi ? `
        <div class="bloc-head">
          <input type="text" class="card-input bloc-name" id="${blocId('bloc-nom', k)}" value="${escapeHtml(defaultBlocName(i))}" placeholder="Nom du lot" oninput="update()">
          <span class="card-spacer"></span>
          <button type="button" class="bloc-tool" onclick="moveBloc(${k}, -1)" title="Monter ce lot"${i === 0 ? ' disabled' : ''}>${ic('monter')}</button>
          <button type="button" class="bloc-tool" onclick="moveBloc(${k}, 1)" title="Descendre ce lot"${i === blocKeys.length - 1 ? ' disabled' : ''}>${ic('descendre')}</button>
          <button type="button" class="bloc-tool" onclick="duplicateBloc(${k})" title="Dupliquer ce lot">${ic('dupliquer')}</button>
          <button type="button" class="bloc-remove" onclick="removeBloc(${k})" title="Supprimer ce lot">${ic('supprimer')}</button>
        </div>` : '';
      return `
      <div class="bloc${multi ? '' : ' bloc-single'}">
        ${head}
        <div class="tbl-row tbl-row-split bloc-row">
          <div>
            <div class="bloc-sub-name">Ateliers</div>
            <div class="tbl-qty-line">
              <span class="qty-hint"><strong>Inclus :</strong></span>
              <input type="number" class="qty-input" id="${at}" value="1" min="0" max="20" step="1" oninput="onAteliersChange(${k})">
              <span class="qty-hint">atelier(s) de 2h + 1 atelier de validation (0,5 j par atelier supplémentaire)</span>
            </div>
          </div>
          <input type="number" class="tbl-input-root" id="${specF}" value="0" min="0" step="0.5" oninput="markTouched('${specF}'); update();">
          <span class="tbl-unit">j</span>
          <input type="number" class="tbl-input-root" id="${specT}" value="0" min="0" step="0.5" oninput="update()">
          <span class="tbl-unit">j</span>
          <div class="bloc-fullwidth">${richTextField(blocId('in-ateliers-detail', k), "Liste / contenu des ateliers prévus (repris dans le mail)")}</div>
        </div>
        <div class="tbl-row tbl-row-split bloc-row">
          <div>
            <div class="bloc-sub-name">Paramétrages</div>
          </div>
          <input type="number" class="tbl-input-root" id="${blocId('in-config', k)}" value="0" min="0" step="0.5" oninput="update()">
          <span class="tbl-unit">j</span>
          <input type="number" class="tbl-input-root" id="${blocId('in-config-tma', k)}" value="0" min="0" step="0.5" oninput="update()">
          <span class="tbl-unit">j</span>
          <div class="bloc-fullwidth">${richTextField(blocId('in-detail', k), "Précise ici le contenu spécifique pour ce client (modules, spécificités techniques, etc.)")}</div>
        </div>
      </div>`;
    }).join('');
    return `
      <div class="tbl-row detail-head">
        <div>
          <div class="tbl-name">Détail</div>
          <div class="tbl-desc" id="d-detail-base"></div>
        </div>
      </div>
      <div class="blocs-zone">
        ${blocs}
        <div class="bloc-actions">
          <button type="button" class="btn-action" onclick="addBloc()">${ic('ajouter')}<span class="lbl">Ajouter un lot</span></button>
          ${multi ? '' : '<button type="button" class="btn-action" onclick="duplicateBloc(1)" title="Créer un 2e lot avec le même contenu">' + ic('dupliquer') + '<span class="lbl">Dupliquer le lot</span></button>'}
        </div>
      </div>`;
  }

  // Ajout / suppression de bloc : on capture l'état, on redessine le tableau, on réapplique.
  function rebuildNormalBody(mutate) {
    const st = captureFullState();
    mutate(st);
    document.getElementById('chiffrage-body').innerHTML = TEMPLATES.normal.full();
    const apply = () => Object.keys(st.fields).forEach(id => {
      const el = document.getElementById(id);
      if (el) setFieldRawValue(el, st.fields[id]);
    });
    apply(); update(); apply(); update();
  }
  function addBloc() {
    const k = Math.max.apply(null, blocKeys) + 1;
    rebuildNormalBody(st => {
      if (blocKeys.length === 1 && !st.fields['bloc-nom']) st.fields['bloc-nom'] = defaultBlocName(0);
      blocKeys.push(k);
      st.fields[blocId('bloc-nom', k)] = defaultBlocName(blocKeys.length - 1);
    });
    const name = document.getElementById(blocId('bloc-nom', k));
    if (name) { name.focus(); name.select(); }
  }
  // Champs propres à un lot (le lot 1 sans suffixe, les autres avec "-bN").
  const BLOC_FIELD_BASES = ['in-config', 'in-config-tma', 'in-detail', 'in-ateliers', 'in-ateliers-detail', 'v-spec-f', 'v-spec-t', 'bloc-nom'];

  function moveBloc(k, dir) {
    const i = blocKeys.indexOf(k), j = i + dir;
    if (i < 0 || j < 0 || j >= blocKeys.length) return;
    rebuildNormalBody(() => { const t = blocKeys[i]; blocKeys[i] = blocKeys[j]; blocKeys[j] = t; });
  }

  // Copie d'un lot, insérée juste après lui (nom suivi de « (copie) »).
  function duplicateBloc(k) {
    const n = Math.max.apply(null, blocKeys) + 1;
    rebuildNormalBody(st => {
      const i = blocKeys.indexOf(k);
      if (blocKeys.length === 1 && !st.fields['bloc-nom']) st.fields['bloc-nom'] = defaultBlocName(0);
      BLOC_FIELD_BASES.forEach(b => {
        const v = st.fields[blocId(b, k)];
        if (v !== undefined) st.fields[blocId(b, n)] = v;
      });
      st.fields[blocId('bloc-nom', n)] = (st.fields[blocId('bloc-nom', k)] || defaultBlocName(i)) + ' (copie)';
      if (manualTouched.has(blocId('v-spec-f', k))) manualTouched.add(blocId('v-spec-f', n));
      if (atelierTouched.has(k)) atelierTouched.add(n);
      blocKeys.splice(i + 1, 0, n);
    });
    const name = document.getElementById(blocId('bloc-nom', n));
    if (name) { name.focus(); name.select(); }
  }

  function removeBloc(k) {
    if (blocKeys.length < 2 || !blocKeys.includes(k)) return;
    const txt = (id) => { const el = document.getElementById(blocId(id, k)); return el ? htmlToPlainText(getFieldRawValue(el)).trim() : ''; };
    const hasContent = val(blocId('in-config', k)) > 0 || txt('in-detail') || txt('in-ateliers-detail');
    if (hasContent && !confirm('Supprimer ce lot et son contenu ?')) return;
    rebuildNormalBody(st => {
      if (k === 1) {
        // Le lot 1 porte les identifiants sans suffixe : le lot suivant prend sa place (clé 1).
        const m = blocKeys.find(x => x !== 1);
        BLOC_FIELD_BASES.forEach(b => {
          const v = st.fields[blocId(b, m)];
          if (v !== undefined) st.fields[b] = v; else delete st.fields[b];
          delete st.fields[blocId(b, m)];
        });
        if (manualTouched.has(blocId('v-spec-f', m))) manualTouched.add('v-spec-f'); else manualTouched.delete('v-spec-f');
        manualTouched.delete(blocId('v-spec-f', m));
        if (atelierTouched.has(m)) atelierTouched.add(1); else atelierTouched.delete(1);
        atelierTouched.delete(m);
        blocKeys = blocKeys.filter(x => x !== 1).map(x => (x === m ? 1 : x));
        return;
      }
      blocKeys = blocKeys.filter(x => x !== k);
      const suffix = blocSuffix(k);
      Object.keys(st.fields).forEach(id => { if (id.endsWith(suffix)) delete st.fields[id]; });
      manualTouched.delete(blocId('v-spec-f', k));
      atelierTouched.delete(k);
    });
  }

  // ── Templates HTML par type ────────────────────────────────
  const TEMPLATES = {

    normal: { gate: () => PARAM_GATE_SPLIT + `<div class="gate-hint">Renseigne le paramétrage : le reste du chiffrage s'affiche automatiquement.</div>`, full: () => `
      <div class="tbl-row tbl-row-split tbl-row-header">
        <div></div>
        <div class="col-head">Forfait</div>
        <div class="col-head">TMA<span class="tma-star">*</span></div>
      </div>

      <div class="tbl-row tbl-row-split">
        <div>
          <div class="tbl-name">Gestion de projet</div>
          <div class="tbl-desc"><strong>Forfait :</strong> kick-off, point interne, mail<br><strong>TMA :</strong> Comitologie client (coproj, copil, etc.)</div>
        </div>
        <input type="number" class="tbl-input-root" id="v-gestion-f" value="0" min="0" step="0.5" oninput="markTouched('v-gestion-f'); update();">
        <span class="tbl-unit">j</span>
        <input type="number" class="tbl-input-root" id="v-gestion-t" value="0" min="0" step="0.5" oninput="markTouched('v-gestion-t'); update();">
        <span class="tbl-unit">j</span>
      </div>

      ${renderDetailBlocs()}

      <div class="tbl-row tbl-row-split">
        <div><div class="tbl-name">Installation</div></div>
        <input type="number" class="tbl-input-root" id="in-install" value="0" min="0" step="0.5" oninput="update()">
        <span class="tbl-unit">j</span>
        <input type="number" class="tbl-input-root" id="in-install-tma" value="0" min="0" step="0.5" oninput="update()">
        <span class="tbl-unit">j</span>
      </div>
      <div class="tbl-row tbl-row-split">
        <div><div class="tbl-name">Développements</div></div>
        <input type="number" class="tbl-input-root" id="in-dev" value="0" min="0" step="0.5" oninput="update()">
        <span class="tbl-unit">j</span>
        <input type="number" class="tbl-input-root" id="in-dev-tma" value="0" min="0" step="0.5" oninput="update()">
        <span class="tbl-unit">j</span>
      </div>

      <div class="tbl-row tbl-row-split tbl-row-attached">
        <div><div class="tbl-name">Connecteurs</div></div>
        <input type="number" class="tbl-input-root" id="in-connecteurs-f" value="0" min="0" step="0.5" oninput="update()">
        <span class="tbl-unit">j</span>
        <input type="number" class="tbl-input-root" id="in-connecteurs-t" value="0" min="0" step="0.5" oninput="update()">
        <span class="tbl-unit">j</span>
      </div>
      <div class="tbl-row tbl-row-split tbl-row-detail">
        <div>
          ${richTextField('in-connecteurs-detail', "Précise les connecteurs concernés (ex : CRM, ERP...)")}
        </div>
      </div>

      <div class="tbl-row tbl-row-split">
        <div>
          <div class="tbl-name">Recette et ajustements</div>
          <div class="tbl-desc"><strong>Forfait :</strong> recette interne, présentation Key Users, traitement des bugs remontés<br><strong>TMA :</strong> accompagnement et ajustement</div>
        </div>
        <input type="number" class="tbl-input-root" id="v-recette-f" value="0" min="0" step="0.5" oninput="markTouched('v-recette-f'); update();">
        <span class="tbl-unit">j</span>
        <input type="number" class="tbl-input-root" id="v-recette-t" value="0" min="0" step="0.5" oninput="markTouched('v-recette-t'); update();">
        <span class="tbl-unit">j</span>
      </div>

      <div class="tbl-row tbl-row-split">
        <div>
          <div class="tbl-name">Mise en production</div>
          <div class="tbl-desc" id="d-mep"></div>
        </div>
        <input type="number" class="tbl-input-root" id="v-mep-f" value="0" min="0" step="0.5" oninput="markTouched('v-mep-f'); update();">
        <span class="tbl-unit">j</span>
        <input type="number" class="tbl-input-root" id="v-mep-t" value="0" min="0" step="0.5" oninput="update()">
        <span class="tbl-unit">j</span>
      </div>

      <div class="tbl-row tbl-row-split">
        <div>
          <div class="tbl-name">Documentation</div>
          <div class="tbl-desc">DEX, DAT, passation support</div>
        </div>
        <input type="number" class="tbl-input-root" id="v-doc-f" value="0" min="0" step="0.5" oninput="markTouched('v-doc-f'); update();">
        <span class="tbl-unit">j</span>
        <input type="number" class="tbl-input-root" id="v-doc-t" value="0" min="0" step="0.5" oninput="update()">
        <span class="tbl-unit">j</span>
      </div>

      <div class="tbl-row tbl-row-split">
        <div>
          <div class="tbl-name">VSR</div>
          <div class="tbl-desc">accompagnement et correction post-livraison</div>
        </div>
        <input type="number" class="tbl-input-root" id="v-vsr-f" value="0" min="0" step="0.5" oninput="update()">
        <span class="tbl-unit">j</span>
        <input type="number" class="tbl-input-root" id="v-vsr-t" value="0" min="0" step="0.5" oninput="markTouched('v-vsr-t'); update();">
        <span class="tbl-unit">j</span>
      </div>

      <div class="tbl-row tbl-row-split">
        <div>
          <div class="tbl-name">Formation</div>
          <div class="tbl-desc" id="d-formation"></div>
        </div>
        <input type="number" class="tbl-input-root" id="v-formation-f" value="0" min="0" step="0.5" oninput="update()">
        <span class="tbl-unit">j</span>
        <input type="number" class="tbl-input-root" id="v-formation-t" value="0" min="0" step="0.5" oninput="markTouched('v-formation-t'); update();">
        <span class="tbl-unit">j</span>
      </div>

      <div class="tbl-row tbl-row-split tbl-row-coltotal">
        <div class="total-row-label">Total</div>
        <span class="tbl-value" id="v-total-forfait-col"></span><span class="tbl-unit">j</span>
        <span class="tbl-value" id="v-total-tma-col"></span><span class="tbl-unit">j</span>
      </div>

    ` },

    preconf: { gate: null, full: () => `
      <div class="tbl-row">
        <div>
          <div class="tbl-name">Gestion de projet</div>
          <div class="tbl-desc">1 kick-off et suivi</div>
        </div>
        <span class="tbl-value" id="v-gestion-pc"></span><span class="tbl-unit tbl-unit-hide">j</span>
      </div>

      <div class="tbl-row">
        <div>
          <div class="tbl-name">Atelier spécifications</div>
          <div class="tbl-desc">cadrage du besoin client ; atelier de 2h</div>
        </div>
        <span class="tbl-value" id="v-atelier-pc"></span><span class="tbl-unit tbl-unit-hide">j</span>
      </div>

      <div class="tbl-row">
        <div>
          <div class="tbl-name">Paramétrage</div>
          <div class="tbl-desc">Environnement cloud, installation préconfigurée, configuration, DEX.</div>
        </div>
        <span class="tbl-value" id="v-param-pc"></span><span class="tbl-unit tbl-unit-hide">j</span>
      </div>

      <div class="tbl-row">
        <div>
          <div class="tbl-name">Recette</div>
          <div class="tbl-desc">validation et ajustements client</div>
        </div>
        <span class="tbl-value" id="v-recette-pc"></span><span class="tbl-unit tbl-unit-hide">j</span>
      </div>

      <div class="tbl-row">
        <div>
          <div class="tbl-name" id="n-connecteurs-pc">Connecteurs</div>
          <div class="tbl-desc" id="d-connecteurs-pc"></div>
        </div>
        <span class="tbl-value" id="v-connecteurs-pc"></span><span class="tbl-unit tbl-unit-hide">j</span>
      </div>

      <div class="tbl-row">
        <div>
          <div class="tbl-name">VSR</div>
          <div class="tbl-desc">non inclus</div>
        </div>
        <span class="tbl-value zero" id="v-vsr-pc"></span><span class="tbl-unit tbl-unit-hide">j</span>
      </div>

      <div class="tbl-row">
        <div>
          <div class="tbl-name">Formation <span class="tbl-option-tag">(option)</span></div>
          <div class="tbl-desc" id="d-formation-pc"></div>
        </div>
        <span class="tbl-value" id="v-formation-pc"></span><span class="tbl-unit tbl-unit-hide">j</span>
      </div>
    ` }
  };

  function qtyLine(hint, id, v, min, max, step, onchange, extraClass) {
    return `<div class="tbl-qty-line${extraClass ? ' ' + extraClass : ''}">
      <input type="number" class="qty-input" id="${id}" value="${v}" min="${min}" max="${max}" step="${step}" oninput="${onchange}">
      <span class="qty-hint">${hint}</span>
    </div>`;
  }

  function setValue(id, v) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = fmtNum(v);
    el.classList.toggle('zero', v === 0);
  }

  // valeur numérique réelle (peut être 0), affichée normalement
  function setNumValue(id, v) { setValue(id, v); }
  // case calculée mais modifiable à la main : pose la valeur calculée par défaut,
  // sauf si l'utilisateur l'a déjà modifiée (elle reste alors telle quelle).
  const computedValues = {};
  function setComputed(id, v) {
    const el = document.getElementById(id);
    if (!el) return;
    computedValues[id] = v;
    if (!manualTouched.has(id)) el.value = v;
    refreshForcedMark(id);
  }
  // Case forcée à la main (et différente du calcul) : bordure orange, valeur calculée au survol,
  // et le "j" à côté devient un ↺ pour revenir au calcul.
  function refreshForcedMark(id) {
    const el = document.getElementById(id);
    if (!el) return;
    const calc = computedValues[id];
    const forced = manualTouched.has(id) && (parseFloat(el.value) || 0) !== calc;
    el.classList.toggle('is-forced', forced);
    el.title = forced ? 'Modifié à la main (calcul : ' + fmtNum(calc) + ' j)' : '';
    const unit = el.nextElementSibling;
    if (unit && unit.classList.contains('tbl-unit')) {
      unit.innerHTML = forced
        ? `<button type="button" class="reset-calc" title="Revenir au calcul (${fmtNum(calc)} j)" onclick="resetToComputed('${id}')">↺ ${fmtNum(calc)}</button>`
        : 'j';
    }
  }
  function resetToComputed(id) {
    manualTouched.delete(id);
    update();
  }
  // marque une case comme modifiée à la main : elle ne sera plus écrasée par le calcul.
  function markTouched(id) {
    manualTouched.add(id);
  }

  function defaultAteliers(p) {
    return Math.max(1, Math.round((roundUp(p * 0.30) - 0.5) / 0.5));
  }

  // Base de calcul des lignes en % (gestion, spec, recette, doc, vsr) : paramétrage seul.
  // Installation et Développement sont autonomes, ils n'entrent plus dans cette base
  // (sinon ils font bouger tout le reste).
  function paramSum() {
    return blocKeys.reduce((sum, k) => sum + val(blocId('in-config', k)), 0);
  }
  // Pour savoir si le gate doit se déclencher : n'importe quel champ rempli, installation incluse.
  function hasAnyParam() {
    return val('in-install') + val('in-dev') + paramSum() > 0;
  }
  // Le HTML assaini (sanitizeRichHtml) ne produit jamais de <ul>/<ol>/<li> avec attributs —
  // on peut donc les cibler par simple recherche/remplacement sans risque, pour resserrer les
  // marges par défaut du navigateur/Outlook (qui sinon laissent de gros blancs autour des listes
  // une fois collées dans le mail).
  function styleListsForMail(html) {
    if (!html) return html;
    return html
      .replace(/<ul>/g, '<ul style="margin:2px 0;padding-left:18px;">')
      .replace(/<ol>/g, '<ol style="margin:2px 0;padding-left:18px;">')
      .replace(/<li>/g, '<li style="margin:0;padding:0;">');
  }

  function richMailValue(id) {
    const el = document.getElementById(id);
    return el ? styleListsForMail(getFieldRawValue(el).trim()) : '';
  }
  function paramDetail(k) { return richMailValue(blocId('in-detail', k || 1)); }

  function update() {
    if (!currentType) return;
    scheduleAutoSync();

    if (!paramRevealed) {
      if (hasAnyParam()) revealFull();
      else return; // rien à calculer tant que le paramétrage n'est pas rempli
    }

    if (currentType === 'normal') updateNormal();
    else if (currentType === 'preconf') updatePreconf();
  }
