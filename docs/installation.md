# Installation

L'installation de Portulan comprend l'application, Tailscale au besoin, puis l'entrée dans votre groupe.

## Prérequis

| Élément | Condition |
| --- | --- |
| Système | macOS 13 (Ventura) ou Windows 10, ou une version plus récente |
| Outils | Node.js 26 ou une version plus récente, et Git |
| Réseau | Tailscale, si vous utilisez Portulan sur plus d'un appareil |

Dans les guides, un appareil est un ordinateur. Portulan ne fonctionne pas sur un téléphone ni sur une tablette.

Il n'y a pas d'application pour Linux. Un [serveur dédié](serveur.md) peut toutefois fonctionner sous Linux.

## Application

Portulan s'installe avec un fichier, l'installateur. Vous créez ce fichier sur votre ordinateur, à partir du code de Portulan. Créez celui de macOS sur un Mac et celui de Windows sous Windows.

### Outils

1. Installez Node.js à partir de la page Node.js, [« Télécharger Node.js »](https://nodejs.org/fr/download). Choisissez la version 26 ou une version plus récente.
2. Installez Git à partir de la page Git, [« Installation de Git »](https://git-scm.com/book/fr/v2/D%C3%A9marrage-rapide-Installation-de-Git).

### Création de l'installateur

Les commandes suivantes sont à taper dans un terminal, une fenêtre où vous donnez des instructions à l'ordinateur par écrit. Appuyez sur `Entrée` après chaque ligne, puis attendez la fin de la commande avant de taper la suivante.

1. Ouvrez un terminal :
   - sous macOS, ouvrez l'application Terminal, dans le dossier `Utilitaires` du dossier `Applications` ;
   - sous Windows, ouvrez le menu Démarrer, tapez `cmd`, puis ouvrez **Invite de commandes**.
2. Téléchargez le dépôt GitHub, le dossier qui contient le code de Portulan, sur votre ordinateur (`git clone`) :

   ```bash
   git clone https://github.com/portulan-org/portulan.git
   ```

3. Ouvrez le dossier `portulan`, puis installez les bibliothèques, c'est-à-dire le code externe que Portulan utilise :

   ```bash
   cd portulan
   npm ci
   ```

4. Créez l'installateur :

   ```bash
   npm run installateur
   ```

Conservez le dossier `portulan` : il sert aussi à la [mise à jour](utilisation.md#mise-à-jour-de-lapplication).

### Installation de l'application

L'installateur est dans le dossier `installateurs`, à l'intérieur du dossier `portulan` :

- sous macOS, ouvrez le fichier `.dmg`, puis glissez Portulan dans le dossier `Applications` ;
- sous Windows, ouvrez le fichier `.exe`.

## Tailscale

Tailscale est une application distincte de Portulan. Elle crée un réseau privé entre vos appareils, même s'ils sont dans des lieux différents. Dès que vous utilisez Portulan sur plus d'un appareil, installez Tailscale sur l'ordinateur qui sert de serveur et sur chaque appareil qui s'y connecte.

Vous n'avez pas besoin de Tailscale dans deux cas :

- vous utilisez Portulan sur un seul appareil ;
- votre serveur a déjà une autre adresse chiffrée.

### Appareils d'un membre invité

Vous utilisez votre propre compte Tailscale. Le propriétaire du groupe vous transmet deux liens : le lien de partage du serveur, pour Tailscale, et le lien d'invitation, pour Portulan.

1. Installez Tailscale à partir de la page Tailscale, [« Download »](https://tailscale.com/download).
2. Connectez-vous à votre compte Tailscale, ou créez-en un.
3. Ouvrez le lien de partage du serveur, puis acceptez le partage.
4. Sur vos autres appareils, installez Tailscale et connectez-vous au même compte.

### Ordinateur qui sert de serveur

Si vous créez le groupe, votre serveur a besoin d'une adresse pour que les autres appareils le trouvent. Suivez la section [« Configuration de Tailscale »](serveur.md#configuration-de-tailscale).

Pour donner accès au serveur à un membre, suivez la section [« Accès d'un membre »](serveur.md#accès-dun-membre).

### Vos autres appareils

1. Installez Tailscale à partir de la page Tailscale, [« Download »](https://tailscale.com/download).
2. Connectez-vous au même compte Tailscale que sur le serveur.

## Premier groupe

Avant de créer ou de rejoindre un groupe, consultez [« Sécurité »](securite.md) pour savoir où sont conservées vos notes, qui peut les lire et ce que vous devez protéger.

À la première ouverture, Portulan vous propose trois commandes :

- **Rejoindre un groupe** : vous avez reçu une invitation. Suivez la section [« Entrée dans un groupe »](utilisation.md#entrée-dans-un-groupe).
- **Créer un groupe** : vous commencez un nouveau groupe, pour vous seul ou pour y inviter des membres. Suivez la section [« Création d'un groupe »](utilisation.md#création-dun-groupe).
- **Récupérer un groupe** : vous êtes propriétaire d'un groupe et vous avez perdu votre appareil ou votre serveur. Suivez la section [« Récupération d'un groupe »](utilisation.md#récupération-dun-groupe).

## Deuxième appareil

Installez Portulan et, au besoin, Tailscale sur le deuxième appareil. Liez-le ensuite à votre profil, selon la section [« Ajout d'un appareil »](utilisation.md#ajout-dun-appareil).
