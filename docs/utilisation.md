# Utilisation

Portulan réunit les notes et les projets d'un groupe.

## Introduction

Un groupe a un propriétaire, des membres et un serveur. Le serveur transmet les notes partagées aux membres. Les autres notes restent sur l'appareil de leur auteur, sauf si leur synchronisation est activée.

Les notes sont classées dans six domaines :

| Domaine | Contenu |
| --- | --- |
| Journal | Notes du jour, rencontres et évènements |
| Projets | Projets, avec leur état, leurs échéances, leurs participants et leurs notes |
| Mandats | Responsabilités continues et projets liés |
| Ressources | Documents et adresses Web |
| Idées | Idées à conserver ou à développer |
| Contacts | Personnes et organisations |

Les fichiers `.md` sont dans le dossier `Portulan/[Nom du groupe]` de votre dossier d'utilisateur.

## Groupe

Les commandes **Créer un groupe**, **Joindre un groupe** et **Récupérer un groupe** sont offertes à la première ouverture. Elles sont ensuite dans le menu du nom du groupe, en haut de la fenêtre.

### Création

1. Cliquer sur **Créer un groupe**.
2. Inscrire le nom du groupe, votre nom et votre courriel.
3. Choisir l'emplacement du serveur :
   - **Cet appareil** : le serveur fonctionne dans l'application et s'arrête quand Portulan est fermé.
   - **Serveur dédié** : le serveur fonctionne en tout temps sur un autre ordinateur. Son lien est créé pendant l'[installation du serveur](serveur.md#installation).
4. Cliquer sur **Créer**.
5. Noter la clé de récupération hors de cet appareil.

> [!IMPORTANT]
> La clé de récupération ouvre les sauvegardes chiffrées du groupe. Si la clé et l'appareil sont perdus, ces sauvegardes ne peuvent plus être ouvertes.

### Connexion au réseau

Quand l'adresse du serveur vient de Tailscale, chaque appareil doit être connecté à Tailscale pour joindre le groupe et synchroniser les notes. Cette étape précède **Joindre un groupe**.

1. Installer Tailscale sur l'appareil, à partir de la page Tailscale, [« Download »](https://tailscale.com/download).
2. Se connecter à votre compte Tailscale, ou en créer un.
3. Ouvrir le lien de partage du serveur transmis par le propriétaire, puis accepter le partage.

Sur vos autres appareils, installer Tailscale et se connecter au même compte. Tailscale n'est pas nécessaire si l'adresse du serveur est accessible par Internet.

### Invitation d'un membre

Le propriétaire et les administrateurs peuvent inviter un membre. Portulan n'envoie aucun courriel : la personne qui invite transmet le lien.

1. Dans le menu du nom du groupe, cliquer sur **Réglages du groupe**.
2. Dans la section « Membres », cliquer sur **Inviter**.
3. Inscrire le nom et le courriel de la personne, puis cliquer sur **Inviter**. Le lien est copié dans le presse-papiers.
4. Transmettre le lien à la personne.

Le lien est valide pendant 7 jours et sert une seule fois. La personne le colle dans **Joindre un groupe**.

