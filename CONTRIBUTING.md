# Contribution

Les signalements de bogues et les suggestions sont acceptés. Le code externe n'est pas accepté : une demande de fusion (pull request) est fermée sans être examinée.

## Signalement

1. Vérifier dans l'onglet **Issues** que le bogue ou la suggestion n'est pas déjà signalé.
2. Cliquer sur **New issue**, puis choisir **Bogue** ou **Suggestion**.
3. Remplir le formulaire, puis cliquer sur **Create**.

La commande **À propos** affiche la version de Portulan. Elle est dans le menu de votre photo ou de vos initiales.

> [!WARNING]
> Un signalement est public. N'y inscrire ni donnée personnelle, ni contenu d'une note, ni lien d'invitation, ni clé de récupération.

Une faille de sécurité est signalée en privé, selon la [« Politique de sécurité »](SECURITY.md).

## Développement

Les étapes 1 et 2 de la section [« Application »](docs/installation.md#application) préparent le code. Les commandes suivantes sont ensuite disponibles :

| Commande | Effet |
| --- | --- |
| `npm run application` | Ouvre l'application sans l'installer |
| `npm test` | Lance les tests automatiques |
| `npm run verification` | Cherche les erreurs et le code inutile, avec ESLint et Knip |
| `npm run installateur` | Crée l'installateur de l'application |
| `npm run executable` | Crée l'exécutable du serveur |
| `npm run site` | Crée la page Web des invitations |

GitHub lance `npm run verification` et `npm test` à chaque envoi dans `main`.

> [!CAUTION]
> `npm run application` ouvre les mêmes notes que l'application installée. Fermer l'application installée avant de lancer cette commande.

## Dossiers

| Emplacement | Contenu |
| --- | --- |
| `src/main/` | Processus principal de l'application, avec Electron |
| `src/preload/` | Lien entre les pages et le processus principal |
| `src/renderer/` | Pages de l'application |
| `src/shared/` | Code commun aux pages, à l'application et au serveur |
| `src/server/` | Serveur |
| `site/` | Page Web des invitations |
| `installateur/` | Icônes et droits de l'application installée |
| `lecteur-onenote/` | Lecteur de fichiers de OneNote, en Rust |
| `tests/` | Tests automatiques |
