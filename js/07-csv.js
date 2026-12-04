/* Format CSV */
  // ── Suivi des demandes de chiffrage (liste + persistance CSV) ──
  // ═══════════════════════════════════════════════════════════

  const CSV_COLUMNS = ['id', 'client', 'titre', 'demande', 'demandeur', 'jira', 'statut', 'date_creation', 'date_maj', 'type', 'total_forfait', 'total_tma', 'etat_json', 'mail_html', 'mail_texte', 'commentaire', 'commentaire_texte', 'numero_commande', 'temps_passe_forfait', 'temps_passe_tma', 'ia_source', 'ia_justification', 'notes_internes'];

  // ── Conversion HTML → texte brut lisible, pour les colonnes CSV destinées à être ouvertes
  // dans Excel (le mail et le commentaire sont stockés en HTML pour l'app, illisibles tels quels
  // dans un tableur). Générique : ne connaît rien de la structure précise du mail, juste des
  // règles de mise en page basées sur les balises (listes à puces, sauts de ligne, cellules de
  // tableau séparées par " | "). Le formatage (gras, souligné...) est perdu : un tableur ne peut
  // de toute façon pas l'afficher dans une cellule.
  function htmlToPlainText(html) {
    if (!html) return '';
    const root = document.createElement('div');
    root.innerHTML = html;

    // Le HTML source est un template indenté sur plusieurs lignes (pour rester lisible dans le
    // code) : ces sauts de ligne/indentations n'ont aucun sens pour l'affichage et se retrouveraient
    // tels quels dans .textContent. On les neutralise via des repères qui ne sont jamais générés
    // par une simple mise en forme du template, pour pouvoir tout écraser en espaces ensuite et ne
    // réintroduire que les sauts de ligne qu'on a choisis nous-mêmes.
    const NL = '\u0001', SEP = '\u0002', BULLET = '\u0003';

    // À l'intérieur d'une cellule de tableau, un <br> reste un espace (sinon chaque ligne du
    // tableau de chiffrage exploserait sur 4-5 lignes dans la cellule Excel).
    root.querySelectorAll('td, th').forEach(cell => {
      cell.querySelectorAll('br').forEach(br => br.replaceWith(' '));
    });
    root.querySelectorAll('br').forEach(br => br.replaceWith(NL));
    root.querySelectorAll('li').forEach(li => { li.prepend(BULLET); li.append(NL); });
    root.querySelectorAll('td, th').forEach(cell => cell.append(SEP));
    root.querySelectorAll('tr').forEach(tr => tr.append(NL));
    // Une liste démarre toujours sur sa propre ligne, même collée à du texte juste avant (pas de <br> entre les deux dans le HTML source).
    root.querySelectorAll('ul, ol').forEach(el => el.before(NL));
    root.querySelectorAll('p, div, table, ul, ol').forEach(el => el.append(NL));

    let text = (root.textContent || '').replace(/\s+/g, ' ');
    text = text
      .replace(new RegExp(SEP + ' ?' + NL, 'g'), NL) // pas de séparateur en trop en fin de ligne de tableau
      .replace(new RegExp(SEP, 'g'), ' | ')
      .replace(new RegExp(NL, 'g'), '\n')
      .replace(new RegExp(BULLET, 'g'), '• ');
    return text
      .replace(/[ \t]*\n[ \t]*/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/ {2,}/g, ' ')
      .trim();
  }

  // ── Parsing/sérialisation CSV (RFC4180 simplifié : guillemets doublés, virgules et sauts de ligne dans les champs) ──
  function parseCSV(text) {
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1); // BOM
    const rows = [];
    let row = [], field = '', inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else inQuotes = false;
        } else field += c;
      } else {
        if (c === '"') inQuotes = true;
        else if (c === ',') { row.push(field); field = ''; }
        else if (c === '\r') { /* ignoré, \n gère le saut de ligne */ }
        else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
        else field += c;
      }
    }
    if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
    if (rows.length && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === '') rows.pop();
    return rows;
  }

  function csvField(v) {
    v = (v === undefined || v === null) ? '' : String(v);
    if (/[",\n\r]/.test(v)) return '"' + v.replace(/"/g, '""') + '"';
    return v;
  }

  // commentaire_texte n'est jamais lu depuis un CSV existant : il est toujours recalculé à partir
  // du HTML au moment d'écrire le fichier, pour que même une demande jamais rouverte cette session
  // ait quand même sa version texte à jour dans l'export. mail_texte, lui, ne peut pas être
  // recalculé de la même façon (il faut la distinction poste/description-liste, perdue une fois
  // le mail rendu en HTML) : il est calculé une fois pour toutes à chaque recalcul du chiffrage et
  // stocké tel quel sur la demande, comme mail_html.
  function getCsvValue(d, col) {
    if (col === 'commentaire_texte') return htmlToPlainText(d.commentaire);
    return d[col];
  }

  function serializeCSV(rows) {
    const lines = [CSV_COLUMNS.join(',')];
    rows.forEach(d => lines.push(CSV_COLUMNS.map(c => csvField(getCsvValue(d, c))).join(',')));
    return '﻿' + lines.join('\r\n') + '\r\n';
  }

  function rowsFromCSVText(text) {
    const rows = parseCSV(text);
    if (!rows.length) return [];
    const header = rows[0];
    return rows.slice(1).filter(r => r.length > 1 || r[0] !== '').map(r => {
      const obj = {};
      header.forEach((h, idx) => { obj[h] = r[idx] !== undefined ? r[idx] : ''; });
      return obj;
    });
  }

  // Suivi des lignes touchées localement depuis le dernier enregistrement réussi : seules
  // celles-ci doivent écraser la version disque à la sauvegarde ; toute autre ligne passe
  // telle quelle depuis le fichier, pour ne pas piétiner le travail d'un collègue en parallèle.
  let dirtyDemandeIds = new Set();
  let deletedDemandeIds = new Set();

  function buildMergedForSave(baseRows) {
    // Fusionne un jeu de lignes "de base" (le fichier partagé, à la lecture ou à l'écriture)
    // avec notre travail local en attente : nos lignes créées/modifiées (dirty) l'emportent,
    // nos suppressions locales s'appliquent, et tout le reste passe tel quel (donc les
    // modifications d'un collègue sur des lignes qu'on n'a pas touchées sont préservées).
    const byId = {};
    baseRows.forEach(d => { byId[d.id] = d; });
    deletedDemandeIds.forEach(id => { delete byId[id]; });
    const localById = {};
    demandes.forEach(d => { localById[d.id] = d; });
    dirtyDemandeIds.forEach(id => { if (localById[id]) byId[id] = localById[id]; });
    return Object.values(byId);
  }
