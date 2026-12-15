# Fil rouge

[Ouvrir Fil rouge](https://feuille2cedric.github.io/fil-rouge/)

Fil rouge rassemble les informations que vous lisez, voyez ou entendez. Vous pouvez les classer par thème et suivre leurs liens dans une carte interactive.

## Commencer

1. Utilisez **Se connecter** avec votre compte Mes Apps. Si vous êtes déjà connecté à Mes Apps sur la même origine dans ce navigateur, Fil rouge reprend automatiquement votre session. Sans compte, le fil local est séparé.
2. Choisissez **Nouvelle info**. Collez l’adresse d’un article, notez une citation ou déposez une image ou un PDF. Le fichier est limité à 10 Mo par fiche.
3. Précisez la date, la source et les thèmes. Pour une information entendue, notez par exemple l’émission et l’heure du passage. Cochez **À vérifier** pour y revenir.
4. Dépliez **Relier à d’autres infos** et sélectionnez les fiches concernées. Les liens fonctionnent dans les deux sens.
5. Dans **Hub des liens**, sélectionnez un point pour retrouver les fiches liées ou choisissez **Liens** pour parcourir les paires de fiches. Le filtre par thème montre aussi les connexions directes. Les archives sont incluses par défaut.
6. Pour chercher, utilisez **Ctrl K** ou **⌘ K**. La recherche porte sur la vue sélectionnée.

Le fil démarre vide. Dans le hub, faites glisser une fiche ou courbez un lien avec la souris. La disposition est enregistrée par compte dans ce navigateur. Utilisez la flèche circulaire pour rétablir le placement automatique.

## Données et sauvegardes

Les fiches **Organisation**, **Pays** et **Personnalité** se créent aussi dans **Relier**. Pour chaque lien sélectionné, choisissez son sens et saisissez un libellé libre. Les anciens liens restent symétriques. **Hub des liens → Chemin** affiche les intermédiaires entre deux fiches, avec une option pour suivre uniquement le sens des flèches. Une photo jointe à une personnalité devient son portrait. Le nom du pays détermine son drapeau.

Dans l’éditeur, utilisez **Ajouter une source** pour compléter la référence principale. La fiabilité de chaque source est votre appréciation.

Le code et les exemples sont publics. Chaque compte possède son propre fil sur Supabase. Une connexion Internet est nécessaire pour lire et enregistrer les données du compte. L’application vérifie la version distante à chaque retour sur la fenêtre et toutes les 30 secondes hors édition. Si un autre appareil a enregistré un changement, le fil ne peut pas être écrasé par une version périmée. Copiez votre saisie, fermez la fiche et choisissez **Mon compte → Actualiser mon fil**.

Sans connexion au compte, le fil local est stocké dans IndexedDB sur cet appareil. Il reste accessible aux autres personnes qui utilisent le même profil. Les fiches du compte ne sont pas copiées dans ce fil local. Pour un article en ligne, Fil rouge conserve l’adresse et les informations que vous saisissez.

- Ouvrez **Sauvegarde** et exportez un fichier JSON pour conserver ou transférer les fiches, pièces jointes et liens. Ce fichier est en clair. Gardez-le en lieu sûr et ne le publiez pas dans le dépôt.
- La restauration remplace le fil actif après confirmation. Pour transférer le fil local, exportez-le puis connectez-vous et restaurez le fichier. Cette opération remplace le fil du compte sur tous ses appareils.
- L’effacement des données du site, le mode privé ou la suppression du profil peuvent entraîner la perte du fil local.
- Les pages hébergées sous la même origine `https://feuille2cedric.github.io` partagent le stockage du navigateur. Déconnectez-vous sur les appareils partagés. La déconnexion ferme aussi la session Mes Apps de ce navigateur.

## Développement

Site statique en HTML, CSS et JavaScript, sans compilation. Servez le dossier par HTTP sur localhost, par exemple avec `py -m http.server 8000 --bind 127.0.0.1`, puis ouvrez [le site local](http://127.0.0.1:8000/). Le stockage local est distinct des données enregistrées sur GitHub Pages.

GitHub Pages publie la racine de la branche `main`. Le [schéma Supabase](supabase/schema.sql) est déjà installé sur le projet utilisé par Mes Apps. Il définit une table avec contrôle d’accès par propriétaire et un bucket privé pour les images et PDF. La limite du document texte par compte est de 10 Mo, hors fichiers. Seule la clé publique du projet est utilisée dans `config.js`.

Pour une installation indépendante, installez ce schéma **une seule fois** dans votre projet, adaptez la configuration publique et la politique de sécurité de `index.html`, puis configurez les URL de retour d’authentification de `account.js`. Les liens de récupération et de confirmation de cette installation passent par Mes Apps.

[Photographies, icônes et polices](CREDITS.md)
