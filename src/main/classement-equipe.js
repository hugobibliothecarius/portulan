// Type d'une note de l'équipe qui vient de changer sur cet ordinateur. La liste du serveur donne l'ancien type jusqu'à l'enregistrement du nouveau texte :
// la page « Groupe » n'attend pas cette réponse. Dès que la date d'enregistrement de la note change, le type que donne le serveur est affiché.
export function suivreClassements() {
  const classements = new Map(); // identifiant → { type, enregistrement }
  const appliquer = (note) => {
    const classement = classements.get(note.id);
    if (!classement) return note;
    if (classement.enregistrement === note.enregistrement) return { ...note, type: classement.type };
    classements.delete(note.id);
    return note;
  };
  return {
    noter: ({ id, enregistrement }, type) => { classements.set(id, { type, enregistrement }); },
    completer: (liste) => (liste.espaceEquipe ? { ...liste, espaceEquipe: { ...liste.espaceEquipe, notes: liste.espaceEquipe.notes.map(appliquer) } } : liste),
  };
}
