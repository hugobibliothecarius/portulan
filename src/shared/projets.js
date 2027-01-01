// Requêtes au serveur : liste des projets, création, identifiant, nom, mentions et historique d'une note.
import { lireLangue, t } from "./langue.js";
import { estAdresseServeur } from "./lien-invitation.js";

// Retourne { statut, contenu }, ou null si le serveur n'est pas joignable. contenu est null si la réponse est illisible :
// un serveur d'une version antérieure, par exemple. Le délai évite une attente sans fin.
async function demander(serveur, jeton, chemin, options, entetes) {
  const reponse = await envoyer(serveur, chemin, { ...options, headers: { Authorization: `Bearer ${jeton}`, ...entetes } });
  return reponse && { statut: reponse.status, contenu: await reponse.json().catch(() => null) };
}

// Adresses des serveurs déplacés (voir adresses-serveur.js) : { trouver(serveur), noter(serveur, actuelle) }. Une page n'en a pas : elle n'envoie rien elle-même.
let adresses = { trouver: (serveur) => serveur, noter() {} };
export const suivreAdresses = (connues) => { adresses = connues; };

// Retourne la réponse, ou null. Un serveur déplacé donne sa nouvelle adresse : elle est notée, puis la demande lui est envoyée.
async function envoyer(serveur, chemin, options, delai) {
  const reponse = await envoyerDirect(adresses.trouver(serveur), chemin, options, delai);
  const nouvelle = reponse?.status === 410 ? reponse.headers.get("Adresse-Serveur") : null;
  if (!estAdresseServeur(nouvelle) || nouvelle === adresses.trouver(serveur)) return reponse;
  await reponse.body?.cancel();
  adresses.noter(serveur, nouvelle);
  return envoyerDirect(nouvelle, chemin, options, delai);
}

// Serveurs qui ont répondu qu'ils sont déplacés, sans donner la nouvelle adresse : le propriétaire ne l'a pas encore ajoutée.
const deplaces = new Set();
export const estDeplace = (serveur) => deplaces.has(adresses.trouver(serveur));

// Un relais, comme celui de Tailscale, répond lui-même 502, 503 ou 504 quand le serveur est arrêté.
async function envoyerDirect(serveur, chemin, options, delai = 10_000) {
  // Même serveur que les notes : ws devient http, et wss devient https.
  const adresse = new URL(chemin, serveur.replace(/^ws/, "http"));
  try {
    const reponse = await fetch(adresse, { ...options, headers: { "Accept-Language": lireLangue(), ...options.headers }, signal: AbortSignal.timeout(delai) });
    if (reponse.headers.has("Serveur-Deplace")) deplaces.add(serveur);
    else deplaces.delete(serveur);
    return [502, 503, 504].includes(reponse.status) ? null : reponse;
  } catch {
    return null;
  }
}

// Vrai si le serveur répond, même à une requête sans jeton.
export async function estJoignable(serveur) {
  const reponse = await envoyer(serveur, "/", {}, 5_000);
  await reponse?.body?.cancel(); // le contenu ne sert pas
  return reponse !== null;
}

export const HORS_LIGNE = t("Hors ligne");
const REFUS = t("Accès refusé");

// Pour l'écran d'accueil. Retourne { nom, equipe, projets, autres, mandats, autresMandats }, où nom est celui de la personne, ou { erreur }. autres et autresMandats : ceux auxquels elle ne participe pas.
// refus : le serveur ne reconnaît pas le jeton. retire : la personne n'est plus membre de l'équipe, « appareil » si elle a retiré seulement cet appareil, ou « groupe » si le propriétaire a supprimé le groupe.
// expire : l'appareil n'a pas été utilisé depuis longtemps, et conserve ses copies.
// appareil : nom de cet appareil, que le serveur affiche dans la liste de ceux de la personne.
export async function demanderProjets(serveur, jeton, appareil) {
  const reponse = await demander(serveur, jeton, "/projets", undefined, appareil && { Appareil: encodeURIComponent(appareil) });
  if (!reponse) return { erreur: HORS_LIGNE };
  if (reponse.statut === 401) return { erreur: REFUS, refus: true, retire: reponse.contenu?.retire === true && (reponse.contenu.appareil ? "appareil" : true), ...(reponse.contenu?.expire === true && { expire: true }) };
  if (estGroupeSupprime(reponse)) return { erreur: REFUS, refus: true, retire: "groupe" };
  if (reponse.statut === 429) return { erreur: REFUS, refus: true }; // jeton inconnu, refusé plusieurs fois
  return reponse.statut === 200 && reponse.contenu ? reponse.contenu : { erreur: t("Liste des projets indisponible") };
}

