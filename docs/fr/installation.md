# Installation

[English](../installation.md) | Français

Pour installer Portulan, installez l'application, configurez Tailscale au besoin, puis créez ou rejoignez un groupe.

## Prérequis

| Élément | Condition |
| --- | --- |
| Système | Mac à puce Apple sous macOS 13 (Ventura), ou ordinateur sous Windows 10, ou une version plus récente |
| Réseau | Tailscale, si vous utilisez Portulan sur plus d'un appareil |

Dans les guides, un appareil est un ordinateur. Portulan ne fonctionne pas sur les appareils mobiles.

Il n'y a pas d'application pour Linux. Un [serveur dédié](serveur.md) peut toutefois fonctionner sous Linux.

## Application

Portulan s'installe avec un fichier, l'installateur. Il se trouve sur la page [« Versions »](https://github.com/portulan-org/portulan/releases/latest) du dépôt GitHub. Vous avez besoin d'un seul fichier de cette page. Les autres servent au [serveur dédié](serveur.md) et à la mise à jour automatique.

### macOS

1. Téléchargez le fichier dont le nom se termine par `mac-arm64.dmg`.
2. Ouvrez le fichier, puis glissez Portulan dans le dossier `Applications`.
3. Ouvrez Portulan à partir du dossier `Applications`.

### Windows

1. Téléchargez le fichier dont le nom commence par `Portulan-` et se termine par `win.exe`.
2. Ouvrez le fichier. Windows peut afficher la fenêtre « Windows a protégé votre ordinateur », car il connaît encore peu cette application.
3. Si cette fenêtre s'affiche, cliquez sur **Informations complémentaires**, puis lisez la ligne « Éditeur » :
   - si elle contient le nom « Hugo Bernier », cliquez sur **Exécuter quand même** ;
   - si elle contient un autre nom, cliquez sur **Ne pas exécuter**, puis supprimez le fichier.

### Vérification de la signature

Les installateurs sont signés au nom de Hugo Bernier. La signature indique qui a créé le fichier et prouve qu'il n'a pas été modifié ensuite. Cette vérification est facultative.

Sous macOS, après l'installation, tapez ces deux commandes dans l'application Terminal :

```bash
spctl --assess --type execute --verbose /Applications/Portulan.app
codesign --display --verbose=2 /Applications/Portulan.app
```

La première affiche `accepted` et `source=Notarized Developer ID`. La seconde affiche une ligne `Authority=Developer ID Application` qui contient le nom `HUGO BERNIER`.

Sous Windows, avant d'ouvrir le fichier, faites un clic droit sur l'installateur, puis cliquez sur **Propriétés**. L'onglet **Signatures numériques** contient le nom « Hugo Bernier ».

Si le résultat est différent, n'ouvrez pas Portulan, supprimez le fichier et signalez le problème selon la [« Politique de sécurité »](SECURITY.md).

### Création à partir du code

L'installateur peut aussi être créé à partir du code, selon [« Contribution »](CONTRIBUTING.md#préparation-du-code).

## Tailscale

Tailscale est une application distincte de Portulan. Elle crée un [réseau privé virtuel](https://portulan.org/fr/acces-reseau-prive-virtuel.html) entre vos appareils, même s'ils sont dans des lieux différents. Dès que vous utilisez Portulan sur plus d'un appareil, installez Tailscale sur le serveur et sur chaque appareil qui s'y connecte.

Un autre réseau privé virtuel (VPN) actif sur le même appareil peut empêcher Tailscale de fonctionner. Déconnectez-le pendant que vous utilisez Tailscale. Source : Tailscale, [« Can I use Tailscale alongside other VPNs? »](https://tailscale.com/docs/reference/faq/other-vpns).

Vous n'avez pas besoin de Tailscale dans trois cas :

- vous utilisez Portulan sur un seul appareil ;
- l'accès au serveur de votre groupe est par [Internet](https://portulan.org/fr/acces-internet.html). Tailscale est alors installé et actif sur le serveur seulement ;
- votre serveur a un [domaine personnalisé](https://portulan.org/fr/acces-domaine-personnalise.html).

### Appareils d'un membre invité

Vous utilisez votre propre compte Tailscale. Vous recevez deux liens : le lien généré par Tailscale et partagé par l'hôte du serveur, puis le lien d'invitation généré par Portulan et partagé par le propriétaire du groupe.

1. Installez Tailscale à partir de la page Tailscale, [« Download »](https://tailscale.com/download).
2. Connectez-vous à votre compte Tailscale, ou créez-en un.
3. Ouvrez le lien généré par Tailscale, puis acceptez le partage.
4. Sur vos autres appareils, installez Tailscale et connectez-vous au même compte.

### Ordinateur qui sert de serveur

Si vous créez le groupe, votre serveur a besoin d'une adresse URL pour que les autres appareils le trouvent. Suivez la section [« Adresse URL du serveur »](serveur.md#adresse-url-du-serveur).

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
