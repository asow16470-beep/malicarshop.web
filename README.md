# malicarshop.web
Plateforme automobile au Mali : véhicules, pièces détachées, garages et services automobiles.

## Profils professionnels

Les acteurs du secteur automobile se connectent par lien e-mail et enregistrent le nom de leur établissement, leur spécialité et leur position. La carte publique affiche les fiches validées. Une modification des informations publiques remet la fiche en attente.

1. Appliquer la migration dans `supabase/migrations/` au projet Supabase.
2. Renseigner l’URL du projet et sa clé **publiable** dans `js/professionnels-config.js`. Les clés d’administration restent côté serveur.
3. Dans Supabase Auth, activer l’authentification par e-mail et autoriser la redirection vers `https://asow16470-beep.github.io/malicarshop.web/index.html`. Pour les professionnels externes à l’équipe du projet, configurer [un service SMTP](https://supabase.com/docs/guides/auth/auth-smtp).
4. Après vérification d’un établissement, passer sa fiche à `approved` dans la table `professional_applications` du schéma `malicarshop_private` depuis le tableau de bord Supabase. Les visiteurs ne reçoivent que le nom de l’établissement, la spécialité, la ville et la position.

Sans connexion Supabase, l’accueil permet de vérifier le placement sur la carte sans envoyer de fiche.
