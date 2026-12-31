// Section « Applications connectées » d'une fenêtre d'ajout : une case par service, décochée au départ. Elle est repliée à l'ouverture, et absente si aucun de ses services n'est activé. Dès qu'un service l'est, les autres peuvent l'être ici. Le processus principal crée ce qui est coché, une fois la note créée.
import { t } from "../shared/langue.js";
import { annoncerRefus, signalerCommande } from "./banniere.js";
import { AUCUN_NUAGE, INFONUAGIQUE } from "../shared/libelles.js";
import { activerServices, choisirPremier, preparerService } from "./services.js";

const NUAGE = "infonuagique";
const NUAGES = ["onedrive", "icloud"];

// avecProjet : la fenêtre ajoute un projet, qui peut aussi avoir un projet Things et un dépôt GitHub.
// Retourne { champs, verifier(saisie), creer(saisie, note, estSuivie) }. verifier active les services cochés avant la création de la note. Elle retourne un message, ou une chaîne vide.
export async function preparerIntegrations(avecProjet = false) {
  const services = await Promise.all([...NUAGES, ...(avecProjet ? ["things", "github"] : [])].map(preparerService));
  const nuages = services.filter(({ service }) => NUAGES.includes(service));
  const autres = services.filter(({ service, absence }) => !NUAGES.includes(service) && !(service === "things" && absence)); // Things n'existe pas sur tous les appareils
  const premier = choisirPremier(nuages.filter(({ absence }) => !absence));
  const options = [
    { nom: NUAGE, libelle: INFONUAGIQUE, ...(premier ? { options: nuages.map(({ service, option }) => ({ ...option, valeur: service === premier })) } : { inactif: t("Aucun dossier OneDrive ou iCloud Drive n'est synchronisé sur cet appareil.") }) },
    ...autres.map(({ option }) => option),
  ];
  const estUtile = services.some(({ estActif, absence }) => estActif && !absence);
  const retenir = (saisie) => services.filter(({ service }) => saisie[service] && (saisie[NUAGE] || !NUAGES.includes(service)));
  return {
    champs: estUtile ? [{ type: "cases", libelle: t("Applications connectées"), options, replie: true }] : [],
    async verifier(saisie) {
      const retenus = retenir(saisie);
      if (saisie[NUAGE] && !retenus.some((service) => nuages.includes(service))) return AUCUN_NUAGE;
      return activerServices(retenus);
    },
    // note : { projet, id }, où id est absent pour un projet ou un mandat du groupe. estSuivie : une autre page s'affiche ensuite. La note demeure si une intégration échoue : un avis le dit.
    async creer(saisie, note, estSuivie) {
      const retenus = retenir(saisie).map(({ service }) => service);
      const refus = retenus.length > 0 ? await window.pont.creerIntegrations(note, retenus) : "";
      if (refus) (estSuivie ? annoncerRefus : signalerCommande)(refus);
    },
  };
}
