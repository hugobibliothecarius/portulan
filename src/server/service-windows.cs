// Service de Windows. Windows exige qu'un service réponde à ses ordres, ce que Node.js ne fait pas : ce programme les reçoit et lance le serveur.
// Il est compilé par executables.js, placé dans l'exécutable du serveur, puis copié à côté de lui par la commande « installer ».
// Le compilateur fourni avec Windows accepte la version 5 du langage C# au plus.
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.ServiceProcess;
using System.Text;

[assembly: AssemblyTitle("Service du serveur de Portulan")]
[assembly: AssemblyProduct("Portulan")]

internal sealed class ServicePortulan : ServiceBase
{
    private const int DelaiArret = 30000; // en millisecondes

    private readonly string dossier = AppDomain.CurrentDomain.BaseDirectory;
    private readonly object verrou = new object();
    private Process serveur;
    private string journal;
    private volatile bool arretDemande;

    private ServicePortulan()
    {
        AutoLog = false; // le compte réservé ne peut pas créer de source dans l'observateur d'événements
        CanShutdown = true;
    }

    // Sans argument, Windows lance le service. « --accueil » et « --suite » ouvrent la fenêtre d'installation (voir fenetre-windows.cs).
    [STAThread]
    private static void Main(string[] arguments)
    {
        if (arguments.Length == 3 && arguments[0] == "--accueil") FenetrePortulan.Accueillir(arguments[1], arguments[2]);
        else if (arguments.Length == 1 && arguments[0] == "--suite") FenetrePortulan.Suivre();
        else Run(new ServicePortulan());
    }

    protected override void OnStart(string[] arguments)
    {
        var lancement = new ProcessStartInfo(Path.Combine(dossier, "portulan-serveur.exe"))
        {
            WorkingDirectory = dossier,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8,
            StandardErrorEncoding = Encoding.UTF8,
        };
        // Une variable par ligne, comme « PORT=4322 » (voir windows.js).
        foreach (var ligne in File.ReadAllLines(Path.Combine(dossier, "service.env"), Encoding.UTF8))
        {
            var egal = ligne.IndexOf('=');
            if (egal > 0) lancement.EnvironmentVariables[ligne.Substring(0, egal)] = ligne.Substring(egal + 1);
        }
        journal = lancement.EnvironmentVariables["JOURNAL"];

        serveur = new Process { StartInfo = lancement, EnableRaisingEvents = true };
        serveur.OutputDataReceived += (source, recu) => Inscrire(recu.Data);
        serveur.ErrorDataReceived += (source, recu) => Inscrire(recu.Data);
        serveur.Exited += (source, evenement) =>
        {
            if (arretDemande) return;
            Dater("Le serveur s'est arrêté. Windows le relance.");
            Environment.Exit(1); // Windows relance un service qui s'arrête sans en avoir reçu l'ordre
        };
        serveur.Start();
        serveur.BeginOutputReadLine();
        serveur.BeginErrorReadLine();
    }

    protected override void OnStop()
    {
        RequestAdditionalTime(DelaiArret + 5000);
        Arreter();
    }

    // Arrêt de l'ordinateur.
    protected override void OnShutdown()
    {
        Arreter();
    }

    // La fin de l'entrée demande au serveur d'écrire les notes ouvertes, puis de s'arrêter. Elle survient aussi si ce programme s'arrête brusquement.
    private void Arreter()
    {
        arretDemande = true;
        serveur.StandardInput.Close();
        if (serveur.WaitForExit(DelaiArret)) return;
        Dater("Le serveur ne s'arrête pas : il est fermé.");
        serveur.Kill();
    }

    private void Dater(string message)
    {
        Inscrire(DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ss.fffZ") + " " + message);
    }

    // Le fichier est ouvert pour chaque ligne : le serveur le vide quand il devient trop gros (voir journal.js).
    private void Inscrire(string ligne)
    {
        if (ligne == null || journal == null) return;
        try
        {
            lock (verrou)
            using (var fichier = new FileStream(journal, FileMode.Append, FileAccess.Write, FileShare.ReadWrite | FileShare.Delete))
            {
                var octets = Encoding.UTF8.GetBytes(ligne + "\n");
                fichier.Write(octets, 0, octets.Length);
            }
        }
        catch (Exception erreur)
        {
            // Un journal plein ou verrouillé n'arrête pas le serveur.
            if (!(erreur is IOException || erreur is UnauthorizedAccessException)) throw;
        }
    }
}
