// Visibilité d'un répertoire GitHub, dans l'ordre d'affichage. Les clés sont celles de github.js.
export const VISIBILITES = { prive: "Privé", public: "Public" };
export const listerVisibilites = () => Object.entries(VISIBILITES).map(([valeur, titre]) => ({ valeur, titre }));
