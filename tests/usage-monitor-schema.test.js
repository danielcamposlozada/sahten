import {describe,expect,it} from 'vitest';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const id='aabbccdd-0000-4000-9000-012345678901';
const foreign='aabbccdd-0000-4000-9000-012345678902';
describe('private database usage cache migration',()=>{
  it('only service_role can claim, 24-hour cooldown applies per project',async()=>{
    const db=new PGlite();
    try{
      await db.exec('create role anon; create role authenticated; create role service_role bypassrls; create table public.projects (id uuid primary key)');
      await db.exec(await readFile('supabase/migrations/20261224041146_usage_monitor_cache.sql','utf8'));
      await db.query('insert into public.projects values ($1),($2)',[id,foreign]);
      await db.exec('set role authenticated');
      await expect(db.query('select public.sahten_claim_usage_monitor($1)',[id])).rejects.toThrow('permission denied');
      await expect(db.query('select * from public.sahten_usage_monitor_cache')).rejects.toThrow('permission denied');
      await db.exec('reset role; set role service_role');
      async function claim(pid){return (await db.query('select public.sahten_claim_usage_monitor($1) as won',[pid])).rows[0].won;}
      expect(await claim(id)).toBe(true);
      expect(await claim(id)).toBe(false);
      expect(await claim(foreign)).toBe(true);
      await db.query("update public.sahten_usage_monitor_cache set last_attempt_at=now()-interval '25 hours' where project_id=$1",[id]);
      expect(await claim(id)).toBe(true);
    }finally{await db.close();}
  },15000);
});
