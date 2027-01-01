// Accès au serveur, choisi par le propriétaire sur l'appareil qui l'héberge : réseau privé virtuel ou Internet, avec Tailscale, ou domaine personnalisé (voir tailscale.js du serveur).
import { estAnglais, t } from "../shared/langue.js";
import { estHorsLigne, signalerCommande } from "./banniere.js";
import { creer } from "./commun.js";
import { ouvrirChoix, ouvrirFormulaire } from "./formulaire.js";
import { afficherAdresse, trouverSorte } from "../shared/lien-invitation.js";
import { creerValeurCommandee, creerValeurReglable } from "./tableau-reglages.js";
import { REESSAYER } from "../shared/verbes.js";

const ACCES = t("Accès");
// Titres et descriptions des guides visuels du site : les mêmes mots partout.
const AUCUN = t("Aucun");
const PRIVE = t("Réseau privé virtuel");
const INTERNET = t("Internet");
const DOMAINE = t("Domaine personnalisé");
const DESCRIPTIONS = { privee: t("Accès à distance à un réseau chiffré."), publique: t("Accès à distance à un serveur exposé sur Internet."), autre: t("Accès à distance à un serveur hébergé.") };
const DOCUMENTATION = `https://github.com/portulan-org/portulan/blob/main/${estAnglais() ? "docs/server.md#server-url" : "docs/fr/serveur.md#adresse-url-du-serveur"}`;
const GUIDES = estAnglais()
  ? { privee: "access-virtual-private-network", publique: "access-internet", autre: "access-custom-domain" }
  : { privee: "fr/acces-reseau-prive-virtuel", publique: "fr/acces-internet", autre: "fr/acces-domaine-personnalise" };
const TELECHARGEMENT = "https://tailscale.com/download";

const nommerSorte = (sorte) => ({ privee: PRIVE, publique: INTERNET, autre: DOMAINE, aucune: AUCUN, inconnue: t("Accès non vérifié") })[sorte];

// Dernière ligne d'une fenêtre : la page du site qui décrit ce type d'accès par un schéma.
function creerLienGuide(sorte) {
  const lien = creer("a", "", t("En savoir plus sur l'accès à distance"));
  lien.href = `https://portulan.org/${GUIDES[sorte]}.html`;
  lien.addEventListener("click", async (evenement) => {
    evenement.preventDefault();
    signalerCommande(await window.pont.ouvrirAdresse(lien.href));
  });
  return { texte: [lien] };
}

const MOTIFS = { absent: t("Tailscale n'est pas installé sur cet appareil."), deconnecte: t("Tailscale n'est pas connecté sur cet appareil.") };
// Sans Tailscale, la fenêtre dit quoi faire. suivre(tailscale) : ouvre la suite, quand Tailscale est connecté.
const ouvrirPreparation = (ancre, titre, etat, suivre) => ouvrirFormulaire({
  ancre, titre, champs: [],
  bouton: etat === "absent" ? t("Télécharger Tailscale") : REESSAYER,
  effets: () => [
    { signe: "avertissement", texte: [MOTIFS[etat]] },
    { texte: [etat === "absent" ? t("Installez Tailscale et connectez-vous à votre compte, puis choisissez de nouveau cet accès.") : t("Ouvrez Tailscale et connectez-vous à votre compte, puis réessayez.")] },
  ],
  async enregistrer() {
    if (etat === "absent") return window.pont.ouvrirAdresse(TELECHARGEMENT);
    const actuel = await window.pont.lireTailscale();
    if (actuel?.etat !== "connecte") return MOTIFS.deconnecte;
    suivre(actuel);
    return undefined;
  },
});

