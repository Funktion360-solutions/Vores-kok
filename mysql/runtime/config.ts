import type { PoolOptions } from 'mysql2/promise';
import { readFileSync } from 'node:fs';

export class StagingConfigError extends Error {}

/** Staging only. No fallback to a production schema or insecure TLS. */
export function stagingOptions(env: NodeJS.ProcessEnv = process.env): PoolOptions {
  function required(key: string): string {
    const value = env[key];
    if (!value || !value.trim()) throw new StagingConfigError('Missing ' + key);
    return value;
  }
  const database = required('MYSQL_DATABASE');
  if (!/^[a-zA-Z0-9_]+_voreskok_staging$/.test(database)) {
    throw new StagingConfigError('Refusing non-Vores-Kok staging database');
  }
  const port = Number(env.MYSQL_PORT ?? '3306');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new StagingConfigError('Invalid MYSQL_PORT');
  return {
    host: required('MYSQL_HOST'), port,
    user: required('MYSQL_USER'), password: required('MYSQL_PASSWORD'), database,
    charset: 'utf8mb4', timezone: 'Z', dateStrings: true,
    connectTimeout: 10000, connectionLimit: 3, maxIdle: 2, idleTimeout: 60000,
    waitForConnections: true, queueLimit: 10, enableKeepAlive: true,
    multipleStatements: false,
    ssl: {
      rejectUnauthorized: true, verifyIdentity: true, minVersion: 'TLSv1.2',
      ...(env.MYSQL_SSL_CA ? { ca: readFileSync(env.MYSQL_SSL_CA) } : {})
    }
  };
}
