# Publication d'une version

[English](../../RELEASING.md) | Français

GitHub crée une version de Portulan à partir d'une étiquette (`tag`), puis le responsable du projet la publie à la main.

## Introduction

Une version contient dix fichiers :

| Fichiers | Utilité |
| --- | --- |
| `Portulan-X.Y.Z-mac-arm64.dmg`, `Portulan-X.Y.Z-win.exe` | Installation de l'application |
| `Portulan-X.Y.Z-mac-arm64.zip`, deux fichiers `.blockmap`, `latest-mac.yml`, `latest.yml` | Mise à jour à partir de l'application |
| `portulan-serveur-X.Y.Z-mac-arm64`, `portulan-serveur-X.Y.Z-linux-x64`, `portulan-serveur-X.Y.Z-win-x64.exe` | Serveur dédié |

Les fichiers pour macOS et Windows sont signés. Une version publiée est immuable : son étiquette et ses fichiers ne changent plus.

Dans les commandes, `X.Y.Z` est le numéro de la version, par exemple `0.1.0`.

## Prérequis

- Vous avez le droit d'écrire dans le dépôt GitHub et d'approuver les signatures.
- Git, Node.js et l'outil `gh` de GitHub sont installés sur votre ordinateur, et `gh` est connecté à votre compte.
- Votre copie du dépôt GitHub est sur la branche `main`, à jour et sans modification en cours.
- Aucune alerte de sécurité ouverte n'empêche la publication, selon la [« Politique de sécurité »](SECURITY.md#traitement-des-alertes).

## Test signé

Ce test crée les fichiers signés sans rien publier. Il montre que les signatures d'Apple et de Microsoft fonctionnent avant la création de l'étiquette.

1. Lancez les deux workflows :

   ```bash
   gh workflow run build-installers.yml --ref main -f sign=true
   gh workflow run build-server.yml --ref main -f sign=true
   ```

2. Dans l'onglet **Actions** du dépôt GitHub, ouvrez chaque exécution. Cliquez sur **Review deployments**, cochez `signature`, puis cliquez sur **Approve and deploy**.
3. Quand les deux exécutions ont réussi, téléchargez `installer-macOS` et `installer-Windows` au bas de la page « Build installers ».
4. Installez-les sur un Mac et sous Windows, puis vérifiez que Portulan s'ouvre.

## Préparation

1. Ajoutez la section de la version en haut de `CHANGELOG.md`, en anglais, et de `docs/fr/CHANGELOG.md`, en français. Dans les deux fichiers, le titre contient la date de publication : `## X.Y.Z (AAAA-MM-JJ)`. La page de la version affiche les notes en anglais, avec un lien vers les notes en français.
2. Changez le numéro de la version dans `package.json` et `package-lock.json` :

   ```bash
   npm version X.Y.Z --no-git-tag-version
   ```

3. Créez le commit, puis envoyez-le :

   ```bash
   git add CHANGELOG.md docs/fr/CHANGELOG.md package.json package-lock.json
   git commit -m "Prepare version X.Y.Z"
   git push origin main
   ```

4. Dans l'onglet **Actions**, vérifiez que les tests de ce commit ont réussi.

## Création du brouillon

1. Créez l'étiquette, puis envoyez-la. L'envoi lance les tests, les signatures et la création du brouillon :

   ```bash
   git tag -a vX.Y.Z -m "Version X.Y.Z"
   git push origin vX.Y.Z
   ```

2. Dans l'onglet **Actions**, ouvrez l'exécution « Release », puis approuvez les signatures, comme pour le test signé.
3. Vérifiez que la tâche « Test macOS server » a réussi. Le brouillon est créé même si elle échoue. Dans ce cas, testez le fichier du brouillon sur un Mac à puce Apple avant de publier.

Si une tâche s'arrête parce que GitHub n'a aucune machine libre, cliquez sur **Re-run failed jobs** dans les trois jours. Après ce délai, GitHub supprime les fichiers déjà créés.

## Publication

1. Ouvrez le brouillon :

   ```bash
   gh release view vX.Y.Z --web
   ```

2. Relisez les notes et vérifiez que les dix fichiers sont présents.
3. Publiez la version :

   ```bash
   gh release edit vX.Y.Z --draft=false --latest
   ```

4. Vérifiez que la version est immuable et que son attestation est valide :

   ```bash
   gh release verify vX.Y.Z
   ```

5. Ouvrez une version antérieure de Portulan, installez la mise à jour proposée, puis vérifiez le numéro dans **À propos**.

Si le site a changé, publiez-le avec la commande `gh workflow run deploy-site.yml --ref main`.

## Correction

Un brouillon peut être supprimé. Les fichiers d'une version publiée ne peuvent plus changer : publiez une nouvelle version, avec un numéro plus élevé. Seul le texte des notes peut être modifié.

## Architecture fonctionnelle

Le workflow `release.yml` comprend quatre étapes, et un échec empêche la création du brouillon :

1. La préparation vérifie que l'étiquette a la forme `vX.Y.Z`, que son numéro est celui de `package.json`, que son commit est dans `main` et que `CHANGELOG.md` et `docs/fr/CHANGELOG.md` contiennent des notes datées.
2. Les tests automatiques sont lancés.
3. `build-installers.yml` et `build-server.yml` créent et signent les fichiers, vérifient les signatures et ajoutent une attestation. L'attestation est la preuve que GitHub a créé le fichier à partir de ce code.
4. Le brouillon est créé si les dix fichiers attendus sont présents.

Après la publication, une dernière tâche vérifie que la version est immuable.
