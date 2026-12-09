# MalicarShop

Plateforme automobile au Mali pour les véhicules, les pièces et les services.

## Espace professionnel

La page `espace-professionnel.html` permet de créer un compte et de se connecter. Le tableau de bord donne ensuite accès au profil, à la position sur la carte et à la gestion des annonces. La fiche publique peut afficher le téléphone professionnel, l’adresse, les horaires et les services. Les véhicules, pièces et services utilisent les catégories proposées à leur métier.

### Connexion

Le projet Supabase utilise une clé publiable côté navigateur. Dans les paramètres Auth, configurez l’envoi des e-mails et autorisez l’URL publique d’`espace-professionnel.html` ainsi que la même URL avec `?connexion=recuperation`. Ces redirections servent à confirmer l’adresse et à réinitialiser le mot de passe.

### Validation des profils et offres

1. Vérifier l’activité de l’établissement à partir du profil en attente dans `malicarshop_private.professional_applications`, puis le passer à `approved`.
2. Examiner l’offre dans `public.listings`, puis passer son état à `published`. Les annonces apparaissent sur la page du service correspondant. Les pièces apparaissent dans `pieces-detachees.html`.
3. Renseigner les compatibilités de pièces dans `malicarshop_private.part_listing_fitments` après vérification. Chaque entrée associe une année et une motorisation à une source.

Une offre modifiée retourne en validation. Une offre retirée reste disponible dans le tableau de bord pour une nouvelle soumission. Les images ajoutées sont destinées au catalogue public.

Les migrations du catalogue et de l’espace professionnel complètent les tables `public.listings` et `malicarshop_private.professional_applications` du projet MalicarShop.
