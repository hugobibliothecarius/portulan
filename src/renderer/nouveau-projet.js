// Formulaire « Ajouter un projet ». Le serveur crée le projet.
import { lireLangue, t } from "../shared/langue.js";
import { estDate } from "../shared/suivi.js";
import { adresserProjet } from "../shared/adresses.js";
import { preparerCreation } from "./champs-creation.js";
import { creerChampEquipe, creerChampMandat, ecrireChamp, enLignes, verifierChamp } from "./champs-equipe.js";
import { ajouterFiches, lireNoms } from "./champs-noms.js";
import { ouvrirFormulaire } from "./formulaire.js";
import { preparerIntegrations } from "./integrations-creation.js";
import { composerProjet, joindreCorps } from "../shared/modification.js";
import { estPresent, listerChampsCreation, nommerChamp } from "../shared/listes-equipe.js";
import { estMandatClos, estMandatLocal, estMandatModifiable, reunirMandats } from "../shared/mandats-liste.js";
import { dessinerPriorite } from "./commun.js";
import { listerNumeros, nommerPriorite } from "./priorites.js";
import { AJOUTER } from "../shared/verbes.js";

// titre : proposé dans le formulaire. surCreation(titre, projet) : facultatif, remplace l'ouverture du projet.
// page : facultative, { corps, motsCles } d'une page de OneNote, que la note du projet contiendra.
// personne : nom de celle qui crée le projet.
// intitule : titre du formulaire. bouton : libellé du bouton principal. effets : facultatifs, conséquences affichées (voir ouvrirFormulaire) au-dessus des boutons.
// avecMandat : faux si le projet est créé à partir d'un mandat, qui le classe lui-même.
const FOURNIS = ["responsable", "attribution", "etat", "echeance", "priorite"]; // le mandat les suit
export async function ouvrirNouveauProjet(ancre, personne, { titre = "", surCreation, page = {}, intitule = t("Ajouter un projet"), bouton = AJOUTER, effets = () => [], avecMandat = true } = {}) {
  const noms = await lireNoms();
  const mandats = avecMandat ? await lireMandats() : [];
  let definis = [];
  let champs = [];
  const creation = await preparerCreation("projets", () => {
    definis = listerChampsCreation();
    champs = definis.map((champ) => creerChampEquipe(champ, [], noms));
    return {
      ...(estPresent("projets", "echeance") && { echeance: { nom: "echeance", libelle: nommerChamp("projets", "echeance"), type: "date" } }),
      ...(estPresent("projets", "priorite") && { priorite: {
        nom: "priorite", libelle: nommerChamp("projets", "priorite"), type: "choix",
        options: ["", ...listerNumeros()].map((numero) => ({ valeur: String(numero), titre: numero && nommerPriorite(numero), contenu: numero && dessinerPriorite(numero) })),
      } }),
      ...Object.fromEntries(definis.map(({ cle }, rang) => [cle, champs[rang]])),
    };
  });
  const rangMandat = creation.champs.findLastIndex(({ nom }) => FOURNIS.includes(nom)) + 1;
  const integrations = await preparerIntegrations(true);
  const id = crypto.randomUUID(); // une demande envoyée deux fois ne crée qu'un projet
  ouvrirFormulaire({
    ancre,
    titre: intitule,
    effets: (saisie) => [...creation.effets(saisie), ...effets()],
    bouton,
    champs: [
      { nom: "titre", libelle: t("Titre"), valeur: titre, requis: true },
      ...creation.champs.toSpliced(rangMandat, 0, ...(mandats.length > 0 ? [creerChampMandat(mandats)] : [])),
      ...integrations.champs,
    ],
    async enregistrer(saisie) {
      if (saisie.echeance && !estDate(saisie.echeance)) return t("Format attendu : AAAA-MM-JJ, par exemple 2027-01-29");
      const refus = definis.map((champ) => verifierChamp(champ, enLignes(saisie[champ.cle] ?? ""))).find(Boolean) ?? await integrations.verifier(saisie);
      if (refus) return refus;
      const { responsable, nomResponsable = personne, attribution, etat } = creation.lire(saisie);
      const texte = definis.reduce((note, champ) => ecrireChamp(note, champ, [], saisie[champ.cle]), composerProjet({ ...saisie, attribution, etat }, nomResponsable));
      const { projet, erreur } = await window.pont.creerProjet({ id, nom: saisie.titre, texte: joindreCorps(texte, page), responsable });
      if (erreur !== undefined) return erreur;
      for (const champ of champs.filter(({ estOrganisation }) => estOrganisation)) await ajouterFiches(noms, champ, enLignes(saisie[champ.nom]));
      const choisis = enLignes(saisie.mandat ?? "");
      if (choisis.length > 0) {
        const ajouts = mandats.filter((mandat) => choisis.includes(mandat.id) && !estMandatLocal(mandat)).map(({ source }) => source.id);
        const refusClassement = await window.pont.classer({ projet, nom: saisie.titre, choisis, ajouts, retraits: [] });
        if (refusClassement) return refusClassement; // le projet existe : une nouvelle demande reprend seulement le classement
      }
      await integrations.creer(saisie, { projet }, !surCreation);
      if (surCreation) return surCreation(saisie.titre, projet);
      window.location.href = adresserProjet(projet);
    },
  });
}

// Mandats où la personne peut classer un nouveau projet.
async function lireMandats() {
  const [liste, espace] = await Promise.all([window.pont.liste(), window.pont.lireEspace()]);
  return reunirMandats(liste, espace).filter((mandat) => estMandatModifiable(mandat) && !estMandatClos(mandat))
    .map((mandat) => ({ ...mandat, estChoisi: false })).sort((a, b) => a.titre.localeCompare(b.titre, lireLangue()));
}
