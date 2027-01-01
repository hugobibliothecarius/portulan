# Troubleshooting

English | [Français](fr/depannage.md)

Portulan shows a message at the top of the page when you need to take action. Headings in quotation marks are the text of these messages.

## Connection

### “Offline: changes are saved on this device.”

Your device is no longer connected to the server. You can keep working: syncing resumes when the connection is back.

1. Check your internet connection.
2. If the group uses Tailscale, check that it's open and connected on your device.
3. If the message doesn't go away, contact the group owner. If you manage the server, follow [The server isn't responding](#the-server-isnt-responding).

### “Tailscale can't connect to its service.”

Tailscale needs its service to turn on access to the server. Another [virtual private network](installation.md#tailscale) running on the device can block that connection.

1. Disconnect the other virtual private network.
2. Check your internet connection.
3. Click **Turn on** again.

### “Tailscale couldn't get the address's certificate.”

The certificate encrypts the connection to the server. The service that issues it limits the number of failures per hour. Wait an hour, then click **Turn on** again. Source: Let's Encrypt, [Rate Limits](https://letsencrypt.org/docs/rate-limits/).

### “The group server has been unreachable since…”

The server hasn't responded for more than 7 days. If the group uses Tailscale, check your device's connection to it, then contact the group owner. Portulan keeps your changes on your device.

### “The server is on this device with no remote access.”

Other members no longer have access to the group. Click **Add** in the message, then choose a [remote access type](server.md#choosing-access-in-the-app).

### “The group server has moved.”

The owner needs to choose a remote access type in the General section of the group settings.

## Access

### The invite has expired

An invite is valid for 7 days. Ask the owner or an admin to renew it. In the Members section of the group settings, they click **Renew invite**, then send you the new link.

### A device link has expired

The link is valid for 15 minutes. Create another one in the Devices section of your settings.

### “You're no longer a member of this group”

The owner or an admin removed your access. To come back to the group, ask them for a new invite.

### “This device is no longer linked to your profile”

You removed this device, or you recovered the group on another device. [Add it again](usage.md#adding-a-device) from a device linked to your profile.

### “Access expired”

You haven't used this device for more than 90 days, but you've used another one. Your notes are still on the device. [Add it again](usage.md#adding-a-device) from another device linked to your profile, or ask the group owner for a link.

### “This group was deleted”

The owner deleted the group. Click **Remove from this device** to close the group in Portulan.

## Notes

### “Your unsent text is saved in…”

The note was deleted or merged, or your access was removed, before your changes were sent. Your text is in the `.md` file named in the message.

### A note opens in source mode

Source mode shows the note's text with its formatting symbols, such as `**` for bold. Portulan couldn't read this note's formatting. The text is complete, and you can edit it.

## Backup

### “Automatic backup: the selected folder wasn't found.”

Portulan can't access the drive or cloud service that contains the folder. Connect the drive, start the service, or select another folder in the Backup section of your settings.

### The recovery key is lost

In the Backup section of the group settings, click **Replace**. Portulan encrypts future backups with the new key. Existing backups open only with the old one.

If you've also lost your devices, restore your access from the [dedicated server](server.md#owner-access).

## Server

### “Server update needed”

The server version is older than the app version. Follow [Updates](server.md#updates) in the server guide.

### “Couldn't change the workspaces: the server needs an update.”

The group's server doesn't support workspaces yet. Follow [Updates](server.md#updates) in the server guide, then try again.

### The server isn't responding

These steps are for the person who manages the server. Type the commands in a [terminal](server.md#installation).

If the server runs in the app, check that Portulan is open on the device that runs the server. Then follow these steps on that computer:

1. Check that the computer is turned on. On a Mac, log in: the Tailscale app needs an open user session. On Windows, turn on Tailscale's **Run unattended** option, as described in [Setting up Tailscale](server.md#setting-up-tailscale).
2. Check that Tailscale is connected:

   ```bash
   tailscale status
   ```

   If Tailscale asks you to sign in, the device's key may have expired. Sign in again, then [turn off key expiry](server.md#key-expiry).
3. Check that the URL points to the server's port:

   ```bash
   tailscale serve status
   ```

   If no URL is shown, connect it again, as described in [Setting up Tailscale](server.md#setting-up-tailscale).
4. Restart the computer. A dedicated server starts with it.
5. For a dedicated server, check the log, where the server records its errors. To find it, see [File locations](server.md#file-locations).

## Other issues

Portulan records its errors on your device, in one file per day, and keeps the last 14 files. A file may contain a note's title.

To view them, open the **Help** menu, then click **Open error logs folder**. On Windows, first click the menu button (`☰`) in the upper-left corner of the window.

To report a bug, see [Contributing](../CONTRIBUTING.md).
