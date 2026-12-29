# Consignes pour les agents IA

Portulan est une application Electron et un serveur Node.js, écrits en JavaScript sans TypeScript. Les commandes et les dossiers sont décrits dans [« Contribution »](CONTRIBUTING.md).

## Architecture

- Chaque groupe a son propre serveur. Aucune donnée n'est commune à deux groupes.
- Les notes sont des fichiers `.md` avec une entête YAML. Yjs et Hocuspocus synchronisent leur texte.
- Milkdown affiche l'éditeur visuel, et CodeMirror, le mode source.
- `src/shared/` est utilisé par les pages, l'application et le serveur. Il ne contient aucun module de Node.js ni d'Electron.
- Les pages n'ont pas accès à Node.js. Elles passent par `window.pont`, défini dans `src/preload/`.
- Le serveur accorde ou refuse chaque action. Une vérification dans une page ne remplace pas celle du serveur.

## Conventions

- Le code, les commentaires, les tests et les messages sont en français. Seuls les dossiers de `src/` ont un nom anglais.
- Un commentaire explique une raison ou une contrainte, non ce que le code fait.
- Le mot affiché est « groupe ». Le code emploie `equipe` pour la même notion.
- Les libellés communs sont dans `src/shared/libelles.js` et `src/shared/verbes.js`. Les réutiliser avant d'en créer.
- Un même élément a le même style et le même comportement dans toutes les pages.

## Modifications

- N'ajouter aucune dépendance sans l'accord du responsable du projet. Fixer sa version exacte et inscrire sa licence dans `LICENCES-TIERS.txt`.
- Ajouter un test dans `tests/` pour chaque comportement modifié.
- Lancer `npm test` et `npm run verification` avant de remettre un changement.
- Tester avec des données fictives. Ne jamais lire ni modifier les notes d'un utilisateur.
- Mettre à jour `docs/` quand un libellé, une commande ou un emplacement change.
