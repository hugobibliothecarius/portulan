# Contribution

[English](../../CONTRIBUTING.md) | Français

Les signalements de bogues et les suggestions sont acceptés. Le code externe n'est pas accepté : une demande de fusion (*pull request*) est fermée sans être examinée.

## Signalement

1. Vérifiez dans l'onglet **Issues** que le bogue ou la suggestion n'a pas déjà été signalé.
2. Cliquez sur **New issue**, puis choisissez **Bogue** ou **Suggestion**.
3. Remplissez le formulaire, puis cliquez sur **Create**.

La commande **À propos** affiche la version de Portulan. Elle se trouve dans le menu de votre photo ou de vos initiales.

> [!WARNING]
> Un signalement est public. N'y inscrivez ni donnée personnelle, ni contenu d'une note, ni lien d'invitation, ni clé de récupération.

Une faille de sécurité est signalée en privé, selon la [« Politique de sécurité »](SECURITY.md).

## Développement

### Préparation du code

1. Installez Node.js à partir de la page Node.js, [« Télécharger Node.js »](https://nodejs.org/fr/download). Choisissez la version 26 ou une version plus récente.
2. Installez Git à partir de la page Git, [« Installation de Git »](https://git-scm.com/book/fr/v2/D%C3%A9marrage-rapide-Installation-de-Git).
3. Dans un terminal, téléchargez le dépôt GitHub (`git clone`), puis installez les bibliothèques :

   ```bash
   git clone https://github.com/portulan-org/portulan.git
   cd portulan
   npm ci
   ```

Pour récupérer le nouveau code plus tard, tapez `git pull`, puis `npm ci`, dans le dossier `portulan`.

### Commandes

| Commande | Effet |
| --- | --- |
| `npm run application` | Ouvre l'application sans l'installer |
| `npm test` | Lance les tests automatiques |
| `npm run verification` | Cherche les erreurs et le code inutile, avec ESLint et Knip |
| `npm run installateur` | Crée l'installateur de l'application |
| `npm run executable` | Crée l'exécutable du serveur |
| `npm run site` | Crée le site portulan.org : l'accueil et la page des invitations |

GitHub lance `npm run verification` et `npm test` à chaque envoi dans `main`.

Créez l'installateur de macOS sur un Mac et celui de Windows sous Windows. L'exécutable du serveur fonctionne sur le système où il est créé. Une application créée à partir du code ne reçoit pas les mises à jour automatiques. Les fichiers créés sont dans les dossiers `installateurs` et `executables`.

> [!CAUTION]
> `npm run application` ouvre les mêmes notes que l'application installée. Fermez l'application installée avant de lancer cette commande.

## Dossiers

| Emplacement | Contenu |
| --- | --- |
| `src/main/` | Processus principal de l'application, avec Electron |
| `src/preload/` | Lien entre les pages et le processus principal |
| `src/renderer/` | Pages de l'application |
| `src/shared/` | Code commun aux pages, à l'application et au serveur |
| `src/server/` | Serveur |
| `site/` | Site portulan.org : accueil et page des invitations |
| `installateur/` | Icônes et droits de l'application installée |
| `lecteur-onenote/` | Lecteur de fichiers de OneNote, en Rust |
| `tests/` | Tests automatiques |

## Publication

Les étapes d'une nouvelle version sont dans [« Publication d'une version »](RELEASING.md).
