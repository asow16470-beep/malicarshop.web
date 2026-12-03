# MalicarShop

Prototype statique du marché automobile au Mali. Les annonces, prestataires et pièces présentés sont des exemples de démonstration.

## Consulter le site

Ouvrez [MalicarShop sur GitHub Pages](https://asow16470-beep.github.io/malicarshop.web/) ou lancez un serveur depuis la racine du dépôt.

```sh
python3 -m http.server 3000
```

Accédez ensuite à `http://localhost:3000`. Aucun outil de compilation n’est nécessaire. Leaflet, OpenStreetMap et la recherche d’adresses utilisent une connexion Internet. L’ancienne page mobile redirige vers l’accueil responsive.

## Fonctionnalités

- La recherche de véhicules filtre par type, catégorie, marque, modèle, année, prix maximum et ville.
- Les favoris, les annonces d’essai et les brouillons professionnels sont enregistrés dans le navigateur. Leur suppression est possible depuis les fiches ou le formulaire, et aucune publication n’est effectuée.
- Les pages Garages et Pièces détachées permettent de rechercher dans les exemples et de préparer une inscription professionnelle.
- La carte du Mali permet de rechercher un lieu et d’afficher sa position avec l’autorisation du navigateur. Les professionnels vérifiés seront affichés quand les fiches et leurs coordonnées auront été intégrées.

La publication d'annonces, les comptes, le contact vendeur et les inscriptions en ligne nécessitent encore un service de données et l’authentification.
