# Dépannage

Portulan affiche un message en haut de la page quand une action est nécessaire.

## Connexion

### « Hors ligne : modifications sauvegardées sur cet appareil. »

La connexion au serveur est interrompue. Si le groupe emploie Tailscale, vérifier que Tailscale est ouvert et connecté sur l'appareil. La synchronisation reprend automatiquement au retour de la connexion.

### « Le serveur du groupe est inaccessible depuis le… »

Le serveur ne répond plus depuis plus de 7 jours. Vérifier la connexion de l'appareil à Tailscale, si le groupe l'emploie, puis communiquer avec le propriétaire du groupe. Les modifications sont conservées sur l'appareil.

### « Le serveur est sur cet appareil, sans adresse publique. »

Les autres membres n'ont pas accès au groupe. Dans les réglages du groupe, section « Serveur », inscrire l'adresse publique.

### « Le serveur du groupe est déplacé. »

Le propriétaire doit inscrire la nouvelle adresse publique dans les réglages du groupe, section « Serveur ».

## Accès

### L'invitation est expirée

Une invitation est valide pendant 7 jours. Le propriétaire ou un administrateur la renouvelle dans les réglages du groupe, section « Membres », avec la commande **Renouveler l'invitation**.

### Le lien d'un appareil est expiré

Le lien est valide pendant 15 minutes. En créer un autre dans la section « Appareils » de vos réglages.

### « Vous n'êtes plus membre du groupe. »

Le propriétaire ou un administrateur a retiré votre accès. Une nouvelle invitation est nécessaire pour revenir dans le groupe.

### « Cet appareil n'est plus lié à votre profil. »

L'appareil a été retiré, ou le groupe a été récupéré sur un autre appareil. Ajouter de nouveau l'appareil à partir d'un appareil lié à votre profil.

## Notes

### « Votre texte qui n'a pas été envoyé est conservé dans… »

La note a été supprimée ou fusionnée, ou votre accès a été retiré, avant l'envoi de vos modifications. Le texte est dans le fichier `.md` nommé dans le message.

### Une note est affichée en mode source

La mise en forme de la note n'a pas pu être lue. Le texte est complet et peut être modifié.

## Sauvegarde

### L'emplacement choisi est introuvable

Le disque ou le service infonuagique qui contient le dossier n'est pas accessible. Brancher le disque ou démarrer le service, ou choisir un autre dossier.

### La clé de récupération est perdue

Dans les réglages du groupe, section « Sauvegarde », cliquer sur **Remplacer**. Les prochaines sauvegardes sont chiffrées avec la nouvelle clé. Les précédentes s'ouvrent seulement avec l'ancienne.

Si le propriétaire a aussi perdu ses appareils, l'accès est rétabli à partir du [serveur dédié](serveur.md#accès-du-propriétaire).

## Serveur dédié

### Le serveur ne répond pas

1. Vérifier que Tailscale est connecté sur le serveur :

   ```bash
   tailscale status
   ```

2. Vérifier que l'adresse mène au port du serveur :

   ```bash
   tailscale serve status
   ```

   Si aucune adresse n'est affichée, la relier de nouveau, selon la section [« Adresse du serveur »](serveur.md#adresse-du-serveur).
3. Consulter le journal du serveur, dont l'emplacement est dans la section [« Emplacements »](serveur.md#emplacements).

## Autre problème

Les erreurs de l'application sont écrites sur l'appareil, dans un fichier par jour. Les 14 derniers fichiers sont conservés. Un fichier peut contenir le titre d'une note.

Pour les consulter, ouvrir le menu **Aide**, puis cliquer sur **Ouvrir le dossier des erreurs**.

Un bogue est signalé selon la page [« Contribution »](../CONTRIBUTING.md).
