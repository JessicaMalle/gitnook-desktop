# Security Policy

## Supported Versions

Security updates are applied to the latest release on the `main` branch.

| Version | Supported          |
| ------- | ------------------ |
| 0.1.x   | :white_check_mark: |

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report vulnerabilities privately via GitHub:
1. Go to the **Security** tab of this repository.
2. Click **Report a vulnerability** (GitHub Private Vulnerability Reporting).
3. Include steps to reproduce, the affected version, and any potential impact.

## Local Security Design

- Tokens and API keys configured in **GitNook Desktop** are saved strictly in `~/.config/gitnook-desktop/config.json` with `0700`/`0600` owner-only permissions on Unix/macOS and are **never** written into `.git/config`.
- In-memory HTTP `Authorization` headers are strictly scoped to exact origin matches (`scheme://host[:port]`) and redacted from Git error outputs.
