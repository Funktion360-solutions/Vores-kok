import {useEffect,useRef,useState} from 'react';
import {Alert,Pressable,View} from 'react-native';
import {Body,Button,Card,Title} from '@/components/ui';
import {useTheme,useLayout} from '@/lib/theme';
import type {PilotDetail} from '@/lib/pilot-client';
import {clock,startTimer,tickTimer,toggleTimer,type CookTimer} from '@/lib/native-cooking';
export function NativeCooking({recipe,exit}:{recipe:PilotDetail;exit:()=>void}){
 const {c}=useTheme(),{isWide}=useLayout(),serial=useRef(0);
 const [checked,setChecked]=useState<string[]>([]),[step,setStep]=useState(0),[timers,setTimers]=useState<CookTimer[]>([]);
 useEffect(()=>{const id=setInterval(()=>setTimers(old=>old.map(t=>tickTimer(t,Date.now()))),500);return()=>clearInterval(id);},[]);
 const current=recipe.steps[step],done=step>=recipe.steps.length;
 const quit=()=>Alert.alert('Afslut madlavning?','Afkrydsninger og timere gemmes ikke.',[{text:'Bliv',style:'cancel'},{text:'Afslut',style:'destructive',onPress:exit}]);
 return <View style={{gap:16}}>
  <Button title="Afslut madlavning" variant="ghost" onPress={quit}/>
  <Title size="xxl">{recipe.title}</Title><Body muted>{recipe.scaled_servings??recipe.servings??'–'} portioner · Midlertidig madlavning</Body>
  <View style={{flexDirection:isWide?'row':'column',gap:12,alignItems:'stretch'}}>
   <Card style={{flex:isWide?1:undefined,gap:12}}><Title size="lg">Mise en place</Title><Body muted>{checked.length} / {recipe.ingredients.length} klargjort</Body>
    {recipe.ingredients.map(i=><Pressable key={i.id} accessibilityRole="checkbox" accessibilityState={{checked:checked.includes(i.id)}} onPress={()=>setChecked(old=>old.includes(i.id)?old.filter(x=>x!==i.id):[...old,i.id])} style={{paddingVertical:12,borderBottomWidth:1,borderColor:c.line}}><Body>{checked.includes(i.id)?'✓':'○'} {i.quantity??''}{i.quantity_max? '–'+i.quantity_max:''} {i.unit??i.unit_code??''} {i.name}</Body></Pressable>)}
   </Card>
   <Card style={{flex:isWide?1.4:undefined,gap:14}}><Title size="lg">{done?'Færdig': 'Trin '+(step+1)+' / '+recipe.steps.length}</Title>
   <Body size="lg">{done?'Alle tilberedningstrin er gennemgået.':current?.body}</Body>
   {current?.timer_seconds&&current.timer_seconds<=172800?<Button title={'Start timer · '+clock(current.timer_seconds)} disabled={timers.length>=20} onPress={()=>{const seconds=current.timer_seconds;if(seconds)setTimers(old=>old.length>=20?old:[...old,startTimer(++serial.current,'Trin '+(step+1),seconds,Date.now())]);}}/>:null}
   <View style={{flexDirection:'row',gap:8}}><Button title="Forrige" variant="secondary" disabled={step===0} onPress={()=>setStep(s=>Math.max(0,s-1))} style={{flex:1}}/><Button title="Næste" disabled={done} onPress={()=>setStep(s=>Math.min(recipe.steps.length,s+1))} style={{flex:1}}/></View>
   </Card>
  </View>
  <Card style={{gap:12}}><Title size="lg">Køkkentimere</Title><Body muted>Kun visuel alarm i aktiv app. Timere slettes ved baggrund, afbrydelse eller udløbet session.</Body>
   {timers.map(t=><View key={t.id} style={{gap:8,paddingVertical:8,borderBottomWidth:1,borderColor:c.line}}><Title>{t.label} · {clock(t.remaining)}</Title><Body>{t.done?'Færdig':t.deadline===null?'Pauset':'Kører'}</Body><View style={{flexDirection:'row',gap:8}}><Button title={t.deadline===null?'Fortsæt':'Pause'} disabled={t.done} variant="secondary" onPress={()=>setTimers(old=>old.map(x=>x.id===t.id?toggleTimer(x,Date.now()):x))}/><Button title="Fjern" variant="ghost" onPress={()=>setTimers(old=>old.filter(x=>x.id!==t.id))}/></View></View>)}
  </Card>
 </View>;
}
