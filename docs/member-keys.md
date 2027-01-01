# Member keys

English | [Français](fr/cles-membres.md)

Portulan creates keys for each member of a group and verifies the keys of other members.

## Definition

Each member has a seed: a random 32-byte secret, different in every group and shared by all of the member's devices. Portulan derives two key pairs from the seed:

- an X25519 pair, which opens what is encrypted for the member
- an Ed25519 pair, which signs on the member's behalf

The public keys are on the group's server. The seed is never readable there. Portulan uses the libsodium library. This mechanism hasn't been independently audited.

These keys don't encrypt notes.

## Where secrets are stored

| Secret | Location | Protection |
| --- | --- | --- |
| Member's seed and recovery key | Member's devices, in `serveurs.json` | System keychain, if available |
| Copy of the seed, called the vault | Server, in `registres/cles-membres.json` | Recovery key |
| Secret of a link | Link, after the `#` sign | None: whoever has the link has the secret |

The owner has a single recovery key, the group's. It opens the server backups and the owner's vault.

## Verifying a member

The server passes along the public keys. A key is verified only if signatures connect it to the owner's key, called the root.

1. The owner or an admin creates an invite. Their app creates the link's secret and signs a certificate. The certificate contains the public key derived from the secret, the role, and an end date 30 days later.
2. The invited person opens the link. The secret decrypts the root and signs their new public keys.
3. The other members' apps check the certificate and that signature.
4. The owner's app signs an attestation for each verified member.

A verified key is replaced only by a key the owner has signed. An admin can invite a member but can't appoint another admin. If the group changes owners, the previous owner signs the new owner's key.

A member stays unverified in these cases:

- their link was created by a version of Portulan without these keys
- the person who created their link isn't verified

The owner can then add a device for this member. The resulting link verifies their new keys.

## Groups created before the keys

Members of a group created before these keys are verified automatically:

1. Members' apps accept the owner's first key provided by the server as the root.
2. The owner's app records the group's members when it creates its own keys.
3. It accepts the first key of each of these members, then signs an attestation.

After that, a different key is refused if the owner hasn't signed it. The list of expected members stays on the device where the owner created their keys.

## Adding a device

A device link contains a secret. The server keeps the seed encrypted with this secret, then deletes it when the link is used or replaced. A device added without this secret doesn't have the member's keys and doesn't replace them.

## Limits

- In a group created before the keys, someone who controls the server can replace a member's first key before it's accepted.
- The server provides each member's display name. The keys prove that a member received an invite, not who they are.
- An admin and the person who manages the server can, together, add a member who appears verified.
- A new device with no other information can receive an old attestation from the server.
- Someone who has a device link and a copy of the server's data can obtain the member's seed.

## Format

Binary values are written in base64url, without padding. A signature covers the JSON text, without spaces, of the list `["portulan <usage> 1", …values]`.

| Usage | Signed with | Values |
| --- | --- | --- |
| `membre` | Member's key | personne, numero, chiffrement, signature |
| `invitation` | Key of the link's author | publique, role, personne or empty text, fin |
| `adhesion` | Key derived from the link's secret | personne, numero, chiffrement, signature |
| `attestation` | Root | personne, role, rang, chiffrement, signature |
| `succession` | Previous root | vers, rang |

Content encrypted with XChaCha20-Poly1305 starts with a 24-byte nonce. The associated data is JSON text in the same form.

| Usage | Key derived from | Associated values | Content |
| --- | --- | --- | --- |
| `transmission` | Link's secret | `membre` | racine, rangRacine |
| `transmission` | Link's secret | `appareil` | graine, numero, cle, racine, rangRacine |
| `coffre` | Recovery key, with 32-byte BLAKE2b | personne, numero | graine, numero, cle, racine, rangRacine |

Each key is derived from a secret with `crypto_kdf_derive_from_key`, the context `portulan`, and a number: 1 for the X25519 pair, 2 for the member's Ed25519 pair, 3 for the link's pair, 4 for `transmission`, and 5 for `coffre`. Both pairs are then created with `crypto_box_seed_keypair` and `crypto_sign_seed_keypair`.

The secret of an invite is also encrypted with `crypto_box_seal` for its author, the owner, and verified admins, so they can copy the link again.
