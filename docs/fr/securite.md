# Sécurité

[English](../security.md) | Français

La sécurité de vos notes dépend de Portulan, de l'ordinateur qui sert de serveur et de chaque appareil du groupe.

## Introduction

Le groupe choisit l'ordinateur qui conserve ses notes partagées. Le projet Portulan ne gère aucun serveur et ne reçoit pas vos notes. La protection du serveur, des appareils et des sauvegardes revient donc aux membres du groupe.

> [!WARNING]
> Portulan est fourni sans garantie, selon les conditions de sa [licence](../../LICENSE). Sa sécurité n'a pas été vérifiée par un tiers.

## Emplacement des notes

| Notes | Emplacement |
| --- | --- |
| Notes non partagées et non synchronisées | Votre appareil seulement |
| Notes synchronisées entre vos appareils | Vos appareils et le serveur du groupe |
| Notes partagées | Le serveur du groupe et les appareils des membres qui y ont accès |

Si le niveau d'accès d'un espace est « Métadonnées seulement », le serveur conserve aussi le titre et les métadonnées visibles de vos notes de cet espace.

Une note supprimée peut être restaurée pendant 90 jours. Les versions d'une note sont conservées pendant 12 mois, au même endroit que la note. Les personnes qui ont accès à une note voient aussi ses versions, sauf celles d'avant le partage. Une sauvegarde créée avant la suppression contient encore la note.

## Chiffrement

Le chiffrement rend un contenu illisible sans la clé qui l'ouvre.

| Élément | Chiffré par Portulan |
| --- | --- |
| Connexion entre un appareil et le serveur | Oui, l'accès chiffré est obligatoire entre deux ordinateurs |
| Accès au groupe, conservé sur votre appareil | Oui, par le système de l'appareil |
| Sauvegardes du serveur | Oui, si le groupe a une clé de récupération |
| Notes sur votre appareil | Non |
| Sauvegardes de votre appareil | Non |
| Notes sur le serveur | Non |

Le chiffrement du disque protège les éléments que Portulan ne chiffre pas, si l'ordinateur est volé quand il est éteint. Les étapes pour chaque système sont dans la section [« Chiffrement du disque »](serveur.md#chiffrement-du-disque) du guide du serveur.

Les notes ne sont pas chiffrées de bout en bout : le serveur peut en lire le contenu. Chaque membre a aussi des [clés](cles-membres.md), qui ne chiffrent pas les notes.

## Personnes qui peuvent lire vos notes

