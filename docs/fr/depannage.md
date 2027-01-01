# Dépannage

[English](../troubleshooting.md) | Français

Portulan affiche un message en haut de la page quand vous devez agir. Les titres entre guillemets sont ces messages.

## Connexion

### « Hors ligne : modifications enregistrées sur cet appareil. »

Votre appareil n'est plus connecté au serveur. Vous pouvez continuer à travailler : la synchronisation reprend quand la connexion revient.

1. Vérifiez votre connexion à Internet.
2. Si le groupe utilise Tailscale, vérifiez que Tailscale est ouvert et connecté sur votre appareil.
3. Si le message demeure, communiquez avec le propriétaire du groupe. Si vous gérez le serveur, suivez la section [« Le serveur ne répond pas »](#le-serveur-ne-répond-pas).

### « Tailscale ne parvient pas à se connecter à son service. »

Tailscale a besoin de son service pour activer l'accès au serveur. Un autre [réseau privé virtuel](installation.md#tailscale) actif sur l'appareil peut bloquer cette connexion.

1. Déconnectez l'autre réseau privé virtuel.
2. Vérifiez votre connexion à Internet.
3. Cliquez de nouveau sur **Activer**.

### « Tailscale n'a pas obtenu le certificat de l'adresse. »

Le certificat permet de chiffrer la connexion au serveur. Le service qui le délivre limite le nombre d'échecs par heure. Attendez une heure, puis cliquez de nouveau sur **Activer**. Source : Let's Encrypt, [« Rate Limits »](https://letsencrypt.org/docs/rate-limits/).

### « Le serveur du groupe est inaccessible depuis le… »

Le serveur ne répond plus depuis plus de 7 jours. Vérifiez la connexion de votre appareil à Tailscale, si le groupe l'utilise, puis communiquez avec le propriétaire du groupe. Portulan conserve vos modifications sur l'appareil.

### « Le serveur est sur cet appareil, sans accès à distance. »

Les autres membres n'ont plus accès au groupe. Cliquez sur **Ajouter** dans le message, puis choisissez un [accès à distance](serveur.md#choix-de-laccès-dans-lapplication).

### « Le serveur du groupe a été déplacé. »

Le propriétaire doit choisir un accès à distance dans les réglages du groupe, section « Général ».

## Accès

### L'invitation a expiré

Une invitation est valide pendant 7 jours. Demandez au propriétaire ou à un administrateur de la renouveler. Dans les réglages du groupe, section « Membres », cette personne clique sur **Renouveler l'invitation**, puis vous transmet le nouveau lien.

### Le lien d'un appareil a expiré

Le lien est valide pendant 15 minutes. Créez-en un autre dans la section « Appareils » de vos réglages.

### « Vous n'êtes plus membre de ce groupe »

Le propriétaire ou un administrateur a retiré votre accès. Pour revenir dans le groupe, demandez-lui une nouvelle invitation.

### « Cet appareil n'est plus lié à votre profil »

Vous avez retiré cet appareil, ou vous avez récupéré le groupe sur un autre appareil. [Ajoutez-le de nouveau](utilisation.md#ajout-dun-appareil) à partir d'un appareil lié à votre profil.

### « Accès expiré »

Vous n'avez pas utilisé cet appareil depuis plus de 90 jours, mais vous en avez utilisé un autre. Vos notes sont conservées sur l'appareil. [Ajoutez-le de nouveau](utilisation.md#ajout-dun-appareil) à partir d'un autre appareil lié à votre profil, ou demandez un lien au propriétaire du groupe.

### « Ce groupe a été supprimé »

Le propriétaire a supprimé le groupe. Cliquez sur **Retirer de cet appareil** pour fermer le groupe dans Portulan.

## Notes

### « Votre texte qui n'a pas été envoyé est conservé dans… »

La note a été supprimée ou fusionnée, ou votre accès a été retiré, avant l'envoi de vos modifications. Votre texte est dans le fichier `.md` nommé dans le message.

### Une note est affichée en mode source

Le mode source affiche le texte de la note avec ses symboles de mise en forme, comme `**` pour le gras. Portulan n'a pas pu lire la mise en forme de cette note. Le texte est complet et vous pouvez le modifier.

## Sauvegarde

### « Sauvegarde automatique : l'emplacement choisi est introuvable. »

Portulan n'a pas accès au disque ou au service infonuagique qui contient le dossier. Branchez le disque, démarrez le service ou choisissez un autre dossier dans la section « Sauvegarde » de vos réglages.

### La clé de récupération est perdue

Dans les réglages du groupe, section « Sauvegarde », cliquez sur **Remplacer**. Portulan chiffre les prochaines sauvegardes avec la nouvelle clé. Les précédentes s'ouvrent seulement avec l'ancienne.

Si vous avez aussi perdu vos appareils, rétablissez votre accès à partir du [serveur dédié](serveur.md#accès-du-propriétaire).

## Serveur

### « Serveur à mettre à jour »

La version du serveur est antérieure à celle de l'application. Suivez la section [« Mise à jour »](serveur.md#mise-à-jour) du serveur.

### « Les espaces ne sont pas modifiés : le serveur doit être mis à jour. »

Le serveur du groupe ne conserve pas encore les espaces. Suivez la section [« Mise à jour »](serveur.md#mise-à-jour) du serveur, puis réessayez.

### Le serveur ne répond pas

Ces étapes sont destinées à la personne qui gère le serveur. Tapez les commandes dans un [terminal](serveur.md#installation).

Si le serveur est dans l'application, vérifiez que Portulan est ouvert sur l'appareil qui sert de serveur. Suivez ensuite ces étapes sur cet ordinateur :

1. Vérifiez que l'ordinateur est allumé. Sur un Mac, ouvrez une session : l'application Tailscale en a besoin. Sous Windows, activez l'option **Run unattended** de Tailscale, selon la section [« Configuration de Tailscale »](serveur.md#configuration-de-tailscale).
2. Vérifiez que Tailscale est connecté :

   ```bash
   tailscale status
   ```

   Si Tailscale demande une connexion, la clé de l'appareil a peut-être expiré. Connectez-vous de nouveau, puis [désactivez son expiration](serveur.md#expiration-de-la-clé).
3. Vérifiez que l'adresse URL mène au port du serveur :

   ```bash
   tailscale serve status
   ```

   Si aucune adresse URL n'est affichée, reliez-la de nouveau, selon la section [« Configuration de Tailscale »](serveur.md#configuration-de-tailscale).
4. Redémarrez l'ordinateur. Un serveur dédié démarre avec lui.
5. Pour un serveur dédié, consultez le journal, où le serveur écrit ses erreurs. Son emplacement est dans la section [« Emplacements »](serveur.md#emplacements).

## Autre problème

Portulan écrit ses erreurs sur votre appareil, dans un fichier par jour, et conserve les 14 derniers fichiers. Un fichier peut contenir le titre d'une note.

Pour les consulter, ouvrez le menu **Aide**, puis cliquez sur **Ouvrir le dossier des journaux d'erreurs**. Sous Windows, cliquez d'abord sur le bouton des menus (`☰`), en haut à gauche de la fenêtre.

Pour signaler un bogue, consultez [« Contribution »](CONTRIBUTING.md).
