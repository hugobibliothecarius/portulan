// Fenêtre « Serveur de Portulan », qui installe le serveur sans terminal sous Windows. Elle affiche ce que fenetre.js lui envoie et lui retourne les clics : les étapes et les textes sont dans fenetre.js.
// Elle est dans le même programme que le service (voir service-windows.cs). Un écran est un objet JSON :
// titre, texte, champ { libelle, valeur, modifiable }, copier, erreur, consigne, note, lien { texte, adresse }, principal, bouclier, fermer, occupe.
// Windows Forms dessine par défaut des boutons et des champs dans le style de Windows 7, sans thème sombre : les contrôles de la fin du fichier les remplacent.
// Les couleurs sont celles de l'application (commun.css). Les mesures suivent le guide de Microsoft pour Windows 11.
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

internal sealed class FenetrePortulan : Form
{
    private const int Largeur = 440; // du texte, en pixels pour un écran à 100 %
    private const int AutorisationRefusee = 1223; // la personne a refusé la demande de Windows

    private readonly Action<string> cliquer; // reçoit le contenu du champ
    private readonly Couleurs couleurs = Couleurs.Lire();
    private readonly float echelle;
    private readonly TableLayoutPanel contenu;
    private readonly FlowLayoutPanel boutons;
    private TextBox champ;
    private bool estOccupee;
    private bool estCentree;

    private FenetrePortulan(Action<string> cliquer)
    {
        this.cliquer = cliquer;
        using (var graphique = CreateGraphics()) echelle = graphique.DpiX / 96f;
        contenu = CreerPile(new Padding(Agrandir(24), Agrandir(20), Agrandir(24), Agrandir(8)));
        contenu.MinimumSize = new Size(Agrandir(Largeur + 48), 0); // tous les écrans ont la même largeur
        boutons = new FlowLayoutPanel { FlowDirection = FlowDirection.RightToLeft, AutoSize = true, Dock = DockStyle.Fill, Margin = Padding.Empty, Padding = new Padding(0, Agrandir(16), Agrandir(24), Agrandir(16)), BackColor = couleurs.FondDiscret };
        Text = "Serveur de Portulan";
        AutoScaleMode = AutoScaleMode.None; // chaque mesure est déjà multipliée par l'échelle
        Font = CreerPolice("Segoe UI", 14);
        BackColor = couleurs.Fond;
        ForeColor = couleurs.Texte;
        FormBorderStyle = FormBorderStyle.FixedSingle;
        MaximizeBox = false;
        MinimizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        AutoSize = true;
        AutoSizeMode = AutoSizeMode.GrowAndShrink;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        var page = CreerPile(Padding.Empty);
        page.Controls.Add(contenu);
        page.Controls.Add(boutons);
        Controls.Add(page);
        FormClosing += (source, evenement) => { if (estOccupee && evenement.CloseReason == CloseReason.UserClosing) evenement.Cancel = true; };
    }