> [!NOTE]
> Quand le serveur est sur un appareil, une [adresse chiffrée](serveur.md#adresse-du-serveur) est nécessaire pour que les autres membres y aient accès. Elle est inscrite dans la section « Serveur » des réglages du groupe.

### Ajout d'un appareil

Un même profil peut être lié à plusieurs appareils.

1. Sur le premier appareil, cliquer sur votre photo ou vos initiales, puis sur **Réglages**.
2. Dans la section « Appareils », cliquer sur **Ajouter**, puis sur **Copier le lien**. Le lien est valide pendant 15 minutes.
3. Sur l'autre appareil, cliquer sur **Joindre un groupe**, puis coller le lien.

Un appareil perdu est retiré dans la même section. Il n'a alors plus accès au groupe.

## Notes

### Création

Cliquer sur **+** en haut de la fenêtre, puis choisir le type de note. Le raccourci d'une nouvelle note est `Ctrl+N` sous Windows et `Cmd+N` sous macOS.

Les autres raccourcis sont affichés dans la section « Raccourcis clavier » de vos réglages, où ils peuvent être modifiés.

### Importation d'un coffre d'Obsidian

L'importation crée une note dans Portulan pour chaque note choisie. Le coffre n'est pas modifié.

1. Pour copier les pièces jointes, activer d'abord OneDrive dans la section « Applications connectées » de vos réglages. Sur un Mac, si la rangée « Adresse Web » est affichée, cliquer sur **Trouver**, puis sur **Autoriser** dans la fenêtre du système : Portulan lit l'adresse Web de votre OneDrive dans le dossier affiché.
2. Dans le menu de votre photo ou de vos initiales, cliquer sur **Importation Obsidian**.
3. Cliquer sur **Choisir un coffre**, puis sélectionner le dossier du coffre.
4. Vérifier le domaine de chaque note. Il est proposé d'après le nom du dossier, et le menu de la colonne « Domaine » permet de le changer. Pour plusieurs notes, les cocher, puis cliquer sur **Appliquer le domaine**.
5. Vérifier les métadonnées. Un clic sur leur nombre affiche, sous la note, chaque propriété d'Obsidian et la métadonnée de Portulan qui la reçoit. Un autre choix s'applique à toutes les notes du coffre qui ont cette propriété.
6. Cocher les notes, puis cliquer sur **Importer**.

La colonne « Non importé » nomme ce qui n'est pas affiché dans Portulan.

Un sous-dossier de `Projets` ou de `Mandats` devient un projet ou un mandat. Ses notes deviennent des ressources associées.

Si le groupe emploie le champ « Attribution », un projet ou un mandat sans attribution reçoit la vôtre. Elle est choisie dans la section « Membres » des réglages du groupe.

Une deuxième importation du même coffre affiche seulement les notes nouvelles ou modifiées. Une note modifiée aussi dans Portulan n'est pas remplacée.

Si Portulan se ferme pendant une importation, choisir de nouveau le même coffre termine le travail des notes déjà importées. Les autres notes sont encore dans la liste « À importer ».

Une rencontre en duo est importée dans le Journal, sans accès pour les membres du groupe.

### Historique

L'historique conserve les versions précédentes d'une note partagée pendant 12 mois. Il est dans la section « Historique » des réglages de la note, sous la roue dentée.

### Suppression

Une note supprimée est placée dans la corbeille, d'où elle peut être restaurée pendant 90 jours. La corbeille est dans le menu de votre photo ou de vos initiales.

## Partage

### Niveaux d'accès

Le niveau d'accès détermine ce que les autres membres voient dans un domaine :

| Niveau | Effet |
| --- | --- |
| Aucun | La note n'est pas visible. |
| Métadonnées seulement | Le titre et d'autres métadonnées, comme l'état d'un projet, sont visibles. |
| Lecture | La note peut être consultée. |
| Écriture | La note peut être consultée et son contenu, modifié. |

Le propriétaire choisit le niveau de chaque domaine dans la section « Politique de partage » des réglages du groupe. Un niveau plus ouvert s'applique à vos notes seulement après votre confirmation. Un niveau plus fermé s'applique immédiatement.

### Accès à une note

L'accès à une note ou à un projet peut aussi être donné à des membres précis :

1. Dans la note, cliquer sur la roue dentée.
2. Dans la section « Accès », cliquer sur **Ajouter**.
3. Choisir le membre et son rôle : le lecteur consulte et commente, le contributeur modifie aussi le contenu.

### Synchronisation entre vos appareils

La synchronisation rend vos notes accessibles à partir de vos autres appareils. Dans la section « Appareils » de vos réglages, choisir les notes à synchroniser pour chaque domaine. La synchronisation ne les partage pas avec le groupe.

## Sauvegarde

Portulan crée une sauvegarde par jour quand des notes ont changé. Les 30 dernières sont conservées.

| Sauvegarde | Contenu | Activation |
| --- | --- | --- |
| Appareil | Notes de l'appareil | Section « Sauvegarde » de vos réglages |
| Serveur | Notes partagées et accès du groupe | Automatique sur un serveur dédié |

Quand le serveur est sur un appareil, la sauvegarde du serveur est activée avec celle de l'appareil.

Le propriétaire d'un groupe qui a un serveur dédié peut copier la sauvegarde du serveur sur son appareil. La partie « Copie de la sauvegarde » est dans la section « Sauvegarde » des réglages du groupe.

## Récupération d'un groupe

Le propriétaire récupère son groupe après la perte de son appareil ou du serveur. Ses anciens appareils n'ont alors plus accès au groupe.

1. Cliquer sur **Récupérer un groupe**.
2. Choisir l'origine :
   - **Sauvegarde** : le serveur du groupe est placé sur cet appareil, à partir du fichier `.zip` choisi.
   - **Serveur dédié** : l'accès au serveur est rétabli, à partir de son adresse publique.
3. Inscrire la clé de récupération, puis cliquer sur **Récupérer**.
