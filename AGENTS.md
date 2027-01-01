# Consignes pour les agents IA

Portulan est une application Electron et un serveur Node.js, écrits en JavaScript sans TypeScript. Les commandes et les dossiers sont décrits dans [« Contribution »](docs/fr/CONTRIBUTING.md).

## Architecture

- Chaque groupe a son propre serveur. Aucune donnée n'est commune à deux groupes.
- Les notes sont des fichiers `.md` avec une entête YAML. Yjs et Hocuspocus synchronisent leur texte.
- Milkdown affiche l'éditeur visuel, et CodeMirror, le mode source.
- `src/shared/` est utilisé par les pages, l'application et le serveur. Il ne contient aucun module de Node.js ni d'Electron.
- Les pages n'ont pas accès à Node.js. Elles passent par `window.pont`, défini dans `src/preload/`.
- Le serveur accorde ou refuse chaque action. Une vérification dans une page ne remplace pas celle du serveur.

## Conventions

- Le code, les commentaires, les tests et les messages sont en français. Les dossiers de `src/` ont un nom anglais. Les workflows de `.github/workflows/` sont en anglais.
- Un commentaire explique une raison ou une contrainte, non ce que le code fait.
- Le mot affiché est « groupe ». Le code emploie `equipe` pour la même notion.
- Les libellés communs sont dans `src/shared/libelles.js` et `src/shared/verbes.js`. Les réutiliser avant d'en créer.
- Le code contient les textes français. `src/shared/anglais.js` contient leur traduction, dont la clé est le texte français. Écrire chaque texte affiché avec `t("Fermer")`, ou avec `t` devant un gabarit s'il contient une valeur, puis ajouter sa traduction. Employer `dans("menu", "Annuler")` si le même mot a deux traductions.
- Une valeur, une propriété, un nom de section ou de dossier écrits dans une note ou dans un registre ne dépendent jamais de la langue de la personne. Un nom fourni par Portulan est traduit seulement à l'écran (`src/shared/valeurs.js`). Un nom créé par un groupe demeure tel quel.
- Ce qui est écrit dans les notes d'un groupe suit la langue du groupe, choisie à sa création. Le code emploie toujours les mots français, et `src/shared/langue-groupe.js` les convertit à la lecture et à l'écriture. Dans le processus principal, exécuter ce qui touche un groupe avec `dansGroupe` (`src/main/langue-groupes.js`).
- Une commande du serveur a un nom français et un nom anglais, et répond dans la langue du nom tapé. Ne jamais retirer un nom : des serveurs installés l'emploient.
- La langue de l'écran est lue au lancement. Le serveur répond dans la langue de chaque demande.
- L'anglais est américain, avec une majuscule au premier mot seulement. Reprendre les termes déjà présents dans `anglais.js`.
- Un même élément a le même style et le même comportement dans toutes les pages.

## Modifications

- N'ajouter aucune dépendance sans l'accord du responsable du projet. Fixer sa version exacte et inscrire sa licence dans `LICENCES-TIERS.txt`.
- Ajouter un test dans `tests/` pour chaque comportement modifié.
- Lancer `npm test` et `npm run verification` avant de remettre un changement.
- Écrire les messages de commit en anglais, à l'impératif, comme « Prepare version 0.2.0 ». N'y mentionner ni Claude ni un autre outil d'IA.
- Tester avec des données fictives. Ne jamais lire ni modifier les notes d'un utilisateur.
- Mettre à jour la documentation anglaise (racine et `docs/`) et la documentation française (`docs/fr/`) quand un libellé, une commande ou un emplacement change.

## Portée d'un changement

- Modifier seulement ce que la demande exige. Ne pas renommer, reformater ni réécrire le reste.
- Conserver les façons de faire et les bibliothèques en place. Préférer JavaScript à une nouvelle dépendance.
- Ne rien ajouter pour un besoin futur : ni réglage, ni fonction générique, ni couche intermédiaire.
- Ne pas créer de fonction ni de fichier qui ne fait qu'en appeler un autre. Ne pas découper une fonction courte et lisible.
- Ne pas vérifier de nouveau une valeur déjà garantie par le code appelant ou par un schéma. Vérifier ce qui vient d'un fichier, du réseau ou d'une personne.
- Ne pas masquer une erreur. Un `catch` traite l'erreur ou dit pourquoi elle est sans conséquence. L'inscrire au journal et continuer est admis seulement si un élément illisible ne doit pas bloquer les autres.
- Préférer un retour immédiat à des conditions imbriquées.
- Écrire des commentaires courts et factuels, sans excuse ni leçon.

## Nettoyage du code

