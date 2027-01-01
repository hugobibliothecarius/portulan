// Clés des membres d'un groupe, sur l'appareil de la personne. Ce fichier ne dépend pas d'Electron (voir principal.js). Forme des fichiers et des liens : docs/fr/cles-membres.md.
// Un secret aléatoire, la graine, est commun aux appareils d'un membre. Deux paires de clés en sont tirées : l'une ouvre ce qui est chiffré pour le membre, l'autre signe en son nom.
// Le serveur transmet les clés publiques, mais ne prouve rien : l'appareil tient une clé pour vérifiée seulement si une chaîne de signatures la relie au propriétaire du groupe, dont la clé est la « racine ».
// La racine arrive par le lien d'invitation, dans une partie que le serveur ne reçoit pas. Un groupe créé avant les clés fait exception : la première clé de chacun est acceptée telle que le serveur la donne. Ensuite, elle change seulement si l'ancien propriétaire signe la clé du nouveau.
import { chiffrer, creerSecret, dechiffrer, desceller, estSecret, lirePubliqueInvitation, lirePubliques, sceller, signer, signerInvitation, verifier } from "./chiffrement.js";
import { creerCle } from "../server/recuperation.js";

const DUREE = 30 * 24 * 60 * 60_000; // d'un certificat : le lien dure 7 jours, et le propriétaire a ensuite le temps d'ouvrir Portulan pour attester le membre
const PROPRIETAIRE = "proprietaire";
const MEMBRE = "membre";

const lireJson = (texte) => {
  try {
    return JSON.parse(texte) ?? {};
  } catch {
    return {}; // le contenu vient du serveur : le lien est traité comme un lien sans secret
  }
};

// --- Ce qui est signé ---

const memesCles = (a, b) => a.chiffrement === b.chiffrement && a.signature === b.signature;
const decrireFiche = (personne, { numero, chiffrement, signature }) => [personne, numero, chiffrement, signature];
const estScellee = (personne, fiche) => Number.isSafeInteger(fiche?.numero) && verifier(fiche.signature, fiche.sceau, "membre", decrireFiche(personne, fiche));
const decrireCertificat = ({ publique, role, personne = "", fin }) => [publique, role, personne, fin];
const decrireAttestation = (personne, { role, rang }, cles) => [personne, role, rang, cles.chiffrement, cles.signature];
const decrireSuccession = ({ vers, rang }) => [vers, rang];

// Vrai si le membre a reçu ce lien : il a signé ses clés avec le secret du lien.
const estPreuve = (personne, fiche, maintenant) => {
  const { certificat, signe } = fiche.preuve ?? {};
  return certificat?.fin > maintenant && verifier(certificat.publique, signe, "adhesion", decrireFiche(personne, fiche));
};

// --- Vérification ---

// connu : { racine, rangRacine, vues }, ce que cet appareil a déjà vérifié. registre : { fiches, attestations, successions }, que le serveur transmet.
// Retourne les nouvelles valeurs de connu. vues : { personne: { numero, chiffrement, signature, estVerifiee, role, rang } }.
// rang : numéro de la dernière décision du propriétaire sur le rôle. Une décision plus ancienne, que le serveur présenterait de nouveau, est ignorée.
export function verifierMembres({ racine, rangRacine = 0, vues = {} }, { fiches = {}, attestations = {}, successions = [] }, maintenant = Date.now()) {
  for (const succession of successions) {
    if (!(succession?.rang > rangRacine) || !verifier(racine, succession.signe, "succession", decrireSuccession(succession))) continue;
    racine = succession.vers;
    rangRacine = succession.rang;
  }
  const suivantes = { ...vues };
  const aVerifier = Object.entries(fiches).filter(([personne, fiche]) => estScellee(personne, fiche));
  const noter = (personne, { numero, chiffrement, signature }, details) => { suivantes[personne] = { numero, chiffrement, signature, ...details }; };
  for (const [personne, fiche] of aVerifier) {
    const vue = vues[personne];
    const estConnue = vue && memesCles(vue, fiche);
    if (vue && !estConnue && fiche.numero <= vue.numero) continue; // ancienne fiche
    const rang = vue?.rang ?? 0;
    const attestation = attestations[personne];
    const certificat = fiche.preuve?.certificat;
    if (fiche.signature === racine) noter(personne, fiche, { estVerifiee: true, role: PROPRIETAIRE, rang });
    else if (attestation?.rang > rang && verifier(racine, attestation.signe, "attestation", decrireAttestation(personne, attestation, fiche))) noter(personne, fiche, { estVerifiee: true, role: attestation.role, rang: attestation.rang });
    else if (estConnue && vue.estVerifiee) noter(personne, fiche, { estVerifiee: true, role: vue.role === PROPRIETAIRE ? "administrateur" : vue.role, rang }); // le propriétaire précédent demeure administrateur
    // Le certificat d'une invitation ne nomme personne : il ne remplace jamais une clé déjà vue. Celui que le propriétaire crée pour l'appareil d'un membre le nomme.
    else if ((certificat?.personne ? certificat.personne === personne : !vue || estConnue) && estPreuve(personne, fiche, maintenant) && verifier(racine, certificat.signe, "invitation", decrireCertificat(certificat))) noter(personne, fiche, { estVerifiee: true, role: certificat.role, rang });
  }
  // Ensuite, les membres qu'un administrateur vérifié a invités. Lui seul ne nomme pas un autre administrateur.
  for (const [personne, fiche] of aVerifier) {
    const vue = suivantes[personne];
    if (vue?.estVerifiee || (vue && !memesCles(vue, fiche))) continue;
    const certificat = fiche.preuve?.certificat;
    const inviteur = suivantes[certificat?.par];
    const estInvite = inviteur?.estVerifiee && inviteur.role !== MEMBRE && !certificat.personne && estPreuve(personne, fiche, maintenant) && verifier(inviteur.signature, certificat.signe, "invitation", decrireCertificat(certificat));
    noter(personne, fiche, { estVerifiee: Boolean(estInvite), role: MEMBRE, rang: vue?.rang ?? 0 });
  }
  return { racine, rangRacine, vues: suivantes };
}

