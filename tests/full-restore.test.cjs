const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const script=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8').match(/<script>([\s\S]*)<\/script>/)[1];
const part=(a,b)=>{const i=script.indexOf(a),j=script.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,`${a} / ${b}`);return script.slice(i,j)};
function context(){const c=vm.createContext({URL,TextEncoder,structuredClone});vm.runInContext(part('/* UMOORA v2 storage core.','// Stage 2 uses versioned documents')+'\n'+part('const DEFAULT_STATE =','const ymd =')+'\n'+part('const U_LEGAL_KINDS=','/* Private Drive links')+'\n'+part('function publicEventUrl(v)','function uEventId')+'\n'+part('const U_INCOME_ID=', '// Keep the existing accounting-month')+'\n'+part('function uIncomeDate(v)','function uIncomeMonthBounds')+'\n'+part('const U_ARCHIVE_PAGE=','function uDBArchiveReady')+'\n'+part('function uBackupPreflight(raw','async function uDBInspectBackup')+'\n'+part('const U_RESTORE_MAX_ROWS=','async function uRestoreApply'),c);
 vm.runInContext(`
 var blank=structuredClone(DEFAULT_STATE);blank.lifeTasks=[];blank.cyclesFixed=true;
 var state=structuredClone(blank);state.lifeTasks=[{id:'task_a',group:'life',title:'Тест',next:'Шаг',priority:'normal',due:'2027-01-03',status:'open',demo:false,createdAt:'',updatedAt:''}];
 state.debts=[{id:'d_1',name:'Тестовый долг',initial:1000,current:950,rate:10,minPayment:100,color:'#123456',priority:1,paidCycles:[]}];
 state.payments=[{id:'p_1',debtId:'d_1',amount:50,date:'2026-12-29T12:00:00Z',note:'Платёж'}];
 state.spends=[{id:'sp_1',merchant:'Магазин',amount:10,date:'2026-12-29',category:'food'}];
 state.shifts=[{id:'s_1',date:'2026-12-29T06:00:00Z',hours:10,rate:100,sales:0,total:1000}];
 state.reserve={balance:100,log:[{id:'r_1',type:'in',amount:100,date:'2026-12-29',note:'Резерв'}]};
 state.oneTime=[{id:'evt_1',type:'standup',name:'Мотор',date:'2027-01-16T15:00:00+03:00',eventUrl:'https://example.com/event',signupUrl:'https://example.com/signup'}];
 state.jokes=[{id:'j_1',title:'Шутка',text:'Текст',tags:['юмор'],date:'2026-12-29'}];
 state.notes=[{id:'n_1',title:'Архив',text:'Описание',tags:['архив'],date:'29.12.2026'},{id:'n_legal_doc',title:'Договор',text:'Текст',tags:['legal'],date:'',legalRecord:{v:1,kind:'evidence',date:'',source:'Документ',status:'verify'}}];
 var map=UMOORAStore.pack(state),inc={id:'income_00000000-0000-4000-8000-000000000001',kind:'income',date:'2026-12-29',title:'Подработка',amountMinor:350000};
 var raw={format:'umoora-v2-backup-v1',scope:'main-and-income',draft:false,records:Object.entries(map).map(([id,r])=>({id,kind:r.kind,data:r.data,deleted:false})),incomeJournal:{format:'umoora-income-journal-v1',records:[inc]}};
 `,c);return c}
const run=(c,s)=>vm.runInContext(s,c);
test('full archive lossless plan includes every section, task and immutable income',()=>{
 const c=context();assert.equal(run(c,'uRestorePlan(raw,blank).count'),6);
 assert.equal(run(c,'UMOORAStore.eq(uRestorePlan(raw,blank).map,map)'),true);
 assert.equal(run(c,'UMOORAStore.eq(uRestorePlan(raw,blank).income,[inc])'),true);
 assert.equal(run(c,'uRestorePlan(raw,blank).writes.every(w=>w.expected===0&&!w.deleted)'),true);
});
test('reject draft, partial, missing section, wrong numeric value, ID injection and prototype key',()=>{
 const c=context();
 for(const x of ['({...raw,draft:true})','({...raw,scope:"main"})','({...raw,records:raw.records.filter(r=>r.id!=="finance")})','({...raw,records:[...raw.records,raw.records[0]]})'])assert.throws(()=>run(c,'uRestorePlan('+x+',blank)'));
 run(c,'var bad=structuredClone(raw);bad.records[0].data.debts[0].id="d_1\\"<x>";');
 assert.throws(()=>run(c,'uRestorePlan(bad,blank)'));
 run(c,'bad=structuredClone(raw);bad.records[0].data.debts[0].current="123";');
 assert.throws(()=>run(c,'uRestorePlan(bad,blank)'));
 run(c,'bad=structuredClone(raw);Object.defineProperty(bad.records[0].data,"__proto__",{value:{bad:true},enumerable:true});');
 assert.throws(()=>run(c,'uRestorePlan(bad,blank)'));
});
function mock(c,{populated=false,collision=false,change=false,fail=false}={}){
 const actual=new Map(),calls=[];let owner=true;
 const coll=(kind,empty)=>({limit:()=>({get:async opts=>{assert.equal(opts.source,'server');return {empty}}}),doc:id=>kind+':'+id});
 c.main=coll('main',!populated);c.journal=coll('income',true);c.check=()=>owner;c.stamp=()=> 'SERVER';
 c.db={runTransaction:async fn=>{const pending=[];await fn({get:async ref=>{if(change)owner=false;return {exists:collision}},set:(ref,data)=>{pending.push([ref,data]);calls.push(ref)}});if(fail)throw Error('denied');for(const [ref,data] of pending)actual.set(ref,data)}};
 return {actual,calls};
}
test('atomic restore uses original IDs and fresh server checks, creates all records together',async()=>{
 const c=context(),m=mock(c);await run(c,'uRestoreAtomic({db,main,journal,check,stamp},uRestorePlan(raw,blank))');
 assert.equal(m.actual.size,6);assert.equal(m.actual.get('main:finance').rev,1);
 assert.equal(m.actual.get('income:income_00000000-0000-4000-8000-000000000001').createdAt,'SERVER');
 assert.equal(m.actual.get('main:task_task_a').data.title,'Тест');
});
test('populated profile, concurrent collision, identity change or failed transaction do not write partial data',async()=>{
 for(const option of ['populated','collision','change','fail']){
  const c=context(),m=mock(c,{[option]:true});
  await assert.rejects(run(c,'uRestoreAtomic({db,main,journal,check,stamp},uRestorePlan(raw,blank))'));
  assert.equal(m.actual.size,0,option);
  if(option!=='fail')assert.equal(m.calls.length,0,option);
 }
});
test('explicit typed approval and current session checks before any restore',()=>{
 assert.match(part('async function uRestoreFile','function uRenderDB'),/d\.confirm!=='ВОССТАНОВИТЬ'/);
 assert.match(part('async function uRestoreFile','function uRenderDB'),/t\.session\.records\.length/);
 assert.match(part('async function uRestoreApply','async function uRestoreFile'),/UMOORAStore\.eq\(UMOORAStore\.activeMap\(records\),plan\.map\)/);
});
