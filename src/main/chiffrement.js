// Opérations de chiffrement des clés des membres. Ce fichier est le seul de l'application qui emploie libsodium, et ne dépend ni d'Electron ni du disque.
// Chaque signature et chaque texte chiffré commence par son usage : ce qui est signé pour un usage est refusé pour un autre.
// Une clé, une signature ou un texte chiffré est écrit en base64url. Une fonction de lecture retourne null si le texte a été modifié ou si la clé n'est pas la bonne.
import sodium from "libsodium-wrappers";

await sodium.ready;

const lire = (texte) => sodium.from_base64(texte);
const ecrire = (octets) => sodium.to_base64(octets);
const composer = (usage, valeurs) => JSON.stringify([`portulan ${usage} 1`, ...valeurs]);
// Un texte reçu du serveur peut être n'importe quoi : libsodium lance alors une erreur.
function tenter(action) {
  try {
    return action();
  } catch {
    return null;
  }
}

// --- Clés d'un secret ---
// crypto_kdf_derive_from_key tire d'un même secret plusieurs clés qui ne révèlent rien les unes des autres. Chacune a son numéro, qui ne change jamais.

const CONTEXTE = "portulan"; // 8 caractères exactement
const NUMEROS = { chiffrement: 1, signature: 2, invitation: 3, transmission: 4, coffre: 5 };
const deriver = (secret, usage) => sodium.crypto_kdf_derive_from_key(32, NUMEROS[usage], CONTEXTE, secret);

export const creerSecret = () => ecrire(sodium.randombytes_buf(32));
export const estSecret = (texte) => typeof texte === "string" && /^[\w-]{43}$/.test(texte);

const ouvrirPaire = (graine) => sodium.crypto_box_seed_keypair(deriver(lire(graine), "chiffrement"));
const ouvrirSignature = (secret, usage) => sodium.crypto_sign_seed_keypair(deriver(lire(secret), usage));
// Clés publiques d'un membre. graine : le secret commun à ses appareils.
export const lirePubliques = (graine) => ({ chiffrement: ecrire(ouvrirPaire(graine).publicKey), signature: ecrire(ouvrirSignature(graine, "signature").publicKey) });
export const lirePubliqueInvitation = (secret) => ecrire(ouvrirSignature(secret, "invitation").publicKey);

// --- Signatures ---

const signerAvec = ({ privateKey }, usage, valeurs) => ecrire(sodium.crypto_sign_detached(composer(usage, valeurs), privateKey));
export const signer = (graine, usage, valeurs) => signerAvec(ouvrirSignature(graine, "signature"), usage, valeurs);
export const signerInvitation = (secret, usage, valeurs) => signerAvec(ouvrirSignature(secret, "invitation"), usage, valeurs);
export const verifier = (publique, signature, usage, valeurs) => tenter(() => sodium.crypto_sign_verify_detached(lire(signature), composer(usage, valeurs), lire(publique))) === true;

// --- Texte pour un membre, que sa clé seule ouvre ---

export const sceller = (publique, texte) => ecrire(sodium.crypto_box_seal(texte, lire(publique)));
export function desceller(graine, texte) {
  const { publicKey, privateKey } = ouvrirPaire(graine);
  return tenter(() => sodium.to_string(sodium.crypto_box_seal_open(lire(texte), publicKey, privateKey)));
}

// --- Contenu chiffré avec un secret : celui d'un lien, ou la clé de récupération ---
// XChaCha20-Poly1305. Le début du texte est un nombre aléatoire de 24 octets, qui ne sert qu'une fois. valeurs : à qui le contenu est destiné. Elles ne sont pas chiffrées, mais le contenu ne s'ouvre pas avec d'autres.

// La clé de récupération contient 160 bits aléatoires : une fonction lente, prévue pour un mot de passe, est inutile.
const lireCle = (secret, usage) => deriver(usage === "coffre" ? sodium.crypto_generichash(32, secret) : lire(secret), usage);
export function chiffrer(secret, usage, valeurs, contenu) {
  const nombre = sodium.randombytes_buf(sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES);
  const chiffre = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(JSON.stringify(contenu), composer(usage, valeurs), null, nombre, lireCle(secret, usage));
  return ecrire(new Uint8Array([...nombre, ...chiffre]));
}
export const dechiffrer = (secret, usage, valeurs, texte) => tenter(() => {
  const octets = lire(texte);
  const taille = sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES;
  return JSON.parse(sodium.to_string(sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(null, octets.subarray(taille), composer(usage, valeurs), octets.subarray(0, taille), lireCle(secret, usage))));
});
