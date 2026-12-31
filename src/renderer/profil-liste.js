// Projets et mandats actifs d'un membre, pour sa page « Profil ». Ils viennent de la liste que la personne reçoit déjà.
import { lireLangue, t } from "../shared/langue.js";
import { estMandatClos, lireEtat } from "../shared/mandats-liste.js";
import { estClos, evaluer, listerResponsables, resumerNotes } from "../shared/tableau.js";

const estMembre = (id) => ({ membres }) => membres.some((membre) => membre.id === id);
// Date de la dernière modification. Le serveur la donne sans les notes si la personne ne peut pas ouvrir le projet. Un serveur plus ancien ne la donne pas : le projet est alors à la fin.
const lireDateModification = ({ notes = [], modification }) => (resumerNotes(notes).derniere ?? modification)?.date ?? "";
// Du plus récent au moins récent, puis dans l'ordre alphabétique.
const comparer = (a, b) => lireDateModification(b).localeCompare(lireDateModification(a)) || a.nom.localeCompare(b.nom, lireLangue(), { numeric: true });
const decrire = ({ nom }, lire) => (projet) => ({ projet, role: listerResponsables(projet).includes(nom) ? t("Responsable") : t("Participant"), etat: lire(projet) });

// membre : { id, nom }. liste : la dernière reçue (voir demanderListe, commun.js). Retourne { projets, mandats }, des listes de { projet, role, etat }.
export function listerParticipations({ projets = [], autres = [], mandats = [], autresMandats = [] }, membre, aujourdhui) {
  const retenir = (elements, estFerme) => elements.filter(estMembre(membre.id)).filter((element) => !estFerme(element)).toSorted(comparer);
  return {
    projets: retenir([...projets, ...autres], estClos).map(decrire(membre, (projet) => evaluer(projet, aujourdhui).etat)),
    mandats: retenir([...mandats, ...autresMandats], ({ suivi }) => estMandatClos(suivi)).map(decrire(membre, ({ suivi }) => lireEtat(suivi))),
  };
}
