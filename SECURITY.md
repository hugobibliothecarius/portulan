# Security policy

English | [Français](docs/fr/SECURITY.md)

Report security vulnerabilities privately through GitHub. To learn how notes are protected and what the group is responsible for, see [Security](docs/security.md).

## Reporting a vulnerability

1. Open the **Security** tab of this repository.
2. Click **Report a vulnerability**.
3. Include your version of Portulan, your operating system, the steps to reproduce the vulnerability, and its impact.

> [!WARNING]
> Never describe a vulnerability in the Issues tab, which is public.

## Supported versions

Only the latest version receives fixes.

## Code scanning

CodeQL, GitHub's code scanning tool, looks for vulnerabilities every time code is pushed to `main`, then every week as long as the repository is active. It creates an alert for each problem it finds, with a severity level.

## Handling alerts

The project maintainer reviews every CodeQL alert:

| Severity | Handling |
| --- | --- |
| Critical or High | The alert is resolved before the next release. No version is published while it's open. |
| Medium | The alert is resolved within 90 days. |
| Low | The alert is reviewed. There's no deadline for a fix. |

An alert is resolved when the code is fixed, or when the alert is dismissed with a written explanation, for example if the reported problem can't occur in Portulan.