    // Premier écran, sans droit d'administrateur. executable : serveur à relancer avec ces droits, que Windows demande à la personne.
    public static void Accueillir(string executable, string ecran)
    {
        FenetrePortulan fenetre = null;
        fenetre = Preparer(valeur =>
        {
            try
            {
                Process.Start(new ProcessStartInfo(executable, "fenetre") { Verb = "runas", UseShellExecute = true, WindowStyle = ProcessWindowStyle.Hidden });
                fenetre.Close();
            }
            catch (Win32Exception erreur)
            {
                if (erreur.NativeErrorCode != AutorisationRefusee) MessageBox.Show(fenetre, erreur.Message, fenetre.Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        });
        fenetre.Afficher(Lire(Encoding.UTF8.GetString(Convert.FromBase64String(ecran))));
        Application.Run(fenetre);
    }

    // Écrans suivants : un par ligne de l'entrée. Chaque clic sur le bouton principal est une ligne de la sortie, et la fermeture aussi, sans valeur. La fin de l'entrée ferme la fenêtre.
    public static void Suivre()
    {
        var sortie = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true };
        var fenetre = Preparer(valeur => sortie.WriteLine(new JavaScriptSerializer().Serialize(new { valeur })));
        fenetre.Shown += (source, evenement) => new Thread(() =>
        {
            try
            {
                using (var entree = new StreamReader(Console.OpenStandardInput(), Encoding.UTF8))
                {
                    string ligne;
                    while ((ligne = entree.ReadLine()) != null)
                    {
                        var ecran = Lire(ligne);
                        fenetre.Invoke(new Action(() => fenetre.Afficher(ecran)));
                    }
                }
                fenetre.Invoke(new Action(() => { fenetre.estOccupee = false; fenetre.Close(); }));
            }
            catch (InvalidOperationException) { } // la personne a déjà fermé la fenêtre
        }) { IsBackground = true }.Start();
        fenetre.FormClosed += (source, evenement) => sortie.WriteLine("{}");
        Application.Run(fenetre);
    }

    private static FenetrePortulan Preparer(Action<string> cliquer)
    {
        SetProcessDPIAware(); // texte net sur un écran à haute définition
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        return new FenetrePortulan(cliquer);
    }

    private static Dictionary<string, object> Lire(string json)
    {
        return new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(json);
    }

    private static string LireTexte(Dictionary<string, object> objet, string nom)
    {
        object valeur;
        return objet.TryGetValue(nom, out valeur) ? valeur as string : null;
    }

    private static bool EstVrai(Dictionary<string, object> objet, string nom)
    {
        object valeur;
        return objet.TryGetValue(nom, out valeur) && true.Equals(valeur);
    }

    private static Dictionary<string, object> LireObjet(Dictionary<string, object> objet, string nom)
    {
        object valeur;
        return objet.TryGetValue(nom, out valeur) ? valeur as Dictionary<string, object> : null;
    }

    private static TableLayoutPanel CreerPile(Padding marge)
    {
        return new TableLayoutPanel { ColumnCount = 1, AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, Margin = Padding.Empty, Padding = marge };
    }

    private int Retrait { get { return Font.Height / 6; } } // espace que Windows laisse à gauche d'un texte : le champ s'aligne sur lui

    private Font CreerPolice(string nom, int taille)
    {
        return new Font(nom, taille * echelle, GraphicsUnit.Pixel);
    }

    // Barre de titre de la même couleur que la fenêtre. Une version de Windows qui ne connaît pas un de ces attributs conserve sa barre habituelle.
    protected override void OnHandleCreated(EventArgs evenement)
    {
        base.OnHandleCreated(evenement);
        if (SystemInformation.HighContrast) return;
        Colorer(20, couleurs.EstSombre ? 1 : 0); // DWMWA_USE_IMMERSIVE_DARK_MODE
        Colorer(35, ColorTranslator.ToWin32(couleurs.Fond)); // DWMWA_CAPTION_COLOR
    }

    private void Colorer(int attribut, int valeur)
    {
        DwmSetWindowAttribute(Handle, attribut, ref valeur, sizeof(int));
    }

    private int Agrandir(int taille)
    {
        return (int)Math.Round(taille * echelle);
    }

    private void Afficher(Dictionary<string, object> ecran)
    {
        var avant = Size;
        SuspendLayout();
        Vider(contenu);
        Vider(boutons);
        champ = null;
        estOccupee = EstVrai(ecran, "occupe");

        AjouterTexte(LireTexte(ecran, "titre"), couleurs.Texte, CreerPolice("Segoe UI Semibold", 20));
        AjouterTexte(LireTexte(ecran, "texte"), couleurs.Texte);
        if (estOccupee) contenu.Controls.Add(new Progression(couleurs) { AccessibleName = LireTexte(ecran, "titre"), Size = new Size(Agrandir(Largeur) - Retrait, Agrandir(4)), Margin = new Padding(Retrait, Agrandir(8), 0, Agrandir(24)) });
        AjouterChamp(LireObjet(ecran, "champ"), LireTexte(ecran, "copier"));
        AjouterTexte(LireTexte(ecran, "erreur"), couleurs.Rouge);
        AjouterTexte(LireTexte(ecran, "consigne"), couleurs.Texte);
        AjouterTexte(LireTexte(ecran, "note"), couleurs.TexteDiscret);
        AjouterLien(LireObjet(ecran, "lien"));

        AcceptButton = null;
        CancelButton = null;
        var fermer = AjouterBouton(LireTexte(ecran, "fermer"), false, false);
        if (fermer != null)
        {
            fermer.Click += (source, evenement) => Close();
            CancelButton = fermer;
        }
        var principal = AjouterBouton(LireTexte(ecran, "principal"), true, EstVrai(ecran, "bouclier"));
        if (principal != null)
        {
            principal.Click += (source, evenement) => cliquer(champ == null ? "" : champ.Text);
            AcceptButton = principal;
        }
        boutons.Visible = boutons.Controls.Count > 0;
        ResumeLayout(true);
        if (estCentree) Location = new Point(Math.Max(0, Left + (avant.Width - Width) / 2), Math.Max(0, Top + (avant.Height - Height) / 2)); // le centre de la fenêtre ne bouge pas
        else CenterToScreen();
        estCentree = true;
        if (champ != null && !champ.ReadOnly) { ActiveControl = champ; champ.Select(champ.TextLength, 0); }
        else ActiveControl = principal ?? fermer;
    }

    private static void Vider(Control pile)
    {
        while (pile.Controls.Count > 0) pile.Controls[0].Dispose();
    }

    private void AjouterTexte(string texte, Color couleur, Font police = null)
    {
        if (texte == null) return;
        contenu.Controls.Add(new Label { Text = texte.Replace("« ", "«\u00A0").Replace(" »", "\u00A0»"), UseMnemonic = false, AutoSize = true, MaximumSize = new Size(Agrandir(Largeur), 0), ForeColor = couleur, Font = police ?? Font, Margin = new Padding(0, 0, 0, Agrandir(12)) });
    }

    private void AjouterChamp(Dictionary<string, object> decrit, string copier)
    {
        if (decrit == null) return;
        contenu.Controls.Add(new Label { Text = LireTexte(decrit, "libelle"), AutoSize = true, Margin = new Padding(0, 0, 0, Agrandir(4)) });
        var rangee = new TableLayoutPanel { ColumnCount = 2, AutoSize = true, Margin = new Padding(Retrait, 0, 0, Agrandir(12)) };
        var bouton = copier == null ? null : CreerBouton(copier, false, false);
        var cadre = new Cadre(couleurs, echelle, Font) { Width = Agrandir(Largeur) - Retrait - (bouton == null ? 0 : bouton.GetPreferredSize(Size.Empty).Width + bouton.Margin.Left), Margin = Padding.Empty };
        champ = cadre.Champ;
        champ.Text = LireTexte(decrit, "valeur");
        champ.ReadOnly = !EstVrai(decrit, "modifiable");
        champ.AccessibleName = LireTexte(decrit, "libelle");
        rangee.Controls.Add(cadre);
        if (bouton != null)
        {
            var valeur = champ.Text;
            bouton.Click += (source, evenement) => Clipboard.SetText(valeur);
            rangee.Controls.Add(bouton);
        }
        contenu.Controls.Add(rangee);
    }

    private void AjouterLien(Dictionary<string, object> decrit)
    {
        if (decrit == null) return;
        contenu.Controls[contenu.Controls.Count - 1].Margin = Padding.Empty; // le lien suit le dernier texte, sans espace
        var lien = new LinkLabel { Text = LireTexte(decrit, "texte"), AutoSize = true, LinkColor = couleurs.Texte, ActiveLinkColor = couleurs.TexteDiscret, LinkBehavior = LinkBehavior.AlwaysUnderline, Margin = new Padding(0, 0, 0, Agrandir(12)) };
        // L'Explorateur ouvre la page avec les droits habituels de la personne, non ceux d'administrateur de cette fenêtre.
        lien.LinkClicked += (source, evenement) => Process.Start(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe"), "\"" + LireTexte(decrit, "adresse") + "\"");
        contenu.Controls.Add(lien);
    }

    private Bouton CreerBouton(string libelle, bool estPrincipal, bool aBouclier)
    {
        return new Bouton(couleurs, echelle, estPrincipal, aBouclier) { Text = libelle, Font = Font, UseMnemonic = false, AutoSize = true, Margin = new Padding(Agrandir(8), 0, 0, 0) };
    }

    private Bouton AjouterBouton(string libelle, bool estPrincipal, bool aBouclier)
    {
        if (libelle == null) return null;
        var bouton = CreerBouton(libelle, estPrincipal, aBouclier);
        boutons.Controls.Add(bouton);
        return bouton;
    }

    [DllImport("user32.dll")]
    private static extern bool SetProcessDPIAware();

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr fenetre, int attribut, ref int valeur, int taille);
}

