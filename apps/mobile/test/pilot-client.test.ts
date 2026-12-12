import { describe, expect, it, vi } from 'vitest';
import { PilotClient, PILOT_ORIGIN } from '../src/lib/pilot-client';
describe('local native transport',()=>{
 it('exchanges one-time code and scopes bearer to simulator API',async()=>{
  const mock=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(JSON.stringify({data:{token:'T'.repeat(43),expires_in:900}}))).mockResolvedValueOnce(new Response(JSON.stringify({data:[]}))).mockResolvedValueOnce(new Response(JSON.stringify({data:{ok:true}})));
  const c=new PilotClient(mock);await c.pair('C'.repeat(43));await c.households();
  expect(mock.mock.calls[0]?.[0]).toBe(PILOT_ORIGIN+'/api/mobile/exchange');
  expect(mock.mock.calls[1]?.[1]?.headers).toMatchObject({Authorization:'Bearer '+'T'.repeat(43)});
  expect(mock.mock.calls[1]?.[1]?.credentials).toBe('omit');
  await c.logout();expect(c.connected).toBe(false);await expect(c.households()).rejects.toMatchObject({status:401});
 });
 it('scales only through validated read-only endpoint',async()=>{
  const mock=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(JSON.stringify({data:{token:'T'.repeat(43),expires_in:900}}))).mockResolvedValueOnce(new Response(JSON.stringify({data:{}})));
  const c=new PilotClient(mock),h='00000000-0000-4000-8000-000000000010',r='00000000-0000-4000-8000-000000000091';await c.pair('C'.repeat(43));await c.recipe(h,r,6);
  expect(mock.mock.calls[1]?.[0]).toBe(PILOT_ORIGIN+'/api/mobile/households/'+h+'/recipes/'+r+'?servings=6');
  expect(()=>c.recipe(h,r,0)).toThrow('invalid_servings');
 });
 it('discards a late pairing response after local sign-out',async()=>{
  let finish: (r:Response)=>void=()=>undefined;
  const mock=vi.fn<typeof fetch>().mockImplementation(()=>new Promise<Response>(resolve=>{finish=resolve;}));
  const c=new PilotClient(mock),pending=c.pair('C'.repeat(43));c.clear();
  finish(new Response(JSON.stringify({data:{token:'T'.repeat(43),expires_in:900}})));
  await expect(pending).rejects.toThrow('pilot_session_changed');expect(c.connected).toBe(false);
 });
 it('does not send credentials before pairing or after expiration',async()=>{
  let t=1000;const mock=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(JSON.stringify({data:{token:'T'.repeat(43),expires_in:900}})));
  const c=new PilotClient(mock,()=>t);await expect(c.households()).rejects.toMatchObject({status:401});await c.pair('C'.repeat(43));t+=900000;await expect(c.households()).rejects.toMatchObject({status:401});expect(mock).toHaveBeenCalledTimes(1);
 });
});
