# Serveur dédié

Un serveur dédié transmet les notes partagées d'un groupe en tout temps, même quand le propriétaire ferme Portulan sur son appareil.

## Introduction

L'installation et la mise à jour d'un serveur dédié demandent un compte administrateur de l'ordinateur et des commandes à taper dans un terminal. Une seule personne du groupe s'en occupe.

Si vous utilisez Portulan seul, ou si les membres travaillent seulement quand votre appareil est allumé, un serveur dédié n'est pas nécessaire. Le serveur peut alors fonctionner dans l'application. Seule la section [« Adresse du serveur »](#adresse-du-serveur) vous concerne.

## Fonctionnement

Le serveur est un seul fichier, l'exécutable, qui contient tout le nécessaire. Installez-le sur un ordinateur qui reste allumé, sous macOS, ou sous Linux avec systemd. Il devient un service : il démarre avec l'ordinateur, sans fenêtre, sous un compte réservé.

Le serveur accepte seulement les connexions de son propre ordinateur, sur le port 4321. Un port est le numéro qui distingue les services d'un même ordinateur. Vos autres appareils ont besoin d'une [adresse chiffrée](#adresse-du-serveur) pour joindre le serveur.

## Installation

Un terminal est une fenêtre où vous donnez des instructions à l'ordinateur par écrit. Sous macOS, c'est l'application Terminal, dans le dossier `Utilitaires` du dossier `Applications`. Appuyez sur `Entrée` après chaque commande.

1. Sur la page [« Versions »](https://github.com/portulan-org/portulan/releases/latest), téléchargez le fichier dont le nom commence par `portulan-serveur-` et se termine par :
   - `mac-arm64` pour un Mac à puce Apple ;
   - `linux-x64` pour Linux, sur un ordinateur à processeur Intel ou AMD de 64 bits.
2. Copiez le fichier sur le serveur, puis renommez-le `portulan-serveur`.
3. Sur le serveur, ouvrez un terminal dans le dossier du fichier, puis autorisez son lancement :

   ```bash
   chmod +x portulan-serveur
   ```

4. Installez le service (l'installation copie ensuite la commande `portulan-serveur` dans le système) :

   ```bash
   sudo ./portulan-serveur installer
   ```

   Le mot `sudo` donne à la commande les droits d'administrateur. Tapez le mot de passe de votre session quand le terminal le demande. Il n'est pas affiché.

5. Reliez une adresse chiffrée au port 4321, selon la section [« Adresse du serveur »](#adresse-du-serveur).
6. Créez le lien du serveur. Remplacez l'adresse de l'exemple par la vôtre, avec `wss://` à la place de `https://` :

   ```bash
   sudo portulan-serveur lien wss://serveur.exemple.ts.net
   ```

7. Dans Portulan, cliquez sur **Créer un groupe**, choisissez **Serveur dédié**, puis collez le lien. Le lien est valide pendant 7 jours.

### Vérification du fichier

Cette vérification est facultative. Elle prouve que le fichier est celui de la page « Versions ». Elle est utile sous Linux, où le fichier n'a pas de signature du système. L'outil `gh` de GitHub doit être installé et connecté à votre compte. Avant de renommer le fichier, tapez cette commande, avec le numéro de la version et le nom du fichier :

```bash
gh release verify-asset v0.1.0 portulan-serveur-0.1.0-linux-x64 --repo portulan-org/portulan
```

## Adresse du serveur

L'adresse du serveur permet à vos appareils de joindre le groupe. Elle est chiffrée et commence par `https://` ou `wss://`.

Tailscale donne cette adresse au serveur, qu'il soit dédié ou dans l'application. La section [« Tailscale »](installation.md#tailscale) du guide d'installation précise quels appareils en ont besoin.

Si votre serveur a déjà une autre adresse chiffrée, vous pouvez l'utiliser. Ce guide recommande toutefois un réseau privé, comme celui de Tailscale, plutôt qu'une adresse accessible par Internet. L'adresse ne contient aucun chemin après le nom de domaine, par exemple `https://serveur.exemple.org`.

### Configuration de Tailscale

L'adresse que donne Tailscale est accessible seulement aux appareils de votre réseau privé et aux comptes avec lesquels vous partagez le serveur. Vous n'avez aucun port à ouvrir sur votre routeur.

1. Installez Tailscale sur le serveur, puis connectez-vous à votre compte. Les fichiers se trouvent sur la page Tailscale, [« Download »](https://tailscale.com/download).
2. Sur un Mac, activez la commande `tailscale` : dans les réglages (**Settings**) de Tailscale, trouvez la section de la ligne de commande (CLI), cliquez sur **Show me how**, puis sur **Install Now**.
3. Reliez l'adresse au port du serveur :

   ```bash
   sudo tailscale serve --bg 4321
   ```

   Si Tailscale vous propose une page web, ouvrez-la pour activer le protocole HTTPS. Tailscale conserve cette configuration après un redémarrage de l'ordinateur.
4. Affichez l'adresse, par exemple `https://serveur.exemple.ts.net` :

   ```bash
   tailscale serve status
   ```

Si le serveur est dans l'application, remplacez 4321 par le port affiché dans les réglages du groupe, section « Serveur ». Sous Windows, tapez la commande sans `sudo`. Inscrivez ensuite l'adresse dans **Adresse publique**, dans la même section.

> [!WARNING]
> L'activation du protocole HTTPS inscrit le nom de l'ordinateur dans un registre public. Retirez d'abord de ce nom tout renseignement personnel ou confidentiel.

> [!NOTE]
> Sur un Mac, l'application Tailscale fonctionne seulement quand une session est ouverte. Après un redémarrage, ouvrez une session sur le serveur. Source : Tailscale, [« Three ways to run Tailscale on macOS »](https://tailscale.com/docs/concepts/macos-variants).

> [!NOTE]
> Tailscale réserve son forfait gratuit à un usage non commercial, pour 6 utilisateurs au maximum. Source : Tailscale, [« Pricing »](https://tailscale.com/pricing).

### Expiration de la clé

Tailscale donne à chaque appareil une clé, qui l'autorise dans votre réseau privé. Par défaut, elle expire après 180 jours. L'appareil perd alors sa connexion jusqu'à ce que vous vous connectiez de nouveau. Pour éviter cette interruption, désactivez l'expiration sur le serveur :

1. Ouvrez la page « Machines » de la [console de Tailscale](https://login.tailscale.com/admin/machines).
2. Ouvrez le menu **···** du serveur, puis cliquez sur **Disable Key Expiry**.

Source : Tailscale, [« Key expiry »](https://tailscale.com/docs/features/access-control/key-expiry).

### Accès d'un membre

Un membre qui a son propre compte Tailscale a besoin d'un partage. Il a alors accès au serveur seulement, et non à vos autres appareils.

1. Dans la page « Machines » de la console de Tailscale, ouvrez le menu **···** du serveur, puis cliquez sur **Share**.
2. Dans l'onglet **Copy invite link**, cliquez sur **Copy share link**.
3. Transmettez le lien au membre. Un lien non utilisé est valide pendant 30 jours.

Le membre suit la section [« Appareils d'un membre invité »](installation.md#appareils-dun-membre-invité). Ce lien ne remplace pas l'invitation de Portulan.

## Mise à jour

La mise à jour remplace l'exécutable et conserve les données, les accès et les sauvegardes du groupe. Le propriétaire et les administrateurs reçoivent un avis dans Portulan quand la version du serveur est antérieure à celle de l'application.

1. Téléchargez le nouveau fichier, copiez-le sur le serveur et autorisez son lancement, selon les étapes 1 à 3 de la section [« Installation »](#installation).
2. Lancez l'installation à partir du nouveau fichier :

   ```bash
   sudo ./portulan-serveur installer
   ```

Le serveur redémarre pendant l'installation. Si un groupe a un nom court, ajoutez `--groupe nom-court` à la commande.

## Emplacements

| Contenu | macOS | Linux |
| --- | --- | --- |
| Données | `/usr/local/var/portulan` | `/var/lib/portulan` |
| Sauvegardes | `/usr/local/var/backups/portulan` | `/var/backups/portulan` |
| Journal | `/usr/local/var/log/portulan/portulan.log` | `journalctl -u portulan` |

Sur macOS, un journal de plus de 5 Mo est copié dans `portulan.log.ancien`, puis vidé. Sous Linux, le système limite la taille du journal.

## Protection

Le serveur contient les protections suivantes :

- après 20 demandes d'accès ou 20 codes d'invitation refusés en 10 minutes, le serveur bloque l'adresse de l'appareil pendant 10 minutes au plus ;
- un membre dont l'accès est valide n'est pas bloqué, même s'il utilise la même adresse ;
- le contenu envoyé par une personne inconnue n'est pas lu, sauf pour une invitation ou la création d'un groupe ;
- une connexion aux notes sans accès valide est fermée après 15 secondes, ou dès qu'elle dépasse 1 Mo ;
- un message de plus de 16 Mo ferme la connexion ;
- un site web ne peut ouvrir aucune connexion aux notes.

Le serveur ne chiffre pas les notes conservées. Le chiffrement du disque les protège en cas de vol : FileVault sur macOS, LUKS sous Linux, BitLocker sous Windows. L'installation affiche un avertissement si le disque n'est pas chiffré. Le propriétaire voit aussi l'état du disque dans la section « Serveur » des réglages du groupe.

Les responsabilités de la personne qui gère le serveur et les limites connues sont décrites dans [« Sécurité »](securite.md#responsabilités).

## Sauvegarde

Le serveur crée une sauvegarde chaque jour où les données sont modifiées et conserve les 30 dernières. Il les chiffre si le groupe a une clé de récupération. Sans clé, toute personne qui a accès au fichier peut lire la sauvegarde.

Pour placer les sauvegardes sur un autre disque, créez d'abord le dossier, puis indiquez-le pendant l'installation ou la mise à jour :

```bash
sudo ./portulan-serveur installer --sauvegarde /chemin/du/dossier
```

Sous Linux, choisissez un dossier hors de `/home`, `/root`, `/run/user`, `/tmp` et `/var/tmp`, car le serveur n'y a pas accès.

Pour récupérer un serveur à partir d'une sauvegarde, installez l'exécutable sur un serveur sans données. La commande demande la clé de récupération :

```bash
sudo ./portulan-serveur installer --reprendre /chemin/de/la/sauvegarde.zip
```

## Plusieurs groupes

Un même ordinateur peut accueillir le serveur de plusieurs groupes. Chaque groupe a son service, ses données et son port, à partir de 4322. Choisissez un nom court de 20 caractères au maximum, qui commence par une lettre et contient des lettres minuscules sans accent, des chiffres et des traits d'union :

```bash
sudo ./portulan-serveur installer --groupe nom-court
```

Les commandes de ce groupe commencent ensuite par `portulan-serveur-nom-court`.

Chaque groupe a aussi sa propre adresse. Avec Tailscale, choisissez un autre port pour l'adresse et indiquez le port du groupe :

```bash
sudo tailscale serve --bg --https=8443 4322
```

L'adresse du groupe se termine alors par ce port, par exemple `https://serveur.exemple.ts.net:8443`.

## Accès du propriétaire

Si vous êtes propriétaire et que vous avez perdu vos appareils et votre clé de récupération, un lien vous redonne accès au groupe. Ce lien est valide pendant 15 minutes et remplace vos autres appareils :

```bash
sudo portulan-serveur lien --proprietaire
```

Collez le lien dans **Rejoindre un groupe**.

## Licences

La commande suivante affiche la licence de Portulan et celles des composants que contient l'exécutable :

```bash
portulan-serveur licences
```

## Désinstallation

La désinstallation retire le service et l'exécutable. Les données et les sauvegardes restent sur le serveur.

```bash
sudo portulan-serveur desinstaller
```
