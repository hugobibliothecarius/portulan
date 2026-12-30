# Questions fréquentes

Les réponses portent sur la sécurité, le réseau, la connexion, les mises à jour et la sauvegarde.

## Sécurité

### Mes notes sont-elles accessibles sur Internet ?

Non. Avec Tailscale, l'adresse du serveur répond seulement aux appareils de votre réseau privé et aux comptes Tailscale avec lesquels vous avez partagé le serveur. La connexion est chiffrée entre les appareils.

Tailscale ne suffit pas pour lire les notes. Il faut aussi être membre du groupe dans Portulan, et le serveur vérifie les droits à chaque demande.

Si votre serveur a une adresse accessible par Internet, sans Tailscale, d'autres ordinateurs peuvent joindre cette adresse. Seuls les membres du groupe ont accès aux notes.

### Qui peut lire mes notes dans le groupe ?

Les membres voient ce que permet le niveau d'accès de chaque domaine, choisi par le propriétaire. Un niveau plus ouvert s'applique à vos notes seulement après votre confirmation.

Pour vérifier ou changer ces accès, consultez [« Partage »](utilisation.md#partage).

## Réseau

### Ai-je besoin de Tailscale ?

Oui, si vous utilisez Portulan sur plus d'un appareil et que votre serveur n'a pas déjà une adresse chiffrée accessible par Internet. Tailscale va alors sur l'ordinateur qui sert de serveur et sur chaque appareil qui s'y connecte.

Sur un seul appareil, vous n'en avez pas besoin. Les étapes sont dans [« Installation »](installation.md#tailscale).

### Dois-je ouvrir un port sur mon routeur ?

Non. Avec Tailscale, vous n'avez aucune redirection de port (NAT) à configurer sur votre routeur.

N'ouvrez pas le port 4321 sur Internet. Le serveur de Portulan accepte seulement les connexions de son propre ordinateur, et Tailscale lui transmet celles de vos appareils.

### Que faire si un pare-feu bloque la connexion ?

Testez la connexion sur un autre réseau, par exemple le partage de connexion de votre téléphone. Tailscale fonctionne avec la plupart des pare-feu sans réglage, mais un réseau d'entreprise ou d'établissement peut le bloquer.

1. Si Tailscale se connecte sur l'autre réseau, le premier réseau le bloque.
2. Transmettez à la personne qui gère ce réseau la page Tailscale, [« What firewall ports should I open to use Tailscale? »](https://tailscale.com/docs/reference/faq/firewall-ports).

En attendant, Portulan conserve vos modifications sur l'appareil.

## Connexion

### Pourquoi le serveur est-il hors ligne ?

L'ordinateur qui sert de serveur est éteint ou en veille, ou Tailscale est arrêté ou déconnecté sur l'un des deux appareils.

1. Vérifiez que l'ordinateur qui sert de serveur est allumé. Si le serveur est dans l'application, ouvrez aussi Portulan sur cet ordinateur.
2. Vérifiez que Tailscale est ouvert et connecté sur votre appareil et sur le serveur.
3. Vérifiez l'expiration de la clé Tailscale des deux appareils, selon la question suivante.
4. Redémarrez l'ordinateur qui sert de serveur : le service d'un serveur dédié démarre avec lui. Sur un Mac, ouvrez ensuite une session, car l'application Tailscale en a besoin.

Si le serveur ne répond toujours pas, suivez la section [« Le serveur ne répond pas »](depannage.md#le-serveur-ne-répond-pas).

### Pourquoi la connexion s'est-elle arrêtée après plusieurs mois ?

La clé Tailscale de l'un des appareils est peut-être expirée. Par défaut, chaque appareil doit être autorisé de nouveau après 180 jours.

1. Sur l'appareil touché, ouvrez Tailscale, puis connectez-vous de nouveau à votre compte.
2. Pour éviter une nouvelle interruption du serveur, désactivez l'expiration de sa clé, selon la section [« Expiration de la clé »](serveur.md#expiration-de-la-clé).

Il s'agit de la clé de l'appareil. La clé d'authentification (`Auth key`) de Tailscale sert à ajouter un appareil sans navigateur, et son expiration ne déconnecte pas un appareil déjà autorisé. Les guides de Portulan ne l'utilisent pas.

### Puis-je travailler sans connexion ?

Oui. Portulan conserve vos modifications sur l'appareil, puis les synchronise quand la connexion au serveur revient.

Certaines commandes, comme l'ajout d'un membre ou d'un appareil, demandent une connexion.

## Mises à jour

### Comment mettre à jour l'application ?

Cliquez sur **Mettre à jour** quand Portulan annonce une nouvelle version. Cliquez ensuite sur **Redémarrer** pour l'installer, ou fermez l'application.

Une application que vous avez créée à partir du code ne reçoit pas cet avis. Les étapes sont dans [« Mise à jour de l'application »](utilisation.md#mise-à-jour-de-lapplication).

### Comment mettre à jour le serveur sans perdre de données ?

Installez la nouvelle version par-dessus l'ancienne, sans désinstaller le serveur. Les données, les accès et les sauvegardes sont conservés.

1. Vérifiez qu'une sauvegarde récente existe dans le [dossier des sauvegardes](serveur.md#emplacements).
2. Suivez la section [« Mise à jour »](serveur.md#mise-à-jour).

Si le serveur est dans l'application, il est mis à jour avec elle.

## Sauvegarde

### Que faire si mon appareil est perdu ?

Retirez l'appareil perdu de votre profil, à partir d'un autre de vos appareils. Il n'a alors plus accès au groupe.

1. Dans vos réglages, ouvrez la section « Appareils », puis retirez l'appareil perdu.
2. Installez Portulan sur le nouvel appareil, puis [liez-le à votre profil](utilisation.md#ajout-dun-appareil).

Si vous n'avez aucun autre appareil lié, demandez au propriétaire de vous retirer du groupe, puis de vous inviter de nouveau. Vous ne retrouvez pas vos anciens accès aux notes : il doit vous les redonner. Si vous êtes propriétaire, suivez la section [« Récupération d'un groupe »](utilisation.md#récupération-dun-groupe).
