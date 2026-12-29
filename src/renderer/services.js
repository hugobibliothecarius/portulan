// Services reliés à Portulan : OneDrive, iCloud Drive, Things et GitHub. « Réglages », « Emplacements » et les fenêtres d'ajout les activent de la même façon.

export const PARCOURIR = "Parcourir"; // un autre dossier, dans la fenêtre du système

// titre : nom du service. absence : motif d'un service sans dossier sur l'appareil. lire(), activer(reglages) et desactiver() : fonctions de la page vers le processus principal.
// choisirDossier : fenêtre du système. completer(etat) : facultatif, réglages à demander à un autre logiciel avant une activation, ou { erreur }.
export const SERVICES = {
  onedrive: {
    titre: "OneDrive", absence: "Aucun dossier OneDrive d'une organisation n'est synchronisé sur cet appareil",
    lire: () => window.pont.lireOneDrive(), activer: (reglages) => window.pont.activerOneDrive(reglages), desactiver: () => window.pont.desactiverOneDrive(), choisirDossier: () => window.pont.choisirDossierOneDrive(),
  },
  icloud: {
    titre: "iCloud Drive", absence: "Aucun dossier iCloud Drive n'est synchronisé sur cet appareil",
    lire: () => window.pont.lireICloud(), activer: (reglages) => window.pont.activerICloud(reglages), desactiver: () => window.pont.desactiverICloud(), choisirDossier: () => window.pont.choisirDossierICloud(),
  },
  things: { titre: "Things", lire: () => window.pont.lireThings(), activer: () => window.pont.activerThings(true), desactiver: () => window.pont.activerThings(false) },
  github: {
    titre: "GitHub",
    lire: () => window.pont.lireGitHub(), activer: (reglages) => window.pont.activerGitHub(reglages), desactiver: () => window.pont.desactiverGitHub(), choisirDossier: () => window.pont.choisirDossierGitHub(),
    completer: () => window.pont.lireCompteGitHub(), // le compte de gh. S'il n'est pas connecté, rien n'est activé
  },
};
const estActive = (etat) => etat.estActif ?? Boolean(etat.dossier);
const lireAbsence = (service, etat) => etat.absence ?? (etat.offerts?.length > 0 ? "" : SERVICES[service].absence);

// Active un service, s'il ne l'est pas, sans rien demander : les réglages d'avant une désactivation sont repris, sinon le premier dossier trouvé sert. Ils changent dans « Réglages ».
// La fenêtre du système s'ouvre seulement si aucun dossier n'est trouvé. Retourne un message, ou une chaîne vide.
export async function activerService(service) {
  const { activer, completer, choisirDossier } = SERVICES[service];
  const etat = await SERVICES[service].lire();
  if (estActive(etat)) return "";
  const { erreur, ...reglages } = await completer?.(etat) ?? {};
  if (erreur) return erreur;
  if (etat.precedent && await activer(etat.precedent) === "") return "";
  const dossier = etat.offerts?.[0]?.dossier ?? (await choisirDossier?.())?.dossier;
  return activer({ ...reglages, dossier, adresse: etat.precedent?.adresse, visibilite: etat.precedent?.visibilite });
}

// Service dans une fenêtre qui l'offre, activé ou non. Retourne { service, titre, estActif, absence, option }.
// absence : motif d'un service qui ne peut pas être activé sur cet appareil. option : ligne d'un champ « cases » (voir formulaire.js).
export async function preparerService(service) {
  const etat = await SERVICES[service].lire();
  const [{ titre }, absence] = [SERVICES[service], lireAbsence(service, etat)];
  return { service, titre, estActif: estActive(etat), absence, option: { nom: service, libelle: titre, inactif: absence } };
}
// Active les services choisis, dans l'ordre, jusqu'au premier refus. Retourne un message, ou une chaîne vide.
export async function activerServices(services) {
  for (const { service, titre } of services) {
    const refus = await activerService(service);
    if (refus) return `${titre}\u00a0: ${refus}`;
  }
  return "";
}
// Service coché à l'ouverture : le premier déjà activé, sinon le premier qui peut l'être.
export const choisirPremier = (services) => (services.find(({ estActif }) => estActif) ?? services[0])?.service;