// Thèmes « Monochrome » de l'application, selon le mode clair ou sombre de Windows. Avec un thème à contraste élevé, les couleurs choisies par la personne.
internal sealed class Couleurs
{
    public bool EstSombre;
    public Color Fond, FondDiscret, Texte, TexteDiscret, FondPrincipal, TextePrincipal, FondBouton, Bordure, Rouge;

    public static Couleurs Lire()
    {
        if (SystemInformation.HighContrast) return new Couleurs { Fond = SystemColors.Window, FondDiscret = SystemColors.Window, Texte = SystemColors.WindowText, TexteDiscret = SystemColors.WindowText, FondPrincipal = SystemColors.Highlight, TextePrincipal = SystemColors.HighlightText, FondBouton = SystemColors.Control, Bordure = SystemColors.ControlText, Rouge = SystemColors.WindowText };
        var theme = Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", 1);
        if (0.Equals(theme)) return new Couleurs { EstSombre = true, Fond = Creer(0x000000), FondDiscret = Creer(0x161616), Texte = Creer(0xF0F6FC), TexteDiscret = Creer(0x9A9A9A), FondPrincipal = Creer(0xE4E4E7), TextePrincipal = Creer(0x1B1B1B), FondBouton = Creer(0x1F1F1F), Bordure = Creer(0x6B6B6B), Rouge = Creer(0xF85149) };
        return new Couleurs { Fond = Creer(0xFFFFFF), FondDiscret = Creer(0xF2F2F2), Texte = Creer(0x1B1B1B), TexteDiscret = Creer(0x5E5E5E), FondPrincipal = Creer(0x1B1B1B), TextePrincipal = Creer(0xFFFFFF), FondBouton = Creer(0xFFFFFF), Bordure = Creer(0x878787), Rouge = Creer(0xD1242F) };
    }

