# Installation

Ce guide vous mène de l'installation de Portulan à votre premier groupe.

## Prérequis

| Élément | Condition |
| --- | --- |
| Système | macOS 13 (Ventura) ou Windows 10, ou une version plus récente |
| Outils | Node.js 26 ou une version plus récente, et Git |
| Réseau | Tailscale, si vous utilisez Portulan sur plus d'un appareil |

Il n'y a pas d'application pour Linux. Un [serveur dédié](serveur.md) peut toutefois fonctionner sous Linux.

## Application

Vous créez l'installateur à partir du code. Créez celui de macOS sur un Mac et celui de Windows sous Windows.

1. Ouvrez un terminal, puis copiez le répertoire GitHub sur votre appareil (`git clone`) :

   ```bash
   git clone https://github.com/hugobibliothecarius/portulan.git
   ```

2. Ouvrez le dossier `portulan`, puis installez les bibliothèques que Portulan utilise :

   ```bash
   cd portulan
   npm ci
   ```

3. Créez l'installateur :

   ```bash
   npm run installateur
   ```

4. Ouvrez le fichier créé dans le dossier `installateurs` :
   - sous macOS, ouvrez le fichier `.dmg`, puis glissez Portulan dans le dossier `Applications` ;
   - sous Windows, ouvrez le fichier `.exe`.

## Tailscale

Tailscale crée un réseau privé entre vos appareils. Dès que vous utilisez Portulan sur plus d'un appareil, installez Tailscale sur l'ordinateur qui sert de serveur et sur chaque appareil qui s'y connecte.

Vous n'avez pas besoin de Tailscale dans deux cas :

- vous utilisez Portulan sur un seul appareil ;
- votre serveur a déjà une adresse chiffrée accessible par Internet.

### Ordinateur qui sert de serveur

L'ordinateur qui sert de serveur a besoin d'une adresse. Suivez la section [« Configuration de Tailscale »](serveur.md#configuration-de-tailscale).

### Vos autres appareils

1. Installez Tailscale à partir de la page Tailscale, [« Download »](https://tailscale.com/download).
2. Connectez-vous au même compte Tailscale que sur le serveur.

### Appareils d'un membre invité

Un membre utilise son propre compte Tailscale.

1. Installez Tailscale à partir de la page Tailscale, [« Download »](https://tailscale.com/download).
2. Connectez-vous à votre compte Tailscale, ou créez-en un.
3. Ouvrez le lien de partage du serveur que le propriétaire vous a transmis, puis acceptez le partage.
4. Sur vos autres appareils, installez Tailscale et connectez-vous au même compte.

Le propriétaire crée ce lien selon la section [« Accès d'un membre »](serveur.md#accès-dun-membre).

## Premier groupe

À la première ouverture, Portulan vous propose trois commandes :

- **Créer un groupe** : vous devenez propriétaire du groupe. Suivez la section [« Création d'un groupe »](utilisation.md#création-dun-groupe).
- **Joindre un groupe** : vous avez reçu une invitation. Suivez la section [« Entrée dans un groupe »](utilisation.md#entrée-dans-un-groupe).
- **Récupérer un groupe** : vous avez perdu votre appareil ou votre serveur. Suivez la section [« Récupération d'un groupe »](utilisation.md#récupération-dun-groupe).

## Deuxième appareil

Installez Portulan et, au besoin, Tailscale sur le deuxième appareil. Liez-le ensuite à votre profil, selon la section [« Ajout d'un appareil »](utilisation.md#ajout-dun-appareil).
