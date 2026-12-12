import {createHash,randomBytes} from 'node:crypto';
import type {Pool,ResultSetHeader,RowDataPacket} from 'mysql2/promise';

export type VerifiedIdentity = Readonly<{issuer:string;subject:string}>;
interface ActorRow extends RowDataPacket {user_id:string}
const hash = (token:string) => createHash('sha256').update(token,'ascii').digest();
const validToken = (token:unknown):token is string => typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token);
function identityParams(identity:VerifiedIdentity, trustedIssuer:string):[Buffer,Buffer] {
  const url = new URL(trustedIssuer);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw new Error('Invalid configured issuer');
  if (identity.issuer !== trustedIssuer || typeof identity.subject !== 'string' || !identity.subject || Buffer.byteLength(identity.subject)>1024 || Buffer.byteLength(identity.issuer)>1024) throw new Error('Invalid verified identity');
  return [Buffer.from(identity.issuer,'utf8'),Buffer.from(identity.subject,'utf8')];
}
/**
 * INTERNAL ONLY: identity MUST be returned by a successful OIDC authorization
 * code exchange with issuer, audience, signature, nonce, state and PKCE checked.
 * Never call with client claims, email, headers or decoded unverified JWT.
 * The issuer argument is server configuration, never request input.
 * Existing explicit links only; no automatic registration or email matching.
 */
export async function createSession(db:Pool,identity:VerifiedIdentity,trustedIssuer:string):Promise<string|null> {
  const [issuer,subject]=identityParams(identity,trustedIssuer);
  const token=randomBytes(32).toString('base64url');
  const conn=await db.getConnection();
  try{
    await conn.beginTransaction();
    const [links]=await conn.execute<ActorRow[]>('SELECT user_id FROM identity_links WHERE issuer=? AND subject=?',[issuer,subject]);
    if(!links.length){await conn.rollback();return null;}
    const actor=links[0].user_id;
    const [profiles]=await conn.execute<RowDataPacket[]>('SELECT id FROM profiles WHERE id=? FOR UPDATE',[actor]);
    if(!profiles.length){await conn.rollback();return null;}
    // Existing link must still belong to the same user. Limit active sessions without evicting others.
    const [active]=await conn.execute<RowDataPacket[]>('SELECT COUNT(*) AS n FROM app_sessions WHERE user_id=? AND revoked_at IS NULL AND expires_at>UTC_TIMESTAMP(6)',[actor]);
    if(Number(active[0].n)>=100){await conn.rollback();return null;}
    const [result]=await conn.execute<ResultSetHeader>(
      `INSERT INTO app_sessions(token_hash,issuer,subject,user_id,created_at,expires_at)
       SELECT ?,i.issuer,i.subject,i.user_id,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)+INTERVAL 8 HOUR
       FROM identity_links i WHERE i.issuer=? AND i.subject=? AND i.user_id=?`,
      [hash(token),issuer,subject,actor]);
    await conn.commit();return result.affectedRows===1?token:null;
  }catch(e){await conn.rollback();throw e;}finally{conn.release();}
}
/** Resolve the actor on every authenticated request. Live link and expiry checked. */
export async function resolveSession(db:Pool,token:unknown):Promise<string|null> {
  if(!validToken(token))return null;
  const [rows]=await db.execute<ActorRow[]>(
    `SELECT s.user_id FROM app_sessions s JOIN identity_links i
     ON i.issuer=s.issuer AND i.subject=s.subject AND i.user_id=s.user_id
     WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>UTC_TIMESTAMP(6)`,
    [hash(token)]);
  return rows[0]?.user_id??null;
}
/** Idempotent logout for the presented bearer token. No arbitrary user IDs. */
export async function revokeSession(db:Pool,token:unknown):Promise<void> {
  if(!validToken(token))return;
  await db.execute('UPDATE app_sessions SET revoked_at=UTC_TIMESTAMP(6) WHERE token_hash=? AND revoked_at IS NULL',[hash(token)]);
}