    private static Color Creer(int valeur)
    {
        return Color.FromArgb(valeur | unchecked((int)0xFF000000));
    }

    // Mélange deux couleurs : part de la seconde, de 0 à 1.
    public static Color Meler(Color premiere, Color seconde, float part)
    {
        return Color.FromArgb((int)(premiere.R + (seconde.R - premiere.R) * part), (int)(premiere.G + (seconde.G - premiere.G) * part), (int)(premiere.B + (seconde.B - premiere.B) * part));
    }
}

internal static class Dessin
{
    // Rectangle aux coins arrondis. Sans contour si bordure est vide.
    public static void Remplir(Graphics graphique, RectangleF zone, float rayon, Color fond, Color bordure, float epaisseur)
    {
        graphique.SmoothingMode = SmoothingMode.AntiAlias;
        graphique.PixelOffsetMode = PixelOffsetMode.Half;
        if (!bordure.IsEmpty) zone.Inflate(-epaisseur / 2, -epaisseur / 2);
        using (var trace = new GraphicsPath())
        using (var pinceau = new SolidBrush(fond))
        using (var crayon = new Pen(bordure, epaisseur))
        {
            var cote = rayon * 2;
            trace.AddArc(zone.Left, zone.Top, cote, cote, 180, 90);
            trace.AddArc(zone.Right - cote, zone.Top, cote, cote, 270, 90);
            trace.AddArc(zone.Right - cote, zone.Bottom - cote, cote, cote, 0, 90);
            trace.AddArc(zone.Left, zone.Bottom - cote, cote, cote, 90, 90);
            trace.CloseFigure();
            graphique.FillPath(pinceau, trace);
            if (!bordure.IsEmpty) graphique.DrawPath(crayon, trace);
        }
    }
}

