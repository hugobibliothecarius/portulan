// Fichiers de service : ils indiquent au système comment lancer le serveur au démarrage de l'ordinateur.
// port : facultatif, inscrit seulement s'il diffère du port habituel du serveur.

// Le tiret accepte un disque absent au démarrage. Une spécification de systemd commence par « % ».
const autoriser = (dossier) => ` "-${dossier.replaceAll("%", "%%").replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;

// Linux. Le service relance le serveur après un arrêt imprévu et lui interdit d'écrire ailleurs que dans ses données et dans le dossier des sauvegardes.
export const decrireSystemd = ({ compte, executable, donnees, sauvegarde, port }) => `[Unit]
Description=Serveur de partage de Portulan
After=network.target

[Service]
ExecStart=${executable}
Environment=DONNEES=${donnees}${port ? `\nEnvironment=PORT=${port}` : ""}
User=${compte}
Group=${compte}
UMask=0077
Restart=on-failure
RestartSec=5
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
ReadWritePaths=${donnees}${sauvegarde ? autoriser(sauvegarde) : ""}

[Install]
WantedBy=multi-user.target
`;

// Mac. Umask 63 est la valeur décimale de 077 : les fichiers créés ne sont lisibles que par le compte réservé.
export const decrireLaunchd = ({ etiquette, compte, executable, donnees, journal, port }) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${etiquette}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${executable}</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>DONNEES</key>
    <string>${donnees}</string>
    <key>JOURNAL</key>
    <string>${journal}</string>${port ? `\n    <key>PORT</key>\n    <string>${port}</string>` : ""}
  </dict>
  <key>UserName</key>
  <string>${compte}</string>
  <key>GroupName</key>
  <string>${compte}</string>
  <key>Umask</key>
  <integer>63</integer>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>ThrottleInterval</key>
  <integer>30</integer>
  <key>StandardOutPath</key>
  <string>${journal}</string>
  <key>StandardErrorPath</key>
  <string>${journal}</string>
</dict>
</plist>
`;
