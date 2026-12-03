/* Zones de texte enrichi */
  // ── Zones de texte enrichi (gras, listes à puces/numérotées) ──
  // Un bloc "toolbar + contenteditable" réutilisé pour le Commentaire, le détail Paramétrage
  // et le détail Connecteurs : ce qu'on tape s'affiche mis en forme directement, et c'est
  // repris tel quel (assaini) dans le mail généré.
  function richTextField(id, placeholder) {
    return `
      <div class="richtext-wrap">
        <div class="richtext-toolbar">
          <button type="button" class="rt-btn" data-cmd="bold" onmousedown="event.preventDefault()" onclick="richExec('${id}','bold')"><b>G</b></button>
          <button type="button" class="rt-btn" data-cmd="underline" onmousedown="event.preventDefault()" onclick="richExec('${id}','underline')"><u>S</u></button>
          <button type="button" class="rt-btn" data-cmd="insertUnorderedList" onmousedown="event.preventDefault()" onclick="richExec('${id}','insertUnorderedList')">• Liste</button>
        </div>
        <div id="${id}" class="richtext-input" contenteditable="true" data-placeholder="${escapeHtml(placeholder)}" oninput="update()" onpaste="richTextPastePlain(event)" onkeydown="richTextTab(event)" onblur="richTextClearToolbar('${id}')"></div>
      </div>`;
  }

  function richExec(id, cmd) {
    const el = document.getElementById(id);
    if (!el) return;
    el.focus();
    try { document.execCommand('defaultParagraphSeparator', false, 'br'); } catch (e) {}
    document.execCommand(cmd, false, null);
    update();
    richTextUpdateToolbar(id);
  }

  // Surligne dans la barre d'outils le(s) bouton(s) correspondant au formatage actif là où
  // se trouve le curseur (gras/souligné/liste en cours), pour qu'on voie ce qui est appliqué.
  function richTextUpdateToolbar(id) {
    const el = document.getElementById(id);
    if (!el) return;
    const wrap = el.closest('.richtext-wrap');
    const toolbar = wrap ? wrap.querySelector('.richtext-toolbar') : null;
    if (!toolbar) return;
    toolbar.querySelectorAll('.rt-btn[data-cmd]').forEach(btn => {
      let active = false;
      try { active = document.queryCommandState(btn.getAttribute('data-cmd')); } catch (e) {}
      btn.classList.toggle('active', active);
    });
  }

  // Le curseur bouge (flèches, clic, sélection à la souris) sans forcément déclencher input/click :
  // on rafraîchit la barre d'outils de la zone enrichie actuellement active à chaque changement
  // de sélection dans le document.
  document.addEventListener('selectionchange', () => {
    const ae = document.activeElement;
    if (ae && ae.classList && ae.classList.contains('richtext-input')) {
      richTextUpdateToolbar(ae.id);
    }
  });

  // Quand on quitte vraiment une zone enrichie (clic ailleurs), on éteint sa barre d'outils —
  // sinon un bouton resterait affiché "actif" sur un champ qu'on ne regarde plus.
  function richTextClearToolbar(id) {
    const el = document.getElementById(id);
    if (!el) return;
    const wrap = el.closest('.richtext-wrap');
    const toolbar = wrap ? wrap.querySelector('.richtext-toolbar') : null;
    if (!toolbar) return;
    toolbar.querySelectorAll('.rt-btn.active').forEach(btn => btn.classList.remove('active'));
  }

  // Colle le presse-papier en texte brut (évite d'hériter du style/HTML d'un copier-coller Word/Outlook).
  function richTextPastePlain(e) {
    e.preventDefault();
    const text = (e.clipboardData || window.clipboardData).getData('text/plain');
    document.execCommand('insertText', false, text);
  }

  // Tab/Shift+Tab : imbrique/désimbrique le niveau de liste courant (uniquement si le curseur
  // est dans un <li>, pour ne pas piéger le focus quand on tape en dehors d'une liste).
  function richTextTab(e) {
    if (e.key !== 'Tab') return;
    const sel = window.getSelection();
    if (!sel.rangeCount) return;
    let node = sel.anchorNode;
    if (node && node.nodeType === Node.TEXT_NODE) node = node.parentNode;
    const li = node && node.nodeType === Node.ELEMENT_NODE ? node.closest('li') : null;
    if (!li) return;
    e.preventDefault();
    document.execCommand(e.shiftKey ? 'outdent' : 'indent', false, null);
  }

  // N'autorise que gras/souligné/listes (multi-niveaux)/saut de ligne dans le HTML produit par une
  // zone de texte enrichi ; tout le reste (styles, span, div hérités d'un collage) est réduit à son texte.
  // OL reste autorisé en lecture pour rester compatible avec d'anciennes demandes déjà enregistrées,
  // même si le bouton "liste numérotée" a été retiré de la barre d'outils.
  function sanitizeRichHtml(html) {
    const allowed = { B: 1, STRONG: 1, I: 1, EM: 1, U: 1, UL: 1, OL: 1, LI: 1 };
    const container = document.createElement('div');
    container.innerHTML = html;
    function walk(node) {
      let out = '';
      node.childNodes.forEach(child => {
        if (child.nodeType === Node.TEXT_NODE) {
          out += escapeHtml(child.textContent);
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          const tag = child.tagName;
          if (tag === 'BR') { out += '<br>'; return; }
          if (tag === 'SCRIPT' || tag === 'STYLE') { return; } // jamais de contenu, même en texte
          if (allowed[tag]) {
            const lower = tag.toLowerCase();
            out += '<' + lower + '>' + walk(child) + '</' + lower + '>';
          } else if (tag === 'DIV' || tag === 'P') {
            // Chrome insère parfois un <div> par ligne plutôt qu'un <br> : on convertit en saut de ligne.
            out += walk(child) + '<br>';
          } else {
            out += walk(child); // balise inconnue : on garde le contenu, on jette la balise
          }
        }
      });
      return out;
    }
    return walk(container).replace(/(<br>)+$/, '');
  }

  // Lit/écrit la valeur d'un champ qu'il s'agisse d'un input/textarea classique (.value)
  // ou d'une zone de texte enrichi (.innerHTML, assaini au passage) — utilisé partout où on
  // capture/restaure l'état, pour que ce qui est stocké (CSV compris) reste toujours propre.
  function getFieldRawValue(el) { return el.isContentEditable ? sanitizeRichHtml(el.innerHTML) : el.value; }
  // Réassaini aussi à l'écriture (pas seulement à la lecture) : ce qui vient d'un CSV chargé depuis
  // le dossier partagé n'est pas forcément fiable (fichier modifié à la main, corrompu, ou par un
  // tiers) — on ne fait jamais confiance à du HTML stocké avant de l'injecter dans le DOM.
  function setFieldRawValue(el, v) { if (el.isContentEditable) el.innerHTML = sanitizeRichHtml(v || ''); else el.value = v; }
