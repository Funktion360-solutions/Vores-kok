# F1.02 — Simply infrastructure
Status: staging schema installed and MySQL version confirmed by user; external TLS and application connectivity unverified.

## Decisions and constraints
Simply MySQL is the approved primary data store; MacBook Pro self-hosting replaces Vercel as web/API runtime (see f1-self-hosting.md). The account has an Enterprise hosting product and other existing hosting products. Do not reuse the existing website schema. Prefer a dedicated hosting product/account or separate credential boundary where possible. Simply states that multiple databases on one product share the same database user; a separate schema on that product is NOT a separate credential/security boundary. Confirm the risk before using a shared product for production.

The available Simply connector lists databases but does not create them or run SQL. Use the Simply control panel to create a dedicated staging database, with a suffix containing staging, on the selected product. Do not change the default database or DNS. No existing records are imported.

## Read-only connection probe
Use an Oracle MySQL 8+ client supporting VERIFY_IDENTITY. Create a local login path interactively:
```sh
mysql_config_editor set --login-path=vores-kok-staging --host=YOUR_MYSQL_HOST --user=YOUR_MYSQL_USER --port=3306 --password
# If needed, obtain and validate the provider's CA chain and set VK_MYSQL_SSL_CA to its local path.
bash scripts/dev/simply-mysql-probe.sh YOUR_STAGING_DATABASE_NAME
```
Never paste the password into chat or put it in command arguments, code, Git or browser environment variables. Login path is local only; delete it when no longer needed. Verify CA trust and hostname; never disable TLS verification. The probe reads server version, schema charset/collation, connection variables, SSL session status, table count and Unicode rendering. Report sanitized results; do not publish account identifiers or credentials. Connection variables are not proof of actual per-plan quotas. Confirm limits with Simply support and test under bounded load.

## Future self-hosted server integration
Use Node runtime, not edge runtime, for MySQL TCP connections. Select and pin the driver in the pnpm lockfile after verifying MySQL server compatibility. Use parameterized queries, verified TLS (rejectUnauthorized true), UTC datetime handling and utf8mb4. Store secrets as server-only environment variables, scoped to the local staging service; never use NEXT_PUBLIC_. Do not send DB credentials to clients. Use a small bounded reusable pool, finite connection/acquisition timeouts and load tests against Simply's confirmed concurrency limits. A server-only authenticated health probe must not expose SQL details. Do not make a public endpoint that reports infrastructure secrets.

## Backup and migration gates
Simply documents daily backups retained for 30 days, and database restoration from its control panel. Independently export and encrypt staging/production backups, test recovery to a separate database, preserve Supabase source and media during cutover. Check version, collation, timezone, transactional engine, constraints, full-text behavior and Danish search semantics. Do not assume PostgreSQL SQL/RLS/RPC can be replayed as MySQL SQL. Rebuild authorization in API and use composite tenant keys. No production cutover before full test parity.

## Sources
- https://www.simply.com/en/support/faq/mysql/5-mysql-database-administration/
- https://www.simply.com/en/support/faq/general/121-restoration-of-files-data/
- https://www.simply.com/en/support/faq/mysql/868-charset-and-collation-on-a-mysql-database/
- https://www.simply.com/en/support/faq/general/837-can-i-run-nodejs-applications-on-my-webhosting/

## Exit criteria
Dedicated staging schema created; verified TLS probe passes; actual server capabilities and quota confirmed; MacBook connectivity and connection limits validated; backup restore rehearsal successful; credential isolation decision recorded. None of these live checks is claimed complete yet.
