# Charte icônes « Xelians outils »

Complément perso à la charte Xelians (qui ne définit pas d'icônes d'interface, seulement les pictogrammes de la « Boîte à outils »). Elle remplace les émoji de la V1 et vit dans `js/00-icones.js`. Galerie : ouvrir `icones.html`.

## Règles de dessin
- Grille **24 × 24**, marge d'au moins 3 px. Trait **1,75**, bouts et jointures **arrondis**, jamais de remplissage.
- **Deux tons**, comme les pictogrammes officiels : trait principal en `currentColor` (suit le texte et le thème), un seul élément d'accent avec la classe `a` (cyan `#0EBCFF`).
- Un icône = une idée, lisible à 16 px. Pas de texte ni de dégradé dans le dessin.
- Tailles d'usage : 16 px dans les boutons, 17 px dans la navigation, 32 px en galerie.

## Utilisation
- HTML : `<i data-i="ouvrir"></i>` (remplacé au chargement par `hydrateIcons()`).
- JS : `${ic('ouvrir')}` dans les gabarits ; `ic('ouvrir', 20)` pour une taille précise.
- Bouton dont le texte change (ex. « Copié ! ») : mettre le texte dans `<span class="lbl">` et utiliser `setLabel(bouton, 'texte')` pour garder l'icône.

## Ajouter une icône
1. Dessiner dans une grille 24 × 24 avec les règles ci-dessus.
2. Ajouter une ligne `nom: '<path d="…"/><path class="a" d="…"/>'` dans `ICONES` (noms en français, minuscules, sans accent).
3. Vérifier dans `icones.html`, en clair et en sombre.

## Jeu actuel
Actions : ajouter, fermer, ouvrir, supprimer, copier, dupliquer, enregistrer, telecharger, recharger, imprimer, apercu, recherche, monter, descendre.
Statuts : valider, refuser, abandonner.
Objets et navigation : demandes, commandes, calculateur, parametrage, dossier, commentaire, verrou, ia.
Thème : soleil, lune.
