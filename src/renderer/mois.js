// Jours d'un mois et déplacements dans un calendrier. Chaque date est un texte AAAA-MM-JJ.
const lire = (date) => new Date(`${date}T00:00:00Z`);
const ecrire = (jour) => jour.toISOString().slice(0, 10);

export function ajouterJours(date, nombre) {
  const jour = lire(date);
  jour.setUTCDate(jour.getUTCDate() + nombre);
  return ecrire(jour);
}

// Même jour dans un autre mois, ou le dernier jour d'un mois plus court : un mois après le 31 janvier, le 28 février.
export function ajouterMois(date, nombre) {
  const [annee, mois, jour] = date.split("-").map(Number);
  const dernier = new Date(Date.UTC(annee, mois + nombre, 0)).getUTCDate();
  return ecrire(new Date(Date.UTC(annee, mois - 1 + nombre, Math.min(jour, dernier))));
}

// Semaines du mois d'une date, du dimanche au samedi. Les jours des mois voisins complètent la première et la dernière.
export function listerSemaines(date) {
  const premier = `${date.slice(0, 7)}-01`;
  const suivant = ajouterMois(premier, 1);
  const semaines = [];
  for (let jour = ajouterJours(premier, -lire(premier).getUTCDay()); jour < suivant; jour = ajouterJours(jour, 7)) {
    semaines.push(Array.from({ length: 7 }, (_, rang) => ajouterJours(jour, rang)));
  }
  return semaines;
}

// Date atteinte avec une touche, selon le modèle de calendrier de l'ARIA Authoring Practices Guide. undefined : la touche ne déplace rien.
export function deplacer(date, touche, avecMaj = false) {
  const rang = lire(date).getUTCDay();
  const jours = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -rang, End: 6 - rang }[touche];
  if (jours !== undefined) return ajouterJours(date, jours);
  const mois = { PageUp: -1, PageDown: 1 }[touche];
  return mois && ajouterMois(date, avecMaj ? mois * 12 : mois);
}