// --- Clés de la personne ---

const contenir = ({ graine, numero, cle, racine, rangRacine }) => ({ graine, numero, cle, racine, rangRacine });

// Retourne l'identité à employer, ou null si les clés de la personne sont seulement sur un autre appareil. Rien n'est alors remplacé.
// fiche : celle que le serveur connaît. cle : clé de récupération du groupe, que le propriétaire a sur cet appareil.
function reprendre(identite, personne, fiche, cle) {
  if (!estScellee(personne, fiche)) return identite.graine ? identite : { ...identite, graine: creerSecret(), numero: 1, cle: creerCle() };
  if (identite.graine && (identite.numero > fiche.numero || memesCles(lirePubliques(identite.graine), fiche))) return identite;
  const coffre = cle && dechiffrer(cle, "coffre", [personne, fiche.numero], fiche.coffre);
  return coffre ? { ...identite, ...coffre } : null;
}

// Racine d'une personne qui était dans le groupe avant les clés, ou dont le lien n'a pas de secret : la première clé connue du propriétaire.
function lireRacine(membres, { fiches }) {
  const proprietaire = membres.find(({ role }) => role === PROPRIETAIRE)?.id;
  return estScellee(proprietaire, fiches[proprietaire]) ? fiches[proprietaire].signature : undefined;
}

// attendus : { personne: role }, sur l'appareil où le propriétaire a créé ses clés. Ce sont les membres déjà dans le groupe à ce moment, dont la première clé est acceptée sans preuve.
// Une personne n'est plus attendue après sa première clé, ou si elle a quitté le groupe : aucune autre clé n'est acceptée ainsi.
function accepterAttendus({ attendus = {}, vues, ...identite }, membres) {
  const estAcceptee = (personne) => vues[personne] && !vues[personne].estVerifiee && attendus[personne];
  const restants = Object.entries(attendus).filter(([personne]) => !vues[personne] && membres.some(({ id }) => id === personne));
  return {
    ...identite,
    vues: Object.fromEntries(Object.entries(vues).map(([personne, vue]) => [personne, estAcceptee(personne) ? { ...vue, estVerifiee: true, role: attendus[personne] } : vue])),
    ...(restants.length > 0 && { attendus: Object.fromEntries(restants) }),
  };
}

// Fiche publique de la personne. coffre : ses clés, chiffrées avec la clé de récupération.
function composerFiche({ invitation, ...identite }, personne, cle, preuve) {
  const fiche = { numero: identite.numero, ...lirePubliques(identite.graine) };
  const signe = invitation && signerInvitation(invitation.secret, "adhesion", decrireFiche(personne, fiche));
  return {
    ...fiche,
    sceau: signer(identite.graine, "membre", decrireFiche(personne, fiche)),
    coffre: chiffrer(cle, "coffre", [personne, identite.numero], contenir(identite)),
    ...(invitation ? { preuve: { certificat: invitation.certificat, signe } } : preuve && { preuve }),
  };
}

