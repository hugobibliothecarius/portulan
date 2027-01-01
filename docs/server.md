# Dedicated server

English | [Français](fr/serveur.md)

A dedicated server syncs a group's shared notes around the clock, even when the owner closes Portulan on their device.

## Overview

To install and update a dedicated server, you need an administrator account on the computer and you'll type commands in a terminal. Only one person in the group needs to do this.

If you use Portulan on your own, or if members work only when your device is on, you don't need a dedicated server. The server can run in the app instead. In that case, only the [Server URL](#server-url) section applies to you.

## How it works

The server is a single executable file that contains everything it needs. Install it on a computer that stays on, running Windows 10 or later, macOS, or Linux with systemd. It becomes a service: it starts with the computer, without a window, under its own system account.

The server accepts connections only from its own computer, on port 4321. A port is a number that identifies each service on a computer. Your other devices need a [URL](#server-url) to reach the server.

## Installation

First turn off automatic sleep in your system settings: a sleeping server doesn't respond.

### Installing on Windows

1. Install Tailscale on the server, then sign in to your account. The files are on Tailscale's [Download](https://tailscale.com/download) page. If your server already has a [URL](#server-url), go to step 2.
2. On the [Releases](https://github.com/portulan-org/portulan/releases/latest) page, on the server, download the file whose name starts with `portulan-serveur-` and ends with `win-x64.exe`.
3. Double-click the file, click **Install**, then click **Yes** when Windows asks for your permission. If Windows shows the “Windows protected your PC” window, check the publisher as described in the [Installation](installation.md#windows) guide.
4. Check the server URL, then click **Create link**. Portulan connects the Tailscale address to the server, and Tailscale stays connected when no one is signed in. If Tailscale asks you to turn on HTTPS, click **Open page**.
5. Click **Copy**.
6. Host a group on the server. The link is valid for 7 days.
   - Create a group: open the Portulan app. Next to Create group, click **Create**, then select **Dedicated server**. Paste the link.
   - Transfer a group: open the Portulan app. In the group settings, go to the General section, click the value for Hosting, then choose **Dedicated server**. Paste the link.

> [!WARNING]
> Turning on HTTPS adds the computer name to a public log. First remove any personal or confidential information from that name.

### Installing on Windows from the terminal

A terminal is a window where you give your computer written instructions. Press `Enter` after each command. The commands do the same as the installation window. They also give you the server options, such as a group's short name or the backup folder.

1. On the [Releases](https://github.com/portulan-org/portulan/releases/latest) page, on the server, download the file whose name starts with `portulan-serveur-` and ends with `win-x64.exe`.
2. Open the **Start** menu and type `terminal`. Right-click **Terminal**, click **Run as administrator**, then click **Yes**. On Windows 10, type `powershell` and right-click **Windows PowerShell**.
3. Go to the file's folder, `Downloads` by default:

   ```powershell
   cd "$HOME\Downloads"
   ```

4. Install the service. Replace `X.Y.Z` with the number in the file name:

   ```powershell
   .\portulan-serveur-X.Y.Z-win-x64.exe install
   ```

   If Windows shows the “Windows protected your PC” window, check the publisher as described in the [Installation](installation.md#windows) guide.

5. Connect a URL to port 4321, as described in [Server URL](#server-url).
6. Create the server link. Replace the example address with yours, using `wss://` instead of `https://`:

   ```powershell
   & "C:\Program Files\portulan-serveur\portulan-serveur.exe" link wss://server.example.ts.net
   ```

7. Host a group on the server. The link is valid for 7 days.
   - Create a group: open the Portulan app. Next to Create group, click **Create**, then select **Dedicated server**. Paste the link.
   - Transfer a group: open the Portulan app. In the group settings, go to the General section, click the value for Hosting, then choose **Dedicated server**. Paste the link.

### Installing on macOS and Linux

A terminal is a window where you give your computer written instructions. Press `Enter` after each command.

1. On the [Releases](https://github.com/portulan-org/portulan/releases/latest) page, download the file whose name starts with `portulan-serveur-` and ends with:
   - `mac-arm64` for a Mac with Apple silicon.
   - `linux-x64` for Linux, on a computer with a 64-bit Intel or AMD processor.
2. Copy the file to the server, then rename it `portulan-serveur`.
3. On the server, open a terminal in the file's directory. On macOS, it's the Terminal app, in the `Utilities` folder of your `Applications` folder. Then make the file executable:

   ```bash
   chmod +x portulan-serveur
   ```

4. Install the service. This also copies the `portulan-serveur` command to the system:

   ```bash
   sudo ./portulan-serveur install
   ```

   `sudo` runs the command with administrator privileges. When the terminal asks for it, type your computer account password. The password isn't shown as you type.

5. Connect a URL to port 4321, as described in [Server URL](#server-url).
6. Create the server link. Replace the example address with yours, using `wss://` instead of `https://`:

   ```bash
   sudo portulan-serveur link wss://server.example.ts.net
   ```

7. Host a group on the server. The link is valid for 7 days.
   - Create a group: open the Portulan app. Next to Create group, click **Create**, then select **Dedicated server**. Paste the link.
   - Transfer a group: open the Portulan app. In the group settings, go to the General section, click the value for Hosting, then choose **Dedicated server**. Paste the link.

### Verifying the file

This check is optional. It proves that the file is the one from the Releases page. It's useful on Linux, where the file has no system signature. GitHub's `gh` tool must be installed and signed in to your account. Before you rename the file, type this command with the version number and the file name:

```bash
gh release verify-asset v0.1.0 portulan-serveur-0.1.0-linux-x64 --repo portulan-org/portulan
```

## Server URL

The server URL lets clients, the members' devices, reach the server. It starts with `https://` or `wss://`, and access is encrypted.

### Access types

There are three types of remote access. Each one has a visual guide:

- [Virtual private network](https://portulan.org/access-virtual-private-network.html): remote access to an encrypted network. Tailscale is installed and running on the server and the clients. The URL is private, with Tailscale's domain name.
- [Internet](https://portulan.org/access-internet.html): remote access to a server exposed to the internet. Tailscale is installed and running on the server only. The URL is public, with Tailscale's domain name. Only group members have access to its notes. This feature of Tailscale, called Funnel, is in beta.
- [Custom domain](https://portulan.org/access-custom-domain.html): remote access to a hosted server. The server is hosted and configured by the host, encryption included. The URL is public, with the host's domain name.

Source: Tailscale, [Tailscale Funnel](https://tailscale.com/docs/features/tailscale-funnel).

### Choosing access in the app

If the server runs in the app, the owner chooses the access type on the device that hosts the server. At first, access is set to **None**: only you have access to the server, on this device.

1. For a virtual private network or the internet, install Tailscale on this device and sign in to your account. On Linux, also allow your account to change Tailscale by typing `sudo tailscale set --operator=$USER` in a terminal.
2. In the General section of the group settings, click the value in the Access row, then select **Virtual private network**, **Internet**, or **Custom domain**.
3. Click **Turn on**. Portulan connects the URL to the server. If Tailscale opens a web page, accept the activation. For a custom domain, enter the URL instead, then click **Save**.

If you invite a member before you choose an access type, Portulan asks you to choose one first.

Going from a virtual private network to the internet, or back, doesn't change the URL. Tailscale offers three URLs per device, so a device can host up to three groups this way.

### Access to a dedicated server

The three access types also work with a dedicated server. This guide recommends the virtual private network. To find out which devices need Tailscale, see [Tailscale](installation.md#tailscale) in the installation guide.

With a custom domain, the URL can't include a path after the domain name. For example: `https://server.example.org`.

### Setting up Tailscale

In a virtual private network, only the devices on your network and the Tailscale accounts you share the server with can reach the URL. You don't need to open any ports on your router.

1. Install Tailscale on the server, then sign in to your account. Get the files from the Tailscale page [Download](https://tailscale.com/download).
2. Set up Tailscale for your system:
   - On Windows, right-click the Tailscale icon in the system tray, open **Preferences**, click **Run unattended**, then click **Yes**. Tailscale then stays connected when no one is logged in.
   - On a Mac, turn on the `tailscale` command: in Tailscale's **Settings**, find the command line (CLI) section, click **Show me how**, then click **Install Now**.
3. Connect the URL to the server's port. On Windows, type the command in a terminal opened as administrator:

   On Windows:

   ```powershell
   tailscale serve --bg 4321
   ```

   On macOS or Linux:

   ```bash
   sudo tailscale serve --bg 4321
   ```

   If Tailscale gives you a web page, open it to turn on HTTPS. Tailscale keeps this configuration after the computer restarts.
4. Show the URL, such as `https://server.example.ts.net`:

   ```bash
   tailscale serve status
   ```

For access through the internet, replace `serve` with `funnel` in the command in step 3. The server is then exposed to the internet, but only group members have access to its notes.

> [!WARNING]
> Turning on HTTPS adds the computer's name to a public log. First remove any personal or confidential information from that name.

> [!NOTE]
> On Windows, the **Run unattended** option belongs to the account that turns it on. Source: Tailscale, [Keep Tailscale running when I'm not logged in to my computer](https://tailscale.com/docs/how-to/run-unattended).

> [!NOTE]
> On a Mac, the Tailscale app runs only while a user is logged in. After a restart, log in on the server. Source: Tailscale, [Three ways to run Tailscale on macOS](https://tailscale.com/docs/concepts/macos-variants).

> [!NOTE]
> Tailscale's free plan is for noncommercial use only, with up to 6 users. Source: Tailscale, [Pricing](https://tailscale.com/pricing).

### Key expiry

Tailscale gives each device a key that authorizes it on your virtual private network. By default, the key expires after 180 days. The device then loses its connection until you sign in again. To prevent this, turn off key expiry on the server:

1. Open the Machines page of the [Tailscale admin console](https://login.tailscale.com/admin/machines).
2. Open the server's **···** menu, then click **Disable Key Expiry**.

Source: Tailscale, [Key expiry](https://tailscale.com/docs/features/access-control/key-expiry).

### Giving a member access

In a virtual private network, each member needs two links: the link generated by Tailscale and shared by the server host, then the invite link generated by Portulan and shared by the group owner. The host gives access to the server in Tailscale. There are two ways:

- Sharing the server: the member uses their own Tailscale account and can reach the server only. They don't count toward your network's user limit.
- Inviting to your network: the member joins your Tailscale network and counts as one of the 6 users of the free plan.

This guide recommends sharing. Source: Tailscale, [Inviting vs. sharing](https://tailscale.com/docs/reference/inviting-vs-sharing).

1. On the Machines page of the Tailscale admin console, open the server's **···** menu, then click **Share**.
2. In the **Copy invite link** tab, click **Copy share link**.
3. If the server runs in the app, paste this link in the window for inviting a member. Portulan copies it with the invite and the steps to follow. Otherwise, send the link to the member. An unused link is valid for 30 days.

The member follows [Invited member's devices](installation.md#invited-members-devices). This link doesn't replace the Portulan invite.

## Updates

An update replaces the executable and keeps the group's data, access, and backups. The owner and admins get a notice in Portulan when the server version is older than the app version.

On Windows, double-click the new file, click **Update**, then click **Yes**. For a group with a short name, use the following commands.

1. Put the new file on the server, as described in steps 1 to 3 of the installation [on Windows from the terminal](#installing-on-windows-from-the-terminal) or [on macOS and Linux](#installing-on-macos-and-linux).
2. Run the installation from the new file:

   On Windows:

   ```powershell
   .\portulan-serveur-X.Y.Z-win-x64.exe install
   ```

   On macOS or Linux:

   ```bash
   sudo ./portulan-serveur install
   ```

The server restarts during the installation. If a group has a short name, add `--group short-name` to the command.

## File locations

| Contents | Windows | macOS | Linux |
| --- | --- | --- | --- |
| Data | `C:\ProgramData\Portulan\donnees\portulan` | `/usr/local/var/portulan` | `/var/lib/portulan` |
| Backups | `C:\ProgramData\Portulan\sauvegardes\portulan` | `/usr/local/var/backups/portulan` | `/var/backups/portulan` |
| Log | `C:\ProgramData\Portulan\journaux\portulan\portulan.log` | `/usr/local/var/log/portulan/portulan.log` | `journalctl -u portulan` |

On Windows, only an administrator can open these folders. The `ProgramData` folder is hidden: type its location in the File Explorer address bar.

On Windows and macOS, a log larger than 5 MB is copied to `portulan.log.ancien`, then cleared. On Linux, the system limits the size of the log.

## Built-in protections

The server has the following protections:

- After 20 denied access requests or 20 rejected invite codes in 10 minutes, the server blocks the device's address for up to 10 minutes.
- A member with valid access isn't blocked, even if they use the same address.
- Content sent by an unknown person isn't read, except for an invite or the creation of a group.
- A connection to notes without valid access is closed after 15 seconds, or as soon as it exceeds 1 MB.
- A message larger than 16 MB closes the connection.
- Websites can't open connections to notes.

For the responsibilities of the person who manages the server and the known limitations, see [Security](security.md#responsibilities).

### Disk encryption

The server doesn't encrypt stored notes. Disk encryption protects them if the device is stolen while it's turned off. Installing from the terminal shows a recommendation if the disk isn't encrypted. The owner can also see the disk's status in the General section of the group settings.

Encrypting the disk where the server is installed is recommended. Portulan also works without this encryption. If an organization manages your device, it also manages this setting.

Follow the steps on the device that runs the server, then keep the disk's recovery key somewhere other than on this device. This key isn't the group's recovery key.

On macOS:

1. Open the Apple menu in the top-left corner of the screen, then click **System Settings**.
2. Click **Privacy & Security**, then click **FileVault**.
3. Turn on FileVault, then select how to unlock the disk if you forget your password.

Source: Apple, [Protect data on your Mac with FileVault](https://support.apple.com/en-ca/HT208344).

On Windows, with an administrator account:

1. Open **Settings**, then **Privacy & security** and **Device encryption**.
2. Turn on **Device encryption**.
3. If this option is missing and your edition is Windows Pro, Enterprise, or Education, search for “BitLocker” in the Start menu. Click **Manage BitLocker**, then click **Turn on BitLocker**.

If Windows asks for a Microsoft account to finish encryption, the disk isn't protected yet. Portulan then shows “Pending” and works without this sign-in.

Windows Home doesn't include BitLocker. If Device encryption is missing there too, the device doesn't support it, or your account isn't an administrator account.

Sources: Microsoft, [Device Encryption in Windows](https://support.microsoft.com/en-us/windows/0c453637-bc88-5f74-5105-741561aae838) and [BitLocker Drive Encryption](https://support.microsoft.com/en-us/windows/security/encryption/bitlocker-drive-encryption).

On Linux, you turn on full disk encryption while installing Ubuntu. If Ubuntu is already installed without encryption, you need to reinstall Ubuntu to turn it on. Reinstalling deletes all files on the disk:

1. Copy your files to another device or an external drive, along with the group's latest backup and recovery key.
2. Reinstall Ubuntu and turn on disk encryption during installation.
3. Install Portulan, then [recover the group](usage.md#recovering-a-group).

Source: Ubuntu, [Full disk encryption](https://documentation.ubuntu.com/security/security-features/storage/encryption-full-disk/).

## Backup

The server creates a backup every day its data changes and keeps the last 30. It encrypts them if the group has a recovery key. An encrypted backup also contains the notes that members sync without sharing. Without a key, anyone with access to the file can read the backup.

To store backups on another drive, first create the directory, then specify it when you install or update the server:

On Windows:

```powershell
.\portulan-serveur-X.Y.Z-win-x64.exe install --backup "D:\Portulan"
```

On macOS or Linux:

```bash
sudo ./portulan-serveur install --backup /path/to/directory
```

On Windows, choose a folder on an NTFS drive connected to the computer, not a network drive. On Linux, choose a directory outside `/home`, `/root`, `/run/user`, `/tmp`, and `/var/tmp`, because the server can't access them.

To recover a server from a backup, install the executable on a server with no data. The command asks for the recovery key:

On Windows:

```powershell
.\portulan-serveur-X.Y.Z-win-x64.exe install --restore "D:\Portulan\backup.zip"
```

On macOS or Linux:

```bash
sudo ./portulan-serveur install --restore /path/to/backup.zip
```

## Multiple groups

One computer can host servers for several groups. Each group has its own service, data, and port, starting at 4322. Choose a short name of up to 20 characters that starts with a letter and contains only unaccented lowercase letters, numbers, and hyphens:

On Windows:

```powershell
.\portulan-serveur-X.Y.Z-win-x64.exe install --group short-name
```

On macOS or Linux:

```bash
sudo ./portulan-serveur install --group short-name
```

Commands for this group then have their own beginning. On Windows, it's `& "C:\Program Files\portulan-serveur-short-name\portulan-serveur.exe"`. On macOS and Linux, it's `portulan-serveur-short-name`.

Each group also has its own address. With Tailscale, choose another port for the address and specify the group's port:

On Windows:

```powershell
tailscale serve --bg --https=8443 4322
```

On macOS or Linux:

```bash
sudo tailscale serve --bg --https=8443 4322
```

The group's address then ends with this port. For example: `https://server.example.ts.net:8443`.

## Owner access

If you're the owner and you've lost both your devices and your recovery key, you can use a link to get back into the group. This link is valid for 15 minutes and replaces your other devices:

On Windows:

```powershell
& "C:\Program Files\portulan-serveur\portulan-serveur.exe" link --owner
```

On macOS or Linux:

```bash
sudo portulan-serveur link --owner
```

Paste the link in **Join group**.

## Licenses

This command shows the license for Portulan and those for the components in the executable:

On Windows:

```powershell
& "C:\Program Files\portulan-serveur\portulan-serveur.exe" licenses
```

On macOS or Linux:

```bash
portulan-serveur licenses
```

## Uninstalling

Uninstalling removes the service and the executable. Data and backups stay on the server.

On Windows:

```powershell
& "C:\Program Files\portulan-serveur\portulan-serveur.exe" uninstall
```

On macOS or Linux:

```bash
sudo portulan-serveur uninstall
```
