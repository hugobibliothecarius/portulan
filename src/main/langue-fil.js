// Langue d'un fil d'exécution (worker) : celle de l'application, reçue à son lancement. À importer en premier.
import { workerData } from "node:worker_threads";
import { suivreLangue } from "../shared/langue.js";

suivreLangue(() => workerData?.langue ?? "fr");
