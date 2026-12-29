// Attente la plus longue entre deux tentatives quand le serveur n'est pas joignable, pour la liste des projets et pour une note.
// Sans ce réglage, Hocuspocus attend jusqu'à 30 secondes, et l'application semble encore coupée du serveur.
export const DELAI_REPRISE = 3_000;
