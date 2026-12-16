# Deployment and evaluation

RadIMO Cortex currently supports a single-instance, file-backed Flask application. See [Ubuntu installation](INSTALL_UBUNTU.md) for the existing intranet deployment. The following options describe evaluation and a prospective hosted setup, not an available SaaS product.

| Mode | Scope | Status |
|---|---|---|
| Local evaluation | Local development with synthetic fixtures | Supported |
| On-premises evaluation / pilot | Operator-managed server, VM or suitable container | Subject to the [EULA](../static/EULA.txt); Ubuntu deployment documented |
| Hosted demonstration | Isolated test instance with synthetic data | Deployment concept, not a published demo |
| Hosted clinical service | Separate service terms, security and operational review | Not offered here |

## Minimal hosted demo

A small Linux VPS using the existing Gunicorn/systemd deployment and an HTTPS reverse proxy is a straightforward starting point. A small Python application hosting service with a provider-assigned HTTPS hostname is another option; no purchased domain is required. Check Python compatibility, runtime memory, persistent writable storage, sleeping/restart behaviour and scheduled operations before selecting a platform. Free tiers may be unsuitable for the current workload. Container packaging is not provided in this repository.

- Use a fresh checkout, distinct local configuration and separate `data/`, `uploads/`, `logs/` directories. Never copy clinical data or production credentials.
- Create synthetic fixtures using [TEST_DATA.md](TEST_DATA.md); verify the intended schedule is loaded.
- Keep Gunicorn on loopback behind the reverse proxy on a VPS. Never expose the Flask debug server. Use trusted TLS, network restrictions and an invitation-only gateway (or VPN) until the demo's Internet exposure has been reviewed.
- Generate a unique session secret and distinct access, admin and Sysadmin passwords; enable both access and admin protection. Do not share Sysadmin access. If invited users need admin capabilities, review upload and mutation permissions first.
- Restrict readiness and infrastructure endpoints to authorised monitoring. Review authentication, session security, CSRF, rate limits and authorization on all exposed routes before public use. Confirm unauthenticated and insufficiently privileged requests cannot access protected functions.
- A demo reset must restore only synthetic state, with no shared clinical storage. Test restarts, resets and data isolation, and document provider-specific logs and retention. Keep the existing single-worker architecture until shared-state concurrency is redesigned and tested.

## Identity management: current vs planned

Currently, Cortex uses shared passwords for operational access, admin functions and Sysadmin functions. There are no native individual accounts or AD/OIDC integration.

A future identity integration could use Keycloak as an OIDC identity provider, with named user accounts and server-side authorization in Cortex. Map clinical dispatch/access, department administration and operator-only system administration to distinct permissions; do not trust browser-supplied roles or header values from untrusted sources. Clinic-specific AD/LDAP federation or existing SAML/OIDC identity providers could be connected via the identity service, subject to each clinic's IT requirements. Keep infrastructure administration separate from clinic administration.

For multiple clinics, start with separate Cortex instances, secrets and persistent runtime storage. Identity-provider realms alone do not isolate application data. A shared multi-tenant deployment would require a separately designed and tested authorization and data-isolation model.

## Licensing and operating boundary

Internal evaluation and limited on-premises pilots are governed by the [EULA](../static/EULA.txt). Permanent production use and externally provided hosting services require separate arrangements. A hosted demo should use synthetic data only; it is not a clinical service or a substitute for clinical workflows. Operators must retain independent manual fallback procedures for real-world deployment.
