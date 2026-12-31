// Modifications d'une note ouverte qui changent aussi sa place ou son suivi dans un autre logiciel : l'état, l'échéance et l'archivage.
// La page les écrit dans la note, et le serveur les reçoit. Things et les dossiers de OneDrive et d'iCloud Drive suivent ensuite la liste : elle est demandée peu après, sans attendre que la personne quitte la note.
const DELAI = 1000; // le serveur reçoit le texte avant la demande, et plusieurs modifications de suite n'en font qu'une

// Lignes de ces propriétés, dans l'entête seulement, en français et en anglais (voir langue-groupe.js). Un champ « status » d'un groupe français demande la liste une fois de plus, sans autre effet.
const lireReperes = (texte) => (texte.match(/^---\r?\n[\s\S]*?^---[ \t]*\r?$/m)?.[0].match(/^(etat|echeance|archive|status|due|archived):.*$/gm) ?? []).sort().join("\n");

// actualiser() : demande la liste. Retourne { noter, arreter }.
export function suivreEntetes(actualiser, delai = DELAI) {
  const connus = new Map(); // identifiant de la note : ses derniers repères
  let minuterie;
  // Note le texte écrit. La première écriture d'une note demande aussi la liste : ses repères d'avant ne sont pas connus.
  function noter(id, texte) {
    const reperes = lireReperes(texte);
    if (connus.get(id) === reperes) return;
    connus.set(id, reperes);
    clearTimeout(minuterie);
    minuterie = setTimeout(actualiser, delai);
  }
  return { noter, arreter: () => clearTimeout(minuterie) };
}
