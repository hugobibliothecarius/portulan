<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../../.github/images/banniere-sombre.svg">
  <img alt="Portulan : le port d'attache de vos notes, vos projets et votre équipe." src="../../.github/images/banniere.svg">
</picture>

<p align="center">L'espace libre et autonome pour piloter vos projets, structurer vos savoirs et appuyer la recherche.</p>

<p align="center"><a href="../../README.md">English</a> | Français</p>

![Licence : MIT](https://img.shields.io/badge/licence-MIT-c8372d)
![Systèmes : macOS et Windows](https://img.shields.io/badge/syst%C3%A8mes-macOS%20%7C%20Windows-5e5e5e)
![Version](https://img.shields.io/github/v/release/portulan-org/portulan?label=version&color=5e5e5e)

Portulan est un outil libre pour structurer les notes, les projets et les savoirs d'un groupe sur macOS et Windows. Ses membres travaillent ensemble en temps réel sur des fichiers locaux, hébergés sur leurs appareils et le serveur du groupe.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../../.github/images/capture-sombre.png">
  <img alt="Page « Projets » de Portulan : liste de quatre projets avec leur état, leur échéance, leur priorité et leurs participants" src="../../.github/images/capture.png">
</picture>

## Fonctionnement

- Vos notes et vos projets sont réunis dans un groupe. Vous l'utilisez seul ou avec les membres que vous invitez.
- Vos notes sont des fichiers Markdown (`.md`) sur votre appareil, lisibles avec un autre éditeur de texte.
- Le serveur du groupe transmet les notes partagées aux membres. Il peut fonctionner directement dans l'application du propriétaire, ou en continu sur un appareil dédié.

> [!WARNING]
> Portulan est fourni sans garantie, selon sa [licence](../../LICENSE). Sa sécurité n'a pas été vérifiée par un tiers. Le propriétaire du groupe est responsable du serveur, des accès et des sauvegardes. Avant d'y conserver des renseignements personnels ou confidentiels, consultez [« Sécurité »](securite.md).

## Prérequis

- Un Mac à puce Apple sous macOS 13 (Ventura), ou un ordinateur sous Windows 10, ou une version plus récente de ces systèmes. Portulan ne fonctionne pas sur les appareils mobiles.
- Tailscale et un compte Tailscale, si vous utilisez Portulan sur plus d'un ordinateur. Tailscale relie vos ordinateurs par un [réseau privé virtuel](https://portulan.org/fr/acces-reseau-prive-virtuel.html). Il y a deux autres types d'accès : par [Internet](https://portulan.org/fr/acces-internet.html), avec Tailscale sur le serveur seulement, et avec un [domaine personnalisé](https://portulan.org/fr/acces-domaine-personnalise.html), sans Tailscale.

## Installation rapide

1. Sur la page [« Versions »](https://github.com/portulan-org/portulan/releases/latest), téléchargez le fichier `.dmg` pour macOS, ou le fichier `.exe` dont le nom commence par `Portulan-` pour Windows.
2. Ouvrez le fichier. Sous macOS, glissez ensuite Portulan dans le dossier `Applications`.
3. Ouvrez Portulan, puis créez un groupe ou rejoignez celui qui vous a invité.

Le guide [« Installation »](installation.md) explique chaque étape, dont l'avertissement que Windows peut afficher. Il n'y a pas d'application pour Linux, mais un [serveur dédié](serveur.md) peut fonctionner sous Linux.

## Utilisation au quotidien

- **+** crée une note, un projet, un mandat, une ressource, une idée ou un contact.
- Les modifications et les commentaires des autres membres s'affichent en temps réel.
- Sans connexion, vous continuez à travailler. Portulan synchronise vos modifications dès le retour de la connexion.
- Vous définissez précisément qui peut consulter ou modifier vos notes et vos projets.
- Le groupe peut créer ses propres espaces sur mesure, par exemple pour ses protocoles ou ses procédures.

## Sauvegarde et serveur

- Portulan crée une sauvegarde chaque jour où vos notes sont modifiées et conserve les 30 dernières. Pour la placer sur un autre disque, consultez [« Sauvegarde »](utilisation.md#sauvegarde).
- Le serveur du groupe fonctionne dans l'application, sur l'ordinateur du propriétaire. Pour qu'il fonctionne même quand cet ordinateur est éteint, installez un [serveur dédié](serveur.md) sous Windows, macOS ou Linux.
- L'application et le serveur dédié ont chacun leur mise à jour : consultez [« Mise à jour de l'application »](utilisation.md#mise-à-jour-de-lapplication) et [« Mise à jour »](serveur.md#mise-à-jour) du serveur.

## Guides

- [Installation](installation.md) : application, Tailscale, premier groupe et autres appareils.
- [Utilisation](utilisation.md) : notes, partage, groupe, réglages et sauvegarde.
- [Questions fréquentes](faq.md) : coût, sécurité, réseau, connexion et mises à jour.
- [Sécurité](securite.md) : emplacement des notes, chiffrement, accès, responsabilités et limites.
- [Dépannage](depannage.md) : messages affichés et solutions.
- [Serveur dédié](serveur.md) : guide destiné à la personne qui gère le serveur du groupe.
- [Notes de version](CHANGELOG.md) : changements de chaque version.

## Contribution

Le signalement d'un bogue et les commandes de développement sont décrits dans [« Contribution »](CONTRIBUTING.md). Une faille de sécurité est signalée en privé, selon la [« Politique de sécurité »](SECURITY.md).

## Crédits

Conception et direction : Hugo Bernier — Code généré par [Claude](DECLARATION-IA.md) sous sa supervision

Les composants externes et leurs licences sont présentés dans [« Licences des composants tiers »](../../LICENCES-TIERS.txt).

## Remerciements

Merci aux bibliothèques de l'Université de Montréal pour leur soutien lors des phases initiales d'exploration et d'expérimentation ayant inspiré ce projet.

## Licence

Portulan est gratuit et offert sous la [licence MIT](../../LICENSE). Vous pouvez utiliser, modifier et redistribuer le code, à condition de conserver l'avis de droit d'auteur.