// Pour l'ouverture d'une note, désignée par son nom ou par son identifiant : { projet, nom } ou { projet, id }.
// Retourne { id, nom }, ou { erreur }. refus : la personne n'a pas accès à la note. supprimee : la note a été supprimée.
export async function demanderNote(serveur, jeton, note) {
  const reponse = await demander(serveur, jeton, "/notes", { method: "POST", body: JSON.stringify(note) });
  if (!reponse) return { erreur: HORS_LIGNE };
  if (reponse.statut === 401 || reponse.statut === 403) return { erreur: REFUS, refus: true };
  if (reponse.statut === 200 && reponse.contenu) return reponse.contenu;
  return { erreur: reponse.contenu?.erreur ?? t("Note indisponible"), ...(reponse.statut === 410 && { supprimee: true }) };
}

// Mentions d'une note : { projet, id }. Retourne { mentions }, ou { erreur }.
export async function demanderMentions(serveur, jeton, note) {
  const reponse = await demander(serveur, jeton, "/mentions", { method: "POST", body: JSON.stringify(note) });
  if (!reponse) return { erreur: HORS_LIGNE };
  return reponse.statut === 200 && reponse.contenu ? reponse.contenu : { erreur: t("Mentions indisponibles") };
}

// Historique d'une note : { projet, id }. Retourne { versions }, de la plus récente à la plus ancienne, ou { erreur }.
export async function demanderVersions(serveur, jeton, note) {
  const reponse = await demander(serveur, jeton, "/historique", { method: "POST", body: JSON.stringify(note) });
  if (!reponse) return { erreur: HORS_LIGNE };
  return reponse.statut === 200 && reponse.contenu ? reponse.contenu : { erreur: t("Historique indisponible") };
}
// Une version d'une note : { projet, id, version }. Retourne { texte, precedent, retabli, conversations, exclusions }, ou { erreur }. retabli est absent si la personne ne peut pas la restaurer. Un serveur plus ancien n'envoie ni conversations ni exclusions.
export async function demanderVersion(serveur, jeton, demande) {
  const reponse = await demander(serveur, jeton, "/versions", { method: "POST", body: JSON.stringify(demande) });
  if (!reponse) return { erreur: HORS_LIGNE };
  return reponse.statut === 200 && reponse.contenu ? reponse.contenu : { erreur: reponse.contenu?.erreur ?? t("Version indisponible") };
}

// Commentaires d'une note : { projet, id }, et ajout ou changement d'un commentaire (voir commentaires.js du serveur). Retourne { conversations }, ou { erreur, statut }.
export const demanderCommentaires = (serveur, jeton, note) => demanderConversations(serveur, jeton, "/commentaires", note, t("Commentaires indisponibles"));
export const commenterNote = (serveur, jeton, note, demande) => demanderConversations(serveur, jeton, "/commenter", { ...note, demande }, t("Le commentaire n'est pas envoyé"));
async function demanderConversations(serveur, jeton, chemin, demande, echec) {
  const reponse = await demander(serveur, jeton, chemin, { method: "POST", body: JSON.stringify(demande) });
  if (!reponse) return { erreur: HORS_LIGNE };
  return reponse.statut === 200 && reponse.contenu?.conversations ? reponse.contenu : { erreur: reponse.contenu?.erreur ?? echec, statut: reponse.statut };
}

// Notifications de la personne, et changement de leur état : { action, conversations }, ou { action, note, date } (voir notifications.js). Retourne { notifications }, ou { erreur }.
export async function demanderNotifications(serveur, jeton, demande) {
  const reponse = await demander(serveur, jeton, "/notifications", demande && { method: "POST", body: JSON.stringify(demande) });
  if (!reponse) return { erreur: HORS_LIGNE };
  if (reponse.statut === 200 && reponse.contenu?.notifications) return reponse.contenu;
  return { erreur: reponse.contenu?.erreur ?? t("Notifications indisponibles"), ...((reponse.statut === 401 || estGroupeSupprime(reponse)) && { refus: true }) };
}

