import {beforeAll,afterAll,it,expect} from 'vitest';
import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const owner='00000000-0000-4000-8000-000000000001';let db,sid,other;
const migration=read('supabase/migrations/20261224011000_public_web_revisions.sql');
async function as(role,fn){await db.exec(`reset role;select set_config('request.jwt.claim.sub','${role==='authenticated'?owner:''}',false);set role ${role}`);try{return await fn();}finally{await db.exec('reset role');}}
const current=()=>db.query('select json from public.menus where store_id=$1',[sid]).then(r=>r.rows[0].json);
const rev=(id=sid)=>db.query('select public.get_store_web_revisions($1) as r',[id]).then(r=>r.rows[0].r);
const change=async fn=>{let m=await current();fn(m);await db.query('update public.menus set json=$2 where store_id=$1',[sid,m]);};
beforeAll(async()=>{db=new PGlite();await db.exec(read('tests/fixtures/supabase-prelude.sql'));await db.exec(read('supabase/schema.sql'));await db.query("insert into auth.users(id,email)values($1,'owner@test.invalid')",[owner]);
 for(const slug of ['rev-test','rev-other']){const id=(await db.query("insert into public.stores(slug,name,owner)values($1,'Prueba',$2)returning id",[slug,owner])).rows[0].id;
 await db.query('insert into public.menus(store_id,json)values($1,$2)',[id,{generatedAt:'before',config:{enabled:true},products:[{id:'p',price:12000}],store:{openingHours:{day:1}},delivery:{enabled:true},payments:{methods:{mercadopago:false}},promotions:{enabled:true}}]);if(slug==='rev-test')sid=id;else other=id;}
 await db.exec(read('supabase/migrations/20261224010000_whatsapp_order_control.sql'));await db.exec(migration);
},60000);afterAll(()=>db?.close());
it('no hay payload y permisos son lectura pública, migración idempotente',async()=>{
 await db.exec(migration);
 expect(await as('anon',()=>rev())).toEqual({revision:0,catalog_revision:0,availability_revision:0,service_revision:0,promotions_revision:0,checkout_revision:0});
 await expect(as('anon',()=>db.query('insert into public.store_web_revisions(store_id,revision) values($1,999)',[sid]))).rejects.toThrow(/permission denied/);
});
it('revisiones aisladas aun cuando updated_at no cambia; no spam por generatedAt; tiendas independientes',async()=>{
 // Initial preexisting catalog receives default false WA flag on first write.
 await change(m=>m.generatedAt='first');const start=await rev();
 await change(m=>m.generatedAt='second');expect(await rev()).toEqual(start);
 await change(m=>m.products[0].salesAvailability={paused:true});let r=await rev();expect(r).toEqual({...start,revision:start.revision+1,availability_revision:start.availability_revision+1});
 await change(m=>m.products[0].price=13000);let next=await rev();expect(next).toEqual({...r,revision:r.revision+1,catalog_revision:r.catalog_revision+1});r=next;
 await change(m=>m.delivery.enabled=false);next=await rev();expect(next).toEqual({...r,revision:r.revision+1,service_revision:r.service_revision+1});r=next;
 await change(m=>m.promotions.enabled=false);next=await rev();expect(next).toEqual({...r,revision:r.revision+1,promotions_revision:r.promotions_revision+1});r=next;
 const stamp=(await db.query('select updated_at from public.menus where store_id=$1',[sid])).rows[0].updated_at;
 await change(m=>m.payments.methods.mercadopago=true);next=await rev();expect(next).toEqual({...r,revision:r.revision+1,checkout_revision:r.checkout_revision+1});r=next;
 expect((await db.query('select updated_at from public.menus where store_id=$1',[sid])).rows[0].updated_at).toEqual(stamp);
 await as('authenticated',()=>db.query('select public.set_store_whatsapp_order_state($1,true,0)',[sid]));next=await rev();expect(next).toEqual({...r,revision:r.revision+1,checkout_revision:r.checkout_revision+1});
 expect((await rev(other)).revision).toBe(0);
 const data=(await as('anon',()=>db.query('select * from public.store_web_revisions where store_id=$1',[sid]))).rows[0];
 expect(Object.keys(data).sort()).toEqual(['availability_revision','catalog_revision','checkout_revision','promotions_revision','revision','service_revision','store_id','updated_at']);
});
