# FAQ

English | [Français](fr/faq.md)

Answers to common questions about how Portulan works, security, network, connection, updates, and backup.

## How it works

### Is Portulan free?

Yes. Portulan is free, and its code is public.

Tailscale, the app that connects your devices, has a free plan for noncommercial use with up to 6 users. Source: Tailscale, [Pricing](https://tailscale.com/pricing).

### Can I use Portulan on my own?

Yes. Create a group with yourself as the only member, then select **This device** as the server location. You don't need to install anything else.

You can invite members later. For the steps, see [Creating a group](usage.md#creating-a-group).

### Can I use Portulan on a mobile device?

No. Portulan runs on computers with macOS or Windows.

### What is the group's server?

It's the program that syncs shared notes to members. Each group has its own server, on a computer the owner chooses.

- **This device**: It runs in the app, as long as Portulan is open on the owner's device.
- **Dedicated server**: It runs all the time on a [dedicated device](server.md) with Windows, macOS, or Linux.

### What happens to my notes if I stop using Portulan?

They stay on your device. Each note is a Markdown file (`.md`), an open text format that other apps can read. The files are in the `Portulan` folder of your user folder.

If you leave a group, you lose access to its shared notes. See [Leaving or deleting a group](usage.md#leaving-or-deleting-a-group).

## Security

### Can my notes be accessed from the internet?

No, unless the owner chooses access through the internet or a custom domain. In a virtual private network, the server responds only to your devices and to the Tailscale accounts you've shared the server with. Access is encrypted.

Tailscale access alone isn't enough to read notes. A person must also be a member of the group in Portulan, and the server checks permissions on every request.

With access through the internet or a custom domain, the server is exposed to the internet: anyone can reach it. Only group members have access to its notes.

### Who in the group can read my notes?

Members see what each workspace's access level allows. In a new group, other members can't see your notes in the Journal, Resources, Ideas, and Contacts workspaces. They can see the title and other metadata of your projects and areas, such as their status.

The owner can change these levels. A more open level applies to your notes only after you confirm it. You can also give access to a specific note. To check or change access, see [Sharing](usage.md#sharing).

The owner and the person who manages the server have broader access, as described in [Security](security.md#who-can-read-your-notes).

## Network

### Do I need Tailscale?

Yes, if you use Portulan on more than one device, unless your server has a custom domain. In a virtual private network, Tailscale is installed and running on the server and on every device that connects to it. With access through the internet, it's installed and running on the server only.

You don't need it on a single device. For the steps, see [Installation](installation.md#tailscale).

### Do I need to open a port on my router?

No. With Tailscale, you don't need to change any settings on your router, the device that connects you to the internet. No port forwarding (NAT) is required.

Don't open port 4321 to the internet. The Portulan server accepts connections only from its own computer, and Tailscale forwards connections from your devices to it.

### What if a firewall blocks the connection?

Test the connection on another network, such as your phone's hotspot. Tailscale works with most firewalls without any configuration, but a company or institution's network may block it.

1. If Tailscale connects on the other network, the first network is blocking it.
2. Send the person who manages that network the Tailscale page [What firewall ports should I open to use Tailscale?](https://tailscale.com/docs/reference/faq/firewall-ports)

In the meantime, Portulan keeps your changes on your device.

## Connection

### Can I work offline?

Yes. Portulan keeps your changes on your device, then syncs them when the server connection is back.

Some actions, such as adding a member or a device, require a connection.

### Why is the server offline?

The computer that runs the server is turned off or asleep, Portulan isn't open on it (if the server runs in the app, with or without [Background](usage.md#running-the-server-in-the-background)), or Tailscale is disconnected on one of the devices.

If the group uses Tailscale, first check that it's open and connected on your device. If you don't manage the server, contact the group owner. If you do, follow the steps in [The server isn't responding](troubleshooting.md#the-server-isnt-responding).

### Why did the connection stop after several months?

The Tailscale key on one of the devices may have expired. This key authorizes the device on your virtual private network. By default, you need to renew it every 180 days.

1. On the affected device, open Tailscale, then sign in to your account again.
2. To prevent another server interruption, turn off expiry for the server's key, as described in [Key expiry](server.md#key-expiry).

A Tailscale auth key is different. It's used to add a device without a browser, and its expiry doesn't disconnect a device that's already authorized. Portulan's guides don't use auth keys.

## Updates

### How do I update the app?

Click **Update** when Portulan announces a new version. Then click **Restart** to install it, or quit the app.

If you built the app from the code, you won't get this notice. For the steps, see [Contributing](../CONTRIBUTING.md#setting-up-the-code).

### How do I update the server without losing data?

Install the new version over the old one, without uninstalling the server. Data, access, and backups are kept.

1. Check that there's a recent backup in the [backup directory](server.md#file-locations).
2. Follow [Updates](server.md#updates).

If the server runs in the app, it's updated along with the app.

## Backup

### What if I lose my device?

Remove the lost device from your profile, using another one of your devices. The lost device then no longer has access to the group.

1. In your settings, open the Devices section, then remove the lost device.
2. Install Portulan on the new device, then [link it to your profile](usage.md#adding-a-device).

If you have no other linked device, ask the group owner for a link, as described in the [same section](usage.md#adding-a-device). If you're the owner, follow [Recovering a group](usage.md#recovering-a-group).

Notes that were only on the lost device aren't on the server. You can get them back only from a [backup](usage.md#backup) stored somewhere other than that device.