// Recherche dans les notes de la personne. Retourne { notes }, ou { erreur }, par exemple si le serveur ne connaît pas encore cette demande.
export async function demanderRecherche(serveur, jeton, recherche) {
  const reponse = await demander(serveur, jeton, "/recherche", { method: "POST", body: JSON.stringify({ recherche }) });
  if (!reponse) return { erreur: HORS_LIGNE };
  return reponse.statut === 200 && reponse.contenu?.notes ? reponse.contenu : { erreur: t("Recherche indisponible") };
}

// Crée une note : { projet, id, nom, description, numero }, où id est choisi par l'ordinateur (voir creerNote dans serveur.js).
// Retourne { id, nom }, ou { erreur }. refus : la personne n'a plus le droit de créer cette note.
export async function creerNote(serveur, jeton, note) {
  const reponse = await demander(serveur, jeton, "/creations", { method: "POST", body: JSON.stringify(note) });
  if (!reponse) return { erreur: HORS_LIGNE };
  if (reponse.statut === 200 && reponse.contenu) return reponse.contenu;
  return { erreur: reponse.contenu?.erreur ?? t("La note n'est pas créée"), refus: reponse.statut === 403 };
}

async function creerEspace(serveur, jeton, chemin, demande) {
  const reponse = await demander(serveur, jeton, chemin, { method: "POST", body: JSON.stringify(demande) });
  if (!reponse) return { erreur: t("Le serveur est nécessaire pour créer cette note.") };
  if (reponse.statut === 200 && reponse.contenu?.projet) return reponse.contenu;
  return { erreur: reponse.contenu?.erreur ?? t("La note n'est pas créée : le serveur doit être mis à jour.") };
}
// Crée un projet ou un mandat : { id, nom, texte, responsable }, où id est celui de la note principale, choisi par l'ordinateur. responsable : facultatif, identifiant d'un membre, sinon la personne. Retourne { projet }, ou { erreur }.
export const creerProjet = (serveur, jeton, demande) => creerEspace(serveur, jeton, "/creations-projets", demande);
export const creerMandat = (serveur, jeton, demande) => creerEspace(serveur, jeton, "/creations-mandats", demande);

// Partage d'une note personnelle avec des membres de l'équipe : { id, type, nom, texte, niveau, participants }. Le serveur la conserve ensuite, sous le même identifiant.
// Retourne { projet, nom }, où projet est l'espace de la note et nom contient son dossier, ou { erreur }.
export async function partagerNote(serveur, jeton, demande) {
  const reponse = await demander(serveur, jeton, "/notes-partagees", { method: "POST", body: JSON.stringify(demande) });
  if (!reponse) return { erreur: t("La note n'est pas partagée : le serveur ne répond pas.") };
  if (reponse.statut === 200 && reponse.contenu) return reponse.contenu;
  return { erreur: reponse.contenu?.erreur ?? t("La note n'est pas partagée : le serveur doit être mis à jour.") };
}

// Fusionne deux notes : { projet, id, cible }. Le texte de la première va à la fin de l'autre. Retourne un message si le serveur refuse.
export async function fusionnerNotes(serveur, jeton, notes) {
  const reponse = await demander(serveur, jeton, "/fusions", { method: "POST", body: JSON.stringify(notes) });
  if (!reponse) return HORS_LIGNE;
  if (reponse.statut !== 200) return reponse.contenu?.erreur ?? t("Les notes n'ont pas été fusionnées.");
}

// Supprime une note : { projet, id }, ou un projet ou un mandat entier : { projet, entier: true, notes }, où notes est la liste des notes supprimées avec lui. Le serveur le conserve pendant le délai de restauration. Retourne un message en cas d'échec.
// Un serveur d'une version antérieure répond sans contenu à une demande qu'il ne connaît pas.
export async function supprimerNote(serveur, jeton, note) {
  const reponse = await demander(serveur, jeton, "/suppressions", { method: "POST", body: JSON.stringify(note) });
  if (!reponse) return HORS_LIGNE;
  if (!reponse.contenu) return t("La note n'est pas supprimée : le serveur doit être mis à jour.");
  if (reponse.statut !== 200) return reponse.contenu.erreur ?? t("La note n'est pas supprimée");
}

