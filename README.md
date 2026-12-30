<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/images/banniere-sombre.svg">
  <img alt="Portulan : le port d'attache de vos notes, vos projets et votre équipage" src=".github/images/banniere.svg">
</picture>

![Licence : MIT](https://img.shields.io/badge/licence-MIT-c8372d)
![Systèmes : macOS et Windows](https://img.shields.io/badge/syst%C3%A8mes-macOS%20%7C%20Windows-5e5e5e)

Portulan est une application libre qui réunit les notes et les projets d'un groupe, dont les membres peuvent modifier une même note en même temps. Elle s'adresse aux personnes et aux équipes qui veulent conserver leurs notes sur leurs appareils et leur propre serveur.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/images/capture-sombre.png">
  <img alt="Page « Projets » de Portulan : liste de quatre projets avec leur état, leur échéance, leur priorité et leurs participants" src=".github/images/capture.png">
</picture>

## Prérequis

- Un appareil sous macOS 13 (Ventura) ou Windows 10, ou une version plus récente.
- Node.js 26 ou une version plus récente, et Git, pour créer l'installateur.
- Tailscale et un compte Tailscale, si vous utilisez Portulan sur plus d'un appareil. Vous n'en avez pas besoin si votre serveur a déjà une adresse chiffrée accessible par Internet.

## Installation rapide

Ces étapes installent l'application sous macOS et sous Windows. Créez l'installateur de macOS sur un Mac et celui de Windows sous Windows. Il n'y a pas d'application pour Linux, mais un [serveur dédié](docs/serveur.md) peut fonctionner sous Linux.

1. Dans un terminal, créez l'installateur :

   ```bash
   git clone https://github.com/hugobibliothecarius/portulan.git
   cd portulan
   npm ci
   npm run installateur
   ```

2. Ouvrez le fichier créé dans le dossier `installateurs` : `.dmg` sous macOS, `.exe` sous Windows.
3. Ouvrez Portulan, puis créez un groupe ou joignez celui qui vous a invité.

Le guide [« Installation »](docs/installation.md) explique chaque étape, dont la configuration de Tailscale.

## Utilisation au quotidien

- **+** crée une note, un projet, un mandat, une ressource, une idée ou un contact.
- Vos modifications, vos commentaires et vos mentions arrivent en temps réel chez les membres qui ont accès à la note.
- Sans connexion, vous continuez à travailler. Portulan synchronise vos notes quand la connexion revient.
- Chaque note est un fichier `.md`, que vous pouvez lire dans un autre éditeur.
- Vous choisissez qui peut voir ou modifier une note, un projet ou un espace.
- Vous ajoutez des espaces pour les notes propres à votre groupe, comme des procédures.

## Sauvegarde et serveur

- Portulan crée une sauvegarde chaque jour où vos notes ont changé et conserve les 30 dernières. Pour changer leur emplacement, consultez [« Sauvegarde »](docs/utilisation.md#sauvegarde).
- Chaque groupe a son propre serveur. Il fonctionne dans l'application, sur l'appareil du propriétaire, ou en tout temps sur un [serveur dédié](docs/serveur.md).
- L'application et le serveur dédié ont chacun leur mise à jour : consultez [« Mise à jour de l'application »](docs/utilisation.md#mise-à-jour-de-lapplication) et [« Mise à jour »](docs/serveur.md#mise-à-jour) du serveur.

## Guides

- [Installation](docs/installation.md) : application, Tailscale, premier groupe et autres appareils.
- [Utilisation](docs/utilisation.md) : groupes, notes, partage et sauvegarde.
- [Serveur dédié](docs/serveur.md) : installation, adresse, mise à jour et sauvegarde.
- [Questions fréquentes](docs/faq.md) : sécurité, réseau, connexion et mises à jour.
- [Dépannage](docs/depannage.md) : messages affichés et solutions.

## Contribution

Le signalement d'un bogue et les commandes de développement sont décrits dans [« Contribution »](CONTRIBUTING.md). Une faille de sécurité est signalée en privé, selon la [« Politique de sécurité »](SECURITY.md).

## Crédits

Portulan est développé par Hugo Bernier. Les composants externes et leurs licences sont présentés dans [« Licences des composants tiers »](LICENCES-TIERS.txt). L'utilisation de l'intelligence artificielle est présentée dans la [« Déclaration d'utilisation de l'intelligence artificielle générative »](DECLARATION-IA.md).

## Licence

Portulan est offert sous la [licence MIT](LICENSE). Vous pouvez utiliser, modifier et redistribuer le code, à condition de conserver l'avis de droit d'auteur. Il est fourni sans garantie.
