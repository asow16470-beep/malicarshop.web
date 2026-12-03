# malicarshop.web
Plateforme automobile au Mali : véhicules, pièces détachées, garages et services automobiles.

## Profils professionnels

Les acteurs du secteur automobile se connectent par lien e-mail et enregistrent le nom de leur établissement, leur spécialité et leur position. La carte publique affiche les fiches validées. Une modification des informations publiques remet la fiche en attente.

1. Appliquer la migration dans `supabase/migrations/` au projet Supabase.
2. Renseigner l’URL du projet et sa clé **publiable** dans `js/professionnels-config.js`. Les clés d’administration restent côté serveur.
3. Activer l’authentification par e-mail et ajouter l’URL de l’accueil aux redirections autorisées dans Supabase.
4. Après vérification d’un établissement, passer sa fiche à `approved` dans la table `professional_applications` depuis le tableau de bord Supabase. Les visiteurs ne reçoivent que le nom de l’établissement, la spécialité, la ville et la position.

Sans connexion Supabase, l’accueil permet de vérifier le placement sur la carte sans envoyer de fiche.
