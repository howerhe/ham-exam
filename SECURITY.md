# Security Policy

## Reporting a Vulnerability

Please report security issues privately by opening a GitHub security advisory for this repository when available, or by contacting the maintainer through GitHub.

Do not disclose vulnerabilities publicly until there has been time to investigate and publish a fix.

## Secrets

Do not commit Cloudflare credentials, D1 database secrets, Turnstile secrets, recovery phrases, or exported backup files. Use environment variables or Cloudflare dashboard secrets for deployment-specific values.

## Supported Versions

This project is currently pre-1.0. Security fixes target the latest `main` branch unless otherwise noted.
