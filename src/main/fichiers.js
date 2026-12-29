// Fichiers .md des notes ouvertes par une personne. Plusieurs pages, dans une ou plusieurs fenêtres, peuvent afficher la même note :
// elles emploient un seul lien vers son fichier. Avec deux liens, l'écriture de l'un serait une modification externe pour l'autre.
export function ouvrirFichiers(relierFichier) {
  const notes = new Map(); // identifiant de la note : { chemin, lien, pages }, où pages associe une page à la fonction qui reçoit les modifications

  function annoncer(id, resultat, auteur) {
    for (const [page, recevoir] of notes.get(id)?.pages ?? []) if (page !== auteur) recevoir(resultat);
  }

  // Relie une page à une note. Si la note a un nouveau nom, son lien est remplacé pour toutes ses pages.
  function relier(id, chemin, page, recevoir) {
    const note = notes.get(id);
    if (note?.chemin === chemin) {
      note.pages.set(page, recevoir);
      return;
    }
    note?.lien.fermer();
    const lien = relierFichier(chemin, (resultat) => annoncer(id, resultat));
    notes.set(id, { chemin, lien, pages: new Map([...note?.pages ?? [], [page, recevoir]]) });
  }

  // Renomme les fichiers d'une note. Son lien est fermé avant, et remplacé ensuite pour les mêmes pages : aucune écriture en
  // retard ne recrée l'ancien fichier. Chaque page relit ensuite la note, avec son texte le plus récent.
  function deplacer(id, chemin, renommer) {
    const note = notes.get(id);
    note?.lien.fermer();
    try {
      renommer();
    } finally {
      if (note) for (const [page, recevoir] of note.pages) relier(id, chemin, page, recevoir);
    }
  }

  // Exécute une action qui change le nom des dossiers, sans surveiller les fichiers ouverts pendant ce temps : Windows refuse de renommer un dossier surveillé.
  function suspendre(action) {
    for (const { lien } of notes.values()) lien.suspendre();
    try {
      action();
    } finally {
      for (const { lien } of [...notes.values()]) lien.reprendre();
    }
  }

  // La note va être supprimée : aucune écriture en retard ne recrée son fichier. Retourne les pages qui l'affichent.
  function retirer(id) {
    const { lien, pages } = notes.get(id) ?? {};
    lien?.fermer();
    notes.delete(id);
    return [...pages?.keys() ?? []];
  }

  // Une page est fermée, ou en affiche une autre. La surveillance d'un fichier cesse avec sa dernière page.
  function detacher(page) {
    let estFermee = false;
    for (const [id, { lien, pages }] of notes) {
      if (!pages.delete(page) || pages.size > 0) continue;
      lien.fermer();
      notes.delete(id);
      estFermee = true;
    }
    return estFermee;
  }

  // Sans serveur, les autres pages reçoivent ainsi le texte écrit dans celle-ci.
  function ecrire(id, page, contenu, etat) {
    const nouveau = notes.get(id)?.lien.ecrire(contenu, etat);
    if (nouveau) annoncer(id, { etat: nouveau }, page);
  }

  // Le fichier a pu changer depuis la dernière lecture : les autres pages reçoivent aussi ce que la page qui s'ouvre vient de lire.
  function ouvrir(id, page, modifiable, etat) {
    const resultat = notes.get(id).lien.ouvrir(modifiable, etat);
    if (resultat.etat) annoncer(id, { etat: resultat.etat }, page);
    return resultat;
  }

  return {
    relier, deplacer, suspendre, retirer, detacher, ouvrir, ecrire,
    separer: (id, contenu) => notes.get(id).lien.separer(contenu),
    listerPages: (id) => [...notes.get(id)?.pages.keys() ?? []],
    estOuverte: (id) => notes.has(id),
    estReliee: (id, page, chemin) => Boolean(notes.get(id)?.pages.has(page)) && (chemin === undefined || notes.get(id).chemin === chemin),
  };
}
