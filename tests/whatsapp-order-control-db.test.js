import {beforeAll,afterAll,it,expect} from 'vitest';
import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const owner='00000000-0000-4000-8000-000000000001',admin='00000000-0000-4000-8000-000000000002',cashier='00000000-0000-4000-8000-000000000003',outside='00000000-0000-4000-8000-000000000004';let db,sid,pid;
const migration=read('supabase/migrations/20261224010000_whatsapp_order_control.sql');
async function as(role,fn,uid=owner){await db.exec(`reset role;select set_config('request.jwt.claim.sub','${role==='authenticated'?uid:''}',false);select set_config('request.jwt.claims','${JSON.stringify({role})}',false);set role ${role}`);try{return await fn();}finally{await db.exec('reset role');}}
const current=()=>db.query('select json from public.menus where store_id=$1',[sid]).then(r=>r.rows[0].json);
const get=()=>db.query('select public.get_store_whatsapp_order_state($1) as r',[sid]).then(r=>r.rows[0].r);
const set=(on,rev)=>db.query('select public.set_store_whatsapp_order_state($1,$2,$3) as r',[sid,on,rev]).then(r=>r.rows[0].r);
beforeAll(async()=>{db=new PGlite();await db.exec(read('tests/fixtures/supabase-prelude.sql'));await db.exec(read('supabase/schema.sql'));
 await db.query("insert into auth.users(id,email)values($1,'owner@test.invalid'),($2,'admin@test.invalid'),($3,'cashier@test.invalid'),($4,'other@test.invalid')",[owner,admin,cashier,outside]);
 pid=(await as('authenticated',()=>db.query("select public.create_project('Prueba','{}','{}') as id"))).rows[0].id;
 await db.query("insert into public.project_members(project_id,user_id,role)values($1,$2,'admin'),($1,$3,'cajero')",[pid,admin,cashier]);
 sid=(await db.query("insert into public.stores(slug,name,owner,project_id)values('whatsapp-test','Prueba',$1,$2)returning id",[owner,pid])).rows[0].id;
 await db.query('insert into public.menus(store_id,json)values($1,$2)',[sid,{config:{enabled:true},products:[{id:'p',price:12000}],delivery:{enabled:true},payments:{methods:{efectivo:true}},promotions:{enabled:true}}]);await db.exec(migration);
},60000);afterAll(()=>db?.close());
it('menú anterior arranca apagado, controlador público mínimo y escrituras restringidas',async()=>{
 await db.exec(migration);expect(await as('anon',get)).toEqual({enabled:false,revision:0});
 await expect(as('anon',()=>set(true,0))).rejects.toThrow(/permission denied/);
 for(const id of [cashier,outside])await expect(as('authenticated',()=>set(true,0),id)).rejects.toThrow(/forbidden/);
 await expect(as('authenticated',()=>db.query('insert into public.store_whatsapp_order_state(store_id,enabled) values($1,true)',[sid]),admin)).rejects.toThrow(/permission denied/);
});
it('owner/admin cambian solo flag publicado, CAS evita estado obsoleto',async()=>{
 const before=await current();expect(await as('authenticated',()=>set(true,0))).toEqual({enabled:true,revision:1});
 expect(await current()).toEqual({...before,config:{...before.config,whatsappOrdersEnabled:true}});
 expect(await as('anon',get)).toEqual({enabled:true,revision:1});
 expect(await as('anon',()=>db.query('select * from public.store_whatsapp_order_state'))).toHaveProperty('rows.0.enabled',true);
 await expect(as('authenticated',()=>set(false,0),admin)).rejects.toThrow(/whatsapp_state_conflict/);
 const old={...before,products:[{id:'p',price:15000}]};await db.query('update public.menus set json=$2 where store_id=$1',[sid,old]);
 expect(await current()).toEqual({...old,config:{...old.config,whatsappOrdersEnabled:true}});
 expect(await as('authenticated',()=>set(false,1),admin)).toEqual({enabled:false,revision:2});
 expect(await current()).toEqual({...old,config:{...old.config,whatsappOrdersEnabled:false}});
});
