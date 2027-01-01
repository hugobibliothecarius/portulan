// Envoi au serveur des notes personnelles que les membres de l'équipe peuvent consulter : l'accès choisi par le propriétaire, si l'auteur l'a accepté (voir niveaux.js). L'original reste sur l'ordinateur : le serveur en conserve une copie, que les autres membres lisent.
// Forme de visibles.json : { adresse du serveur: { identifiant de la note: empreinte du dernier envoi } }.
// Une copie est retirée du serveur seulement si cet ordinateur l'a envoyée, ou si la note y est, invisible. Une note que cet ordinateur ne connaît pas peut être sur un autre.
import { createHash } from "node:crypto";
import { remplacerFichier } from "../server/conservation.js";
import { preparerTexte } from "../shared/reduction.js";
import { estLisible, INVISIBLE } from "../shared/visibilite.js";
import { lireSorte, trouverType } from "../shared/espace.js";
import { situerRegistre } from "../server/fichiers-internes.js";
import { lireRegistre } from "./registres.js";
import { lireNiveauApplique } from "../shared/niveaux.js";
import { HORS_LIGNE } from "../shared/projets.js";

// locales : voir locales.js. lireAcces() : niveau de chaque type de note, dans la dernière liste reçue. envoyer(demande) : voir envoyerVisible (projets.js).
export function ouvrirVisibles({ bases, serveur, locales, lireAcces, envoyer }) {
  const chemin = situerRegistre(bases, "visibles");
  const serveurs = lireRegistre(chemin); // sans suivi, les notes visibles sont envoyées de nouveau, ce qui ne change rien
  const envois = serveurs[serveur] ??= {};

  function noter(id, empreinte) {
    if (empreinte) envois[id] = empreinte;
    else delete envois[id];
    remplacerFichier(chemin, JSON.stringify(serveurs, null, 2));
  }

  function preparer({ id, nom: complet, visibilite }, acces) {
    const sorte = lireSorte(complet);
    const type = trouverType(sorte);
    const niveau = type ? lireNiveauApplique(type, visibilite, acces) : INVISIBLE;
    if (niveau === INVISIBLE) return { source: id, niveau };
    const exclusions = estLisible(niveau) ? locales.versions.lireExclusions(id) : []; // une version a été restaurée (voir historique.js)
    return { source: id, type, niveau, nom: complet.slice(sorte.length + 1), texte: preparerTexte(type, niveau, locales.lireTexte(id)), ...(exclusions.length > 0 && { exclusions }) };
  }

  // Envoie ce qui a changé. connues : notes que le serveur conserve, d'après sa dernière liste. undefined : cette liste n'est pas récente, et seuls les envois notés ici comptent.
  // suivies : notes dont il a l'historique ou des commentaires. Il les efface 90 jours après la suppression de la note.
  // Un échec est repris à la prochaine demande. La première coupure arrête l'envoi.
  async function suivre(connues, suivies = []) {
    const acces = lireAcces();
    const demandes = locales.lister().filter(({ id }) => !locales.estVierge(id)).map((note) => preparer(note, acces)); // une note du jour demeurée vide sera retirée
    const presentes = new Set(demandes.map(({ source }) => source));
    const estConnue = (id) => connues?.includes(id) ?? Object.hasOwn(envois, id);
    const aEffacer = suivies.filter(({ id, estSupprimee }) => !estSupprimee && locales.estSupprimee(id)).map(({ id }) => id);
    const retirees = [...new Set([...Object.keys(envois), ...aEffacer])].filter((id) => !presentes.has(id)).map((source) => ({ source, niveau: INVISIBLE, ...(aEffacer.includes(source) && { supprimee: true }) }));
    const aAnnoncer = [...aEffacer, ...suivies.filter(({ estSupprimee }) => estSupprimee).map(({ id }) => id)]; // supprimées ou restaurées, sans que le serveur le sache
    for (const demande of [...retirees, ...demandes]) {
      const { source, niveau } = demande;
      const empreinte = niveau === INVISIBLE ? undefined : createHash("sha256").update(JSON.stringify(demande)).digest("hex");
      if (empreinte ? estConnue(source) && envois[source] === empreinte : !estConnue(source) && !Object.hasOwn(envois, source) && !aAnnoncer.includes(source)) continue;
      const refus = await envoyer(demande);
      if (refus) {
        console.error(`Visibilité de ${source} :`, refus);
        if (refus === HORS_LIGNE) return;
      } else noter(source, empreinte);
    }
  }

  // Un seul envoi à la fois. Une demande reçue entre-temps est traitée ensuite.
  let enCours = Promise.resolve();
  return { suivre: (connues, suivies) => (enCours = enCours.then(() => suivre(connues, suivies)).catch((erreur) => console.error("Notes visibles :", erreur))) };
}