// Place une ressource partagée dans un projet ou un mandat : { projet, id, cible, titre }. Retourne { id, nom }, ou { erreur }.
export async function associerNote(serveur, jeton, demande) {
  const reponse = await demander(serveur, jeton, "/associations", { method: "POST", body: JSON.stringify(demande) });
  if (!reponse) return { erreur: HORS_LIGNE };
  if (reponse.statut === 200 && reponse.contenu) return reponse.contenu;
  return { erreur: reponse.contenu?.erreur ?? t("La note n'est pas associée : le serveur doit être mis à jour.") };
}

// Supprime définitivement une note, un projet ou un mandat déjà supprimé. note : comme pour supprimerNote. Retourne un message en cas d'échec.
export async function effacerNote(serveur, jeton, note) {
  const reponse = await demander(serveur, jeton, "/effacements", { method: "POST", body: JSON.stringify(note) });
  if (!reponse) return HORS_LIGNE;
  if (!reponse.contenu) return t("La note n'est pas supprimée définitivement : le serveur doit être mis à jour.");
  if (reponse.statut !== 200) return reponse.contenu.erreur ?? t("La note n'est pas supprimée définitivement");
}

// Restaure une note, un projet ou un mandat supprimé. note : comme pour supprimerNote. Retourne { id, nom }, sans id pour un projet, ou { erreur }. nom : avec un numéro si le titre est pris. projet : la nouvelle place d'une note restaurée sans son projet, parmi les ressources.
export async function restaurerNote(serveur, jeton, note) {
  const reponse = await demander(serveur, jeton, "/restaurations", { method: "POST", body: JSON.stringify(note) });
  if (!reponse) return { erreur: HORS_LIGNE };
  if (!reponse.contenu) return { erreur: t("La note n'est pas restaurée : le serveur doit être mis à jour.") };
  return reponse.statut === 200 ? reponse.contenu : { erreur: reponse.contenu.erreur ?? t("La note n'est pas restaurée") };
}

