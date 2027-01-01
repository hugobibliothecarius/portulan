// Avis qui concernent toute l'application, et non la page affichée : l'état du groupe, le partage à confirmer, ce qui est arrivé aux copies des notes, les autres groupes dont la personne est retirée, et les versions de l'application et du serveur. Ils apparaissent dans toutes les pages.
// Le processus principal les connaît et retient ceux que la personne a fermés : un avis fermé disparaît de tous les onglets et de toutes les fenêtres, jusqu'au prochain démarrage.
import { t } from "../shared/langue.js";
import { adresserSection, REGLAGES_EQUIPE } from "../shared/adresses.js";
import { signalerMessage } from "./banniere.js";
import { ouvrirPartage } from "./partage-notes.js";
import { decrirePartages } from "../shared/partages.js";
import { AJOUTER, METTRE_A_JOUR, PARTAGER, REDEMARRER } from "../shared/verbes.js";
import { decrireMiseAJour, DISPONIBLE, ECHEC, EN_COURS, PRETE } from "../shared/nouvelle-version.js";

// Dernier état connu, conservé d'une page à l'autre : l'avis apparaît avec la page, et non après elle.
const CLE = "annonces";
let partages = []; // voir listerPartages (partages.js)
let copies = []; // textes des avis sur les copies
let autres = []; // { cle, texte }, un avis par autre groupe

// Sur la page des réglages, le champ est déjà affiché.
function ajouterAdresse() {
  if (location.pathname.endsWith(REGLAGES_EQUIPE)) window.dispatchEvent(new Event("adresse-publique"));
  else location.href = `${adresserSection(REGLAGES_EQUIPE, "identification")}#adresse-publique`;
}
const RETIRER = { titre: t("Retirer de cet appareil"), agir: () => window.pont.retirerGroupe() };
const ACTIONS = { retire: RETIRER, appareil: RETIRER, groupe: RETIRER, sansAdresse: { titre: AJOUTER, agir: ajouterAdresse } };
const TELECHARGER = { titre: METTRE_A_JOUR, agir: () => window.pont.telechargerVersion() };
const ETAPES = { [DISPONIBLE]: TELECHARGER, [ECHEC]: TELECHARGER, [PRETE]: { titre: REDEMARRER, agir: () => window.pont.redemarrer() } };
const fermerTexte = (texte) => () => window.pont.fermerAnnonce({ texte });

function afficher(annonces) {
  sessionStorage.setItem(CLE, JSON.stringify(annonces));
  const retirees = copies.filter((texte) => !annonces.copies.includes(texte));
  for (const { cle } of autres) if (!annonces.autres?.some((autre) => autre.cle === cle)) signalerMessage(`groupe-${cle}`, "");
  ({ partages, copies, autres = [] } = annonces);
  const { etat, texte = "" } = annonces.groupe ?? {};
  signalerMessage("groupe", texte, { durable: true, estPrioritaire: etat !== "sansAdresse", action: ACTIONS[etat] });
  for (const autre of autres) signalerMessage(`groupe-${autre.cle}`, autre.texte, { information: true, surFermeture: () => window.pont.fermerAnnonce({ groupe: autre.cle }) });
  signalerMessage("partage", decrirePartages(partages, annonces.estProprietaire), {
    information: true,
    action: { titre: PARTAGER, agir: (bouton) => ouvrirPartage(bouton, partages) }, // les notes à confirmer changent sans que la phrase change
    surFermeture: () => window.pont.fermerAnnonce({ partages: partages.map(({ type, niveau }) => ({ type, niveau })) }),
  });
  const { miseAJour = {}, serveur = "" } = annonces;
  const texteVersion = decrireMiseAJour(miseAJour);
  signalerMessage("mise-a-jour", texteVersion, { information: miseAJour.etape !== ECHEC, durable: miseAJour.etape === EN_COURS, action: ETAPES[miseAJour.etape], surFermeture: fermerTexte(texteVersion) });
  signalerMessage("version-serveur", serveur, { information: true, surFermeture: fermerTexte(serveur) });
  for (const texte of retirees) signalerMessage(texte, "");
  // Un membre retiré apprend d'abord où est son texte qui n'a pas été envoyé. L'avis du groupe suit, quand il ferme celui-ci.
  for (const texte of copies) signalerMessage(texte, texte, { estPrioritaire: ACTIONS[etat] === RETIRER, surFermeture: () => window.pont.fermerAnnonce({ copie: texte }) });
}

const conservees = sessionStorage.getItem(CLE);
if (conservees) afficher(JSON.parse(conservees));
window.pont.surAnnonces(afficher);
const actualiser = async () => afficher(await window.pont.lireAnnonces());
window.addEventListener("pageshow", actualiser); // aussi au retour à une page conservée en mémoire, qui n'a pas reçu les changements