// terminer(refus) : affiche de nouveau la page s'il n'y a aucun refus, puis le retourne. revenir : la même fonction, pour une annulation.
function ouvrirActivation(ancre, demande) {
  const { estPublique, sorte, aMembres, tailscale, terminer, revenir = terminer } = demande;
  const titre = estPublique ? t("Activer l'accès par Internet") : t("Activer l'accès par réseau privé virtuel");
  if (tailscale.etat !== "connecte") return ouvrirPreparation(ancre, titre, tailscale.etat, (actuel) => ouvrirActivation(ancre, { ...demande, tailscale: actuel }));
  ouvrirFormulaire({
    ancre, titre, champs: [],
    bouton: t("Activer"),
    effets: () => [
      { texte: [estPublique ? DESCRIPTIONS.publique : DESCRIPTIONS.privee] },
      ...(!estPublique && sorte === "publique" && aMembres ? [{ texte: [t("Les membres sans Tailscale n'auront plus accès au groupe.")] }] : []),
      ...(sorte === "autre" ? [{ texte: [t("Les prochaines invitations contiendront la nouvelle adresse URL. L'adresse URL actuelle n'est pas modifiée.")] }] : []),
      creerLienGuide(estPublique ? "publique" : "privee"),
    ],
    enregistrer: async () => terminer(await window.pont.activerAdresse(estPublique)),
    patience: t("Activation en cours. La première fois, elle peut durer quelques minutes."),
    surAnnulation: async () => signalerCommande(await revenir(await window.pont.annulerAdresse())),
  });
}
const ouvrirDomaine = (ancre, { adresse, sorte, tailscale, terminer }) => ouvrirFormulaire({
  ancre,
  titre: t("Utiliser un domaine personnalisé"),
  champs: [{ nom: "adresse", libelle: t("Adresse URL"), requis: true, indication: "https://", valeur: sorte === "autre" ? afficherAdresse(adresse) : "" }],
  effets: () => [
    { texte: [DESCRIPTIONS.autre] },
    ...(tailscale.adresse ? [{ texte: [t("Les prochaines invitations contiendront cette adresse URL. Celle de Tailscale demeure active.")] }] : []),
    creerLienGuide("autre"),
  ],
  enregistrer: async ({ adresse: choisie }) => terminer(await window.pont.modifierEquipe({ adresse: choisie })),
});
const ouvrirRetrait = (ancre, { terminer }) => ouvrirFormulaire({
  ancre,
  titre: t("Retirer l'accès à distance"),
  bouton: t("Retirer"),
  danger: true,
  champs: [],
  effets: () => [{ texte: [t("Le serveur sera accessible seulement sur cet appareil.")] }],
  enregistrer: async () => terminer(await window.pont.desactiverAdresse()),
});

// Invitation dans un groupe sans accès à distance : la personne choisit un accès et l'active, puis suivre() ouvre l'invitation. etat : voir creerAdresse.
export function ouvrirChoixAcces(ancre, etat, suivre) {
  const terminer = async (refus) => {
    const reponse = await etat.terminer(refus);
    if (!reponse) suivre();
    return reponse;
  };
  ouvrirFormulaire({
    ancre,
    titre: t("Inviter un membre"),
    bouton: t("Continuer"),
    champs: [{
      nom: "acces", libelle: t("Accès au serveur"), type: "choix", requis: true, valeur: "privee",
      options: [{ valeur: "privee", titre: PRIVE }, { valeur: "publique", titre: INTERNET }, { valeur: "autre", titre: DOMAINE }],
      preciser: ({ acces }) => [{ texte: [DESCRIPTIONS[acces]] }],
    }],
    enregistrer({ acces }) {
      const suite = { ...etat, sorte: "aucune", terminer, revenir: etat.terminer };
      if (acces === "autre") ouvrirDomaine(ancre, suite);
      else ouvrirActivation(ancre, { ...suite, estPublique: acces === "publique" });
    },
  });
}

// Valeur de la rangée « Accès ». etat : { adresse, tailscale, aMembres, terminer }.
export function creerAdresse(etat) {
  const sorte = trouverSorte(etat.adresse, etat.tailscale);
  const suite = { ...etat, sorte };
  const bouton = creerValeurReglable(nommerSorte(sorte));
  bouton.id = "choix-adresse";
  bouton.ariaLabel = t`Accès\u00a0: ${nommerSorte(sorte)}`;
  bouton.ariaHasPopup = "true";
  bouton.addEventListener("click", () => ouvrirChoix(bouton, ACCES, [
    { contenu: [AUCUN], precision: t("Vous seulement."), actif: sorte === "aucune", choisir: () => sorte === "aucune" || ouvrirRetrait(bouton, suite) },
    { contenu: [PRIVE], precision: DESCRIPTIONS.privee, actif: sorte === "privee", choisir: () => ouvrirActivation(bouton, { ...suite, estPublique: false }) },
    { contenu: [INTERNET], precision: DESCRIPTIONS.publique, actif: sorte === "publique", choisir: () => ouvrirActivation(bouton, { ...suite, estPublique: true }) },
    { contenu: [DOMAINE], precision: DESCRIPTIONS.autre, actif: sorte === "autre", separe: true, choisir: () => ouvrirDomaine(bouton, suite) },
  ].map((choix) => ({ ...choix, inactif: estHorsLigne() }))));
  const contenu = creer("div", "");
  const valeur = creer("div", ""); // le bouton conserve la largeur de son texte
  valeur.append(bouton);
  contenu.append(creerValeurCommandee(valeur, ACCES, [{ titre: t("Consulter le guide"), executer: async () => signalerCommande(await window.pont.ouvrirAdresse(DOCUMENTATION)) }]));
  const detailler = (texte) => contenu.append(creer("div", "detail-erreur", texte));
  const affichee = etat.adresse || etat.tailscale.adresse;
  if (affichee) detailler(afficherAdresse(affichee));
  if (sorte === "publique" && affichee !== etat.tailscale.adresse) detailler(t`${afficherAdresse(etat.tailscale.adresse)} est aussi accessible par Internet.`);
  if (sorte === "inconnue") detailler(MOTIFS[etat.tailscale.etat]);
  return contenu;
}
