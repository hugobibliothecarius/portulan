// Conversations résolues que la personne a masquées dans le texte d'une note. Le choix ne vaut que pour elle, sur cet ordinateur, dans toutes ses fenêtres.
// Forme conservée : { personne: { conversation: date de sa résolution } }. Une conversation rouverte, puis résolue de nouveau, a une autre date : elle n'est plus masquée.
const CLE = "commentaires-masques";
const LIMITE = 1000; // par personne : les plus anciennes sont oubliées

const lire = () => JSON.parse(localStorage.getItem(CLE) ?? "{}");

export const estMasquee = (personne, { id, resolution }) => Boolean(resolution) && lire()[personne]?.[id] === resolution.date;

export function reglerMasque(personne, { id, resolution }, masque) {
  const tous = lire();
  const { [id]: _, ...siennes } = tous[personne] ?? {};
  const suivantes = [...Object.entries(siennes), ...(masque ? [[id, resolution.date]] : [])].slice(-LIMITE);
  localStorage.setItem(CLE, JSON.stringify({ ...tous, [personne]: Object.fromEntries(suivantes) }));
}

// action() : le choix a changé dans une autre fenêtre.
export const surMasques = (action) => window.addEventListener("storage", ({ key }) => key === CLE && action());