- Commencer par un audit, sans rien modifier : code inutile, structure, risques. Attendre l'accord du responsable du projet.
- Ne changer ni le comportement, ni les canaux entre les pages et l'application, ni les demandes au serveur.
- Procéder par petits lots. Lancer `npm run verification` et `npm test` après chacun.
- Corriger la cause d'une erreur d'ESLint ou de Knip. Ne pas affaiblir `eslint.config.js` ni `knip.json`.
- Ne laisser ni message de débogage, ni code en commentaire. Les messages du journal du serveur sont voulus.

## Licences et sécurité

- Ne pas modifier `LICENSE` ni un avis de droit d'auteur. N'ajouter aucun code ni aucune dépendance sous GPL, AGPL, SSPL ou sans licence.
- N'inscrire aucun secret, aucune adresse interne ni aucun chemin personnel, même dans un test ou un message d'erreur. Cette règle comprend les clés de Tailscale.
- Conserver `contextIsolation`, `sandbox` et l'absence de Node.js dans les pages. Ne pas exposer `ipcRenderer` par `window.pont`.

## Serveur et installation

- Le serveur écoute seulement sur `127.0.0.1`. Ne jamais le faire écouter sur `0.0.0.0` ni sur une autre adresse.
- Le code appelle Tailscale seulement dans `src/server/tailscale.js`. Un groupe n'a aucun accès à distance au départ. Dans l'application, Portulan lance une commande qui ouvre un accès ou change un réglage de Tailscale seulement après un clic du propriétaire sur **Activer**. Dans la fenêtre d'installation sous Windows, ce clic est sur **Créer le lien**. Les autres commandes lisent seulement l'état de Tailscale, ou ferment un accès que le propriétaire retire, annule ou supprime avec le groupe. `tailscale serve` limite l'accès au réseau privé virtuel. `tailscale funnel` expose le serveur sur Internet : le présenter seulement comme un choix du propriétaire, dans une fenêtre qui le dit. Ne jamais modifier une adresse de Tailscale qui mène à un autre programme.
- Ne pas affaiblir les limites de `src/server/demandes-refusees.js` et de `src/server/connexions-en-attente.js`, qui protègent un serveur accessible par Internet.
- Ne retirer aucune vérification d'accès du serveur, même sur un réseau privé.
- Lancer un programme avec `execFile` et une liste d'arguments, jamais avec `exec` ni une commande assemblée en texte. Conserver les délais, les codes de sortie et la lecture des erreurs.
- Ne pas retirer un champ reçu d'un programme externe parce que le code ne l'emploie pas.
- Conserver ce qui est propre à macOS, à Windows et à Linux, et les vérifications des droits d'administrateur.
- Une installation interrompue peut être relancée. Un nettoyage ne supprime ni service, ni règle de pare-feu, ni données d'un programme externe.
- Les commandes du système sont dans `src/server/installation.js`, et celles de Windows, dans `src/server/windows.js`. Les fichiers de service sont dans `src/server/service.js`. Sans `ESSAI_SERVICE=oui`, les tests ne modifient pas le système.

## Documentation

Ces règles s'appliquent aux deux langues, non aux textes de l'interface. L'anglais est à la racine et dans `docs/`. Le français est dans `docs/fr/`, avec le même contenu. Chaque fichier est dans une seule langue et commence, sous son titre, par un lien vers la même page dans l'autre langue.

- Écrire pour un utilisateur ordinaire, et non seulement pour un développeur. Expliquer chaque notion sans supposer que le lecteur connaît les réseaux ou le terminal.
- Employer un ton direct, serviable et naturel, avec le vouvoiement, la voix active et des phrases courtes.
- N'employer ni formule de remplissage (« Dans ce guide complet... », « N'hésitez pas à... », « Il est important de noter que... »), ni ton publicitaire, ni surplus d'émojis.
- En français, mettre une espace insécable avant « ; », « : », « ! » et « ? », et à l'intérieur des guillemets.
- Employer toujours les mêmes termes français. Ajouter le libellé anglais entre parenthèses seulement s'il est utile, par exemple « clé d'authentification (`Auth key`) ».
- Ne jamais inventer une fonction, une option de commande ni un libellé absents du code.
- Mettre à jour les deux `README.md`, `docs/` et `docs/fr/` dans le même changement que l'installation, une option, un port, l'emploi de Tailscale ou un message d'erreur.
- Suivre cet ordre dans les deux `README.md` : résumé en deux phrases, avec le public visé; prérequis et installation; utilisation courante, sauvegarde et serveur; liens vers les guides d'installation, de questions et de dépannage.
- Dans `docs/faq.md` et `docs/fr/faq.md`, poser la question d'un utilisateur, comme « Mes notes sont-elles accessibles sur internet ? ». Répondre dans la première phrase, puis donner deux ou trois étapes courtes si un dépannage est nécessaire.
