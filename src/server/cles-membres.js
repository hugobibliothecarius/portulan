// Clés publiques des membres. Le serveur les transmet, mais n'en crée aucune : l'application de chaque membre vérifie les signatures (voir src/main/cles-membres.js).
// cles-membres.json contient { fiches: { personne: { numero, chiffrement, signature, sceau, coffre, preuve } }, attestations: { personne: { role, rang, signe } }, successions: [{ vers, rang, signe }] }.
// coffre : clés secrètes du membre, chiffrées avec sa clé de récupération, que le serveur ne reçoit jamais. Elles sont données à ce membre seulement.
import { t } from "../shared/langue.js";
import { existsSync, readFileSync } from "node:fs";
import { remplacerFichier } from "./conservation.js";
import { situerRegistre } from "./fichiers-serveur.js";

const TAILLE = 4_000; // caractères d'une fiche
export const TAILLE_CHIFFRE = 40_000; // caractères de ce qui accompagne un lien, dont une centaine pour chaque administrateur

const situer = (donnees) => situerRegistre(donnees, "cles-membres");
const lire = (donnees) => ({ fiches: {}, attestations: {}, successions: [], ...(existsSync(situer(donnees)) && JSON.parse(readFileSync(situer(donnees), "utf8"))) });
const conserver = (donnees, contenu) => remplacerFichier(situer(donnees), `${JSON.stringify(contenu, null, 2)}\n`);

const estTexte = (texte) => typeof texte === "string";
const estPublique = (texte) => estTexte(texte) && /^[\w-]{43}$/.test(texte);
const estNumero = (nombre) => Number.isSafeInteger(nombre) && nombre > 0;
const estFiche = (fiche) => estNumero(fiche?.numero) && [fiche.chiffrement, fiche.signature].every(estPublique) && [fiche.sceau, fiche.coffre].every(estTexte) && JSON.stringify(fiche).length <= TAILLE;
const estAttestation = (attestation) => ["administrateur", "membre"].includes(attestation?.role) && estNumero(attestation.rang) && estTexte(attestation.signe);
const estSuccession = (succession) => estPublique(succession?.vers) && estNumero(succession.rang) && estTexte(succession.signe);
const choisir = (objet, ...cles) => Object.fromEntries(cles.filter((cle) => objet[cle] !== undefined).map((cle) => [cle, objet[cle]]));

// Texte chiffré qui accompagne un lien. Le serveur le conserve tel quel, sans pouvoir le lire.
export const estChiffre = (chiffre) => chiffre === undefined || (estTexte(chiffre) && chiffre.length <= TAILLE_CHIFFRE);

// Pour une personne : les fiches des membres actuels, et son coffre seulement.
export function decrireCles(donnees, personne, membres) {
  const { fiches, attestations, successions } = lire(donnees);
  const garder = (objets) => Object.entries(objets).filter(([id]) => membres.includes(id));
  return {
    fiches: Object.fromEntries(garder(fiches).map(([id, { coffre, ...fiche }]) => [id, id === personne ? { ...fiche, coffre } : fiche])),
    attestations: Object.fromEntries(garder(attestations)),
    successions,
  };
}

// Inscrit la fiche d'une personne. Une autre clé est acceptée seulement avec un numéro plus grand : un appareil en retard ne remplace pas la clé actuelle. Retourne faux si la demande est incomplète.
export function publierFiche(donnees, personne, fiche) {
  if (!estFiche(fiche)) return false;
  const contenu = lire(donnees);
  const actuelle = contenu.fiches[personne];
  if (actuelle && fiche.numero <= actuelle.numero && (fiche.numero !== actuelle.numero || fiche.signature !== actuelle.signature)) throw new Error(t("Une clé plus récente est déjà inscrite pour ce membre."));
  conserver(donnees, { ...contenu, fiches: { ...contenu.fiches, [personne]: choisir(fiche, "numero", "chiffrement", "signature", "sceau", "coffre", "preuve") } });
  return {};
}

// attestations : signées par le propriétaire. membres : personnes actuelles du groupe. Une attestation plus ancienne que celle qui est inscrite est ignorée.
export function noterAttestations(donnees, attestations, membres) {
  const recues = Object.entries(attestations ?? {});
  if (recues.length === 0 || !recues.every(([id, attestation]) => membres.includes(id) && estAttestation(attestation))) return false;
  const contenu = lire(donnees);
  const nouvelles = recues.filter(([id, { rang }]) => rang > (contenu.attestations[id]?.rang ?? 0)).map(([id, attestation]) => [id, choisir(attestation, "role", "rang", "signe")]);
  conserver(donnees, { ...contenu, attestations: { ...contenu.attestations, ...Object.fromEntries(nouvelles) } });
  return {};
}

// Décision signée qui accompagne un changement de rôle, s'il y en a une : une application plus ancienne n'en donne pas.
export function noterRole(donnees, id, { attestation, succession }) {
  if (attestation !== undefined) noterAttestations(donnees, { [id]: attestation }, [id]);
  if (!estSuccession(succession)) return;
  const contenu = lire(donnees);
  conserver(donnees, { ...contenu, successions: [...contenu.successions, choisir(succession, "vers", "rang", "signe")] });
}
