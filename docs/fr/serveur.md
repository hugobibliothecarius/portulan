# Serveur dédié

[English](../server.md) | Français

Un serveur dédié transmet les notes partagées d'un groupe en tout temps, même quand le propriétaire ferme Portulan sur son appareil.

## Introduction

L'installation et la mise à jour d'un serveur dédié demandent un compte administrateur de l'ordinateur et des commandes à taper dans un terminal. Une seule personne du groupe s'en occupe.

Si vous utilisez Portulan seul, ou si les membres travaillent seulement quand votre appareil est allumé, un serveur dédié n'est pas nécessaire. Le serveur peut alors fonctionner dans l'application. Seule la section [« Adresse URL du serveur »](#adresse-url-du-serveur) vous concerne.

## Fonctionnement

Le serveur est un seul fichier, l'exécutable, qui contient tout le nécessaire. Installez-le sur un ordinateur qui reste allumé, sous Windows 10 ou une version plus récente, sous macOS, ou sous Linux avec systemd. Il devient un service : il démarre avec l'ordinateur, sans fenêtre, sous un compte réservé.

Le serveur accepte seulement les connexions de son propre ordinateur, sur le port 4321. Un port est le numéro qui distingue les services d'un même ordinateur. Vos autres appareils ont besoin d'une [adresse URL](#adresse-url-du-serveur) pour joindre le serveur.

## Installation

Désactivez d'abord la mise en veille automatique dans les réglages du système : un serveur en veille ne répond pas.

### Installation sous Windows

1. Installez Tailscale sur le serveur, puis connectez-vous à votre compte. Les fichiers se trouvent sur la page Tailscale, [« Download »](https://tailscale.com/download). Si votre serveur a déjà une [adresse URL](#adresse-url-du-serveur), passez à l'étape 2.
2. Sur la page [« Versions »](https://github.com/portulan-org/portulan/releases/latest), téléchargez sur le serveur le fichier dont le nom commence par `portulan-serveur-` et se termine par `win-x64.exe`.
3. Faites un double-clic sur le fichier, cliquez sur **Installer**, puis sur **Oui** quand Windows demande votre autorisation. Si Windows affiche la fenêtre « Windows a protégé votre ordinateur », vérifiez l'éditeur selon le guide [« Installation »](installation.md#windows).
4. Vérifiez l'adresse URL du serveur, puis cliquez sur **Créer le lien**. Portulan relie l'adresse de Tailscale au serveur, et Tailscale demeure connecté quand aucune session n'est ouverte. Si Tailscale demande d'activer le protocole HTTPS, cliquez sur **Ouvrir la page**.
5. Cliquez sur **Copier**.
6. Hébergez un groupe sur le serveur. Le lien est valide pendant 7 jours.
   - Créer un groupe : lancez l'application Portulan. À côté de « Créer un groupe », cliquez sur **Créer** et sélectionnez **Serveur dédié**. Collez le lien.
   - Transférer un groupe : lancez l'application Portulan. Dans les réglages du groupe, allez à la section « Général », cliquez sur la valeur à « Hébergement » et choisissez **Serveur dédié**. Collez le lien.

> [!WARNING]
> L'activation du protocole HTTPS inscrit le nom de l'ordinateur dans un registre public. Retirez d'abord de ce nom tout renseignement personnel ou confidentiel.

### Installation sous Windows par le terminal

Un terminal est une fenêtre où vous donnez des instructions à l'ordinateur par écrit. Appuyez sur `Entrée` après chaque commande. Les commandes ont le même effet que la fenêtre d'installation. Elles offrent aussi les options du serveur, comme le nom court d'un groupe ou le dossier des sauvegardes.

1. Sur la page [« Versions »](https://github.com/portulan-org/portulan/releases/latest), téléchargez sur le serveur le fichier dont le nom commence par `portulan-serveur-` et se termine par `win-x64.exe`.
2. Ouvrez le menu **Démarrer** et tapez `terminal`. Faites un clic droit sur **Terminal**, cliquez sur **Exécuter en tant qu'administrateur**, puis sur **Oui**. Sous Windows 10, tapez `powershell` et faites un clic droit sur **Windows PowerShell**.
3. Ouvrez le dossier du fichier, `Téléchargements` par défaut :

   ```powershell
   cd "$HOME\Downloads"
   ```

4. Installez le service. Remplacez `X.Y.Z` par le numéro qui est dans le nom du fichier :

   ```powershell
   .\portulan-serveur-X.Y.Z-win-x64.exe installer
   ```

   Si Windows affiche la fenêtre « Windows a protégé votre ordinateur », vérifiez l'éditeur selon le guide [« Installation »](installation.md#windows).

5. Reliez une adresse URL au port 4321, selon la section [« Adresse URL du serveur »](#adresse-url-du-serveur).
6. Créez le lien du serveur. Remplacez l'adresse de l'exemple par la vôtre, avec `wss://` à la place de `https://` :

   ```powershell
   & "C:\Program Files\portulan-serveur\portulan-serveur.exe" lien wss://serveur.exemple.ts.net
   ```

7. Hébergez un groupe sur le serveur. Le lien est valide pendant 7 jours.
   - Créer un groupe : lancez l'application Portulan. À côté de « Créer un groupe », cliquez sur **Créer** et sélectionnez **Serveur dédié**. Collez le lien.
   - Transférer un groupe : lancez l'application Portulan. Dans les réglages du groupe, allez à la section « Général », cliquez sur la valeur à « Hébergement » et choisissez **Serveur dédié**. Collez le lien.

### Installation sous macOS et Linux

Un terminal est une fenêtre où vous donnez des instructions à l'ordinateur par écrit. Appuyez sur `Entrée` après chaque commande.

1. Sur la page [« Versions »](https://github.com/portulan-org/portulan/releases/latest), téléchargez le fichier dont le nom commence par `portulan-serveur-` et se termine par :
   - `mac-arm64` pour un Mac à puce Apple ;
   - `linux-x64` pour Linux, sur un ordinateur à processeur Intel ou AMD de 64 bits.
2. Copiez le fichier sur le serveur, puis renommez-le `portulan-serveur`.
3. Sur le serveur, ouvrez un terminal dans le dossier du fichier. Sous macOS, c'est l'application Terminal, dans le dossier `Utilitaires` du dossier `Applications`. Autorisez ensuite le lancement du fichier :

   ```bash
   chmod +x portulan-serveur
   ```

4. Installez le service (l'installation copie ensuite la commande `portulan-serveur` dans le système) :

   ```bash
   sudo ./portulan-serveur installer
   ```

   Le mot `sudo` donne à la commande les droits d'administrateur. Tapez le mot de passe de votre session quand le terminal le demande. Il n'est pas affiché.

5. Reliez une adresse URL au port 4321, selon la section [« Adresse URL du serveur »](#adresse-url-du-serveur).
6. Créez le lien du serveur. Remplacez l'adresse de l'exemple par la vôtre, avec `wss://` à la place de `https://` :

   ```bash
   sudo portulan-serveur lien wss://serveur.exemple.ts.net
   ```

7. Hébergez un groupe sur le serveur. Le lien est valide pendant 7 jours.
   - Créer un groupe : lancez l'application Portulan. À côté de « Créer un groupe », cliquez sur **Créer** et sélectionnez **Serveur dédié**. Collez le lien.
   - Transférer un groupe : lancez l'application Portulan. Dans les réglages du groupe, allez à la section « Général », cliquez sur la valeur à « Hébergement » et choisissez **Serveur dédié**. Collez le lien.

### Vérification du fichier

Cette vérification est facultative. Elle prouve que le fichier est celui de la page « Versions ». Elle est utile sous Linux, où le fichier n'a pas de signature du système. L'outil `gh` de GitHub doit être installé et connecté à votre compte. Avant de renommer le fichier, tapez cette commande, avec le numéro de la version et le nom du fichier :

```bash
gh release verify-asset v0.1.0 portulan-serveur-0.1.0-linux-x64 --repo portulan-org/portulan
```

## Adresse URL du serveur

L'adresse URL du serveur permet aux clients, les appareils des membres, de joindre le serveur. Elle commence par `https://` ou `wss://`, et l'accès est chiffré.

### Types d'accès

Il y a trois types d'accès à distance. Chacun a son guide visuel :

- [Réseau privé virtuel](https://portulan.org/fr/acces-reseau-prive-virtuel.html) : accès à distance à un réseau chiffré. Tailscale est installé et actif sur le serveur et les clients. L'adresse URL est privée, avec le nom de domaine de Tailscale.
- [Internet](https://portulan.org/fr/acces-internet.html) : accès à distance à un serveur exposé sur Internet. Tailscale est installé et actif sur le serveur seulement. L'adresse URL est publique, avec le nom de domaine de Tailscale. Seuls les membres du groupe ont accès à ses notes. Cette fonction de Tailscale, nommée Funnel, est en version bêta.
- [Domaine personnalisé](https://portulan.org/fr/acces-domaine-personnalise.html) : accès à distance à un serveur hébergé. Le serveur est hébergé et configuré par l'hôte, chiffrement compris. L'adresse URL est publique, avec le nom de domaine de l'hôte.

Source : Tailscale, [« Tailscale Funnel »](https://tailscale.com/docs/features/tailscale-funnel).

### Choix de l'accès dans l'application

Si le serveur est dans l'application, le propriétaire choisit l'accès sur l'appareil qui héberge le serveur. Au départ, l'accès est **Aucun** : vous seulement avez accès au serveur, sur cet appareil.

1. Pour un réseau privé virtuel ou Internet, installez Tailscale sur cet appareil et connectez-vous à votre compte. Sous Linux, permettez aussi à votre compte de modifier Tailscale : tapez `sudo tailscale set --operator=$USER` dans un terminal.
2. Dans les réglages du groupe, section « Général », cliquez sur la valeur de la rangée « Accès », puis choisissez **Réseau privé virtuel**, **Internet** ou **Domaine personnalisé**.
3. Cliquez sur **Activer**. Portulan relie l'adresse URL au serveur. Si Tailscale ouvre une page web, acceptez l'activation. Pour un domaine personnalisé, inscrivez plutôt l'adresse URL, puis cliquez sur **Enregistrer**.

Si vous invitez un membre avant de choisir un accès, Portulan vous demande d'abord ce choix.

L'adresse URL demeure la même quand vous passez d'un réseau privé virtuel à Internet, ou l'inverse. Tailscale offre trois adresses URL par appareil : un appareil peut donc héberger jusqu'à trois groupes de cette façon.

### Accès à un serveur dédié

Les trois types d'accès conviennent aussi à un serveur dédié. Ce guide recommande le réseau privé virtuel. La section [« Tailscale »](installation.md#tailscale) du guide d'installation précise quels appareils ont besoin de Tailscale.

Avec un domaine personnalisé, l'adresse URL ne contient aucun chemin après le nom de domaine, par exemple `https://serveur.exemple.org`.

### Configuration de Tailscale

Dans un réseau privé virtuel, l'adresse URL est accessible seulement aux appareils de votre réseau et aux comptes Tailscale avec lesquels vous partagez le serveur. Vous n'avez aucun port à ouvrir sur votre routeur.

1. Installez Tailscale sur le serveur, puis connectez-vous à votre compte. Les fichiers se trouvent sur la page Tailscale, [« Download »](https://tailscale.com/download).
2. Préparez Tailscale selon le système :
   - sous Windows, faites un clic droit sur l'icône de Tailscale dans la barre d'état système, ouvrez **Preferences**, cliquez sur **Run unattended**, puis sur **Yes**. Tailscale demeure alors connecté quand aucune session n'est ouverte ;
   - sur un Mac, activez la commande `tailscale` : dans les réglages (**Settings**) de Tailscale, trouvez la section de la ligne de commande (CLI), cliquez sur **Show me how**, puis sur **Install Now**.
3. Reliez l'adresse URL au port du serveur. Sous Windows, tapez la commande dans un terminal ouvert en tant qu'administrateur :

   Sous Windows :

   ```powershell
   tailscale serve --bg 4321
   ```

   Sous macOS ou Linux :

   ```bash
   sudo tailscale serve --bg 4321
   ```

   Si Tailscale vous propose une page web, ouvrez-la pour activer le protocole HTTPS. Tailscale conserve cette configuration après un redémarrage de l'ordinateur.
4. Affichez l'adresse URL, par exemple `https://serveur.exemple.ts.net` :

   ```bash
   tailscale serve status
   ```

Pour un accès par Internet, remplacez `serve` par `funnel` dans la commande de l'étape 3. Le serveur est alors exposé sur Internet, mais seuls les membres du groupe ont accès à ses notes.

> [!WARNING]
> L'activation du protocole HTTPS inscrit le nom de l'ordinateur dans un registre public. Retirez d'abord de ce nom tout renseignement personnel ou confidentiel.

> [!NOTE]
> Sous Windows, l'option **Run unattended** appartient au compte qui l'active. Source : Tailscale, [« Keep Tailscale running when I'm not logged in to my computer »](https://tailscale.com/docs/how-to/run-unattended).

> [!NOTE]
> Sur un Mac, l'application Tailscale fonctionne seulement quand une session est ouverte. Après un redémarrage, ouvrez une session sur le serveur. Source : Tailscale, [« Three ways to run Tailscale on macOS »](https://tailscale.com/docs/concepts/macos-variants).

> [!NOTE]
> Tailscale réserve son forfait gratuit à un usage non commercial, pour 6 utilisateurs au maximum. Source : Tailscale, [« Pricing »](https://tailscale.com/pricing).

### Expiration de la clé

Tailscale donne à chaque appareil une clé, qui l'autorise dans votre réseau privé virtuel. Par défaut, elle expire après 180 jours. L'appareil perd alors sa connexion jusqu'à ce que vous vous connectiez de nouveau. Pour éviter cette interruption, désactivez l'expiration sur le serveur :

1. Ouvrez la page « Machines » de la [console de Tailscale](https://login.tailscale.com/admin/machines).
2. Ouvrez le menu **···** du serveur, puis cliquez sur **Disable Key Expiry**.

Source : Tailscale, [« Key expiry »](https://tailscale.com/docs/features/access-control/key-expiry).

### Accès d'un membre

Dans un réseau privé virtuel, chaque membre a besoin de deux liens : le lien généré par Tailscale et partagé par l'hôte du serveur, puis le lien d'invitation généré par Portulan et partagé par le propriétaire du groupe. L'hôte donne l'accès au serveur dans Tailscale. Il y a deux façons de le donner :

- le partage du serveur : le membre utilise son propre compte Tailscale et peut joindre seulement le serveur. Il ne compte pas dans la limite d'utilisateurs de votre réseau ;
- l'invitation dans votre réseau : le membre se joint à votre réseau Tailscale et compte parmi les 6 utilisateurs du forfait gratuit.

Ce guide recommande le partage. Source : Tailscale, [« Inviting vs. sharing »](https://tailscale.com/docs/reference/inviting-vs-sharing).

1. Dans la page « Machines » de la console de Tailscale, ouvrez le menu **···** du serveur, puis cliquez sur **Share**.
2. Dans l'onglet **Copy invite link**, cliquez sur **Copy share link**.
3. Si le serveur est dans l'application, collez ce lien dans la fenêtre d'invitation d'un membre. Portulan le copie avec l'invitation et les étapes à suivre. Sinon, transmettez le lien au membre. Un lien non utilisé est valide pendant 30 jours.

Le membre suit la section [« Appareils d'un membre invité »](installation.md#appareils-dun-membre-invité). Ce lien ne remplace pas l'invitation de Portulan.

## Mise à jour

La mise à jour remplace l'exécutable et conserve les données, les accès et les sauvegardes du groupe. Le propriétaire et les administrateurs reçoivent un avis dans Portulan quand la version du serveur est antérieure à celle de l'application.

Sous Windows, faites un double-clic sur le nouveau fichier, cliquez sur **Mettre à jour**, puis sur **Oui**. Pour un groupe qui a un nom court, employez les commandes suivantes.

1. Placez le nouveau fichier sur le serveur, selon les étapes 1 à 3 de l'installation [sous Windows par le terminal](#installation-sous-windows-par-le-terminal), ou [sous macOS et Linux](#installation-sous-macos-et-linux).
2. Lancez l'installation à partir du nouveau fichier :

   Sous Windows :

   ```powershell
   .\portulan-serveur-X.Y.Z-win-x64.exe installer
   ```

   Sous macOS ou Linux :

   ```bash
   sudo ./portulan-serveur installer
   ```

Le serveur redémarre pendant l'installation. Si un groupe a un nom court, ajoutez `--groupe nom-court` à la commande.

## Emplacements

| Contenu | Windows | macOS | Linux |
| --- | --- | --- | --- |
| Données | `C:\ProgramData\Portulan\donnees\portulan` | `/usr/local/var/portulan` | `/var/lib/portulan` |
| Sauvegardes | `C:\ProgramData\Portulan\sauvegardes\portulan` | `/usr/local/var/backups/portulan` | `/var/backups/portulan` |
| Journal | `C:\ProgramData\Portulan\journaux\portulan\portulan.log` | `/usr/local/var/log/portulan/portulan.log` | `journalctl -u portulan` |

Seul un administrateur ouvre ces dossiers sous Windows. Le dossier `ProgramData` est masqué : inscrivez son emplacement dans la barre d'adresse de l'Explorateur de fichiers.

Sous Windows et macOS, un journal de plus de 5 Mo est copié dans `portulan.log.ancien`, puis vidé. Sous Linux, le système limite la taille du journal.

## Protection

Le serveur contient les protections suivantes :

- après 20 demandes d'accès ou 20 codes d'invitation refusés en 10 minutes, le serveur bloque l'adresse de l'appareil pendant 10 minutes au plus ;
- un membre dont l'accès est valide n'est pas bloqué, même s'il utilise la même adresse ;
- le contenu envoyé par une personne inconnue n'est pas lu, sauf pour une invitation ou la création d'un groupe ;
- une connexion aux notes sans accès valide est fermée après 15 secondes, ou dès qu'elle dépasse 1 Mo ;
- un message de plus de 16 Mo ferme la connexion ;
- un site web ne peut ouvrir aucune connexion aux notes.

Les responsabilités de la personne qui gère le serveur et les limites connues sont décrites dans [« Sécurité »](securite.md#responsabilités).

### Chiffrement du disque

Le serveur ne chiffre pas les notes conservées. Le chiffrement du disque les protège en cas de vol de l'appareil éteint. L'installation par le terminal affiche un conseil si le disque n'est pas chiffré. Le propriétaire voit aussi l'état du disque dans la section « Général » des réglages du groupe.

Il est recommandé de chiffrer le disque où est installé le serveur. Portulan fonctionne aussi sans ce chiffrement. Si une organisation gère votre appareil, elle gère aussi ce réglage.

Suivez les étapes sur l'appareil qui contient le serveur, puis conservez la clé de récupération du disque ailleurs que sur cet appareil. Cette clé n'est pas celle du groupe.

Sur macOS :

1. Ouvrez le menu Apple, en haut à gauche de l'écran, puis cliquez sur **Réglages système**.
2. Cliquez sur **Confidentialité et sécurité**, puis sur **FileVault**.
3. Activez FileVault, puis choisissez comment déverrouiller le disque si vous oubliez votre mot de passe.

Source : Apple, [« Protéger les données de votre Mac à l'aide de FileVault »](https://support.apple.com/fr-ca/guide/mac-help/mh11785).

Sous Windows, avec un compte d'administrateur :

1. Ouvrez **Paramètres**, puis **Confidentialité et sécurité** et **Chiffrement du périphérique**.
2. Activez **Chiffrement de l'appareil**.
3. Si cette option est absente et que l'édition de Windows est Professionnel, Entreprise ou Éducation, cherchez « BitLocker » dans le menu Démarrer. Cliquez sur **Gérer BitLocker**, puis sur **Activer BitLocker**.

Si Windows demande un compte Microsoft pour terminer le chiffrement, le disque n'est pas encore protégé. Portulan affiche alors « En attente » et fonctionne sans cette connexion.

L'édition Famille n'offre pas BitLocker. Si le chiffrement de l'appareil en est absent aussi, l'appareil ne le prend pas en charge, ou votre compte n'est pas administrateur.

Sources : Microsoft, [« Chiffrement de l'appareil »](https://support.microsoft.com/fr-ca/windows/0c453637-bc88-5f74-5105-741561aae838) et [« Chiffrement de lecteur BitLocker »](https://support.microsoft.com/fr-ca/windows/security/encryption/bitlocker-drive-encryption).

Sous Linux, vous activez le chiffrement complet du disque pendant l'installation d'Ubuntu. Si Ubuntu est déjà installé sans chiffrement, vous devez réinstaller Ubuntu pour l'activer. La réinstallation supprime tous les fichiers du disque :

1. Copiez vos fichiers sur un autre appareil ou un disque externe, avec la dernière sauvegarde du groupe et sa clé de récupération.
2. Réinstallez Ubuntu et activez le chiffrement du disque pendant l'installation.
3. Installez Portulan, puis [récupérez le groupe](utilisation.md#récupération-dun-groupe).

Source : Ubuntu, [« Full disk encryption »](https://documentation.ubuntu.com/security/security-features/storage/encryption-full-disk/).

## Sauvegarde

Le serveur crée une sauvegarde chaque jour où les données sont modifiées et conserve les 30 dernières. Il les chiffre si le groupe a une clé de récupération. Une sauvegarde chiffrée contient aussi les notes que les membres synchronisent sans les partager. Sans clé, toute personne qui a accès au fichier peut lire la sauvegarde.

Pour placer les sauvegardes sur un autre disque, créez d'abord le dossier, puis indiquez-le pendant l'installation ou la mise à jour :

Sous Windows :

```powershell
.\portulan-serveur-X.Y.Z-win-x64.exe installer --sauvegarde "D:\Portulan"
```

Sous macOS ou Linux :

```bash
sudo ./portulan-serveur installer --sauvegarde /chemin/du/dossier
```

Sous Windows, choisissez un dossier d'un disque relié à l'ordinateur, au format NTFS, et non un lecteur réseau. Sous Linux, choisissez un dossier hors de `/home`, `/root`, `/run/user`, `/tmp` et `/var/tmp`, car le serveur n'y a pas accès.

Pour récupérer un serveur à partir d'une sauvegarde, installez l'exécutable sur un serveur sans données. La commande demande la clé de récupération :

Sous Windows :

```powershell
.\portulan-serveur-X.Y.Z-win-x64.exe installer --reprendre "D:\Portulan\sauvegarde.zip"
```

Sous macOS ou Linux :

```bash
sudo ./portulan-serveur installer --reprendre /chemin/de/la/sauvegarde.zip
```

## Plusieurs groupes

Un même ordinateur peut accueillir le serveur de plusieurs groupes. Chaque groupe a son service, ses données et son port, à partir de 4322. Choisissez un nom court de 20 caractères au maximum, qui commence par une lettre et contient des lettres minuscules sans accent, des chiffres et des traits d'union :

Sous Windows :

```powershell
.\portulan-serveur-X.Y.Z-win-x64.exe installer --groupe nom-court
```

Sous macOS ou Linux :

```bash
sudo ./portulan-serveur installer --groupe nom-court
```

Les commandes de ce groupe ont ensuite leur propre début. Sous Windows, c'est `& "C:\Program Files\portulan-serveur-nom-court\portulan-serveur.exe"`. Sous macOS et Linux, c'est `portulan-serveur-nom-court`.

Chaque groupe a aussi sa propre adresse. Avec Tailscale, choisissez un autre port pour l'adresse et indiquez le port du groupe :

Sous Windows :

```powershell
tailscale serve --bg --https=8443 4322
```

Sous macOS ou Linux :

```bash
sudo tailscale serve --bg --https=8443 4322
```

L'adresse du groupe se termine alors par ce port, par exemple `https://serveur.exemple.ts.net:8443`.

## Accès du propriétaire

Si vous êtes propriétaire et que vous avez perdu vos appareils et votre clé de récupération, un lien vous redonne accès au groupe. Ce lien est valide pendant 15 minutes et remplace vos autres appareils :

Sous Windows :

```powershell
& "C:\Program Files\portulan-serveur\portulan-serveur.exe" lien --proprietaire
```

Sous macOS ou Linux :

```bash
sudo portulan-serveur lien --proprietaire
```

Collez le lien dans **Rejoindre un groupe**.

## Licences

La commande suivante affiche la licence de Portulan et celles des composants que contient l'exécutable :

Sous Windows :

```powershell
& "C:\Program Files\portulan-serveur\portulan-serveur.exe" licences
```

Sous macOS ou Linux :

```bash
portulan-serveur licences
```

## Désinstallation

La désinstallation retire le service et l'exécutable. Les données et les sauvegardes restent sur le serveur.

Sous Windows :

```powershell
& "C:\Program Files\portulan-serveur\portulan-serveur.exe" desinstaller
```

Sous macOS ou Linux :

```bash
sudo portulan-serveur desinstaller
```