// Bouton de 32 pixels de haut, aux coins de 4 pixels. Le bouton principal a la couleur contraire de la page.
internal sealed class Bouton : Button
{
    private const TextFormatFlags Format = TextFormatFlags.SingleLine | TextFormatFlags.NoPrefix | TextFormatFlags.NoPadding | TextFormatFlags.VerticalCenter;

    private readonly Couleurs couleurs;
    private readonly float echelle;
    private readonly bool estPrincipal;
    private readonly Image bouclier; // des actions qui demandent une autorisation
    private bool estSurvole;
    private bool estEnfonce;

    public Bouton(Couleurs couleurs, float echelle, bool estPrincipal, bool aBouclier)
    {
        this.couleurs = couleurs;
        this.echelle = echelle;
        this.estPrincipal = estPrincipal;
        if (aBouclier) bouclier = LireBouclier();
        SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
        MouseEnter += (source, evenement) => { estSurvole = true; Invalidate(); };
        MouseLeave += (source, evenement) => { estSurvole = false; Invalidate(); };
        MouseDown += (source, evenement) => { estEnfonce = true; Invalidate(); };
        MouseUp += (source, evenement) => { estEnfonce = false; Invalidate(); };
    }

    private int LargeurBouclier { get { return bouclier == null ? 0 : (int)(24 * echelle); } } // 16 pixels et l'espace qui suit

    public override Size GetPreferredSize(Size proposee)
    {
        var texte = TextRenderer.MeasureText(Text, Font, Size.Empty, Format).Width + LargeurBouclier;
        return new Size(Math.Max((int)(96 * echelle), texte + (int)(32 * echelle)), (int)(32 * echelle));
    }

    protected override void OnPaint(PaintEventArgs evenement)
    {
        var graphique = evenement.Graphics;
        var fond = estPrincipal ? couleurs.FondPrincipal : couleurs.FondBouton;
        var texte = estPrincipal ? couleurs.TextePrincipal : couleurs.Texte;
        if (estSurvole && !SystemInformation.HighContrast) fond = Couleurs.Meler(fond, estPrincipal ? couleurs.Fond : couleurs.Texte, estEnfonce ? 0.2f : 0.1f);
        graphique.Clear(Parent.BackColor);
        var zone = new RectangleF(0, 0, Width, Height);
        if (Focused && ShowFocusCues) // contour du clavier, séparé du bouton par un espace
        {
            Dessin.Remplir(graphique, zone, 5 * echelle, Parent.BackColor, couleurs.Texte, 2 * echelle);
            zone.Inflate(-3 * echelle, -3 * echelle);
        }
        Dessin.Remplir(graphique, zone, 4 * echelle, fond, estPrincipal ? Color.Empty : couleurs.Bordure, Math.Max(1, (int)echelle));
        var largeur = TextRenderer.MeasureText(graphique, Text, Font, Size.Empty, Format).Width;
        var gauche = (Width - largeur - LargeurBouclier) / 2;
        var cote = (int)(16 * echelle);
        if (bouclier != null) graphique.DrawImage(bouclier, new Rectangle(gauche, (Height - cote) / 2, cote, cote));
        TextRenderer.DrawText(graphique, Text, Font, new Rectangle(gauche + LargeurBouclier, 0, largeur, Height), texte, Format);
    }

    protected override void Dispose(bool libere)
    {
        if (libere && bouclier != null) bouclier.Dispose();
        base.Dispose(libere);
    }