// Modifie l'équipe : { nom }. Retourne un message si le serveur refuse.
export const modifierEquipe = (serveur, jeton, equipe) => modifier(serveur, jeton, "/equipe", equipe, t("Le groupe n'est pas modifié"));
// Modifie les champs, les états et les priorités de l'équipe : { avant, reglages, niveaux, occupes } (voir changerListes, serveur.js). Retourne un message si le serveur refuse.
export const modifierReglages = (serveur, jeton, demande) => modifier(serveur, jeton, "/reglages-equipe", demande, t("Les réglages ne sont pas modifiés"));
// Nombre de projets et de mandats qui emploient chaque champ, état et priorité, et nombre de notes de chaque espace ajouté (voir compterUsages, serveur.js), ou undefined si le serveur ne répond pas : l'aperçu d'une importation est alors sans nombre.
export async function demanderUsages(serveur, jeton) {
  const reponse = await demander(serveur, jeton, "/usages");
  return reponse?.statut === 200 ? reponse.contenu ?? undefined : undefined;
}
// Donne un rôle à un membre : { id, role }, où role est « proprietaire », « administrateur » ou « membre ». Retourne un message si le serveur refuse.
export const modifierRole = (serveur, jeton, demande) => modifier(serveur, jeton, "/roles", demande, t("Le rôle n'est pas modifié"));
// Choisit la politique de partage des nouvelles notes d'un type : { type, niveau } (voir visibilite.js). Retourne un message si le serveur refuse.
export const modifierVisibilite = (serveur, jeton, demande) => modifier(serveur, jeton, "/visibilites", demande, t("Le niveau d'accès par défaut n'est pas modifié"));
// Choisit celle d'un projet ou d'un mandat : { projet, niveau }.
export const modifierVisibiliteProjet = (serveur, jeton, demande) => modifier(serveur, jeton, "/visibilites-projets", demande, t("Le partage n'est pas modifié"));
// Envoie la copie d'une note personnelle visible : { source, type, niveau, nom, texte }, ou sa seule source avec le niveau « invisible » pour la retirer. Retourne un message en cas d'échec.
export const envoyerVisible = (serveur, jeton, demande) => modifier(serveur, jeton, "/visibles", demande, t("Le partage n'est pas modifié"));
// Notes personnelles synchronisées de la personne (voir synchronisation.js). Chacune retourne le contenu de la réponse, ou { erreur }.
async function demanderPersonnelles(serveur, jeton, chemin, demande) {
  const reponse = await demander(serveur, jeton, chemin, demande && { method: "POST", body: JSON.stringify(demande) });
  if (!reponse) return { erreur: HORS_LIGNE };
  if (reponse.statut === 200 && reponse.contenu) return reponse.contenu;
  if (reponse.statut >= 500) return { erreur: t("Erreur du serveur") }; // affichée dans « Activité ». Le journal du serveur en donne la cause
  return { erreur: reponse.contenu?.erreur ?? t("Notes indisponibles"), ...(reponse.statut === 409 && { change: true }) };
}
export const demanderSynchronisation = (serveur, jeton) => ({
  lister: () => demanderPersonnelles(serveur, jeton, "/personnelles"),
  lire: (id) => demanderPersonnelles(serveur, jeton, "/lectures-personnelles", { id }),
  ecrire: (note) => demanderPersonnelles(serveur, jeton, "/personnelles", note),
  listerAnnexes: (id) => demanderPersonnelles(serveur, jeton, "/annexes", { id }),
  lireAnnexe: (annexe) => demanderPersonnelles(serveur, jeton, "/lectures-annexes", annexe),
  ecrireAnnexe: (annexe) => demanderPersonnelles(serveur, jeton, "/envois-annexes", annexe),
});
// Applique les notes à synchroniser : { choix, precedent }, voir personnelles.js. Retourne un message en cas d'échec.
export const reglerSynchronisation = (serveur, jeton, demande) => modifier(serveur, jeton, "/synchronisations", demande, t("La synchronisation n'est pas modifiée"));
// Retire un membre : { id }. Retourne un message si le serveur refuse.
export const retirerMembre = (serveur, jeton, membre) => modifier(serveur, jeton, "/retraits", membre, t("Le membre n'est pas retiré"));

// La personne quitte le groupe. Retourne un message si le serveur refuse.
export const quitterGroupe = (serveur, jeton) => modifier(serveur, jeton, "/departs", {}, t("Vous n'avez pas quitté le groupe"));
const estGroupeSupprime = ({ statut, contenu }) => statut === 410 && contenu?.groupeSupprime === true;
// Supprime le groupe et ses données sur le serveur. nom : celui du groupe. Retourne un message si le serveur refuse. Si la réponse s'est perdue, la même demande réussit de nouveau.
export async function supprimerGroupe(serveur, jeton, nom) {
  const reponse = await envoyer(serveur, "/suppression-groupe", { method: "POST", headers: { Authorization: `Bearer ${jeton}` }, body: JSON.stringify({ nom }) }, DELAI_DEPLACEMENT);
  if (!reponse) return HORS_LIGNE;
  const contenu = await reponse.json().catch(() => null);
  return reponse.status === 200 || estGroupeSupprime({ statut: reponse.status, contenu }) ? undefined : contenu?.erreur ?? t("Le groupe n'est pas supprimé");
}
// Appareils de la personne (voir changerAppareils, serveur.js). Retourne { appareils }, { code, expire } ou {}, selon l'action, ou { erreur }. Un serveur plus ancien répond sans contenu.
export async function changerAppareils(serveur, jeton, demande) {
  const reponse = await demander(serveur, jeton, "/appareils", { method: "POST", body: JSON.stringify(demande) });
  if (!reponse) return { erreur: HORS_LIGNE };
  return reponse.statut === 200 && reponse.contenu ? reponse.contenu : { erreur: reponse.contenu?.erreur ?? t("L'appareil n'est pas modifié") };
}