// appareil : voir ouvrirGroupesAppareil. transmettre(personne, demande) : la donne au serveur, et retourne un message s'il refuse ou ne répond pas.
// personne : { dossier, serveur }. equipe : celle que le serveur a décrite, dont { id, role, membres, cles }. Un serveur plus ancien n'a pas « cles ».
export function ouvrirClesMembres(appareil, transmettre) {
  const lire = ({ dossier, serveur }) => appareil.lireIdentite(dossier, serveur);
  const conserver = ({ dossier, serveur }, identite) => appareil.noterIdentite(dossier, serveur, identite);

  // Crée les clés de la personne, vérifie celles des autres, puis donne au serveur ce qui lui manque. À appeler après chaque réception de la liste.
  async function suivre(personne, { id, role, membres = [], cles: registre }) {
    const lue = lire(personne);
    if (!registre || lue === null) return;
    const estProprietaire = role === PROPRIETAIRE;
    const cleGroupe = estProprietaire ? appareil.lireCle(personne.dossier, personne.serveur)?.cle : undefined;
    const ancienne = registre.fiches[id];
    const reprise = reprendre(lue ?? {}, id, ancienne, cleGroupe);
    if (!reprise) return;
    const siennes = lirePubliques(reprise.graine);
    // Le propriétaire est la racine. Une racine déjà connue ne change pas parce que le serveur le dit.
    const racine = reprise.racine ?? (estProprietaire ? siennes.signature : lireRacine(membres, registre));
    const estCreee = !lue?.graine && !estScellee(id, ancienne);
    const attendus = estProprietaire && estCreee ? Object.fromEntries(membres.filter((membre) => membre.id !== id).map((membre) => [membre.id, membre.role])) : reprise.attendus;
    const identite = accepterAttendus({ ...reprise, ...verifierMembres({ ...reprise, racine }, registre), attendus }, membres);
    if (JSON.stringify(identite) !== JSON.stringify(lue)) conserver(personne, identite); // d'abord : le serveur ne reçoit jamais une clé que l'appareil n'a pas

    // Le propriétaire a une seule clé de récupération, celle du groupe.
    const cle = cleGroupe ?? identite.cle;
    const estAJour = estScellee(id, ancienne) && memesCles(ancienne, siennes) && !identite.invitation;
    const coffre = estAJour && dechiffrer(cle, "coffre", [id, identite.numero], ancienne.coffre);
    if (!coffre || coffre.racine !== identite.racine) {
      const refus = await transmettre(personne, { action: "publier", fiche: composerFiche(identite, id, cle, estAJour ? ancienne.preuve : undefined) });
      if (refus) return console.error("Clés du membre non inscrites :", refus); // la prochaine liste recommence
      const { invitation, ...reste } = lire(personne) ?? {}; // le groupe a pu être retiré de l'appareil entre-temps
      if (invitation) conserver(personne, reste);
    }

    if (!estProprietaire || identite.racine !== siennes.signature) return;
    // Chaque membre vérifié ici est attesté : les autres appareils n'ont plus besoin de son invitation.
    const attestations = Object.fromEntries(Object.entries(identite.vues)
      .filter(([membre, vue]) => membre !== id && vue.estVerifiee && registre.fiches[membre] && memesCles(vue, registre.fiches[membre]) && !estAttestee(identite.racine, membre, vue, registre.attestations[membre]))
      .map(([membre, vue]) => [membre, attesterVue(identite, membre, vue, vue.role)]));
    if (Object.keys(attestations).length === 0) return;
    const refus = await transmettre(personne, { action: "attester", attestations });
    if (refus) return console.error("Membres non attestés :", refus);
    const actuelle = lire(personne); // absente si le groupe a été retiré de l'appareil entre-temps
    // Un changement de rôle fait avant la prochaine liste a ainsi un rang plus grand : le serveur ne l'ignore pas.
    if (actuelle) conserver(personne, { ...actuelle, vues: { ...actuelle.vues, ...Object.fromEntries(Object.entries(attestations).map(([membre, { rang }]) => [membre, { ...actuelle.vues[membre], rang: Math.max(rang, actuelle.vues[membre].rang) }])) } });
  }
  const estAttestee = (racine, membre, vue, attestation) => attestation?.rang === vue.rang && verifier(racine, attestation.signe, "attestation", decrireAttestation(membre, attestation, vue));
  function attesterVue({ graine }, membre, vue, role) {
    const attestation = { role, rang: vue.rang + 1 };
    return { ...attestation, signe: signer(graine, "attestation", decrireAttestation(membre, attestation, vue)) };
  }

  // Ce qui accompagne un lien : { secret, chiffre }. secret va dans le lien, et chiffre, au serveur. Objet vide si cet appareil n'a pas les clés : le lien fonctionne, mais le nouveau membre n'est pas vérifié.
  // membre : présent pour l'appareil d'un membre. secret : présent pour changer le rôle d'une invitation dont le lien est déjà donné.
  function inviter(personne, id, { role = MEMBRE, membre, secret = creerSecret() } = {}) {
    const { graine, racine, rangRacine, vues } = lire(personne) ?? {};
    if (!graine || !racine) return {};
    const certificat = { publique: lirePubliqueInvitation(secret), par: id, role: membre ? vues[membre]?.role ?? MEMBRE : role, ...(membre && { personne: membre }), fin: Date.now() + DUREE };
    const destinataires = [[id, lirePubliques(graine)], ...Object.entries(vues).filter(([autre, vue]) => autre !== id && vue.estVerifiee && vue.role !== MEMBRE)];
    const contenu = {
      certificat: { ...certificat, signe: signer(graine, "invitation", decrireCertificat(certificat)) },
      accueil: chiffrer(secret, "transmission", [MEMBRE], { racine, rangRacine }),
      ...(!membre && { secrets: Object.fromEntries(destinataires.map(([autre, { chiffrement }]) => [autre, sceller(chiffrement, secret)])) }), // pour copier le lien de nouveau
    };
    return { secret, chiffre: JSON.stringify(contenu) };
  }

  return {
    suivre,
    inviter,
    // Secret d'une invitation déjà créée, ou undefined. Le serveur peut en sceller un autre, qu'il connaîtrait : le certificat d'un membre vérifié prouve que ce n'est pas le cas.
    relire(personne, id, chiffre) {
      const { graine, vues } = lire(personne) ?? {};
      const { certificat, secrets } = lireJson(chiffre);
      const secret = graine && desceller(graine, secrets?.[id]);
      if (!estSecret(secret) || certificat?.publique !== lirePubliqueInvitation(secret)) return undefined;
      const auteur = certificat.par === id ? lirePubliques(graine) : vues[certificat.par];
      const estReconnu = certificat.par === id || (auteur?.estVerifiee && auteur.role !== MEMBRE);
      return estReconnu && verifier(auteur.signature, certificat.signe, "invitation", decrireCertificat(certificat)) ? secret : undefined;
    },
    // Pour un autre appareil de la personne : ses clés, chiffrées avec un secret que seul le lien contient.
    ajouterAppareil(personne) {
      const identite = lire(personne);
      if (!identite?.graine) return {};
      const secret = creerSecret();
      return { secret, chiffre: JSON.stringify({ colis: chiffrer(secret, "transmission", ["appareil"], contenir(identite)) }) };
    },
    // Décision du propriétaire sur le rôle d'un membre, à joindre à sa demande. Objet vide si la clé du membre n'est pas vérifiée.
    signerRole(personne, membre, role) {
      const { graine, racine, rangRacine, vues = {}, attendus } = lire(personne) ?? {};
      if (attendus?.[membre] && role !== PROPRIETAIRE) conserver(personne, { ...lire(personne), attendus: { ...attendus, [membre]: role } });
      if (!graine || lirePubliques(graine).signature !== racine || !vues[membre]?.estVerifiee) return {};
      if (role !== PROPRIETAIRE) return { attestation: attesterVue({ graine }, membre, vues[membre], role) };
      const succession = { vers: vues[membre].signature, rang: rangRacine + 1 };
      return { succession: { ...succession, signe: signer(graine, "succession", decrireSuccession(succession)) } };
    },
    // Conserve ce que lireArrivee a donné, avant la première liste du groupe. Les clés d'un autre groupe, à la même adresse, sont oubliées.
    accueillir(personne, arrivee) {
      const connue = lire(personne);
      conserver(personne, { ...(connue?.racine === arrivee.racine && connue), ...arrivee });
    },
  };
}

// Contenu du lien que la personne a reçu, ou undefined pour un lien sans secret. chiffre : ce que le serveur conserve pour ce lien.
export function lireArrivee(secret, chiffre) {
  if (!estSecret(secret)) return undefined;
  const { certificat, accueil, colis } = lireJson(chiffre);
  if (colis) return dechiffrer(secret, "transmission", ["appareil"], colis) ?? undefined;
  const connu = dechiffrer(secret, "transmission", [MEMBRE], accueil);
  return connu && certificat?.publique === lirePubliqueInvitation(secret) ? { ...connu, invitation: { secret, certificat } } : undefined;
}
