# Security Policy

## Supported Versions

| Version | Supported |
|---------|-----------|
| main    | ✅        |

## Reporting a Vulnerability

**Do not open a public issue for security vulnerabilities.**

Report privately via GitHub's [security advisory form](../../security/advisories/new).

Include:
- Description of the vulnerability and its impact
- Steps to reproduce
- Affected component (API, frontend, auth, ingest)
- Any suggested fix

We aim to acknowledge reports within 48 hours and resolve critical issues within 7 days.

## Scope

In scope: authentication bypasses, injection vulnerabilities (SQL, XSS, command), privilege escalation, sensitive data exposure, CSRF, insecure direct object references.

Out of scope: rate limiting / DoS (reported but lower priority), issues requiring physical access, social engineering.
