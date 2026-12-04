/* Suivi des commandes */
  // ── Suivi des commandes : chiffrages Transmis à faire évoluer vers Validé/Refus/Abandonné,
  //    et suivi du temps réellement passé une fois la commande validée (numéro de commande,
  //    temps passé forfait/TMA saisis directement dans le tableau, différence calculée à la volée).
  // ═══════════════════════════════════════════════════════════
  function renderCommandesView() {
    renderCommandesATraiter();
    renderCommandesValidees();
  }

  // Bascule rapide de statut depuis le tableau "à traiter" (pas besoin de rouvrir la demande).
  function quickStatutChange(id, statut) {
    const d = demandes.find(x => x.id === id);
    if (!d) return;
    d.statut = statut;
    d.date_maj = new Date().toISOString();
    dirtyDemandeIds.add(id);
    commitLocal(); // rafraîchit aussi le tableau de suivi des demandes (la ligne y change de statut)
    renderCommandesView();
    publishIfConnected();
  }

  function renderCommandesATraiter() {
    const tbody = document.getElementById('commandes-traiter-tbody');
    if (!tbody) return;
    const rows = demandes.filter(d => d.statut === 'Transmis')
      .sort((a, b) => (a.date_maj || '').localeCompare(b.date_maj || ''));
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="10" class="empty-row">Aucun chiffrage transmis en attente de retour.</td></tr>`;
      return;
    }
    tbody.innerHTML = rows.map(d => `
      <tr ondblclick="if (!event.target.closest('.demande-actions') && !event.target.closest('.jira-cell') && !event.target.closest('.statut-cell')) openDemande('${d.id}')">
        ${demandeCoreCells(d)}
        <td class="demande-actions"><div class="demande-actions-row">
          <button class="btn-icon" onclick="quickStatutChange('${d.id}','Validé')" title="Marquer validé">${ic('valider')}Validé</button>
          <button class="btn-icon btn-icon-danger" onclick="quickStatutChange('${d.id}','Refus')" title="Marquer refusé">${ic('refuser')}Refus</button>
          <button class="btn-icon" onclick="quickStatutChange('${d.id}','Abandonné')" title="Marquer abandonné">${ic('abandonner')}Abandon</button>
        </div></td>
      </tr>`).join('');
  }

  // Différence vendu - passé, affichée en vert/rouge selon le signe. "—" tant qu'il n'y a
  // ni vendu ni passé (rien à comparer), "0" si les deux se valent exactement.
  function diffCellHtml(vendu, passe) {
    if (!vendu && !passe) return '';
    const diff = parseTotalNum(vendu) - parseTotalNum(passe);
    const cls = diff < 0 ? 'diff-neg' : (diff > 0 ? 'diff-pos' : '');
    const sign = diff > 0 ? '+' : '';
    return `<span class="${cls}">${sign}${fmtNum(diff)}</span>`;
  }

  function renderCommandesValidees() {
    const tbody = document.getElementById('commandes-validees-tbody');
    const tfoot = document.getElementById('commandes-validees-tfoot');
    if (!tbody) return;
    const rows = demandes.filter(d => d.statut === 'Validé')
      .sort((a, b) => (b.date_maj || '').localeCompare(a.date_maj || ''));
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="9" class="empty-row">Aucune commande validée pour l’instant.</td></tr>`;
      if (tfoot) tfoot.innerHTML = '';
      return;
    }
    tbody.innerHTML = rows.map(d => `
      <tr ondblclick="if (!event.target.closest('input')) openDemande('${d.id}')">
        <td>${escapeHtml(d.client || '')}</td>
        <td class="demande-cell" title="${escapeHtml(d.demande || '')}">${escapeHtml(d.titre || truncateText(d.demande || '', 60) || '(sans titre)')}</td>
        <td><input type="text" class="inline-cell-input inline-cell-text" value="${escapeHtml(d.numero_commande || '')}" placeholder="" onchange="onCommandeFieldChange('${d.id}','numero_commande',this.value)"></td>
        <td>${fmtCell(d.total_forfait)}</td>
        <td>${fmtCell(d.total_tma)}</td>
        <td><input type="number" class="inline-cell-input" min="0" step="0.5" value="${escapeHtml(d.temps_passe_forfait || '')}" placeholder="0" onchange="onCommandeFieldChange('${d.id}','temps_passe_forfait',this.value)"></td>
        <td><input type="number" class="inline-cell-input" min="0" step="0.5" value="${escapeHtml(d.temps_passe_tma || '')}" placeholder="0" onchange="onCommandeFieldChange('${d.id}','temps_passe_tma',this.value)"></td>
        <td id="diff-f-${d.id}">${diffCellHtml(d.total_forfait, d.temps_passe_forfait)}</td>
        <td id="diff-t-${d.id}">${diffCellHtml(d.total_tma, d.temps_passe_tma)}</td>
      </tr>`).join('');

    if (tfoot) {
      const sumVenduF = rows.reduce((acc, d) => acc + parseTotalNum(d.total_forfait), 0);
      const sumVenduT = rows.reduce((acc, d) => acc + parseTotalNum(d.total_tma), 0);
      const sumPasseF = rows.reduce((acc, d) => acc + parseTotalNum(d.temps_passe_forfait), 0);
      const sumPasseT = rows.reduce((acc, d) => acc + parseTotalNum(d.temps_passe_tma), 0);
      tfoot.innerHTML = `
        <tr>
          <td colspan="3" class="foot-label">Total (${rows.length} commande${rows.length > 1 ? 's' : ''})</td>
          <td>${fmtJour(sumVenduF)}</td>
          <td>${fmtJour(sumVenduT)}</td>
          <td>${fmtJour(sumPasseF)}</td>
          <td>${fmtJour(sumPasseT)}</td>
          <td>${diffCellHtml(sumVenduF, sumPasseF)}</td>
          <td>${diffCellHtml(sumVenduT, sumPasseT)}</td>
        </tr>`;
    }
  }

  // Édition inline (numéro de commande / temps passé) : on ne redessine que le tableau des
  // commandes validées (pas tout le suivi), et seulement au blur/Enter (onchange), pas à chaque
  // frappe — inutile de re-render 20 fois pendant qu'elle tape "3.5".
  function onCommandeFieldChange(id, field, value) {
    const d = demandes.find(x => x.id === id);
    if (!d) return;
    d[field] = field === 'numero_commande' ? value.trim() : value;
    d.date_maj = new Date().toISOString();
    dirtyDemandeIds.add(id);
    persistLocal();
    updateSyncBadge();
    renderCommandesValidees();
  }