| Personne | Accès |
| --- | --- |
| Membre | Notes que permettent les [niveaux d'accès](utilisation.md#niveaux-daccès) et les accès que vous donnez |
| Propriétaire du groupe | Notes que voit un membre, et tous les projets et mandats partagés, même sans y participer. Avec la clé de récupération, aussi les notes synchronisées des membres, dans une sauvegarde du serveur |
| Personne qui gère l'ordinateur du serveur | Toutes les notes conservées sur le serveur, y compris vos notes synchronisées |
| Personne qui utilise votre session d'ordinateur | Toutes les notes de votre appareil |

Le propriétaire peut aussi créer un lien pour ajouter un appareil au nom d'un membre. Ce lien donne accès aux notes de ce membre sur le serveur. Dans les réglages du membre, la section « Appareils » indique l'appareil et la personne qui l'a ajouté.

Pour qu'aucun membre du groupe ni la personne qui gère le serveur ne puisse lire une note, ne la partagez pas et ne la synchronisez pas.

## Liens et appareils

Un lien donne accès au groupe à la personne qui l'utilise. Transmettez-le en privé, à une seule personne.

| Lien | Durée | Effet |
| --- | --- | --- |
| Invitation | 7 jours | Ajoute un membre au groupe |
| Ajout de votre appareil | 15 minutes | Donne accès à votre profil et à vos notes sur le serveur |
| Appareil ajouté par le propriétaire | 24 heures | Donne accès au profil du membre et à ses notes sur le serveur |

Chaque lien sert une seule fois. Chaque appareil a ensuite son propre accès, que vous pouvez retirer sans toucher aux autres.

L'accès expire après 90 jours sans utilisation, sauf pour votre dernier appareil utilisé et pour celui qui contient le serveur. L'accès d'un appareil utilisé régulièrement n'expire pas.

Un membre ou un appareil retiré perd immédiatement son accès au serveur. Les notes du groupe sont supprimées de l'appareil quand Portulan s'y connecte de nouveau. Une copie faite auparavant, comme un PDF ou une sauvegarde, peut rester sur l'appareil.

## Rôle de Tailscale

Dans un réseau privé virtuel, Tailscale limite les appareils qui peuvent joindre le serveur et chiffre l'accès. Selon sa documentation, Tailscale ne peut pas déchiffrer ce qui passe entre vos appareils.

Avec un accès par Internet, le serveur est exposé sur Internet : toute personne peut le joindre. Les accès de Portulan sont alors la seule protection des notes. Selon sa documentation, Tailscale ne déchiffre pas non plus cette connexion. Source : Tailscale, [« Tailscale Funnel »](https://tailscale.com/docs/features/tailscale-funnel).

Tailscale ne protège pas les notes déjà enregistrées sur un appareil ou sur le serveur. Il ne remplace pas non plus les accès de Portulan : le serveur vérifie les droits de la personne à chaque demande.

Avec un domaine personnalisé, le serveur est hébergé et configuré par l'hôte, chiffrement compris. La protection de l'accès dépend donc de l'hôte.

## Responsabilités

### Propriétaire du groupe

- Confiez le serveur à une personne de confiance et dites aux membres qui le gère.
- Vérifiez les niveaux d'accès avant d'inviter des membres.
- Retirez les membres qui quittent le groupe.
- Conservez la clé de récupération ailleurs que sur votre appareil. Sans elle, les sauvegardes chiffrées ne s'ouvrent plus.

### Personne qui gère le serveur

Dans un groupe sans serveur dédié, le propriétaire a aussi ces responsabilités.

- Activez le chiffrement du disque.
- Installez les mises à jour du système. Mettez aussi à jour le [serveur dédié](serveur.md#mise-à-jour), car il ne se met pas à jour automatiquement.
- Limitez le nombre de comptes administrateurs de l'ordinateur.
- Activez l'authentification à deux facteurs du compte qui vous connecte à Tailscale.
- Conservez une copie des sauvegardes sur un autre disque et vérifiez qu'elle peut être récupérée.

Les protections du serveur sont décrites dans [« Serveur dédié »](serveur.md#protection).

### Chaque membre

- Verrouillez votre session par un mot de passe et activez le chiffrement du disque.
- Installez les mises à jour du système et de Portulan.
- Retirez un appareil perdu dans vos réglages, section « Appareils ».
- Conservez une [sauvegarde](utilisation.md#sauvegarde) ailleurs que sur votre appareil. Les sauvegardes du serveur contiennent vos notes synchronisées seulement si le groupe a une clé de récupération.
- Choisissez un emplacement privé pour vos sauvegardes : toute personne qui y a accès peut les lire.

## Limites connues

- Le projet a comparé le serveur aux exigences de niveaux 1 et 2 de l'ASVS, une liste de vérification de l'OWASP. Cette lecture du code, faite avec l'intelligence artificielle, n'est ni une vérification par un tiers ni une certification.
- Portulan ne demande ni mot de passe ni deuxième facteur à l'ouverture. La session de votre ordinateur protège l'accès à vos notes.
- Le journal du serveur contient des actions et des identifiants de membres. Un message d'erreur peut contenir le titre d'une note.
- La conformité de Portulan à une loi ou à une politique n'a pas été évaluée. Avant d'y conserver des renseignements personnels ou confidentiels, vérifiez les règles de votre organisation.

## Signalement d'une faille

Signalez une faille en privé, selon la [« Politique de sécurité »](SECURITY.md).

## Sources

- Centre canadien pour la cybersécurité, [« Sauvegarde et chiffrement des données »](https://www.cyber.gc.ca/fr/orientation/sauvegarde-et-chiffrement-des-donnees).
- OWASP, [« Application Security Verification Standard 5.0.0 »](https://github.com/OWASP/ASVS/tree/v5.0.0/5.0).
- Tailscale, [« Can Tailscale decrypt my traffic? »](https://tailscale.com/kb/1093/can-tailscale-decrypt-my-traffic).
