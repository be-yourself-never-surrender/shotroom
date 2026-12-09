# Security Policy

## Local-First Privacy Architecture

Shotroom is designed so user assets and credentials stay under your direct control:

- **API Keys**: Stored exclusively in your browser's `localStorage` and forwarded only to the upstream endpoints you configure.
- **Projects & Media**: Stored locally in browser `IndexedDB` (`shotroom-studio-db`) with zero external cloud upload unless you call a configured AI provider.
- **Proxy SSRF Protection**: The production CORS relay implementations (`server/index.mjs`, `deploy/cpanel/api/ai-proxy.php`, and `server/proxy.py`) block requests to loopback (`127.0.0.1`, `localhost`, `::1`) and cloud instance metadata endpoints (`169.254.169.254`, `metadata.google.internal`) by default in shared/public deployments.

## Reporting a Vulnerability

If you discover a security vulnerability in Shotroom (such as an SSRF bypass in `/api/ai-proxy`, XSS in script/storyboard rendering, or unsafe dependency behavior):

1. **Do not** disclose the issue publicly in GitHub Issues before it has been reviewed.
2. Open a private GitHub Security Advisory on the repository or contact the maintainer directly via GitHub (`@be-yourself-never-surrender`).
3. Include clear reproduction steps, affected file paths, and potential impact. We aim to acknowledge reports within 48 hours.
