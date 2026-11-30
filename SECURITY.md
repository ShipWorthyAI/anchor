# Security Policy

## Supported Versions

Security updates are applied to the latest minor release of Anchor (`@shipworthy/anchor`, `@shipworthy/anchor-cli`, and the macOS Desktop App) and the `main` branch.

| Version                 | Supported |
| ----------------------- | --------- |
| Latest release / `main` | Yes       |
| Older releases          | No        |

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues, discussions, or pull requests.

Instead, report vulnerabilities privately through [GitHub Security Advisories](https://github.com/ShipWorthyAI/anchor/security/advisories/new).

When submitting a report, please include as much of the following as possible:

- A clear description of the vulnerability and its potential impact.
- Affected component(s) (Core SDK, CLI, Desktop App, or release/build pipeline) and version(s).
- Step-by-step reproduction instructions or a minimal proof of concept.
- Any suggested mitigations or fixes.

### Response Timeline

- **Acknowledgement:** Within 3 business days of receiving your report.
- **Initial Triage & Assessment:** Within 7 business days, including severity assessment and next steps.
- **Remediation & Disclosure:** We will work with you on a fix and coordinate a responsible disclosure timeline before publishing an advisory.

## Security & Privacy Model

Anchor is designed to operate entirely locally on your Mac with no telemetry, analytics, or external backend servers.

### Local Storage Only

- Saved window layouts ("anchors") are stored locally as JSON files in `~/.anchor/anchors`.
- Anchor never transmits layouts, window titles, application names, monitor metadata, or diagnostic logs to ShipWorthyAI or any third-party service.

### macOS Accessibility Permission

- Anchor uses macOS Accessibility APIs and System Events (AppleScript) solely to inspect open windows (application name, window title, position, size, and display association) and move or resize windows when you save, list, or restore an anchor.
- Accessibility access is managed by macOS under **System Settings > Privacy & Security > Accessibility** and can be revoked at any time.

### Optional Location Services

- When saving an anchor, Anchor optionally requests your current coordinates from macOS Location Services to label where a layout was saved (latitude, longitude, accuracy in meters, and timestamp).
- Coordinates are stored strictly in the local anchor file under `~/.anchor/anchors`.
- Saving still succeeds if Location Services access is denied or unavailable.
- Opening the **View map** button in the desktop app explicitly opens a map link in your default browser at your request.

### Local Restore Logs

- Restore operations write structured diagnostic entries (restore ID, timestamps, app names, window titles, target and resulting bounds, and errors) to `~/.anchor/logs/restore.jsonl`.
- Log files rotate automatically to bound local disk usage.
- To disable writing restore logs to disk, set `ANCHOR_DISABLE_RESTORE_LOG=1` in your environment.
- Because restore logs contain open application names and window titles, review and redact sensitive titles before attaching log excerpts to public bug reports.

### Release Integrity & Provenance

- Standalone macOS CLI release archives published on GitHub Releases include SHA-256 checksums (`checksums.txt`) and signed [Packslip](https://packslip.dev) Sigstore bundles (`packslip.sigstore.json`) with GitHub Actions build provenance attestations.
- Official macOS Desktop App `.dmg` releases are signed with an Apple Developer ID certificate and notarized by Apple.
