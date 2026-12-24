import {describe,it,expect,vi} from 'vitest';
import {createProjectSignal,subscribeProjectSignal} from '../src/online/projectSignal.js';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
describe('project metadata signals',()=>{
  it('debounces two clients and only reconciles a newer remote version, defers unsaved edits and drops cross-project callbacks',async()=>{
    vi.useFakeTimers();
    try{
      const client={};let ctx={client,id:'a',user:'member',localId:'local',role:'admin',version:3,ready:true};
      let push,closed=0;
      const reconcile=vi.fn(async()=>{ctx.version=5;return {action:'pull'};});
      const receiver=createProjectSignal({context:()=>ctx,reconcile,subscribe:(_client,_id,signal)=>{push=signal;return()=>closed++;}});
      receiver.refresh();push(3);push(4);push(5);
      ctx.ready=false;await vi.advanceTimersByTimeAsync(350);expect(reconcile).not.toHaveBeenCalled();
      ctx.ready=true;receiver.refresh();await vi.advanceTimersByTimeAsync(350);expect(reconcile).toHaveBeenCalledTimes(1);
      push(5);await vi.advanceTimersByTimeAsync(350);expect(reconcile).toHaveBeenCalledTimes(1);
      const old=push;ctx={...ctx,id:'b'};receiver.refresh();expect(closed).toBe(1);
      old(100);await vi.advanceTimersByTimeAsync(350);expect(reconcile).toHaveBeenCalledTimes(1);
      receiver.stop();expect(closed).toBe(2);
    }finally{vi.useRealTimers();}
  });
  it('joins with user token and filters wrong project / full payloads, closes cleanly',async()=>{
    vi.useFakeTimers();
    try{
      let socket;class WS{constructor(){socket=this;}send(m){this.last=JSON.parse(m);}close(){this.closed=true;}}
      const client={url:'https://example.test',anonKey:'key',auth:{user:{id:'member'},token:async()=>'jwt'}};
      const receive=vi.fn(),stop=subscribeProjectSignal(client,'id',receive,{WS});
      await socket.onopen();const join=socket.last;
      expect(join.payload.config.postgres_changes).toEqual(['INSERT','UPDATE'].map(event=>({event,schema:'public',table:'project_sync_signal',filter:'project_id=eq.id'})));
      expect(join.payload.access_token).toBe('jwt');
      const msg=(event,payload,ref)=>socket.onmessage({data:JSON.stringify({topic:join.topic,event,payload,ref})});
      msg('phx_reply',{status:'ok'},join.ref);expect(receive).toHaveBeenCalledWith(null);
      msg('postgres_changes',{data:{type:'UPDATE',record:{project_id:'other',project_version:4}}});
      msg('postgres_changes',{data:{type:'UPDATE',record:{project_id:'id',project_version:4,data:'never used'}}});
      expect(receive.mock.calls).toEqual([[null],[4]]);
      stop();expect(socket.closed).toBe(true);
      await vi.advanceTimersByTimeAsync(120000);expect(vi.getTimerCount()).toBe(0);
    }finally{vi.useRealTimers();}
  });
  it('private RLS membership and trigger only version changes',async()=>{
    const db=new PGlite();
    try{
      await db.exec(`create role anon;create role authenticated;
      create table public.projects(id uuid primary key,version bigint, data jsonb);
      create function public.has_project_role(pid uuid,r text[]) returns boolean language sql stable as $$ select pid='00000000-0000-4000-8000-000000000001'::uuid and current_setting('test.member',true)='yes' $$;
      insert into public.projects values ('00000000-0000-4000-8000-000000000001',1,'{}'),('00000000-0000-4000-8000-000000000002',9,'{}');`);
      await db.exec(await readFile('supabase/migrations/20261224052000_project_sync_signal.sql','utf8'));
      await db.exec("update public.projects set data='{\"foo\":1}' where version=1");
      expect((await db.query('select project_version from public.project_sync_signal order by project_version')).rows).toEqual([{project_version:1},{project_version:9}]);
      await db.exec('update public.projects set version=2 where version=1;set role authenticated;set test.member=\'yes\'');
      expect((await db.query('select project_version from public.project_sync_signal')).rows).toEqual([{project_version:2}]);
      await expect(db.exec('update public.project_sync_signal set project_version=3')).rejects.toThrow('permission denied');
      await db.exec("set test.member='no'");
      expect((await db.query('select * from public.project_sync_signal')).rows).toEqual([]);
      await db.exec('reset role;set role anon');
      await expect(db.query('select * from public.project_sync_signal')).rejects.toThrow('permission denied');
    }finally{await db.close();}
  },15000);
});