// Donne au serveur les parties publiques de la clé de récupération (voir recuperation.js). Retourne un message si le serveur refuse.
export const modifierRecuperation = (serveur, jeton, publiques) => modifier(serveur, jeton, "/recuperation", publiques, t("La clé n'est pas créée"));
// Inscrit les clés publiques de la personne, ou les attestations du propriétaire (voir changerCles, serveur.js). Retourne un message si le serveur refuse.
export const modifierCles = (serveur, jeton, demande) => modifier(serveur, jeton, "/cles", demande, t("Les clés du membre ne sont pas inscrites"));
// Accès au groupe avec cette clé, sans jeton (voir reprendreAcces, serveur.js). La demande va à l'adresse que la personne a écrite, jamais à une autre. Retourne { defi } ou { groupe }, selon l'action, ou { erreur }.
export async function reprendreAcces(serveur, demande) {
  const reponse = await envoyerDirect(serveur, "/reprises", { method: "POST", body: JSON.stringify(demande) });
  if (!reponse) return { erreur: t("Le serveur du groupe ne répond pas. Vérifiez l'adresse.") };
  const contenu = await reponse.json().catch(() => null);
  return reponse.status === 200 && contenu ? contenu : { erreur: contenu?.erreur ?? t("Aucun serveur Portulan à jour ne répond à cette adresse.") };
}

// Change les invitations de l'équipe (voir changerInvitations, serveur.js). Retourne { code, expire, chiffre } si l'action donne un lien, {} sinon, ou { erreur }.
export async function changerInvitations(serveur, jeton, demande) {
  const reponse = await demander(serveur, jeton, "/invitations", { method: "POST", body: JSON.stringify(demande) });
  if (!reponse) return { erreur: HORS_LIGNE };
  return reponse.statut === 200 && reponse.contenu ? reponse.contenu : { erreur: reponse.contenu?.erreur ?? t("L'invitation n'est pas modifiée") };
}
// Requêtes d'une personne invitée, dont le code tient lieu de jeton. Retourne { groupe, auteur, nom, estExpiree, chiffre }, ou { erreur }.
export async function demanderInvitation(serveur, code) {
  const reponse = await demander(serveur, "", "/invitation", { method: "POST", body: JSON.stringify({ code }) });
  if (!reponse) return { erreur: URL.parse(serveur)?.hostname.endsWith(".ts.net") ? t("Le serveur du groupe ne répond pas. Si vous avez aussi reçu un lien de Tailscale, ouvrez-le et connectez Tailscale, puis réessayez.") : t("Le serveur du groupe ne répond pas. Réessayez plus tard.") };
  return reponse.statut === 200 && reponse.contenu ? reponse.contenu : { erreur: reponse.contenu?.erreur ?? t("Invitation indisponible") };
}
// Vrai si un serveur de Portulan répond à cette adresse. Aucun jeton n'est transmis : l'adresse est peut-être celle d'un autre site.
export async function repond(serveur) {
  const reponse = await demander(serveur, "", "/invitation", { method: "POST", body: "{}" });
  return reponse?.statut === 404 && typeof reponse.contenu?.erreur === "string";
}
// demande : { code, nom, jeton }, où jeton est créé par cet appareil. Retourne un message si le serveur refuse.
export const accepterInvitation = (serveur, demande) => modifier(serveur, "", "/adhesions", demande, t("Vous n'avez pas rejoint le groupe"));
// Modifie le profil de la personne : { fonction, unite, organisation, courriel, presentation }. Retourne un message si le serveur refuse.
export const modifierProfil = (serveur, jeton, profil) => modifier(serveur, jeton, "/profils", profil, t("Le profil n'est pas modifié"));
// Attribue une valeur à un membre : { id, valeur }, vide pour la retirer. Retourne un message si le serveur refuse.
export const attribuerValeur = (serveur, jeton, demande) => modifier(serveur, jeton, "/attributions", demande, t("Le membre n'est pas modifié"));
// Remplace la photo de la personne : { photo }, null pour la retirer. Retourne un message si le serveur refuse.
export const modifierPhoto = (serveur, jeton, demande) => modifier(serveur, jeton, "/photos", demande, t("La photo n'est pas modifiée"));
// Modifie les accès d'un projet : { projet, personnes, droit }, où personnes contient des identifiants. droit : null pour un retrait. Retourne un message si le serveur refuse.
export const modifierAcces = (serveur, jeton, acces) => modifier(serveur, jeton, "/acces", acces, t("Les accès ne sont pas modifiés"));
// Nomme le responsable d'un projet : { projet, responsable }. Retourne un message si le serveur refuse.
export const nommerResponsable = (serveur, jeton, demande) => modifier(serveur, jeton, "/responsables", demande, t("Le responsable n'est pas modifié"));
// Remplace le texte d'une note par celui d'une version : { projet, id, version }, ou { projet, id, texte, exclusions } si seul l'appareil a la version. Retourne un message si le serveur refuse.
export const retablirVersion = (serveur, jeton, demande) => modifier(serveur, jeton, "/retablissements", demande, t("La version n'est pas restaurée"));
// Classe un projet dans des mandats : { projet, ajouts, retraits }, où ajouts et retraits contiennent des identifiants de mandats. Retourne un message si le serveur refuse.
export const classerProjet = (serveur, jeton, demande) => modifier(serveur, jeton, "/classements", demande, t("La note n'est pas classée"));
async function modifier(serveur, jeton, chemin, demande, echec) {
  const reponse = await demander(serveur, jeton, chemin, { method: "POST", body: JSON.stringify(demande) });
  if (!reponse) return HORS_LIGNE;
  if (reponse.statut !== 200) return reponse.contenu?.erreur ?? echec;
}

