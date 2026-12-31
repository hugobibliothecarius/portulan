# Questions fréquentes

Les réponses portent sur le fonctionnement, la sécurité, le réseau, la connexion, les mises à jour et la sauvegarde.

## Fonctionnement

### Portulan est-il gratuit ?

Oui. Portulan est gratuit, et son code est public.

Tailscale, l'application qui relie vos appareils, a un forfait gratuit pour un usage non commercial, jusqu'à 6 utilisateurs. Source : Tailscale, [« Pricing »](https://tailscale.com/pricing).

### Puis-je utiliser Portulan seul ?

Oui. Créez un groupe dont vous êtes le seul membre, puis choisissez **Cet appareil** comme emplacement du serveur. Vous n'avez rien d'autre à installer.

Vous pouvez inviter des membres plus tard. Les étapes sont dans [« Création d'un groupe »](utilisation.md#création-dun-groupe).

### Puis-je utiliser Portulan sur un téléphone ?

Non. Portulan fonctionne sur un ordinateur, sous macOS ou Windows.

### Qu'est-ce que le serveur du groupe ?

C'est le programme qui transmet les notes partagées aux membres. Chaque groupe a le sien, sur un ordinateur que le propriétaire choisit.

- Dans l'application, il fonctionne tant que Portulan est ouvert sur l'appareil du propriétaire.
- Sur un [serveur dédié](serveur.md), il fonctionne en tout temps.

### Que deviennent mes notes si je n'utilise plus Portulan ?

Elles restent sur votre appareil. Chaque note est un fichier Markdown (`.md`), un format texte ouvert que d'autres logiciels peuvent lire. Les fichiers sont dans le dossier `Portulan` de votre dossier d'utilisateur.

Si vous quittez un groupe, vous perdez l'accès à ses notes partagées. Consultez [« Départ et suppression »](utilisation.md#départ-et-suppression).

## Sécurité

### Mes notes sont-elles accessibles sur Internet ?

Non. Avec Tailscale, l'adresse du serveur répond seulement à vos appareils et aux comptes Tailscale avec lesquels vous avez partagé le serveur. La connexion entre les appareils est chiffrée.

Tailscale ne suffit pas pour lire les notes. Il faut aussi être membre du groupe dans Portulan, et le serveur vérifie les droits à chaque demande.

Si votre serveur a une adresse accessible par Internet, sans Tailscale, d'autres ordinateurs peuvent joindre cette adresse. Seuls les membres du groupe ont accès aux notes.

### Qui peut lire mes notes dans le groupe ?

Les membres voient ce que permet le niveau d'accès de chaque espace. Dans un nouveau groupe, les autres membres ne voient pas vos notes des espaces Journal, Ressources, Idées et Contacts. Ils voient le titre et d'autres métadonnées de vos projets et de vos mandats, comme leur état.

Le propriétaire peut changer ces niveaux. Un niveau plus ouvert s'applique à vos notes seulement après votre confirmation. Vous pouvez aussi donner accès à une note précise. Pour vérifier ou changer ces accès, consultez [« Partage »](utilisation.md#partage).

Le propriétaire et la personne qui gère le serveur ont des accès plus larges, décrits dans [« Sécurité »](securite.md#personnes-qui-peuvent-lire-vos-notes).

## Réseau

### Ai-je besoin de Tailscale ?

Oui, si vous utilisez Portulan sur plus d'un appareil et que votre serveur n'a pas déjà une autre adresse chiffrée. Tailscale va alors sur l'ordinateur qui sert de serveur et sur chaque appareil qui s'y connecte.

Sur un seul appareil, vous n'en avez pas besoin. Les étapes sont dans [« Installation »](installation.md#tailscale).

### Dois-je ouvrir un port sur mon routeur ?

Non. Avec Tailscale, vous n'avez aucun réglage à changer sur votre routeur, l'appareil qui vous donne accès à Internet. Aucune redirection de port (NAT) n'est nécessaire.

N'ouvrez pas le port 4321 sur Internet. Le serveur de Portulan accepte seulement les connexions de son propre ordinateur, et Tailscale lui transmet celles de vos appareils.

### Que faire si un pare-feu bloque la connexion ?

Testez la connexion sur un autre réseau, par exemple le partage de connexion de votre téléphone. Tailscale fonctionne avec la plupart des pare-feu sans réglage, mais le réseau d'une entreprise ou d'un établissement peut le bloquer.

1. Si Tailscale se connecte sur l'autre réseau, le premier réseau le bloque.
2. Transmettez à la personne qui gère ce réseau la page Tailscale, [« What firewall ports should I open to use Tailscale? »](https://tailscale.com/docs/reference/faq/firewall-ports).

En attendant, Portulan conserve vos modifications sur l'appareil.

## Connexion

### Puis-je travailler sans connexion ?

Oui. Portulan conserve vos modifications sur l'appareil, puis les synchronise quand la connexion au serveur revient.

Certaines commandes, comme l'ajout d'un membre ou d'un appareil, demandent une connexion.

### Pourquoi le serveur est-il hors ligne ?

L'ordinateur qui sert de serveur est éteint ou en veille, Portulan y est fermé (si le serveur tourne dans l'application), ou Tailscale est déconnecté sur l'un des appareils.

Vérifiez d'abord que Tailscale est ouvert et connecté sur votre appareil, si le groupe l'utilise. Si vous ne gérez pas le serveur, communiquez ensuite avec le propriétaire du groupe. Si vous gérez le serveur, suivez la marche à suivre dans [« Le serveur ne répond pas »](depannage.md#le-serveur-ne-répond-pas).

### Pourquoi la connexion s'est-elle arrêtée après plusieurs mois ?

La clé Tailscale de l'un des appareils a peut-être expiré. Cette clé est l'autorisation de l'appareil dans votre réseau privé. Par défaut, elle doit être renouvelée après 180 jours.

1. Sur l'appareil touché, ouvrez Tailscale, puis connectez-vous de nouveau à votre compte.
2. Pour éviter une nouvelle interruption du serveur, désactivez l'expiration de sa clé, selon la section [« Expiration de la clé »](serveur.md#expiration-de-la-clé).

La clé d'authentification (`Auth key`) de Tailscale est différente. Elle sert à ajouter un appareil sans navigateur, et son expiration ne déconnecte pas un appareil déjà autorisé. Les guides de Portulan ne l'utilisent pas.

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

Si vous n'avez aucun autre appareil lié, demandez un lien au propriétaire du groupe, selon la [même section](utilisation.md#ajout-dun-appareil). Si vous êtes propriétaire, suivez la section [« Récupération d'un groupe »](utilisation.md#récupération-dun-groupe).

Les notes qui étaient seulement sur l'appareil perdu ne sont pas sur le serveur. Vous les retrouvez seulement dans une [sauvegarde](utilisation.md#sauvegarde) placée ailleurs que sur cet appareil.
