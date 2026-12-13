# ADR: Vores Kok 2.0 self-hosting (replaces Vercel)
Date: 2026-12-11. Approved user decision: MacBook Pro 2016, 8 GB RAM, Simply MySQL retained. No change to macOS, DNS, production or existing deployments is authorized by this ADR alone.

## Topology
GitHub source/CI -> MacBook (Next.js Node runtime, future server API, private .NET worker) -> Simply MySQL over identity-verified TLS.
Web binds to 127.0.0.1 for first staging runs. iPhone/iPad use the authenticated HTTPS API only after private test connectivity and authorization are ready. No MySQL credentials in apps. Mambeno sync disabled pending permissions; no external content in CI.

## Runtime
Use a supported OS and Node >=22, pnpm 10.28.0 as pinned in package.json. Apple officially supports Monterey as latest for 2016 models; exact installed OS unknown. Do not install unsupported runtime or replace macOS blindly. If the installed OS cannot safely run the required software, prefer a supported lightweight Linux VM (subject to virtualization support, disk and RAM checks), keeping macOS. With 8 GB RAM, start with one web process, a small MySQL pool and no local AI model. Test memory and disk under load before adding the .NET worker. Docker is optional; no public deployment on an unpatched host.

## Local preparation
From a fresh clone or clean checkout of v2/f1-baseline:
```sh
bash scripts/dev/self-host-preflight.sh
```
Confirm actual installed OS, available disk, Node and pnpm. Do not use production env. Prepare ignored apps/web/.env.local using a separate test Supabase project or local emulator; current Next app still directly depends on Supabase Auth/PostgREST. Then:
```sh
VK_STAGING_CONFIRMED=yes bash scripts/dev/self-host-web.sh
```
The runner builds only the existing web app and binds localhost:3000. It is not a MySQL-backed application yet. Inspect local HTTP in browser. No automatic service installation or network exposure. Later add launchd (macOS) or systemd (Linux), with non-admin service user, restart policy, log rotation, restricted secrets and tested recovery. Do not keep interactive dev server running as production.

## Simply status
User verified MySQL 8.4.13-13, utf8mb4, default utf8mb4_0900_ai_ci, reported max_connections=900 and max_user_connections=100; phpMyAdmin session uses TLS_AES_256_GCM_SHA384. All 18 expected staging tables present by user SQL output. Verify unit seed count separately. These values do not prove available quota or external TLS identity validation. From Mac use scripts/dev/simply-mysql-probe.sh with locally configured MySQL login path and certificate verification. Credentials shared with other schemas under the hosting product; use a separate credential boundary for production. No secret in GitHub or chat.

## Internet access
For private tests use existing private network/VPN if available; for future public access use authenticated application behind HTTPS reverse proxy or outbound tunnel (e.g. Cloudflare Tunnel). Tunnel is an option, not an installed service. No router port forwarding or DNS/nameserver changes without explicit review. Gate public launch on supported host, isolation, secure sessions, API authorization, backup/restore, rate limits, monitoring and availability. Do not expose MySQL, .NET admin endpoints, or debugging services. Never expose the temporary Supabase environment. A laptop needs adequate cooling, power, disk, network and tested recovery after restarts; battery condition should be checked.

## Implementation order
1. Host readiness and local web smoke check.
2. Verified Mac-to-Simply TLS probe; confirm unit seed and schema parity.
3. Server-only MySQL adapter and transactional auth/household services; pin dependencies and lockfile.
4. Recipe/kitchen API migration and parity tests; clients move to typed API.
5. Secure private media, background worker, identity integration, staging import and rollback.
6. Only then public ingress and production cutover. Keep existing services and source data until verified.
