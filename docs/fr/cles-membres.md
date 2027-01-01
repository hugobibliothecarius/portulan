# Clés des membres

[English](../member-keys.md) | Français

Portulan crée des clés pour chaque membre d'un groupe et vérifie celles des autres membres.

## Définition

Un membre a une graine (seed) : un secret aléatoire de 32 octets, différent dans chaque groupe et commun à tous ses appareils. Portulan tire deux paires de clés de la graine :

- une paire X25519, qui ouvre ce qui est chiffré pour le membre;
- une paire Ed25519, qui signe au nom du membre.

Les clés publiques sont sur le serveur du groupe. La graine n'y est jamais lisible. Portulan emploie la bibliothèque libsodium. Ce mécanisme n'a pas été vérifié par un tiers.

Ces clés ne chiffrent pas les notes.

## Emplacement des secrets

| Secret | Emplacement | Protection |
| --- | --- | --- |
| Graine et clé de récupération du membre | Appareils du membre, dans `serveurs.json` | Trousseau du système, s'il est disponible |
| Copie de la graine, appelée coffre | Serveur, dans `registres/cles-membres.json` | Clé de récupération |
| Secret d'un lien | Lien, après le signe `#` | Aucune : la personne qui a le lien a le secret |

Le propriétaire a une seule clé de récupération, celle du groupe. Elle ouvre les sauvegardes du serveur et son coffre.

## Vérification d'un membre

Le serveur transmet les clés publiques. Une clé est vérifiée seulement si des signatures la relient à la clé du propriétaire, appelée racine.

1. Le propriétaire ou un administrateur crée une invitation. Son application crée le secret du lien et signe un certificat. Le certificat contient la clé publique tirée du secret, le rôle et une date de fin, 30 jours plus tard.
2. La personne invitée ouvre le lien. Le secret déchiffre la racine et signe ses nouvelles clés publiques.
3. Les applications des autres membres vérifient le certificat et cette signature.
4. L'application du propriétaire signe une attestation pour chaque membre vérifié.

Une clé vérifiée n'est remplacée que par une clé que le propriétaire a signée. Un administrateur peut inviter un membre, mais ne peut pas nommer un autre administrateur. Si le groupe change de propriétaire, l'ancien propriétaire signe la clé du nouveau.

Un membre reste non vérifié dans les cas suivants :

- son lien a été créé par une version de Portulan qui n'a pas ces clés;
- la personne qui a créé son lien n'est pas vérifiée.

Le propriétaire peut alors ajouter un appareil à ce membre. Le lien obtenu vérifie ses nouvelles clés.

## Groupe créé avant les clés

Les membres d'un groupe créé avant ces clés sont vérifiés automatiquement :

1. Les applications des membres acceptent comme racine la première clé du propriétaire que le serveur transmet.
2. L'application du propriétaire note les membres du groupe quand elle crée ses propres clés.
3. Elle accepte la première clé de chacun de ces membres, puis signe une attestation.

Ensuite, une autre clé est refusée si le propriétaire ne l'a pas signée. La liste des membres attendus reste sur l'appareil où le propriétaire a créé ses clés.

## Ajout d'un appareil

Le lien d'un appareil contient un secret. Le serveur conserve la graine chiffrée avec ce secret, puis la supprime quand le lien est utilisé ou remplacé. Un appareil ajouté sans ce secret n'a pas les clés du membre et ne les remplace pas.

## Limites

- Dans un groupe créé avant les clés, une personne qui contrôle le serveur peut remplacer la première clé d'un membre avant qu'elle soit acceptée.
- Le serveur fournit le nom affiché de chaque membre. Les clés prouvent qu'un membre a reçu une invitation, non son identité.
- Un administrateur et la personne qui gère le serveur peuvent, ensemble, ajouter un membre qui paraît vérifié.
- Un nouvel appareil sans autre information peut recevoir du serveur une ancienne attestation.
- Une personne qui a le lien d'un appareil et une copie des données du serveur peut obtenir la graine du membre.

## Format

Les valeurs binaires sont écrites en base64url, sans remplissage. Une signature porte sur le texte JSON, sans espace, de la liste `["portulan <usage> 1", …valeurs]`.

| Usage | Signé avec | Valeurs |
| --- | --- | --- |
| `membre` | Clé du membre | personne, numero, chiffrement, signature |
| `invitation` | Clé de l'auteur du lien | publique, role, personne ou texte vide, fin |
| `adhesion` | Clé tirée du secret du lien | personne, numero, chiffrement, signature |
| `attestation` | Racine | personne, role, rang, chiffrement, signature |
| `succession` | Racine précédente | vers, rang |

Un contenu chiffré avec XChaCha20-Poly1305 commence par un nonce de 24 octets. Les données associées sont le texte JSON de la même forme.

| Usage | Clé tirée de | Valeurs associées | Contenu |
| --- | --- | --- | --- |
| `transmission` | Secret du lien | `membre` | racine, rangRacine |
| `transmission` | Secret du lien | `appareil` | graine, numero, cle, racine, rangRacine |
| `coffre` | Clé de récupération, avec BLAKE2b sur 32 octets | personne, numero | graine, numero, cle, racine, rangRacine |

Chaque clé est tirée d'un secret avec `crypto_kdf_derive_from_key`, le contexte `portulan` et un numéro : 1 pour la paire X25519, 2 pour la paire Ed25519 du membre, 3 pour celle du lien, 4 pour `transmission` et 5 pour `coffre`. Les deux paires sont ensuite créées avec `crypto_box_seed_keypair` et `crypto_sign_seed_keypair`.

Le secret d'une invitation est aussi chiffré avec `crypto_box_seal` pour son auteur, le propriétaire et les administrateurs vérifiés. Ils peuvent ainsi copier le lien de nouveau.
