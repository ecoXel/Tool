/* Mail et exports (Projet, Preconfigure, PDF, Jira) */
  // ── Mail : type "Projet" (colonnes Forfait / TMA) ──────────
  // ── Récap compact du mail (une ligne par poste : "Label : forfait + TMA : x"), pour la colonne
  // CSV mail_texte. On ne garde une description que si c'est elle-même une liste à puces (du
  // contenu propre à CE chiffrage, comme le détail du Paramétrage) : une description en prose
  // n'est là que pour expliquer le poste dans le mail, elle n'apporte rien dans un récap. ──
  function isListDesc(desc) { return /<li[\s>]/i.test(desc || ''); }
  function recapDescBlock(desc) { return isListDesc(desc) ? htmlToPlainText(desc) : ''; }
  function buildRecapSplit(items, totalForfait, totalTMA) {
    const lines = [];
    items.forEach(it => {
      if (it.isNote || (it.forfait === 0 && it.tma === 0 && !it.keep)) return;
      let line = (it.sub ? '   ' : '') + it.label + ' : ' + fmtNum(it.forfait);
      if (it.tma > 0) line += ' + TMA : ' + fmtNum(it.tma);
      if (it.isLotHeader && lines.length) lines.push('');
      lines.push(line);
      const descBlock = recapDescBlock(it.desc);
      if (descBlock) lines.push(descBlock, '');
    });
    lines.push('Total : ' + fmtNum(totalForfait) + ' + ' + fmtNum(totalTMA) + ' = ' + fmt(totalForfait + totalTMA));
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  function buildRecapSingle(items, total, totalSansOption, hasOption) {
    const lines = [];
    items.forEach(it => {
      if (it.isNote || it.val === 0) return;
      lines.push(it.label + (it.option ? ' (option)' : '') + ' : ' + fmtNum(it.val));
      const descBlock = recapDescBlock(it.desc);
      if (descBlock) lines.push(descBlock, '');
    });
    if (hasOption && totalSansOption !== total) {
      lines.push('Total hors formation : ' + fmt(totalSansOption));
      lines.push('Total avec formation : ' + fmt(total));
    } else {
      lines.push('Total : ' + fmt(total));
    }
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function buildMailSplit(items, totalForfait, totalTMA) {
    currentMailRecapText = buildRecapSplit(items, totalForfait, totalTMA);
    let rows = '';
    items.forEach(it => {
      if (it.isNote) {
        if (it.text) {
          rows += `<tr><td colspan="3" style="padding:6px 12px 6px 0;color:#666;font-size:12px;font-style:italic;border-bottom:1px solid #eee;">${escapeHtml(it.text).replace(/\n/g, '<br>')}</td></tr>`;
        }
        return;
      }
      if (it.forfait === 0 && it.tma === 0 && !it.keep) return; // rien à afficher (sauf détail saisi)

      const descStyle = 'color:#666;font-size:11px;';
      if (it.isLotHeader) {
        rows += `
        <tr>
          <td style="padding:7px 12px 3px 0;color:#1464FF;font-weight:bold;letter-spacing:0.02em;">${it.label}</td>
          <td style="padding:7px 0 3px;color:#1464FF;font-weight:bold;text-align:right;white-space:nowrap;">${it.forfait > 0 ? fmt(it.forfait) : ''}</td>
          <td style="padding:7px 0 3px 12px;color:#555;font-weight:bold;text-align:right;white-space:nowrap;">${it.tma > 0 ? fmt(it.tma) : ''}</td>
        </tr>`;
        return;
      }
      if (it.sub) {
        // Ligne d'un lot : en retrait, chiffres plus discrets, trait seulement sous la dernière ligne du lot.
        const border = it.lotEnd ? 'border-bottom:1px solid #eee;' : '';
        rows += `
        <tr>
          <td style="padding:3px 12px 5px 14px;color:#222;font-weight:bold;${border}">
            ${it.label}
            ${it.desc ? '<br><span style="' + descStyle + '">' + it.desc + '</span>' : ''}
          </td>
          <td style="padding:3px 0 5px;color:#4F8BFF;text-align:right;white-space:nowrap;${border}">${it.forfait > 0 ? fmt(it.forfait) : ''}</td>
          <td style="padding:3px 0 5px 12px;color:#888;text-align:right;white-space:nowrap;${border}">${it.tma > 0 ? fmt(it.tma) : ''}</td>
        </tr>`;
        return;
      }
      rows += `
        <tr>
          <td style="padding:5px 12px 5px 0;color:#222;font-weight:bold;border-bottom:1px solid #eee;">
            ${it.label}
            ${it.desc ? '<br><span style="' + descStyle + '">' + it.desc + '</span>' : ''}
          </td>
          <td style="padding:5px 0;color:#1464FF;font-weight:bold;text-align:right;border-bottom:1px solid #eee;white-space:nowrap;">
            ${it.forfait > 0 ? fmt(it.forfait) : ''}
          </td>
          <td style="padding:5px 0 5px 12px;color:#555;font-weight:bold;text-align:right;border-bottom:1px solid #eee;white-space:nowrap;">
            ${it.tma > 0 ? fmt(it.tma) : ''}
          </td>
        </tr>`;
    });

    const totalGrand = totalForfait + totalTMA;

    const html = `
      <p data-part="intro" style="margin:0 0 12px;color:#222;font-family:Arial,sans-serif;font-size:13px;">
        ${mailIntroLead()} <b>${fmtJour(totalGrand)}</b> (dont <b>${fmtJour(totalForfait)}</b> au forfait, et <b>${fmtJour(totalTMA)}</b> en TMA).
      </p>
      <table style="border-collapse:collapse;width:100%;font-family:Arial,sans-serif;font-size:13px;">
        <thead>
          <tr>
            <td></td>
            <td style="padding:0 0 4px;color:#888;font-size:10px;text-transform:uppercase;text-align:right;">Forfait</td>
            <td style="padding:0 0 4px 12px;color:#888;font-size:10px;text-transform:uppercase;text-align:right;">TMA*</td>
          </tr>
        </thead>
        <tbody>
          ${rows}
          <tr>
            <td style="padding:8px 12px 4px 0;color:#222;font-weight:bold;border-top:2px solid #1464FF;">Total forfait</td>
            <td style="padding:8px 0 4px;color:#1464FF;font-weight:bold;text-align:right;border-top:2px solid #1464FF;">${fmt(totalForfait)}</td>
            <td style="border-top:2px solid #1464FF;"></td>
          </tr>
          <tr>
            <td style="padding:4px 12px 4px 0;color:#222;font-weight:bold;">Total TMA</td>
            <td></td>
            <td style="padding:4px 0 4px 12px;color:#555;font-weight:bold;text-align:right;">${fmt(totalTMA)}</td>
          </tr>
          <tr>
            <td colspan="3" style="padding:0 0 6px;color:#888;font-size:11px;font-style:italic;">* TMA : enveloppe prévisionnelle consommée au réel, complétable par une commande si besoin.</td>
          </tr>
          <tr>
            <td style="padding:6px 12px 8px 0;color:#222;font-weight:bold;border-top:1px solid #1464FF;">Total</td>
            <td colspan="2" style="padding:6px 0 8px;color:#1464FF;font-weight:bold;text-align:right;border-top:1px solid #1464FF;">${fmt(totalGrand)}</td>
          </tr>
        </tbody>
      </table>
      ${mailCommentBlock()}`;

    document.getElementById('mail-render').innerHTML = html;
  }

  // ── Mail : type "Préconfiguré" (colonne unique) ──
  function buildMail(items, total, totalSansOption, hasOption) {
    currentMailRecapText = buildRecapSingle(items, total, totalSansOption, hasOption);
    const totalStr = fmt(total);
    const totalSansStr = fmt(totalSansOption);

    // Dans la phrase d'intro on écrit "jours" en toutes lettres ; le tableau garde "j".
    let introTotal = hasOption && totalSansOption !== total
      ? `<b>${fmtJour(totalSansOption)}</b> hors formation, et <b>${fmtJour(total)}</b> avec la formation`
      : `<b>${fmtJour(total)}</b>`;

    let rows = '';
    items.forEach(it => {
      if (it.isNote) {
        if (it.text) {
          rows += `<tr><td colspan="2" style="padding:6px 12px 6px 0;color:#666;font-size:12px;font-style:italic;border-bottom:1px solid #eee;">${escapeHtml(it.text).replace(/\n/g, '<br>')}</td></tr>`;
        }
        return;
      }
      if (it.val === 0) return; // on n'affiche pas les éléments à 0 dans le mail

      const nameStyle = it.option ? 'color:#555;' : 'color:#222;font-weight:bold;';
      const valStyle = 'color:#1464FF;font-weight:bold;text-align:right;';
      const descStyle = 'color:#666;font-size:11px;';
      const optTag = it.option ? ' <span style="color:#aaa;font-size:10px;">(option)</span>' : '';

      rows += `
        <tr>
          <td style="padding:5px 12px 5px 0;${nameStyle}border-bottom:1px solid #eee;">
            ${it.label}${optTag}
            ${it.desc ? '<br><span style="' + descStyle + '">' + it.desc + '</span>' : ''}
          </td>
          <td style="padding:5px 0;${valStyle}border-bottom:1px solid #eee;white-space:nowrap;">
            ${fmt(it.val)}
          </td>
        </tr>`;
    });

    const totalRowHtml = hasOption && totalSansOption !== total
      ? `<tr>
          <td style="padding:8px 12px 4px 0;color:#222;font-weight:bold;border-top:2px solid #1464FF;">Total hors formation</td>
          <td style="padding:8px 0 4px;color:#1464FF;font-weight:bold;text-align:right;border-top:2px solid #1464FF;">${totalSansStr}</td>
        </tr>
        <tr>
          <td style="padding:4px 12px 8px 0;color:#222;font-weight:bold;">Total avec formation</td>
          <td style="padding:4px 0 8px;color:#1464FF;font-weight:bold;text-align:right;">${totalStr}</td>
        </tr>`
      : `<tr>
          <td style="padding:8px 12px 8px 0;color:#222;font-weight:bold;border-top:2px solid #1464FF;">Total</td>
          <td style="padding:8px 0;color:#1464FF;font-weight:bold;text-align:right;border-top:2px solid #1464FF;">${totalStr}</td>
        </tr>`;


    const html = `
      <p data-part="intro" style="margin:0 0 12px;color:#222;font-family:Arial,sans-serif;font-size:13px;">
        ${mailIntroLead()} ${introTotal}.
      </p>
      <table style="border-collapse:collapse;width:100%;font-family:Arial,sans-serif;font-size:13px;">
        <tbody>
          ${rows}
          ${totalRowHtml}
        </tbody>
      </table>
      ${mailCommentBlock()}`;

    document.getElementById('mail-render').innerHTML = html;
  }

  function copyMail() {
    const mailEl = document.getElementById('mail-render');
    if (!mailEl.innerHTML || mailEl.innerHTML.trim() === '') return;
    // Garde-fou : le titre "Points à vérifier" posé par l'import IA est une note pour le commerce,
    // pas pour le client. On cherche ce titre précis (sans casse ni accents).
    const commentEl = document.getElementById('chiffrage-comment');
    const commentTxt = commentEl ? normalizeSearch(htmlToPlainText(getFieldRawValue(commentEl))) : '';
    if (commentTxt.includes('points a verifier')
      && !confirm('Le commentaire contient encore « Points à vérifier » : il sera dans le mail.\nCopier quand même ?')) return;

    // Copier le mail est, comme afficher l'aperçu, un point de passage naturel pour enregistrer.
    syncCurrentDemandeFromCalculator();
    commitLocal();
    publishIfConnected();

    // L'aperçu ne montre que le contenu ; le mail copié reçoit la formule d'accueil et de fin.
    const P = 'style="margin:0 0 12px;color:#222;font-family:Arial,sans-serif;font-size:13px;"';
    const mailHtml = `<p ${P}>Bonjour,</p>` + mailEl.innerHTML
      + '<p style="margin:16px 0 0;color:#555;font-family:Arial,sans-serif;font-size:13px;">Je reste disponible si vous avez besoin de détails complémentaires.</p>';
    const tmp = document.createElement('div');
    tmp.innerHTML = mailHtml;
    const blob = new Blob([mailHtml], { type: 'text/html' });
    const item = new ClipboardItem({ 'text/html': blob, 'text/plain': new Blob([tmp.innerText], { type: 'text/plain' }) });
    navigator.clipboard.write([item]).then(() => {
      const btn = document.getElementById('btn-copy');
      btn.textContent = 'Copié !';
      btn.classList.add('copied');
      setTimeout(() => { btn.textContent = 'Copier mail'; btn.classList.remove('copied'); }, 2000);
    }).catch(() => {
      navigator.clipboard.writeText(tmp.innerText).then(() => {
        const btn = document.getElementById('btn-copy');
        btn.textContent = 'Copié (texte)';
        setTimeout(() => { btn.textContent = 'Copier mail'; }, 2000);
      });
    });
  }

  // ── Imprimer / PDF : l'aperçu seul, dans un cadre caché, via la boîte d'impression du navigateur
  // (choisir « Enregistrer au format PDF » comme imprimante pour obtenir un PDF). ──
  function printPreview() {
    const mailEl = document.getElementById('mail-render');
    if (!mailEl || !mailEl.innerHTML.trim()) return;
    const d = currentDemandeId ? demandes.find(x => x.id === currentDemandeId) : null;
    const title = 'Chiffrage' + (d ? ' ' + (d.client || '') + ' ' + (d.titre || '') : '');
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    document.body.appendChild(frame);
    const doc = frame.contentWindow.document;
    doc.open();
    doc.write('<!doctype html><html><head><meta charset="utf-8"><title>' + escapeHtml(title.trim()) + '</title>'
      + '<style>body{font-family:Arial,sans-serif;margin:24px;color:#222;} @page{margin:15mm;}</style></head><body>'
      + mailEl.innerHTML + '</body></html>');
    doc.close();
    setTimeout(() => {
      frame.contentWindow.focus();
      frame.contentWindow.print();
      setTimeout(() => frame.remove(), 1000);
    }, 100);
  }

  // ── Copier tableau : uniquement le tableau du chiffrage, note TMA comprise (sans intro ni commentaire) ──
  function copyTable() {
    const table = document.querySelector('#mail-render table');
    if (!table) return;
    syncCurrentDemandeFromCalculator();
    commitLocal();
    publishIfConnected();
    const html = table.outerHTML;
    const btn = document.getElementById('btn-copy-table');
    const done = (label) => { btn.textContent = label; btn.classList.add('copied'); setTimeout(() => { btn.textContent = 'Copier tableau'; btn.classList.remove('copied'); }, 2000); };
    const item = new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([table.innerText], { type: 'text/plain' }) });
    navigator.clipboard.write([item]).then(() => done('Copié !'))
      .catch(() => navigator.clipboard.writeText(table.innerText).then(() => done('Copié (texte)')));
  }

  // ── Copier pour Jira : demande initiale + tableau de chiffrage, sans la phrase d'intro du mail.
  // On repart de l'aperçu (toujours à jour, sans formule de politesse) et on retire la phrase
  // d'intro, repérée par data-part="intro". ──
  function copyForJira() {
    const mailEl = document.getElementById('mail-render');
    if (!mailEl.innerHTML || mailEl.innerHTML.trim() === '') return;

    syncCurrentDemandeFromCalculator();
    commitLocal();
    publishIfConnected();

    const clone = mailEl.cloneNode(true);
    const intro = clone.querySelector('[data-part="intro"]');
    if (intro) intro.remove(); // "Chiffrage pour le client …, le total est de …"

    const d = currentDemandeId ? demandes.find(x => x.id === currentDemandeId) : null;
    const demandeBlock = d && d.demande
      ? `<p style="margin:0 0 12px;color:#222;font-family:Arial,sans-serif;font-size:13px;"><b>Demande initiale</b><br>${escapeHtml(d.demande).replace(/\n/g, '<br>')}</p>`
      : '';

    const html = demandeBlock + clone.innerHTML;

    const blob = new Blob([html], { type: 'text/html' });
    const item = new ClipboardItem({ 'text/html': blob });
    navigator.clipboard.write([item]).then(() => {
      const btn = document.getElementById('btn-copy-jira');
      btn.textContent = 'Copié !';
      btn.classList.add('copied');
      setTimeout(() => { btn.textContent = 'Copier pour Jira'; btn.classList.remove('copied'); }, 2000);
    }).catch(() => {
      const tmp = document.createElement('div');
      tmp.innerHTML = html;
      navigator.clipboard.writeText(tmp.innerText).then(() => {
        const btn = document.getElementById('btn-copy-jira');
        btn.textContent = 'Copié (texte)';
        setTimeout(() => { btn.textContent = 'Copier pour Jira'; }, 2000);
      });
    });
  }

  // ═══════════════════════════════════════════════════════════
