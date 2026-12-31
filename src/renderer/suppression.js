// Conséquences de la suppression d'une note, à lire avant de confirmer.
import { lireLangue, t } from "../shared/langue.js";
import { lireDossier } from "../shared/renommage.js";
import { estPresent, separerNoms, trouverProjets } from "../shared/contacts-liste.js";
import { fort } from "./effets.js";
import { CONTACTS, estEspaceEquipe, estLocale, estMandatEquipe, estNotePartagee, IDEES, JOURNAL, lireSorte, MANDATS, nommerSorte } from "../shared/espace.js";
import { simplifier } from "../shared/notes.js";
import { DELAI_RESTAURATION } from "../shared/suppressions-liste.js";

// Notes qui mentionnent la note, par un lien ou par une propriété, chacune comptée une fois : { nombre, protegees, retirables }.
// protegees : celles que la personne ne peut pas modifier. retirables : vrai si au moins une autre note peut contenir un lien à retirer.
// decrite : voir decrireNote (menu-note.js). toutes : celles du menu « Mentions ». projets : ceux de la personne. conservees : identifiants des notes du projet qui ne sont pas supprimées avec lui.
export function compterMentions({ projet, note, nom, estProjet }, toutes, projets, conservees = []) {
  const mentions = estProjet ? toutes.filter((mention) => mention.projet?.id !== projet.id || conservees.includes(mention.id)) : toutes;
  const trouvees = new Set(mentions.map(({ id }) => id));
  const enLecture = new Set(projets.filter(({ droit }) => droit === "lecture").map(({ id }) => id));
  const protegees = mentions.filter((mention) => enLecture.has(mention.projet?.id)).length;
  let retirables;
  const titre = nom.slice(lireDossier(nom).length);
  const estTitre = (autre) => autre !== undefined && simplifier(autre) === simplifier(titre);
  const sorte = estLocale(projet.id) || estNotePartagee(projet) ? lireSorte(nom) : undefined;
  if (sorte === CONTACTS) {
    for (const autre of projet.notes) if (estPresent(autre, titre) || estTitre(autre.contact?.organisation) || separerNoms(autre.contact?.responsables).some(estTitre)) trouvees.add(autre.id);
    trouvees.delete(note);
    retirables = trouvees.size; // un projet nomme un contact sans lien
    const { actifs, termines } = trouverProjets(titre, projets);
    for (const { id, nom: nomProjet, notes } of [...actifs, ...termines]) trouvees.add(notes.find((autre) => autre.nom === nomProjet)?.id ?? id);
  }
  if (sorte === MANDATS) for (const autre of projet.notes) if (autre.mandats?.some(estTitre)) trouvees.add(autre.id);
  trouvees.delete(note);
  return { nombre: trouvees.size, protegees, retirables: Math.max(0, (retirables ?? trouvees.size) - protegees) };
}

// Section « Supprimer » d'une note : { action, description }. action : début du titre de la fenêtre, et texte de la rangée.
export function decrireZone({ projet, estProjet }) {
  const delai = t`pendant ${DELAI_RESTAURATION} jours.`;
  if (!estProjet) return { action: t("Supprimer la note"), description: t`La note peut être restaurée ${delai}` };
  const nature = estMandatEquipe(projet) ? "mandat" : "projet";
  return { action: t`Supprimer le ${nature}`, description: t`Le ${nature} peut être restauré ${delai} Ses notes peuvent être conservées.` };
}

// Notes d'un projet ou d'un mandat que la personne choisit de supprimer avec lui, en ordre alphabétique : [{ id, titre }]. La note principale est toujours supprimée.
export const listerNotesProjet = ({ nom, notes }) => notes.filter((autre) => autre.nom !== nom).map(({ id, nom: titre }) => ({ id, titre })).sort((a, b) => a.titre.localeCompare(b.titre, lireLangue(), { numeric: true }));

// Autres projets qui mentionnent une note, pour l'aider à choisir : « Mentionnée dans « Atlas » et 2 autres », ou undefined. mentions : voir compterMentions. Journal n'aide pas à choisir : presque toute note y est mentionnée.
export function decrireUsage(mentions, projet) {
  const noms = [...new Set(mentions.filter((mention) => mention.projet.id !== projet && mention.projet.nom !== JOURNAL).map((mention) => nommerSorte(mention.projet.nom)))];
  if (noms.length === 0) return undefined;
  const autres = noms.length - 1;
  return t`Mentionnée dans «\u00a0${noms[0]}\u00a0»${autres === 0 ? "" : autres === 1 ? t(" et 1 autre") : t` et ${autres} autres`}`;
}

// Conséquences de la suppression.
// estRestaurable : faux si le serveur, plus ancien, conserve seulement le texte de la note.
// supprimees : pour un projet, nombre de ses notes supprimées avec lui. Toutes, par défaut.
export function annoncerSuppression({ projet, note, nom, estProjet }, { estRestaurable = true, supprimees } = {}) {
  const { projets = [] } = projet.notes.find(({ id }) => id === note) ?? {};
  const locale = estLocale(projet.id);
  const { sorte = "projet", membres = [], participe = true, suivi } = projet;
  const estPartagee = !locale && membres.length > (participe ? 1 : 0); // le propriétaire du groupe n'est pas toujours participant
  const pour = !estPartagee ? undefined : estEspaceEquipe(projet) ? t("tous les membres du groupe") : t("tous les participants");
  const nombre = estProjet ? listerNotesProjet(projet).length : 0;
  const choisies = estProjet ? supprimees ?? nombre : 0;
  const sujet = !estProjet ? t("La note") : choisies === 0 ? t`Le ${sorte}` : t`Le ${sorte} et ${choisies > 1 ? t`${choisies} notes` : t("1 note")}`;
  const [pluriel, e] = [choisies > 0, estProjet ? "" : "e"];
  const relies = estProjet ? (estMandatEquipe(projet) ? suivi?.projets?.length ?? 0 : 0) : locale && [MANDATS, IDEES].includes(lireSorte(nom)) ? projets.length : 0;
  const delai = fort(t`${DELAI_RESTAURATION} jours`);
  const restaurer = pluriel ? t("pourront être restaurés") : t`pourra être restauré${e}`;
  return [
    ...(pour ? [{ texte: [t`${sujet} ${pluriel ? t("seront supprimés") : t`sera supprimé${e}`} pour `, fort(pour), "."] }] : []),
    { texte: !estRestaurable ? [t("La note ne pourra pas être restaurée.")] : pour ? [t`${pluriel ? t("Ils") : estProjet ? t("Il") : t("Elle")} ${restaurer} pendant `, delai, "."] : [t`${sujet} ${restaurer} pendant `, delai, "."] },
    ...(relies === 0 ? [] : [{ texte: [relies > 1 ? t`Ses ${relies} projets seront conservés.` : t("Son projet sera conservé.")] }]),
  ];
}

// Choix de supprimer les rétroliens, soit les liens des autres notes vers celle-ci, ou aucun si aucune note que la personne peut modifier n'en contient.
export const proposerRetrait = ({ retirables }) => (!retirables ? [] : [{
  nom: "liens", type: "case", libelle: t("Supprimer les rétroliens"), aide: t`Dans ${retirables > 1 ? t`${retirables} notes` : t("1 note")}. Le texte des liens demeurera.`,
}]);
