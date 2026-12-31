# Utilisation

Dans Portulan, vous classez vos notes et vos projets, et vous en partagez une partie avec un groupe.

## Introduction

Un groupe a un propriétaire, des membres et un serveur. Le serveur transmet les notes partagées aux membres. Vos autres notes restent sur votre appareil, sauf si vous activez leur synchronisation.

Portulan classe les notes dans des espaces, un par onglet. Un nouveau groupe en a six :

| Espace | Contenu |
| --- | --- |
| Journal | Carnets de bord, rencontres et évènements |
| Projets | Projets, avec leur état, leurs échéances, leurs participants et leurs notes |
| Mandats | Responsabilités continues et projets liés |
| Ressources | Documents et URL |
| Idées | Idées à conserver ou à développer |
| Contacts | Personnes et organisations |

Le groupe peut [ajouter ses propres espaces](#espaces).

Les fichiers `.md` de vos notes sont dans le dossier `Portulan/[Nom du groupe]` de votre dossier d'utilisateur.

Votre photo ou vos initiales, en haut de la fenêtre, ouvrent le menu de vos réglages, de la corbeille et des importations. Le nom du groupe ouvre le menu du groupe.

## Groupe

À la première ouverture, Portulan vous propose **Créer un groupe**, **Rejoindre un groupe** et **Récupérer un groupe**. Ensuite, cliquez sur le nom du groupe, en haut, puis sur **Ajouter un groupe** : **Rejoindre**, **Créer** et **Récupérer** ouvrent les mêmes fenêtres.

### Création d'un groupe

1. Cliquez sur **Créer un groupe**.
2. Inscrivez le nom du groupe, votre nom et votre courriel.
3. Choisissez l'emplacement du serveur :
   - **Cet appareil** : le serveur fonctionne dans l'application et s'arrête quand vous fermez Portulan.
   - **Serveur dédié** : le serveur fonctionne en tout temps sur un autre ordinateur. Collez le lien créé pendant l'[installation du serveur](serveur.md#installation).
4. Cliquez sur **Créer**.
5. Notez la clé de récupération ailleurs que sur cet appareil, cochez la case qui le confirme, puis cliquez sur **Terminer**.

> [!IMPORTANT]
> La clé de récupération ouvre les sauvegardes chiffrées du groupe. Si vous perdez la clé et l'appareil, vous ne pouvez plus ouvrir ces sauvegardes.

### Invitation d'un membre

Le propriétaire et les administrateurs peuvent inviter un membre. Portulan n'envoie aucun courriel : vous transmettez le lien vous-même.

1. Dans le menu du nom du groupe, cliquez sur **Réglages**.
2. Dans la section « Membres », cliquez sur **Inviter**.
3. Inscrivez le nom et le courriel de la personne, puis cliquez sur **Inviter**. Portulan copie le lien dans le presse-papiers.
4. Transmettez le lien à la personne.

Le lien est valide pendant 7 jours et sert une seule fois.

> [!NOTE]
> Les autres membres ont besoin de l'adresse du serveur. Si le serveur est sur votre appareil, configurez d'abord cette adresse, selon la section [« Adresse du serveur »](serveur.md#adresse-du-serveur). Si elle vient de Tailscale, [partagez aussi le serveur](serveur.md#accès-dun-membre) avec le membre.

### Entrée dans un groupe

1. Si le groupe utilise Tailscale, connectez d'abord votre appareil, selon la section [« Appareils d'un membre invité »](installation.md#appareils-dun-membre-invité).
2. Copiez le lien d'invitation que vous avez reçu.
3. Dans Portulan, cliquez sur **Rejoindre un groupe**, puis collez le lien dans **Lien d'invitation**.
4. Vérifiez votre nom dans **Nom affiché**, puis cliquez sur **Rejoindre**.

### Ajout d'un appareil

Vous pouvez lier plusieurs appareils à votre profil.

1. Installez Portulan sur le nouvel appareil et, si le groupe utilise Tailscale, connectez-le au même compte Tailscale que votre premier appareil.
2. Sur le premier appareil, cliquez sur votre photo ou vos initiales, puis sur **Réglages**.
3. Dans la section « Appareils », cliquez sur **Ajouter**, puis sur **Copier le lien**. Le lien est valide pendant 15 minutes.
4. Sur le nouvel appareil, cliquez sur **Rejoindre un groupe**, puis collez le lien.

Si vous perdez un appareil, retirez-le dans la même section. Il n'a alors plus accès au groupe.

L'accès d'un appareil expire si vous ne l'utilisez pas pendant 90 jours. Votre dernier appareil utilisé et celui qui contient le serveur du groupe conservent leur accès.

Si vous n'avez plus d'appareil lié à votre profil, demandez un lien au propriétaire du groupe :

1. Dans les réglages du groupe, section « Membres », le propriétaire clique sur **···** au bout de votre rangée, puis sur **Ajouter un appareil**.
2. Il clique sur **Copier le lien** et vous transmet ce lien, valide pendant 24 heures.
3. Sur votre appareil, cliquez sur **Rejoindre un groupe**, puis collez le lien.

> [!WARNING]
> Ce lien donne accès à toutes vos notes sur le serveur. Dans vos réglages, la section « Appareils » indique les appareils ajoutés par le propriétaire.

### Espaces

Le propriétaire et les administrateurs peuvent ajouter, renommer, déplacer et supprimer des espaces. Les membres y créent des notes.

> [!IMPORTANT]
> Avant d'ajouter un espace, mettez à jour le serveur et tous les appareils du groupe.

1. Dans les réglages du groupe, section « Espaces », cliquez sur **Ajouter**.
2. Inscrivez le nom de l'espace dans **Nom**.
3. Choisissez ce que les autres membres voient dans **Niveau d'accès par défaut**, puis cliquez sur **Ajouter**. Ce niveau se change ensuite dans la même section.
4. Pour ajouter des champs, comme un état ou une date, cliquez sur le nom de l'espace, puis sur **Ajouter**, à droite de « Métadonnées ».

Le menu **···** de chaque espace contient les autres commandes :

- **Modifier** : ouvre la page de l'espace, qui contient son nom, son niveau d'accès et ses champs. Si vous changez le nom, l'onglet et le dossier des notes prennent ce nom. Les dossiers de documents déjà créés dans OneDrive ou iCloud Drive conservent l'ancien.
- **Déplacer** : change l'ordre des onglets.
- **Supprimer** : retire l'espace, sans supprimer ses notes. L'onglet demeure chez les membres qui y ont encore des notes. Un espace ajouté qui ne contient aucune note est supprimé définitivement, avec ses champs. Le Journal ne peut pas être supprimé.

Pour reprendre un espace supprimé qui contient des notes, ou un espace fourni avec Portulan, cliquez sur **Ajouter**, puis choisissez l'espace.

### Métadonnées d'un espace

Dans la page d'un espace, le propriétaire et les administrateurs peuvent ajouter, renommer, déplacer et supprimer les champs, y compris ceux que Portulan fournit. Cliquez sur le nom d'un champ pour ouvrir sa page, qui contient son nom, son type et ses valeurs. Pour revenir à la liste, cliquez sur le nom de l'espace, en haut de la page.

Avant de modifier les champs du Journal, des Ressources, des Idées ou des Contacts, mettez à jour le serveur et tous les appareils du groupe.

L'ordre des champs est celui de la section « Métadonnées » de vos notes. La liste d'un espace que vous avez ajouté affiche ses quatre premiers champs.

Un champ de sélection a une liste de valeurs :

- Pour ajouter une valeur, cliquez sur **Ajouter**, à droite de « Valeurs ».
- Pour changer un nom ou une description, cliquez sur le texte. La touche `Entrée` enregistre, et `Échap` annule.
- Pour changer l'effet d'un état, cliquez sur l'effet affiché.
- Pour déplacer ou supprimer une valeur, ouvrez son menu **···**. Les priorités ne se déplacent pas, et seule la dernière se supprime, car les notes contiennent leur numéro.

Chaque changement est appliqué aussitôt pour tout le groupe.

La suppression d'un champ ou d'une valeur ne change aucune note : les valeurs demeurent dans les fichiers. Pour afficher de nouveau un champ fourni, cliquez sur **Ajouter**, puis choisissez le champ. La « Date » du Journal ne peut pas être supprimée.

### Profil du groupe

Le profil est un fichier qui contient les espaces, les champs, les états, les priorités et les niveaux d'accès. Il ne contient aucune note et aucun membre. Il sert à donner les mêmes réglages à un autre groupe.

1. Dans les réglages du premier groupe, section « Espaces », cliquez sur **Exporter**.
2. Dans la même section de l'autre groupe, cliquez sur **Importer**, puis choisissez le fichier.
3. Vérifiez les changements affichés, dont les espaces à supprimer, puis cliquez sur **Importer**.

### Déplacement du serveur

Le propriétaire peut déplacer le serveur de son appareil à un serveur dédié, ou l'inverse. Les membres demeurent dans le groupe.

1. Pour un serveur dédié, [installez-le](serveur.md#installation), puis copiez son lien.
2. Dans les réglages du groupe, section « Serveur », cliquez sur la valeur de la rangée « Emplacement », puis choisissez le nouvel emplacement.
3. Collez le lien, s'il est demandé, puis cliquez sur **Déplacer**.

Après un passage au serveur dédié, laissez Portulan ouvert sur votre appareil : il transmet la nouvelle adresse aux membres. Après un retour sur votre appareil, inscrivez une adresse dans **Adresse publique** pour redonner l'accès aux membres.

### Départ et suppression

Les commandes sont dans les réglages du groupe, section « Quitter ou supprimer ».

- **Quitter** : vous n'avez plus accès aux notes partagées. Vos autres notes restent dans leur dossier. Le propriétaire doit d'abord nommer un autre propriétaire.
- **Supprimer** : le propriétaire supprime le groupe. Portulan affiche les effets et demande une confirmation. Sur un serveur dédié, les notes, les accès et les sauvegardes sont effacés définitivement.

## Notes

### Création d'une note

Cliquez sur **+** en haut de la fenêtre, puis choisissez le type de note. Pour créer une note au clavier, utilisez `Ctrl+N` sous Windows ou `Cmd+N` sous macOS.

Les autres raccourcis sont dans la section « Raccourcis clavier » de vos réglages, où vous pouvez les modifier.

### Commentaires et notifications

Pour commenter un passage, sélectionnez-le, puis cliquez sur **Commenter**. Tapez `@` dans le commentaire pour mentionner un participant.

La cloche, en haut de la fenêtre, ouvre vos notifications.

### Exportation en PDF

1. Dans une liste, faites un clic droit sur la note, puis cliquez sur **Exporter**.
2. Cochez **Inclure les métadonnées**, au besoin, puis cliquez sur **Exporter**.
3. Choisissez l'emplacement du fichier.

### Importation d'un dossier de notes Markdown

L'importation crée une note dans Portulan pour chaque note choisie. Elle ne modifie pas le dossier. Ce dossier peut être un coffre d'Obsidian.

1. Pour copier les pièces jointes, activez d'abord OneDrive dans la section « Applications connectées » de vos réglages. Sur un Mac, cliquez ensuite sur OneDrive. Si la rangée « URL » est affichée, cliquez sur **Trouver**, puis sur **Autoriser** dans la fenêtre du système : Portulan lit l'URL de votre OneDrive dans le dossier affiché.
2. Dans le menu de votre photo ou de vos initiales, cliquez sur **Importation Markdown**.
3. Cliquez sur **Choisir un dossier**, puis sélectionnez le dossier de vos notes.
4. Vérifiez l'espace de chaque note. Portulan le propose d'après le nom du dossier. Pour le changer, utilisez le menu de la colonne « Espace ». Pour plusieurs notes, cochez-les, puis cliquez sur **Appliquer l'espace**.
5. Vérifiez les métadonnées. Cliquez sur leur nombre pour afficher, sous la note, chaque propriété et la métadonnée de Portulan qui la reçoit. Si vous changez ce choix, il s'applique à toutes les notes du dossier qui ont cette propriété.
6. Cochez les notes, puis cliquez sur **Importer**.

La colonne « Non importé » nomme ce qui n'est pas affiché dans Portulan.

Un sous-dossier de `Projets` ou de `Mandats` devient un projet ou un mandat. Ses notes deviennent des ressources associées.

Si le groupe utilise le champ « Attribution », un projet ou un mandat sans attribution reçoit la vôtre. Vous la trouvez dans les réglages du groupe, section « Membres ».

Si vous importez de nouveau le même dossier, Portulan affiche seulement les notes nouvelles ou modifiées. Il ne remplace pas une note que vous avez aussi modifiée dans Portulan.

Si Portulan se ferme pendant une importation, choisissez de nouveau le même dossier : Portulan termine le travail des notes déjà importées. Les autres notes sont encore dans la liste « À importer ».

Portulan importe une rencontre en duo dans le Journal, sans accès pour les membres du groupe.

### Importation de OneNote

L'importation utilise les fichiers de sauvegarde `.one` de OneNote. Elle ne modifie pas ces fichiers.

1. Dans le menu de votre photo ou de vos initiales, cliquez sur **Importation OneNote**.
2. Cliquez sur **Choisir des fichiers**, puis sélectionnez les fichiers `.one`.
3. Vérifiez l'espace de chaque page et remplissez les champs nommés dans la colonne « À remplir ».
4. Cochez les pages, puis cliquez sur **Importer**. Importez un projet ou un mandat seul, car Portulan ouvre son formulaire.

### Historique

Portulan conserve pendant 12 mois les versions précédentes d'une note partagée. Pour les consulter, cliquez sur la roue dentée de la note, puis ouvrez la section « Historique ».

### Suppression d'une note

Portulan place une note supprimée dans la corbeille. Vous avez 90 jours pour la restaurer. La corbeille est dans le menu de votre photo ou de vos initiales.

## Partage

### Niveaux d'accès

Le niveau d'accès détermine ce que les autres membres voient dans un espace :

| Niveau | Effet |
| --- | --- |
| Aucun | Les membres ne voient pas la note. |
| Métadonnées seulement | Les membres voient le titre et d'autres métadonnées, comme l'état d'un projet. |
| Lecture | Les membres peuvent consulter la note. |
| Écriture | Les membres peuvent consulter la note et modifier son contenu. |

Le propriétaire choisit le niveau de chaque espace dans les réglages du groupe, section « Espaces ». Un niveau plus ouvert s'applique à vos notes seulement après votre confirmation. Un niveau plus fermé s'applique immédiatement.

### Accès à une note

Vous pouvez aussi donner accès à une note ou à un projet à des membres précis :

1. Dans la note, cliquez sur la roue dentée.
2. Dans la section « Accès », cliquez sur **Ajouter**.
3. Choisissez le membre et son rôle : le lecteur consulte et commente, le contributeur modifie aussi le contenu.

### Synchronisation entre vos appareils

La synchronisation vous donne accès à vos notes à partir de vos autres appareils. Elle ne les partage pas avec le groupe.

Dans la section « Appareils » de vos réglages, choisissez les notes à synchroniser pour chaque espace.

## Réglages

Pour ouvrir vos réglages, cliquez sur votre photo ou vos initiales, puis sur **Réglages**.

### Apparence

La section « Apparence » contient le thème, la police, la taille du texte et le format des dates.

Le format des dates vaut pour toutes les dates affichées. Les fichiers de vos notes conservent la forme `AAAA-MM-JJ`.

### Applications connectées

La section « Applications connectées » relie Portulan à d'autres applications de votre appareil :

| Application | Effet |
| --- | --- |
| OneDrive ou iCloud Drive | Portulan crée un dossier de documents pour une note. |
| Things | Portulan crée un projet dans Things, sous macOS. |
| GitHub | Portulan crée le dossier de code et le dépôt GitHub d'un projet. L'outil `gh` de GitHub doit être installé et connecté à votre compte. |

L'état d'une application se change dans la liste. Cliquez sur son nom pour ouvrir sa page, qui contient ses autres réglages, comme l'emplacement des dossiers ou la visibilité d'un dépôt GitHub.

## Sauvegarde

Portulan crée une sauvegarde chaque jour où des notes ont changé et conserve les 30 dernières.

| Sauvegarde | Contenu | Emplacement |
| --- | --- | --- |
| Appareil | Notes de l'appareil | Dossier `Portulan` de votre dossier d'utilisateur |
| Serveur | Notes partagées et accès du groupe | [Dossier du serveur dédié](serveur.md#emplacements), ou celui de l'appareil qui sert de serveur |

La sauvegarde de l'appareil est active dès l'installation. Pour la déplacer ou la désactiver, ouvrez la section « Sauvegarde » de vos réglages.

> [!TIP]
> Une sauvegarde placée sur le même disque que vos notes disparaît avec ce disque. Choisissez un disque externe, OneDrive ou iCloud Drive.

Le propriétaire d'un groupe qui a un serveur dédié peut aussi copier la sauvegarde du serveur sur son appareil. Dans les réglages du groupe, ouvrez la section « Sauvegarde », puis la partie « Copie de la sauvegarde ».

## Mise à jour de l'application

Portulan cherche une nouvelle version toutes les 4 heures et affiche un avis quand elle est disponible.

1. Dans l'avis, cliquez sur **Mettre à jour**. Vous pouvez continuer à travailler pendant le téléchargement.
2. Cliquez sur **Redémarrer**. Si vous fermez plutôt l'application, la version s'installe à la fermeture.

La commande **À propos**, dans le menu de votre photo ou de vos initiales, affiche votre version et propose la même mise à jour.

Une application que vous avez créée à partir du code ne reçoit pas cet avis. Pour la mettre à jour, ouvrez le dossier `portulan` dans un terminal, puis récupérez le nouveau code et créez un autre installateur :

```bash
git pull
npm ci
npm run installateur
```

Fermez Portulan, puis ouvrez le fichier créé dans le dossier `installateurs`. Vos notes sont conservées.

## Récupération d'un groupe

Le propriétaire récupère son groupe après la perte de son appareil ou du serveur. Ses anciens appareils n'ont alors plus accès au groupe.

1. Cliquez sur **Récupérer un groupe**.
2. Choisissez l'origine :
   - **Sauvegarde** : Portulan place le serveur du groupe sur cet appareil, à partir du fichier `.zip` que vous choisissez.
   - **Serveur dédié** : Portulan rétablit votre accès au serveur, à partir de son adresse publique.
3. Inscrivez la clé de récupération, puis cliquez sur **Récupérer**.
