// Conservative Danish receipt parser. Every result is an unapproved draft.
export function ore(value){
 const s=String(value??'').trim().replace(',','.');
 if(!/^-?\d{1,7}(?:\.\d{1,2})?$/.test(s))throw Error('Ugyldigt beløb');
 const negative=s.startsWith('-'),[w,f='']=s.replace(/^-/,'').split('.');return (Number(w)*100+Number(f.padEnd(2,'0')))*(negative?-1:1);
}
export function parseReceipt(text){
 if(typeof text!=='string'||text.length>24000)throw Error('Teksten er for lang');
 const rows=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),lines=[],unparsed=[];
 let store='',date='',total=null;
 for(const row of rows){
  const d=/^(?:dato\s*:?\s*)?(\d{2})[./-](\d{2})[./-](\d{4})(?:\s+\d{2}:\d{2}(?::\d{2})?)?$/i.exec(row);
  if(d){const s=d[3]+'-'+d[2]+'-'+d[1],t=Date.parse(s+'T00:00:00Z');if(Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s){date=s;continue;}}
  const m=/^(.+?)\s+(-?\d{1,7}[,.]\d{2})\s*(?:kr\.?)?$/i.exec(row);
  if(m){
   const name=m[1].trim(),price=ore(m[2]);
   if(/^(?:i alt|total|at betale|beløb i alt)\s*:?$/i.test(name)){total=price>=0?price:null;continue;}
   if(/^(?:moms|subtotal|kontant|kort|visa|mastercard|mobilepay|dankort|betaling|returpenge|tilbage|heraf|rabat i alt)\b/i.test(name)){unparsed.push(row);continue;}
   const kind=/\bpant\b/i.test(name)?'deposit':/\b(rabat|besparelse)\b/i.test(name)||price<0?'discount':'product';
   if(lines.length<100&&name.length<=200)lines.push({name,kind,price_ore:price,quantity:null,unit:null});else unparsed.push(row);
  }else if(!store&&row.length<=200&&!/\d/.test(row)&&lines.length===0)store=row;
  else unparsed.push(row);
 }
 return {store,date,total_ore:total,lines,unparsed};
}
