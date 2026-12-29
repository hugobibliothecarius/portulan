// Texte refusé par le serveur, parce que le droit est passé à « lecture » pendant une coupure, par exemple.
import { MessageType } from "@hocuspocus/provider";

// Appelle l'action quand le serveur refuse un texte. Une copie en retard, sans texte à envoyer, n'est pas refusée.
// Hocuspocus reçoit cette réponse sans l'annoncer par un évènement : elle est lue dans le message.
export function ecouterRefus(connexion, action) {
  connexion.on("message", ({ message }) => {
    message.readVarString(); // nom de la note
    if (message.readVarUint() === MessageType.SyncStatus && message.readVarUint() === 0) action();
  });
}
