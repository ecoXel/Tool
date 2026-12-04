/* Jeu d'icônes SVG « Xelians outils » (charte perso, voir CHARTE-ICONES.md).
   Grille 24 × 24, trait 1,75, bouts arrondis, deux tons : trait principal = currentColor (suit le thème),
   accent = classe "a" (cyan de la charte).
   Pour enrichir le jeu : ajouter une ligne dans ICONES (nom => dessin SVG), puis l'icône apparaît
   dans icones.html. Utilisation : <i data-i="nom"></i> dans le HTML, ic('nom') dans le JS. */
const ICONES = {
  // Actions
  ajouter:      '<path d="M12 5v14M5 12h14"/>',
  fermer:       '<path d="M6 6l12 12M18 6L6 18"/>',
  ouvrir:       '<path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/><path class="a" d="M14 4h6v6M20 4l-9 9"/>',
  supprimer:    '<path d="M5 7h14M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M7 7l1 12a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1l1-12"/><path class="a" d="M10 11v5M14 11v5"/>',
  copier:       '<rect x="9" y="9" width="11" height="11" rx="2"/><path class="a" d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3"/>',
  dupliquer:    '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3"/><path class="a" d="M14.5 12v5M12 14.5h5"/>',
  enregistrer:  '<path d="M5 5a1 1 0 0 1 1-1h10l3 3v11a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/><path class="a" d="M8 4v5h7V4M8 20v-6h8v6"/>',
  telecharger:  '<path d="M5 19h14"/><path class="a" d="M12 4v11M8 11.5l4 4 4-4"/>',
  recharger:    '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path class="a" d="M20 4v5h-5"/>',
  imprimer:     '<path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2"/><path class="a" d="M7 14h10v6H7z"/>',
  apercu:       '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle class="a" cx="12" cy="12" r="2.8"/>',
  recherche:    '<circle cx="11" cy="11" r="6.5"/><path class="a" d="M16 16l4.5 4.5"/>',
  monter:       '<path d="M12 19V6"/><path class="a" d="M6 11l6-6 6 6"/>',
  descendre:    '<path d="M12 5v13"/><path class="a" d="M6 13l6 6 6-6"/>',
  // Statuts
  valider:      '<circle cx="12" cy="12" r="9"/><path class="a" d="M8 12.5l3 3 5-6"/>',
  refuser:      '<circle cx="12" cy="12" r="9"/><path class="a" d="M9 9l6 6M15 9l-6 6"/>',
  abandonner:   '<circle cx="12" cy="12" r="9"/><path class="a" d="M6 18L18 6"/>',
  // Objets et navigation
  demandes:     '<rect x="5" y="4" width="14" height="17" rx="2"/><path class="a" d="M9 9h6M9 13h6M9 17h4"/>',
  commandes:    '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path class="a" d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
  calculateur:  '<rect x="4" y="3" width="16" height="18" rx="2"/><path class="a" d="M8 7h8"/><path class="a" stroke-width="2.4" d="M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>',
  parametrage:  '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle class="a" cx="16" cy="7" r="2"/><circle class="a" cx="8" cy="17" r="2"/>',
  dossier:      '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path class="a" d="M3 11h18"/>',
  commentaire:  '<path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-5 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/><path class="a" d="M8 10h8M8 13h5"/>',
  verrou:       '<rect x="5" y="11" width="14" height="9" rx="2"/><path class="a" d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  ia:           '<path d="M10 4l1.6 4.4L16 10l-4.4 1.6L10 16l-1.6-4.4L4 10l4.4-1.6z"/><path class="a" d="M18 14l.8 2.2L21 17l-2.2.8L18 20l-.8-2.2L15 17l2.2-.8z"/>',
  // Thème
  soleil:       '<circle cx="12" cy="12" r="4"/><path class="a" d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>',
  lune:         '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/><path class="a" d="M17 4v3M15.5 5.5h3"/>',
};

function ic(nom, taille) {
  const d = ICONES[nom];
  if (!d) return '';
  const s = taille ? ` style="width:${taille}px;height:${taille}px"` : '';
  return `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"${s}>${d}</svg>`;
}
// Remplace chaque <i data-i="nom"></i> du document (ou de `racine`) par l'icône correspondante.
function hydrateIcons(racine) {
  (racine || document).querySelectorAll('i[data-i]').forEach(el => {
    el.outerHTML = ic(el.getAttribute('data-i'), el.getAttribute('data-size'));
  });
}
// Change le texte d'un bouton en gardant son icône (le texte vit dans <span class="lbl">).
function setLabel(btn, texte) {
  const s = btn && btn.querySelector('.lbl');
  if (s) s.textContent = texte; else if (btn) btn.textContent = texte;
}

// Thème clair / sombre : choix mémorisé sur ce poste ; par défaut, celui du système.
function toggleTheme() {
  const racine = document.documentElement;
  const suivant = racine.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  racine.setAttribute('data-theme', suivant);
  try { localStorage.setItem('chiffrage-theme', suivant); } catch (e) {}
}
