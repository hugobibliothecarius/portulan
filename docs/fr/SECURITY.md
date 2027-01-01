# Politique de sécurité

[English](../../SECURITY.md) | Français

Une faille de sécurité est signalée en privé, par GitHub. La protection des notes et les responsabilités du groupe sont décrites dans [« Sécurité »](securite.md).

## Signalement

1. Ouvrez l'onglet **Security** de ce dépôt GitHub.
2. Cliquez sur **Report a vulnerability**.
3. Indiquez la version de Portulan, le système, les étapes qui reproduisent la faille et ses effets.

> [!WARNING]
> Ne décrivez jamais une faille dans l'onglet « Issues », qui est public.

## Versions prises en charge

Seule la version la plus récente reçoit des corrections.

## Analyse du code

CodeQL, l'outil d'analyse de GitHub, cherche des failles dans le code à chaque envoi dans `main`, puis chaque semaine tant que le dépôt GitHub est actif. Il crée une alerte pour chaque problème trouvé, avec un niveau de gravité.

## Traitement des alertes

Le responsable du projet examine chaque alerte de CodeQL :

| Gravité | Traitement |
| --- | --- |
| Critique ou élevée (`Critical`, `High`) | L'alerte est réglée avant la prochaine version. Aucune version n'est publiée tant qu'elle est ouverte. |
| Moyenne (`Medium`) | L'alerte est réglée dans les 90 jours. |
| Faible (`Low`) | L'alerte est examinée. Sa correction n'a pas de délai. |

Une alerte est réglée quand le code est corrigé, ou quand l'alerte est fermée avec une explication écrite, par exemple si le problème signalé ne peut pas se produire dans Portulan.
