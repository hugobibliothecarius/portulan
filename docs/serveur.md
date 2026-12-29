# Serveur dédié

Un serveur dédié transmet les notes partagées d'un groupe en tout temps, même quand Portulan est fermé sur l'appareil du propriétaire.

## Introduction

Le serveur est un seul fichier exécutable, qui contient Node.js. Il fonctionne sous macOS, ou sous Linux avec systemd. Un compte réservé, sans ouverture de session, lance le service au démarrage de l'ordinateur.

Le serveur accepte seulement les connexions de son propre ordinateur, sur le port 4321. Une [adresse chiffrée](#adresse-du-serveur) est nécessaire pour les autres appareils.

## Installation

1. Sur un ordinateur qui a le même système que le serveur, copier le répertoire GitHub et installer les bibliothèques, selon la section [« Installation »](../README.md#installation).
2. Créer l'exécutable dans le dossier `executables` :

   ```bash
   npm run executable
   ```

3. Copier le fichier `executables/portulan-serveur` sur le serveur.
4. Sur le serveur, installer le service :

   ```bash
   sudo ./portulan-serveur installer
   ```

5. Relier une adresse chiffrée au port 4321, selon la section [« Adresse du serveur »](#adresse-du-serveur).
6. Créer le lien du serveur, avec cette adresse. Écrire `wss://` à la place de `https://` :

   ```bash
   sudo portulan-serveur lien wss://serveur.exemple.ts.net
   ```

7. Dans Portulan, cliquer sur **Créer un groupe**, choisir **Serveur dédié**, puis coller le lien. Le lien est valide pendant 7 jours.

## Adresse du serveur

L'adresse du serveur relie les appareils au groupe. Elle est chiffrée et commence par `https://` ou `wss://`.

Tailscale donne cette adresse au serveur. Dès qu'un groupe est utilisé sur plus d'un appareil, Tailscale est installé sur l'ordinateur qui sert de serveur et sur chaque appareil qui s'y relie. La règle est la même pour un serveur dédié et pour un serveur placé sur un appareil. Sur un seul appareil, Tailscale n'est pas nécessaire.

Tailscale n'est pas nécessaire non plus si le serveur a déjà une adresse chiffrée accessible par Internet. Portulan accepte toute adresse de ce type, sans chemin après le nom de domaine.

### Configuration de Tailscale

Tailscale crée un réseau privé et donne au serveur une adresse chiffrée. Cette adresse est accessible seulement aux appareils qui ont accès au réseau.

1. Installer Tailscale sur le serveur, puis se connecter à un compte. Les fichiers sont dans la page Tailscale, [« Download »](https://tailscale.com/download).
2. Relier l'adresse au port du serveur :

   ```bash
   sudo tailscale serve --bg 4321
   ```

   Si une page Web est proposée, l'ouvrir pour activer le protocole HTTPS. La configuration est conservée après un redémarrage de l'ordinateur.
3. Afficher l'adresse, par exemple `https://serveur.exemple.ts.net` :

   ```bash
   tailscale serve status
   ```

Pour un serveur placé sur un appareil, remplacer 4321 par le port affiché dans la section « Serveur » des réglages du groupe. Inscrire ensuite l'adresse dans **Adresse publique**, dans la même section.

> [!WARNING]
> L'activation du protocole HTTPS inscrit le nom de l'ordinateur dans un registre public. Retirer d'abord de ce nom tout renseignement personnel ou confidentiel.

> [!NOTE]
> Le forfait gratuit de Tailscale est réservé à un usage non commercial et accepte 6 utilisateurs, selon Tailscale, [« Pricing »](https://tailscale.com/pricing).

### Accès d'un membre

Le partage donne à un membre l'accès au serveur seulement, et non aux autres appareils du réseau.

1. Dans la page « Machines » de la console de Tailscale, ouvrir le menu **···** du serveur, puis cliquer sur **Share**.
2. Dans l'onglet **Copy invite link**, cliquer sur **Copy share link**.
3. Transmettre le lien au membre. Un lien non utilisé est valide pendant 30 jours.

Le membre installe Tailscale sur chacun de ses appareils, puis accepte ce lien avant de [joindre le groupe](utilisation.md#connexion-au-réseau). Ce lien ne remplace pas l'invitation de Portulan.

## Mise à jour

La mise à jour remplace l'exécutable et conserve les données du groupe.

1. Créer le nouvel exécutable, puis le copier sur le serveur.
2. Lancer l'installation à partir du nouveau fichier :

   ```bash
   sudo ./portulan-serveur installer
   ```

## Emplacements

| Contenu | macOS | Linux |
| --- | --- | --- |
| Données | `/usr/local/var/portulan` | `/var/lib/portulan` |
| Sauvegardes | `/usr/local/var/backups/portulan` | `/var/backups/portulan` |
| Journal | `/usr/local/var/log/portulan/portulan.log` | `journalctl -u portulan` |

## Sauvegarde

Une sauvegarde est créée chaque jour où les données ont changé. Les 30 dernières sont conservées. Elles sont chiffrées avec la clé de récupération du groupe.

Pour conserver les sauvegardes sur un autre disque, indiquer le dossier pendant l'installation ou la mise à jour :

```bash
sudo ./portulan-serveur installer --sauvegarde /chemin/du/dossier
```

Pour récupérer un serveur à partir d'une sauvegarde, installer l'exécutable sur un serveur sans données :

```bash
sudo ./portulan-serveur installer --reprendre /chemin/de/la/sauvegarde.zip
```

## Plusieurs groupes

Un ordinateur peut accueillir le serveur de plusieurs groupes. Chaque groupe a son service, ses données et son port, à partir de 4322. Le nom court contient des lettres minuscules sans accent, des chiffres et des traits d'union :

```bash
sudo ./portulan-serveur installer --groupe nom-court
```

Les commandes de ce groupe commencent ensuite par `portulan-serveur-nom-court`.

Chaque groupe a aussi sa propre adresse. Avec Tailscale, choisir un autre port pour l'adresse et indiquer le port du groupe :

```bash
sudo tailscale serve --bg --https=8443 4322
```

L'adresse du groupe se termine alors par ce port, par exemple `https://serveur.exemple.ts.net:8443`.

## Accès du propriétaire

Quand le propriétaire a perdu ses appareils et sa clé de récupération, un lien lui redonne accès au groupe. Ce lien est valide pendant 15 minutes et remplace ses autres appareils :

```bash
sudo portulan-serveur lien --proprietaire
```

Le propriétaire colle le lien dans **Joindre un groupe**.

## Désinstallation

La désinstallation retire le service et l'exécutable. Les données et les sauvegardes restent sur le serveur.

```bash
sudo portulan-serveur desinstaller
```
