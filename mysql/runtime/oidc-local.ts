import * as oidc from 'openid-client';
import {randomBytes} from 'node:crypto';
import type {VerifiedIdentity} from './sessions.ts';

import {LOCAL_ORIGIN,originPolicy,type AppOrigin} from './origin-policy.ts';
export {LOCAL_ORIGIN};
export const CALLBACK = LOCAL_ORIGIN + '/auth/callback';
type Transaction = {state:string;nonce:string;verifier:string;expires:number};
export interface LoginProvider {
  start():Promise<{binding:string;url:string}>;
  finish(binding:string,url:URL):Promise<VerifiedIdentity>;
}
export async function connectIdentityProvider(env:NodeJS.ProcessEnv=process.env,appOrigin:AppOrigin=LOCAL_ORIGIN):Promise<{provider:LoginProvider;issuer:string}> {
  const callback=originPolicy(appOrigin).callback;
  if(env.VK_LOCAL_OIDC_ENABLED!=='yes')throw new Error('Local OIDC not enabled');
  const issuer=env.F360_ID_ISSUER ?? '';
  const clientId=env.F360_ID_CLIENT_ID ?? '';
  const secret=env.F360_ID_CLIENT_SECRET ?? '';
  const u=new URL(issuer);
  if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||!clientId||!secret)throw new Error('Invalid OIDC configuration');
  const config=await oidc.discovery(u,clientId,undefined,oidc.ClientSecretPost(secret));
  if(config.serverMetadata().issuer!==issuer)throw new Error('Issuer mismatch');
  oidc.enableNonRepudiationChecks(config);
  const transactions=new Map<string,Transaction>();
  const provider:LoginProvider={
    async start(){
      const now=Date.now();
      for(const [key,tx] of transactions)if(tx.expires<=now)transactions.delete(key);
      if(transactions.size>=128)throw new Error('Too many pending logins');
      const binding=randomBytes(32).toString('base64url');
      const tx={state:oidc.randomState(),nonce:oidc.randomNonce(),verifier:oidc.randomPKCECodeVerifier(),expires:now+300000};
      transactions.set(binding,tx);
      const url=oidc.buildAuthorizationUrl(config,{redirect_uri:callback,response_type:'code',scope:'openid',state:tx.state,nonce:tx.nonce,code_challenge:await oidc.calculatePKCECodeChallenge(tx.verifier),code_challenge_method:'S256'});
      return {binding,url:url.href};
    },
    async finish(binding,url){
      const tx=transactions.get(binding);transactions.delete(binding);
      if(!tx||tx.expires<=Date.now()||url.origin+url.pathname!==callback||
        url.searchParams.getAll('state').length!==1||url.searchParams.get('state')!==tx.state||
        url.searchParams.getAll('code').length!==1||!url.searchParams.get('code'))throw new Error('Invalid login transaction');
      const token=await oidc.authorizationCodeGrant(config,url,{pkceCodeVerifier:tx.verifier,expectedState:tx.state,expectedNonce:tx.nonce,idTokenExpected:true});
      const claims=token.claims();
      if(!claims?.sub||claims.iss!==issuer)throw new Error('Invalid verified identity');
      return {issuer:claims.iss,subject:claims.sub};
    }
  };
  return {provider,issuer};
}
