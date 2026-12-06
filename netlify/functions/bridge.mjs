import {getStore} from '@netlify/blobs';
import {timingSafeEqual} from 'node:crypto';
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const day=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const price=(m,d)=>m.history.filter(x=>x[0]<=d).sort((a,b)=>a[0].localeCompare(b[0])).at(-1)?.[1]??m.price;
export default async (req)=>{try{
 if(req.method!=='POST')return response({error:'Method not allowed'},405);
 const raw=await req.text();if(raw.length>4000000)return response({error:'Request too large'},413);
 const a=JSON.parse(raw),store=getStore({name:'posflow',consistency:'strong'}),secret=process.env.NETLIFY_SYNC_KEY||'',auth=req.headers.get('authorization')||'',expected='Bearer '+secret;
 const trusted=secret.length>=32&&Buffer.byteLength(auth)===Buffer.byteLength(expected)&&timingSafeEqual(Buffer.from(auth),Buffer.from(expected));
 if(raw.length>500000&&!(trusted&&a.action==='publish'))return response({error:'Request too large'},413);
 if(['publish','pull','ack'].includes(a.action)){
 if(!trusted)return response({error:'Unauthorized'},401);
 if(a.action==='publish'){await store.setJSON('snapshot',a.snapshot);return response({ok:true});}
 if(a.action==='pull'){const {blobs}=await store.list({prefix:'pending/'});const orders=(await Promise.all(blobs.slice(0,50).map(b=>store.get(b.key,{type:'json'})))).filter(Boolean);return response({orders});}
 for(const id of (a.ids||[]).slice(0,50)){if(/^ONL-[a-zA-Z0-9-]{10,80}$/.test(id)){const o=await store.get('pending/'+id,{type:'json'});if(o){await store.setJSON('receipt/'+id,{id,items:o.items,total:o.total});await store.delete('pending/'+id);}}}return response({ok:true});}
 const s=await store.get('snapshot',{type:'json'});if(!s?.enabled||!a.key||a.key!==s.key)return response({error:'Online ordering unavailable. Please approach cashier.'},403);
 const d=day();if(a.action==='menu')return response({company:s.company,Categories:s.categories,Flavors:s.flavors,Menu:s.menu.map(m=>[m.id,m.name,m.category,price(m,d),m.hasFlavors===true,m.available!==false])});
 if(a.action!=='submit')return response({error:'Unknown action'},400);
 if(!/^[a-zA-Z0-9-]{10,80}$/.test(a.request||''))throw Error('Invalid request');const id='ONL-'+a.request;
 const prior=await store.get('receipt/'+id,{type:'json'})||await store.get('pending/'+id,{type:'json'});if(prior)return response({id,items:prior.items,total:prior.total});
 const customer=String(a.customer||'').trim().toUpperCase();if(!customer||customer.length>80||/^[=+@-]/.test(customer)||!['DINE-IN','TAKE-OUT'].includes(a.type))throw Error('Invalid customer or order type');
 let items=[],usage=Object.create(null),total=0,units=0;
 for(const [k,q] of Object.entries(a.cart||{})){const m=s.menu.find(x=>x.id===k);if(!m||m.available===false||!Number.isInteger(q)||q<1||(units+=q)>50)throw Error('Invalid quantity');const p=price(m,d);if(a.prices?.[k]!==p)throw Error('Price changed. Reload menu.');const f=a.flavors?.[k]||[];if(!Array.isArray(f)||f.length>q)throw Error('Invalid flavor');for(let j=0;j<q;j++){if(m.hasFlavors===true&&!f[j])throw Error('Choose a flavor for '+m.name);if(m.hasFlavors!==true&&f[j])throw Error('Flavor not applicable');const v=f[j]?s.flavors.find(x=>x[0]===f[j]):null;if(f[j]&&(!v||v[2]===false))throw Error('Invalid flavor');items.push({name:m.name,qty:1,price:p,flavor:v?.[1]||''});}total+=q*p;for(const r of m.usage)usage[r.id]=(usage[r.id]||0)+r.qty*q;}
 if(!items.length)throw Error('Select menu items');await store.setJSON('pending/'+id,{id,date:d,customer,type:a.type,items,usage,total:Math.round(total*100)/100},{onlyIfNew:true});return response({id,items,total:Math.round(total*100)/100});
 }catch(e){return response({error:e.message||'Request failed'},400);}};