// Renomme une note : { projet, id, nom, description }, où description est facultative. Retourne un message si le serveur refuse.
export async function renommerNote(serveur, jeton, note) {
  const reponse = await demander(serveur, jeton, "/noms", { method: "POST", body: JSON.stringify(note) });
  if (!reponse) return HORS_LIGNE;
  if (reponse.statut !== 200) return reponse.contenu?.erreur ?? t("Le titre n'est pas modifié");
}

// Sauvegarde du serveur, pour le propriétaire (voir copie-serveur.js). Retourne { erreur, estCoupee } si le serveur refuse ou ne répond pas.
export async function demanderSauvegarde(serveur, jeton, demande) {
  const reponse = await envoyer(serveur, "/sauvegardes", { method: "POST", headers: { Authorization: `Bearer ${jeton}` }, body: JSON.stringify(demande) }, 60_000); // le serveur peut créer une archive avant de répondre
  if (!reponse) return { erreur: HORS_LIGNE, estCoupee: true };
  const contenu = await reponse.json().catch(() => null);
  return reponse.status === 200 && contenu ? contenu : { erreur: contenu?.erreur ?? t("Ce serveur doit être mis à jour.") };
}

// --- Déplacement du groupe (voir deplacer-groupe.js) : ces demandes vont à l'adresse donnée, même si le serveur est déplacé ---

const DELAI_DEPLACEMENT = 60_000; // l'ancien serveur calcule l'empreinte de tous ses fichiers
// Retourne le contenu de la réponse, ou { erreur, estCoupee }, où estCoupee est vrai si le serveur n'a pas répondu.
async function demanderDirect(serveur, chemin, demande, entetes) {
  const reponse = await envoyerDirect(serveur, chemin, { method: "POST", headers: entetes, body: JSON.stringify(demande) }, DELAI_DEPLACEMENT);
  if (!reponse) return { erreur: t("Le serveur ne répond pas. Le groupe n'est pas déplacé."), estCoupee: true };
  const contenu = await reponse.json().catch(() => null);
  return reponse.status === 200 && contenu ? contenu : { erreur: contenu?.erreur ?? t("Ce serveur doit être mis à jour. Le groupe n'est pas déplacé.") };
}
export const demanderDeplacement = (serveur, jeton, demande) => demanderDirect(serveur, "/deplacements", demande, { Authorization: `Bearer ${jeton}` });
export const envoyerReception = (serveur, demande) => demanderDirect(serveur, "/receptions", demande);
// Vrai si le serveur connaît ce jeton, faux s'il le refuse, undefined s'il ne répond pas.
export async function reconnait(serveur, jeton) {
  const reponse = await envoyerDirect(serveur, "/projets", { headers: { Authorization: `Bearer ${jeton}` } });
  await reponse?.body?.cancel();
  return reponse ? reponse.status === 200 : undefined;
}
