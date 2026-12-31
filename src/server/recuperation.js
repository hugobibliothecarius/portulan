// Clé de récupération d'un groupe : elle ouvre ses sauvegardes, et redonne l'accès au propriétaire qui a perdu ses appareils.
// La clé est un secret de 160 bits, créé sur l'appareil du propriétaire. Le serveur ne la reçoit jamais.
// Deux paires de clés en sont dérivées : X25519, pour chiffrer les sauvegardes, et Ed25519, pour prouver la possession de la clé. Le serveur conserve leurs parties publiques.
// registres/recuperation.json : { personne, date, chiffrement, signature }. personne : le propriétaire qui a créé la clé. chiffrement et signature : clés publiques, en base64url.
// Le chiffrement emploie seulement les fonctions de Node.js : HKDF-SHA-256 et AES-256-GCM.
// Limite : la clé publique permet à quiconque la connaît de créer une sauvegarde que la clé ouvre. Une sauvegarde ne prouve donc pas qui l'a créée.
import { t } from "../shared/langue.js";
import { createCipheriv, createDecipheriv, createHash, createHmac, createPrivateKey, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync, randomBytes, sign, timingSafeEqual, verify } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { remplacerFichier } from "./conservation.js";
import { situerRegistre } from "./fichiers-serveur.js";

// --- La clé, telle que la personne la lit ---

const SIGNES = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // sans I, L, O ni U : aucun signe ne se confond avec un autre
const LONGUEUR = 32; // signes, de 5 bits chacun
const grouper = (signes) => signes.match(/.{4}/g).join("-");
export const creerCle = () => grouper([...randomBytes(LONGUEUR)].map((octet) => SIGNES[octet % SIGNES.length]).join(""));

// Clé que la personne a écrite, avec ou sans traits d'union, ou null si le texte n'en est pas une.
export function corrigerCle(texte) {
  const signes = texte.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  return signes.length === LONGUEUR && [...signes].every((signe) => SIGNES.includes(signe)) ? grouper(signes) : null;
}

// --- Les deux paires de clés ---

const ENTETES = { X25519: "302e020100300506032b656e04220420", Ed25519: "302e020100300506032b657004220420" }; // forme PKCS #8, avant les 32 octets de la clé privée
const deriver = (secret, sel, usage) => Buffer.from(hkdfSync("sha256", secret, sel, `portulan 1 ${usage}`, 32));
const lirePrivee = (cle, sorte) => createPrivateKey({ key: Buffer.concat([Buffer.from(ENTETES[sorte], "hex"), deriver(cle, "", sorte)]), format: "der", type: "pkcs8" });
const lirePublique = (x, sorte) => createPublicKey({ key: { kty: "OKP", crv: sorte, x }, format: "jwk" });
const exporter = (cle) => cle.export({ format: "jwk" }).x;

// cle : déjà corrigée.
export const lirePubliques = (cle) => ({ chiffrement: exporter(createPublicKey(lirePrivee(cle, "X25519"))), signature: exporter(createPublicKey(lirePrivee(cle, "Ed25519"))) });

const situer = (donnees) => situerRegistre(donnees, "recuperation");
// Un fichier abîmé lance une erreur : sans lui, les sauvegardes ne seraient plus chiffrées.
export function lireRecuperation(donnees) {
  if (!existsSync(situer(donnees))) return undefined;
  const contenu = JSON.parse(readFileSync(situer(donnees), "utf8"));
  if (![contenu?.chiffrement, contenu?.signature].every(estPublique)) throw new Error("Clé de récupération illisible : recuperation.json");
  return contenu;
}
const estPublique = (texte) => typeof texte === "string" && /^[\w-]{43}$/.test(texte);
export function conserverRecuperation(donnees, personne, { chiffrement, signature }, date = new Date()) {
  if (![chiffrement, signature].every(estPublique)) throw new Error("Demande incomplète");
  remplacerFichier(situer(donnees), `${JSON.stringify({ personne, date: date.toISOString(), chiffrement, signature }, null, 2)}\n`);
}

// --- Chiffrement d'une sauvegarde ---
// Forme : MARQUE, empreinte de la clé publique (16 octets), clé publique propre à la sauvegarde (32), contenu chiffré, sceau (16).
// Chaque sauvegarde a sa propre paire de clés, donc sa propre clé AES : le vecteur d'initialisation ne sert qu'une fois.

