# Tool

Outil de chiffrage DocuWare, publié par GitHub Pages depuis ce dépôt public : n'y mettre aucune donnée, aucun secret, aucune adresse interne.

Déploiement : un push sur `main` met à jour la version publiée.

La V1 (fichier unique, mêmes données et mêmes CSV) est archivée dans `V1/chiffrage.html`. `chiffrage.html` et `Chiffrage V2/index.html` redirigent vers `index.html`.

## Installation en local

Ouvrir `index.html` dans le navigateur (double-clic suffisant). **Tout le dossier doit être partagé**, pas seulement `index.html`.

```
index.html            page et structure
css/tokens.css        tokens de la charte (couleurs, Mulish, rayons, ombres) + alias de l'appli
css/base.css          en-tête, navigation, boutons
css/suivi.css         onglet Demandes : tableau, filtres, carte de demande
css/commandes.css     onglet Commandes, bandeau de demande, badges de statut
css/calculateur.css   calculateur, aperçu du mail, pied de page
css/charte.css        habillage Xelians (surcharges)
js/00-icones.js       jeu d'icônes SVG + thème clair/sombre (voir CHARTE-ICONES.md)
js/01…14-*.js         code de l'application, dans l'ordre de chargement
icones.html           galerie des icônes
CHARTE-ICONES.md      règles de dessin et d'ajout d'icônes
assets/fonts/         Mulish (variable)
assets/logos/         logo Xelians à déposer (voir le README du dossier)
```

## À savoir
- Les scripts sont des scripts classiques (pas de modules ES) : l'ordre `01` → `14` compte, et ça fonctionne en double-clic (`file://`).
- La charte interdit les émoji : ils sont remplacés par un jeu d'icônes SVG maison (`CHARTE-ICONES.md`) et par les repères « IA » et « Com. ».
- **Thème sombre** : bouton lune / soleil en haut à droite, choix mémorisé sur le poste (par défaut, celui du système). Logos dans `assets/logos/` (couleur en clair, blanc en sombre).
- Les couleurs de statut viennent de la palette secondaire ; le texte des badges reste marine pour la lisibilité.
- Le mail copié dans Outlook garde Arial et fond blanc, avec le bleu de la charte `#1464FF`.
- Le même lien Jira réglable (Paramétrage, vide par défaut) et les mêmes clés `localStorage` que la V1 : les données locales du navigateur sont reprises.
