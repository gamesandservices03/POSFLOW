import {getStore} from '@netlify/blobs';
import {timingSafeEqual} from 'node:crypto';
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const day=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const price=(m,d)=>m.history.filter(x=>x[0]<=d).sort((a,b)=>a[0].localeCompare(b[0])).at(-1)?.[1]??m.price;
export default async (req)=>{try{
 if(req.method!=='POST')return response({error:'Method not allowed'},405);
 const raw=await req.text();if(raw.length>2000000)return response({error:'Request too large'},413);
 const a=JSON.parse(raw),store=getStore({name:'posflow',consistency:'strong'}),secret=process.env.NETLIFY_SYNC_KEY||'',auth=req.headers.get('authorization')||'',expected='Bearer '+secret;
 const trusted=secret.length>=32&&Buffer.byteLength(auth)===Buffer.byteLength(expected)&&timingSafeEqual(Buffer.from(auth),Buffer.from(expected));
 if(['publish','pull','ack'].includes(a.action)){
 if(!trusted)return response({error:'Unauthorized'},401);
 if(a.action==='publish'){await store.setJSON('snapshot',a.snapshot);return response({ok:true});}
 if(a.action==='pull'){const {blobs}=await store.list({prefix:'pending/'});const orders=(await Promise.all(blobs.slice(0,50).map(b=>store.get(b.key,{type:'json'})))).filter(Boolean);return response({orders});}
 for(const id of (a.ids||[]).slice(0,50)){if(/^ONL-[a-zA-Z0-9-]{10,80}$/.test(id)){const o=await store.get('pending/'+id,{type:'json'});if(o){await store.setJSON('receipt/'+id,{id,items:o.items,total:o.total});await store.delete('pending/'+id);}}}return response({ok:true});}
 if(a.action==='submit'){
 const url=process.env.GAS_WEB_APP_URL;if(!url||!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(url)||secret.length<32)return response({error:'Ordering connection unavailable. Your cart is retained; retry later.'},503);
 try{const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...a,secret}),signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Connection failed');const result=await r.json();return response(result,result.error?409:200);}catch(e){return response({error:'Unable to confirm submission. Retry with the same cart to avoid duplicates.'},503);}
 }
 const s=await store.get('snapshot',{type:'json'});if(!s?.enabled||!a.key||a.key!==s.key)return response({error:'Online ordering unavailable. Please approach cashier.'},403);
 if(s.storeOpen===false) return response({error:'Store is closed. Please visit again when we reopen.'},403);const d=day();if(a.action==='menu')return response({company:s.company,Categories:s.categories,Flavors:s.flavors,Menu:s.menu.map(m=>[m.id,m.name,m.category,price(m,d),m.hasFlavors===true,m.available!==false])});
 return response({error:'Unknown action'},400);
 }catch(e){return response({error:e.message||'Request failed'},400);}};
