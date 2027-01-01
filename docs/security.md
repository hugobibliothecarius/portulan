# Security

English | [Français](fr/securite.md)

The security of your notes depends on Portulan, on the computer that runs the server, and on every device in the group.

## Overview

The group chooses the computer that stores its shared notes. The Portulan project doesn't run any servers and never receives your notes. Group members are therefore responsible for protecting the server, devices, and backups.

> [!WARNING]
> Portulan is provided without warranty, under the terms of its [license](../LICENSE). Its security hasn't been independently audited.

## Where notes are stored

| Notes | Location |
| --- | --- |
| Notes that are neither shared nor synced | Your device only |
| Notes synced between your devices | Your devices and the group's server |
| Shared notes | The group's server and the devices of members with access |

If a workspace's access level is “Metadata only”, the server also stores the title and visible metadata of your notes in that workspace.

You can restore a deleted note within 90 days. Versions of a note are kept for 12 months, in the same place as the note. People with access to a note can also see its versions, except those from before it was shared. A backup created before the deletion still contains the note.

## Encryption

Encryption makes content unreadable without the key that unlocks it.

| Item | Encrypted by Portulan |
| --- | --- |
| Connection between a device and the server | Yes, encrypted access is required between two computers |
| Group access, stored on your device | Yes, by the device's operating system |
| Server backups | Yes, if the group has a recovery key |
| Notes on your device | No |
| Backups of your device | No |
| Notes on the server | No |

Disk encryption protects what Portulan doesn't encrypt if the computer is stolen while it's turned off. The server guide has the steps for each system, in [Disk encryption](server.md#disk-encryption).

Notes aren't end-to-end encrypted: the server can read their content. Each member also has [keys](member-keys.md), which don't encrypt notes.

## Who can read your notes

| Person | Access |
| --- | --- |
| Member | Notes allowed by [access levels](usage.md#access-levels) and by the access you give |
| Group owner | Notes that a member can see, plus all shared projects and areas, even without being a participant. With the recovery key, also members' synced notes, in a server backup |
| Person who manages the server's computer | All notes stored on the server, including your synced notes |
| Person who uses your computer account | All notes on your device |

The owner can also create a link to add a device on a member's behalf. This link gives access to that member's notes on the server. In the member's settings, the Devices section shows the device and who added it.

To make sure that no group member and no one who manages the server can read a note, don't share it and don't sync it.

## Links and devices

A link gives access to the group to whoever uses it. Send it privately, to one person only.

| Link | Valid for | Effect |
| --- | --- | --- |
| Invite | 7 days | Adds a member to the group |
| Your own device | 15 minutes | Gives access to your profile and your notes on the server |
| Device added by the owner | 24 hours | Gives access to the member's profile and their notes on the server |

Each link works only once. Each device then has its own access, which you can remove without affecting the others.

Access expires after 90 days without use, except for the device you used last and the one that runs the server. Access doesn't expire on a device you use regularly.

A removed member or device loses access to the server immediately. The group's notes are deleted from the device the next time Portulan connects from it. Copies made earlier, such as a PDF or a backup, may remain on the device.

## What Tailscale does

In a virtual private network, Tailscale limits which devices can reach the server and encrypts access. According to its documentation, Tailscale can't decrypt the traffic between your devices.

With access through the internet, the server is exposed to the internet: anyone can reach it. Portulan's access controls are then the only protection for the notes. According to its documentation, Tailscale doesn't decrypt this connection either. Source: Tailscale, [Tailscale Funnel](https://tailscale.com/docs/features/tailscale-funnel).

Tailscale doesn't protect notes already saved on a device or on the server. It doesn't replace Portulan's access controls either: the server checks the person's permissions on every request.

With a custom domain, the server is hosted and configured by the host, encryption included. Access security therefore depends on the host.

## Responsibilities

### Group owner

- Entrust the server to someone reliable, and tell members who manages it.
- Check access levels before you invite members.
- Remove members who leave the group.
- Keep the recovery key somewhere other than your device. Without it, encrypted backups can't be opened.

### Person who manages the server

In a group without a dedicated server, the owner also has these responsibilities.

- Turn on disk encryption.
- Install system updates. Update the [dedicated server](server.md#updates) too, because it doesn't update automatically.
- Limit the number of administrator accounts on the computer.
- Turn on two-factor authentication for the account you use to sign in to Tailscale.
- Keep a copy of the backups on another drive, and check that you can recover from it.

The server's built-in protections are described in [Dedicated server](server.md#built-in-protections).

### Every member

- Lock your computer account with a password, and turn on disk encryption.
- Install system and Portulan updates.
- Remove a lost device in the Devices section of your settings.
- Keep a [backup](usage.md#backup) somewhere other than your device. Server backups include your synced notes only if the group has a recovery key.
- Choose a private location for your backups: anyone with access to it can read them.

## Known limitations

- The project compared the server against levels 1 and 2 of the ASVS, a verification checklist from OWASP. This AI-assisted code review is neither an external audit nor a certification.
- Portulan doesn't ask for a password or a second factor when it opens. Your computer account protects access to your notes.
- The server log contains actions and member IDs. An error message may contain a note's title.
- Portulan's compliance with any law or policy hasn't been assessed. Before you store personal or confidential information, check your organization's rules.

## Reporting a vulnerability

Report vulnerabilities privately, as described in the [Security policy](../SECURITY.md).

## Sources

- Canadian Centre for Cyber Security, [Back up and encrypt data](https://www.cyber.gc.ca/en/guidance/back-and-encrypt-data).
- OWASP, [Application Security Verification Standard 5.0.0](https://github.com/OWASP/ASVS/tree/v5.0.0/5.0).
- Tailscale, [Can Tailscale decrypt my traffic?](https://tailscale.com/kb/1093/can-tailscale-decrypt-my-traffic)
