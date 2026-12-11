import { useState, useRef, useEffect } from 'react';
import { AppState, Linking, Platform, ScrollView, Share, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Banner, Body, Button, Card, Chip, Field, Title } from '@/components/ui';
import {SHORTCUTS,parseShortcut,type ShortcutPage} from '@/lib/apple-shortcuts';
import {NativeCooking} from '@/components/native-cooking';
import {recipeSearch} from '@/lib/native-cooking';
import { useTheme,useLayout } from '@/lib/theme';
import { PilotClient, PilotError, PILOT_ORIGIN, type PilotHousehold, type PilotRecipe, type PilotDetail, type PilotMeal, type PilotStock, type PilotList, type PilotItem } from '@/lib/pilot-client';
type Page=ShortcutPage|'apple';
type Data={recipes:PilotRecipe[];plan:PilotMeal[];shopping:PilotList[];pantry:PilotStock[]};
const initial:Data={recipes:[],plan:[],shopping:[],pantry:[]};
const pages:{id:Page;label:string}[]=[{id:'home',label:'Mit køkken'},{id:'recipes',label:'Opskrifter'},{id:'plan',label:'Madplan'},{id:'shopping',label:'Indkøb'},{id:'pantry',label:'Køkkenlager'},{id:'apple',label:'Apple'}];
const qty=(q:string|null,u:string|null)=>[q===null?'Efter behov':Number(q).toLocaleString('da-DK'),u].filter(Boolean).join(' ');
const range=()=>{const d=new Date();const start=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()));start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);const end=new Date(start);end.setUTCDate(end.getUTCDate()+6);return [start.toISOString().slice(0,10),end.toISOString().slice(0,10)] as const;};
export function MysqlPilot(){
 const {c}=useTheme(),{isWide}=useLayout(),client=useRef(new PilotClient()),serial=useRef(0);
 const [code,setCode]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[homes,setHomes]=useState<PilotHousehold[]>([]),[home,setHome]=useState<PilotHousehold|null>(null),[connected,setConnected]=useState(false),[page,setPage]=useState<Page>('home'),[data,setData]=useState<Data>(initial),[detail,setDetail]=useState<PilotDetail|null>(null),[items,setItems]=useState<{name:string;rows:PilotItem[]}|null>(null);
 const [search,setSearch]=useState(''),[portions,setPortions]=useState(''),[cooking,setCooking]=useState(false);
 const [pendingShortcut,setPendingShortcut]=useState<ShortcutPage|null>(null);
 useEffect(()=>{
  if(Platform.OS!=='ios'||!__DEV__)return;
  let alive=true,received=false;
  const sub=Linking.addEventListener('url',event=>{received=true;const next=parseShortcut(event.url);if(alive&&next)setPendingShortcut(next);});
  void Linking.getInitialURL().then(url=>{if(alive&&!received){const next=parseShortcut(url);if(next)setPendingShortcut(next);}}).catch(()=>undefined);
  return()=>{alive=false;sub.remove();};
 },[]);
 function reset(){setPendingShortcut(null);setCooking(false);setSearch('');setPortions('');serial.current++;client.current.clear();setHomes([]);setHome(null);setData(initial);setDetail(null);setItems(null);setCode('');setConnected(false);setBusy(false);}
 useEffect(()=>{const sub=AppState.addEventListener('change',state=>{if(state!=='active'){setCooking(false);setSearch('');setPortions('');serial.current++;client.current.clear();setHomes([]);setHome(null);setData(initial);setDetail(null);setItems(null);setCode('');setConnected(false);setBusy(false);}});return()=>sub.remove();},[]);
 useEffect(()=>{
  if(!connected)return;
  const timer=setInterval(()=>{
   if(client.current.connected)return;
   setCooking(false);setSearch('');setPortions('');serial.current++;client.current.clear();setHomes([]);setHome(null);setData(initial);setDetail(null);setItems(null);setCode('');setConnected(false);setBusy(false);setError('Parringen er udløbet. Opret en ny kode.');
  },1000);
  return()=>clearInterval(timer);
 },[connected]);
 async function work(fn:(ticket:number)=>Promise<void>){const ticket=++serial.current;setBusy(true);setError('');try{await fn(ticket);}catch(e){if(ticket!==serial.current)return;if(e instanceof PilotError&&e.status===401){reset();setError('Parringen er udløbet. Opret en ny kode.');}else setError('Kunne ikke hente data. Kontrollér den lokale server og parringskoden.');}finally{if(ticket===serial.current)setBusy(false);}}
 async function load(h:PilotHousehold,ticket:number){
  const [from,to]=range(),cl=client.current;
  const [recipes,plan,shopping,pantry]=await Promise.all([cl.recipes(h.id),cl.plan(h.id,from,to),cl.lists(h.id),cl.pantry(h.id)]);
  if(ticket!==serial.current)return;setCooking(false);setPortions('');setHome(h);setData({recipes,plan,shopping,pantry});setDetail(null);setItems(null);
 }
 const allowed=Platform.OS==='ios'&&__DEV__;
 return <SafeAreaView style={{flex:1,backgroundColor:c.cream}}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:24,gap:16,width:'100%',maxWidth:960,alignSelf:'center'}}>
  <Title size="display">Vores Kok 2.0</Title><Body muted>MySQL · Lokal iOS-simulatorpilot · Kun læsning</Body>
  {allowed&&pendingShortcut?<Card style={{gap:8}}><Title size="lg">Åbn genvej</Title><Body>{SHORTCUTS.find(s=>s.page===pendingShortcut)?.label} · {connected&&home?'Bekræft for at åbne i den valgte husstand.':'Forbind først med Funktion360 ID.'}</Body>{connected&&home&&!cooking?<Button title="Åbn genvej" disabled={busy} onPress={()=>{if(!client.current.connected){reset();return;}setPage(pendingShortcut);setDetail(null);setItems(null);setPendingShortcut(null);}}/>:null}<Button title="Afvis genvej" variant="ghost" onPress={()=>setPendingShortcut(null)}/></Card>:null}
  {!allowed?<Banner tone="danger">Piloten er kun tilgængelig i en iOS-udviklingsbuild. Den er ikke en produktionsapp.</Banner>:!connected?<Card style={{gap:14}}>
   <Title>Forbind til dit køkken</Title><Body>Åbn webappen i simulatorens browser, log ind med Funktion360 ID og opret en parringskode under Husstand.</Body>
   <Button variant="secondary" title="Åbn lokal webapp" onPress={()=>void Linking.openURL(PILOT_ORIGIN+'/app').catch(()=>setError('Kunne ikke åbne browseren.'))}/>
   <Field label="Engangskode" value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} secureTextEntry maxLength={43}/>
   <Button title="Forbind" loading={busy} disabled={code.trim().length!==43} onPress={()=>void work(async ticket=>{await client.current.pair(code);if(ticket!==serial.current)return;setCode('');const h=await client.current.households();if(ticket!==serial.current)return;setHomes(h);setConnected(true);if(h[0])await load(h[0],ticket);})}/>
   <Body muted size="xs">Koden bruges én gang. Sessionen varer højst 15 minutter. Appen gemmer ikke opskrifter eller adgangstokens på enheden.</Body>
  </Card>:<>
   {!cooking&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{homes.map(h=><Chip key={h.id} label={h.name} active={home?.id===h.id} onPress={()=>{if(!busy){setHome(null);setData(initial);setDetail(null);setItems(null);void work(ticket=>load(h,ticket));}}}/>)}</View>}
   {!cooking&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{pages.map(p=><Chip key={p.id} label={p.label} active={page===p.id} onPress={()=>{if(!busy){setCooking(false);setPage(p.id);setDetail(null);setItems(null);}}}/>)}</View>}
   {!cooking&&home?<><Body muted>{home.name} · {home.role}</Body><Button variant="secondary" title="Opdatér" loading={busy} onPress={()=>void work(ticket=>load(home,ticket))}/></>:!home?<Body>Ingen aktiv husstand. Vælg en husstand ovenfor.</Body>:null}
   {page==='home'&&<><Title size="xxl">Mit køkken</Title><View style={{flexDirection:isWide?'row':'column',gap:12}}>{([{id:'recipes',label:'Opskrifter',count:data.recipes.length},{id:'plan',label:'Ugens måltider',count:data.plan.length},{id:'shopping',label:'Indkøbslister',count:data.shopping.length},{id:'pantry',label:'Lagervarer',count:data.pantry.length}] as const).map(x=><Card key={x.id} style={{flex:isWide?1:undefined,gap:8}}><Title size="xxl">{x.count}</Title><Body>{x.label}</Body><Button title="Åbn" variant="secondary" onPress={()=>setPage(x.id)}/></Card>)}</View><Body muted>Aktuelle data fra serveren. Oversigter er begrænsede af pilotens API.</Body></>}
   {page==='recipes'&&!detail&&<Field label="Søg i opskrifter" value={search} onChangeText={setSearch}/>}
   {page==='recipes'&&cooking&&detail?<NativeCooking key={detail.id} recipe={detail} exit={()=>setCooking(false)}/>:null}
   {page==='recipes'&&!cooking&&(detail?<Card style={{gap:12}}><Button variant="ghost" title="Tilbage til opskrifter" onPress={()=>setDetail(null)}/><Title size="xxl">{detail.title}</Title><Body>{detail.description}</Body><Body muted>{detail.servings??'–'} portioner · {detail.total_minutes??'–'} min.</Body>{detail.servings!==null&&home?<View style={{gap:8}}><Field label="Portioner" value={portions} onChangeText={setPortions} keyboardType="number-pad" maxLength={4}/><Button title="Beregn portioner" disabled={busy||!/^\d{1,4}$/.test(portions)||Number(portions)<1||Number(portions)>1000} onPress={()=>void work(async ticket=>{const r=await client.current.recipe(home.id,detail.id,Number(portions));if(ticket!==serial.current)return;if(r.version!==detail.version){setError('Opskriften er ændret. Åbn den igen.');return;}setDetail(r);})}/></View>:null}<Button title="Start madlavning" onPress={()=>setCooking(true)}/><Title size="lg">Ingredienser</Title>{detail.ingredients.map(i=><Body key={i.id}>{qty(i.quantity,i.unit??i.unit_code)} · {i.name}</Body>)}<Title size="lg">Fremgangsmåde</Title>{detail.steps.map((s,i)=><Body key={s.id}>{i+1}. {s.body}</Body>)}</Card>:recipeSearch(data.recipes,search).map(r=><Card key={r.id} style={{gap:8}}><Title size="lg">{r.title}</Title><Body muted>{r.servings??'–'} portioner · {r.total_minutes??'–'} min.</Body><Button variant="secondary" title="Se opskrift" disabled={busy||!home} onPress={()=>{if(home)void work(async ticket=>{const result=await client.current.recipe(home.id,r.id);if(ticket===serial.current){setDetail(result);setPortions(String(result.servings??''));}});}}/></Card>))}
   {page==='plan'&&data.plan.map(m=><Card key={m.id}><Body muted>{m.plan_date} · {m.slot}</Body><Title size="lg">{m.title}</Title><Body>{m.servings??'–'} portioner</Body></Card>)}
   {page==='pantry'&&data.pantry.map(s=><Card key={s.id}><Title size="lg">{s.name}</Title><Body>{qty(s.quantity,s.unit??s.unit_code)} · {s.location_name}</Body><Body muted>Bedst før: {s.best_before??'Ikke registreret'}</Body></Card>)}
   {page==='shopping'&&(items?<Card style={{gap:10}}><Title>{items.name}</Title><Button title="Tilbage til lister" variant="ghost" onPress={()=>setItems(null)}/>{items.rows.map(i=><Body key={i.id}>{i.checked?'✓ ':''}{i.name} · {qty(i.quantity,i.unit??i.unit_code)}</Body>)}</Card>:data.shopping.map(l=><Card key={l.id} style={{gap:10}}><Title size="lg">{l.name}</Title><Button title="Vis varer" variant="secondary" disabled={busy||!home} onPress={()=>{if(home)void work(async ticket=>{const rows=await client.current.items(home.id,l.id);if(ticket===serial.current)setItems({name:l.name,rows});});}}/></Card>))}
   {page!=='home'&&page!=='apple'&&!data[page].length&&<Body muted>Ingen registreringer i denne visning.</Body>}
   {page==='apple'&&<Card style={{gap:12}}><Title size="lg">Apple-genveje</Title><Body muted>Opret en genvej i Apples Genveje-app med handlingen Åbn URL. Del kun nedenstående generiske navigationslink. Genvejen kræver stadig en gyldig Vores Kok-session.</Body>{SHORTCUTS.map(s=><View key={s.page} style={{gap:8}}><Body>{s.label}</Body><Body muted size="xs">{s.url}</Body><Button title={'Del link · '+s.label} variant="secondary" onPress={()=>void Share.share({message:s.url}).catch(()=>setError('Kunne ikke dele linket.'))}/></View>)}<Body muted>Widget- og Watch-kildekode er forberedt separat. Ingen private data deles med Apple-genveje.</Body></Card>}
   <Button variant="ghost" title="Afbryd forbindelse" onPress={()=>{void client.current.logout().catch(()=>undefined);reset();}}/>
  </>}
  {error?<Banner tone="danger">{error}</Banner>:null}
 </ScrollView></SafeAreaView>;
}