const MARQUE = Buffer.from("PORTULAN-CHIFFRE-1\n");
const SCEAU = 16;
const EMPREINTE = 16;
const nommer = (publique) => createHash("sha256").update(publique).digest().subarray(0, EMPREINTE);
function preparer(privee, publique, entete) {
  const secret = diffieHellman({ privateKey: privee, publicKey: publique });
  return [deriver(secret, entete, "sauvegarde"), deriver(secret, entete, "vecteur").subarray(0, 12)];
}

// Retourne { entete, chiffrer(partie), terminer() }, dont les résultats se suivent dans le fichier.
export function ouvrirChiffrement(chiffrement) {
  const { privateKey, publicKey } = generateKeyPairSync("x25519");
  const entete = Buffer.concat([MARQUE, nommer(chiffrement), Buffer.from(exporter(publicKey), "base64url")]);
  const chiffreur = createCipheriv("aes-256-gcm", ...preparer(privateKey, lirePublique(chiffrement, "X25519"), entete));
  chiffreur.setAAD(entete);
  return { entete, chiffrer: (partie) => chiffreur.update(partie), terminer: () => Buffer.concat([chiffreur.final(), chiffreur.getAuthTag()]) };
}

// Retourne le contenu, ou lance une erreur. Rien n'est retourné avant la vérification du sceau.
export function dechiffrer(octets, cle) {
  const debut = MARQUE.length + EMPREINTE + 32;
  if (octets.length < debut + SCEAU || !MARQUE.equals(octets.subarray(0, MARQUE.length))) throw new Error(t("La sauvegarde est abîmée."));
  const entete = octets.subarray(0, debut);
  if (!nommer(lirePubliques(cle).chiffrement).equals(entete.subarray(MARQUE.length, MARQUE.length + EMPREINTE))) throw new Error(t("Cette clé n'est pas celle de cette sauvegarde."));
  try {
    const publique = lirePublique(entete.subarray(debut - 32).toString("base64url"), "X25519");
    const dechiffreur = createDecipheriv("aes-256-gcm", ...preparer(lirePrivee(cle, "X25519"), publique, entete));
    dechiffreur.setAAD(entete);
    dechiffreur.setAuthTag(octets.subarray(-SCEAU));
    return Buffer.concat([dechiffreur.update(octets.subarray(debut, -SCEAU)), dechiffreur.final()]);
  } catch {
    throw new Error(t("La sauvegarde est abîmée."));
  }
}

// --- Preuve de possession, pour un serveur dédié ---
// Le serveur donne un défi, que l'appareil signe avec l'adresse du serveur et le jeton qu'il propose : la preuve ne sert ni à un autre serveur ni à un autre appareil.

const DELAI = 2 * 60_000;
const composer = ({ defi, hote, jeton }) => Buffer.from(JSON.stringify(["portulan preuve 1", defi, hote, createHash("sha256").update(jeton).digest("hex")]));
export const prouver = (cle, demande) => sign(null, composer(demande), lirePrivee(cle, "Ed25519")).toString("base64url");
export const verifierPreuve = (signature, demande, preuve) => verify(null, composer(demande), lirePublique(signature, "Ed25519"), Buffer.from(preuve, "base64url"));

// Les défis ne sont pas conservés : le serveur reconnaît les siens, et leur date. secret : propre à ce démarrage.
export function ouvrirDefis(secret = randomBytes(32)) {
  const sceller = (contenu) => createHmac("sha256", secret).update(contenu).digest("base64url");
  return {
    creer(maintenant = Date.now()) {
      const contenu = `${maintenant + DELAI}.${randomBytes(16).toString("base64url")}`;
      return `${contenu}.${sceller(contenu)}`;
    },
    estValide(defi, maintenant = Date.now()) {
      const [fin, hasard, sceau = ""] = defi.split(".");
      const attendu = sceller(`${fin}.${hasard}`);
      return sceau.length === attendu.length && timingSafeEqual(Buffer.from(sceau), Buffer.from(attendu)) && Number(fin) > maintenant;
    },
  };
}