    private static Image LireBouclier()
    {
        var information = new IconeSysteme { Taille = (uint)Marshal.SizeOf(typeof(IconeSysteme)) };
        if (SHGetStockIconInfo(77, 0x100, ref information) != 0) return null; // SIID_SHIELD, SHGSI_ICON
        using (var icone = Icon.FromHandle(information.Icone))
        {
            var image = icone.ToBitmap();
            DestroyIcon(information.Icone);
            return image;
        }
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct IconeSysteme
    {
        public uint Taille;
        public IntPtr Icone;
        public int RangSysteme;
        public int Rang;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string Chemin;
    }

    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    private static extern int SHGetStockIconInfo(int icone, uint options, ref IconeSysteme information);

    [DllImport("user32.dll")]
    private static extern bool DestroyIcon(IntPtr icone);
}

// Champ de 32 pixels de haut, aux coins de 4 pixels. Son contour prend la couleur du texte quand la personne y écrit.
internal sealed class Cadre : Panel
{
    public readonly TextBox Champ;
    private readonly Couleurs couleurs;
    private readonly float echelle;

    public Cadre(Couleurs couleurs, float echelle, Font police)
    {
        this.couleurs = couleurs;
        this.echelle = echelle;
        DoubleBuffered = true;
        ResizeRedraw = true;
        Height = (int)(32 * echelle);
        Cursor = Cursors.IBeam;
        Champ = new TextBox { AutoSize = false, BorderStyle = BorderStyle.None, Font = police, Height = police.Height + (int)(2 * echelle), BackColor = couleurs.Fond, ForeColor = couleurs.Texte }; // la hauteur automatique coupe le bas des lettres
        Champ.GotFocus += (source, evenement) => Invalidate();
        Champ.LostFocus += (source, evenement) => Invalidate();
        Controls.Add(Champ);
        Click += (source, evenement) => Champ.Focus();
    }

    protected override void OnLayout(LayoutEventArgs evenement)
    {
        base.OnLayout(evenement);
        if (Champ == null) return;
        var marge = (int)(12 * echelle);
        Champ.SetBounds(marge, (Height - Champ.Height) / 2, Width - 2 * marge, Champ.Height);
    }

    protected override void OnPaint(PaintEventArgs evenement)
    {
        Dessin.Remplir(evenement.Graphics, new RectangleF(0, 0, Width, Height), 4 * echelle, couleurs.Fond, Champ.Focused ? couleurs.Texte : couleurs.Bordure, (Champ.Focused ? 2 : 1) * Math.Max(1, (int)echelle));
    }
}

// Barre dont un segment avance sans fin : la durée de l'étape est inconnue.
internal sealed class Progression : Control
{
    private readonly Couleurs couleurs;
    private readonly System.Windows.Forms.Timer minuterie = new System.Windows.Forms.Timer { Interval = 16 };
    private readonly Stopwatch duree = Stopwatch.StartNew();

    public Progression(Couleurs couleurs)
    {
        this.couleurs = couleurs;
        AccessibleRole = AccessibleRole.ProgressBar;
        SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer, true);
        SetStyle(ControlStyles.Selectable, false);
        minuterie.Tick += (source, evenement) => Invalidate();
        minuterie.Start();
    }

    protected override void OnPaint(PaintEventArgs evenement)
    {
        evenement.Graphics.Clear(couleurs.Fond);
        Dessin.Remplir(evenement.Graphics, new RectangleF(0, 0, Width, Height), Height / 2f, Couleurs.Meler(couleurs.Fond, couleurs.Texte, 0.15f), Color.Empty, 1);
        var segment = Width * 0.3f;
        var avance = duree.ElapsedMilliseconds % 2000 / 2000f; // un passage dure deux secondes
        var gauche = Math.Max(0, avance * (Width + segment) - segment);
        var droite = Math.Min(Width, avance * (Width + segment));
        if (droite - gauche > Height) Dessin.Remplir(evenement.Graphics, new RectangleF(gauche, 0, droite - gauche, Height), Height / 2f, couleurs.Texte, Color.Empty, 1);
    }

    protected override void Dispose(bool libere)
    {
        if (libere) minuterie.Dispose();
        base.Dispose(libere);
    }
}
