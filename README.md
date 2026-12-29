<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/images/banniere-sombre.svg">
  <img alt="Portulan : le port d'attache de vos notes, vos projets et votre équipage" src=".github/images/banniere.svg">
</picture>

![Licence : MIT](https://img.shields.io/badge/licence-MIT-c8372d)
![Systèmes : macOS et Windows](https://img.shields.io/badge/syst%C3%A8mes-macOS%20%7C%20Windows-5e5e5e)

Portulan est une application libre de notes en Markdown. Elle réunit les notes et les projets d'un groupe, dont les membres modifient une même note en même temps.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/images/capture-sombre.png">
  <img alt="Page « Projets » de Portulan : liste de quatre projets avec leur état, leur échéance, leur priorité et leurs participants" src=".github/images/capture.png">
</picture>

## Fonctionnalités

- Rédaction à plusieurs : les modifications, les commentaires et les mentions sont transmis en temps réel.
- Suivi des projets : chaque projet a un état, une échéance, une priorité et des participants.
- Classement en six domaines : Journal, Projets, Mandats, Ressources, Idées et Contacts.
- Fichiers ouverts : chaque note est un fichier `.md`, conservé sur l'appareil et lisible dans un autre éditeur.
- Travail hors ligne : les modifications sont synchronisées au retour de la connexion.
- Contrôle des accès : les droits sont réglés par domaine, par projet et par note.
- Serveur autonome : les données d'un groupe sont sur son propre serveur.

## Installation

Les installateurs sont créés à partir du code. Node.js 26 ou une version plus récente est nécessaire. L'installateur de macOS est créé sous macOS, et celui de Windows, sous Windows.

1. Copier le répertoire GitHub sur l'appareil (`git clone`) :

   ```bash
   git clone https://github.com/hugobibliothecarius/portulan.git
   ```

2. Ouvrir le dossier `portulan`, puis installer les bibliothèques :

   ```bash
   cd portulan
   npm ci
   ```

3. Créer l'installateur :

   ```bash
   npm run installateur
   ```

4. Ouvrir le fichier créé dans le dossier `installateurs` : `.dmg` sous macOS, `.exe` sous Windows.

À la première ouverture, Portulan propose de créer un groupe, d'en joindre un ou d'en récupérer un.

Sur un seul appareil, aucune autre installation n'est nécessaire. Pour utiliser un groupe sur plusieurs appareils, ce guide emploie Tailscale, un réseau privé. Tailscale est installé sur l'ordinateur qui sert de serveur et sur chaque appareil qui s'y relie. Les étapes sont dans [« Adresse du serveur »](docs/serveur.md#adresse-du-serveur).

## Documentation

- [Utilisation](docs/utilisation.md) : groupes, notes, partage et sauvegarde.
- [Serveur dédié](docs/serveur.md) : installation, mise à jour et sauvegarde.
- [Dépannage](docs/depannage.md) : messages affichés et solutions.

## Contribution

Le signalement d'un bogue et les commandes de développement sont décrits dans [« Contribution »](CONTRIBUTING.md). Une faille de sécurité est signalée en privé, selon la [« Politique de sécurité »](SECURITY.md).

## Crédits

Portulan est développé par Hugo Bernier. Les composants externes et leurs licences sont présentés dans [« Licences des composants tiers »](LICENCES-TIERS.txt). L'utilisation de l'intelligence artificielle est présentée dans la [« Déclaration d'utilisation de l'intelligence artificielle générative »](DECLARATION-IA.md).

## Licence

Portulan est offert sous la [licence MIT](LICENSE). Le code peut être utilisé, modifié et redistribué, à condition de conserver l'avis de droit d'auteur. Il est fourni sans garantie.
