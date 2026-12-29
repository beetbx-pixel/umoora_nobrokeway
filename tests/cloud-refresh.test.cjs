const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
for(const entry of ['index.html','umoora-v2-cloud.html']) {
const html=fs.readFileSync(path.join(__dirname,'..',entry),'utf8');
const check=(name,fn)=>test(entry+' '+name,fn);
const script=html.match(/<script>([\s\S]*)<\/script>/)[1];
const cloud=script.slice(script.indexOf('let uDBDriver='),script.indexOf('async function uDBChanged(user)'));
const record=(id='task_demo',rev=1,deleted=false,kind='task')=>({id,rev,deleted,kind});
function setup(){
 const events={},form=[],classSet=new Set(),alerts=[];let allow=false;
 const flag={dataset:{},textContent:''},button={disabled:false,classList:{toggle:(k,on)=>on?classSet.add(k):classSet.delete(k)}},modal={classList:{contains:()=>true}};
 const elements={'mode-flag':flag,cloudRefresh:button,modal};
 const calls={read:0,load:0,writes:0};
 const doc={visibilityState:'visible',getElementById:id=>elements[id],querySelectorAll:()=>form,addEventListener:(name,fn)=>events[name]=fn};
 const ctx=vm.createContext({document:doc,uiStatus:()=>{},navigator:{onLine:true},window:{addEventListener:(name,fn)=>events[name]=fn},uIncomeJournal:{pending:null},toast:m=>alerts.push(m),confirm:m=>{alerts.push(m);return allow},console});
 vm.runInContext(cloud,ctx);const run=code=>vm.runInContext(code,ctx);
 const fixture={rows:[record()],error:false,delay:null};
 ctx.fixture=fixture;ctx.read=async()=>{calls.read++;if(fixture.error)throw Error('offline');const snapshot=structuredClone(fixture.rows);if(fixture.delay)await fixture.delay;return snapshot};
 ctx.load=()=>{calls.load++};ctx.commit=()=>{calls.writes++};
 run(`uDBProfile='a';uDBAuth={currentUser:{uid:'a',isAnonymous:false}};uDBAccount=uDBAuth.currentUser;uDBSession={driver:{read,commit},records:[{id:'task_demo',rev:1,deleted:false,kind:'task'}]};uDBBusy=false;uDBLoad=load;uDBStatus()`);
 return {ctx,run,fixture,calls,events,form,flag,button,modal,classSet,alerts,doc,approve:()=>allow=true};
}
check('original HTML script parses and refresh targets the production control',()=>{new vm.Script(script);assert.match(html,/id="cloudRefresh"[^>]+(?=[^>]*aria-label="Обновить (?:из облака|данные)")(?=[^>]*onclick="uDBQuickRefresh\(\)")[^>]*/)});
check('revision comparison detects additions, removal, edits, tombstones and kind changes; order is irrelevant',()=>{
 const {ctx,run}=setup();ctx.r=record;assert.equal(run('uDBRevisionChanged([r("a"),r("b")],[r("b"),r("a")])'),false);
 for(const row of [[record('a',2)],[record('a',1,true)],[record('b')],[record('a',1,false,'notes')],[],[record('a'),record('b')]]){ctx.row=row;assert.equal(run('uDBRevisionChanged([r("a")],row)'),true)}
});
check('unchanged cloud read is throttled and does not change UI',async()=>{const t=setup();assert.equal(await t.run('uDBCheckFreshness()'),false);assert.equal(await t.run('uDBCheckFreshness()'),false);assert.equal(t.calls.read,1);assert.equal(t.flag.dataset.state,'ok');assert.equal(t.calls.writes,0)});
check('remote revision is read-only and flags the new refresh control',async()=>{const t=setup();t.fixture.rows=[record('task_demo',2)];t.form.push({tagName:'INPUT',value:'черновик',defaultValue:''});assert.equal(await t.run('uDBCheckFreshness()'),true);assert.equal(t.run('uDBSession.records[0].rev'),1);assert.equal(t.flag.dataset.state,'wait');assert.match(t.flag.textContent,/Есть изменения/);assert.ok(t.classSet.has('has-update'));assert.equal(t.form[0].value,'черновик');assert.equal(t.calls.writes,0);assert.equal(await t.run('uDBCheckFreshness()'),false);assert.equal(t.calls.read,1)});
check('return, visibility and reconnect hook the same guarded check',async()=>{const t=setup();t.fixture.rows=[record('task_demo',2)];assert.equal(await t.events.focus(),true);assert.ok(t.events.visibilitychange&&t.events.online&&t.events.offline)});
for(const blocker of ['uDBBusy=true','uDBPending=1','uDBSignBusy=true','uDBError="черновик"','uDBOther=true','uIncomeJournal.pending={}','navigator.onLine=false','document.visibilityState="hidden"','uDBAuth.currentUser=null'])check('passive read blocked: '+blocker,async()=>{const t=setup();t.run(blocker);assert.equal(await t.run('uDBCheckFreshness()'),false);assert.equal(t.calls.read,0)});
check('failed passive read does not block saving or claim changes',async()=>{const t=setup();t.fixture.error=true;assert.equal(await t.run('uDBCheckFreshness()'),false);assert.equal(t.run('uDBError'), '');assert.equal(t.run('uDBOther'),false);assert.equal(t.run('uDBFreshCheck'),null)});
for(const conflict of ['uDBProfile="b";uDBAuth.currentUser.uid="b";uDBEpoch++','uDBSession={records:[]};uDBEpoch++','uDBPending=1','uDBError="черновик"','uDBFreshCheck=null','uDBAuth.currentUser=null'])check('late read ignored: '+conflict,async()=>{const t=setup();let release;t.fixture.delay=new Promise(r=>release=r);t.fixture.rows=[record('task_demo',2)];const pending=t.run('uDBCheckFreshness()');t.run(conflict);release();assert.equal(await pending,false);assert.equal(t.run('uDBOther'),false);assert.equal(t.calls.writes,0)});
check('quick refresh clean form calls existing loader; no writes',()=>{const t=setup();t.run('uDBQuickRefresh()');assert.equal(t.calls.load,1);assert.equal(t.calls.writes,0);assert.equal(t.alerts.length,0)});
for(const field of [{tagName:'INPUT',value:'черновик',defaultValue:''},{tagName:'TEXTAREA',value:'текст',defaultValue:''},{type:'checkbox',checked:true,defaultChecked:false},{type:'file',files:[{}]},{tagName:'SELECT',options:[{defaultSelected:true,selected:false},{defaultSelected:false,selected:true}]}])check('quick refresh asks before discarding '+(field.tagName||field.type),()=>{const t=setup();t.form.push(field);t.run('uDBQuickRefresh()');assert.equal(t.calls.load,0);assert.equal(t.form[0],field);t.approve();t.run('uDBQuickRefresh()');assert.equal(t.calls.load,1)});
check('quick refresh cannot discard open modal or pending income',()=>{const t=setup();t.modal.classList.contains=()=>false;t.run('uDBQuickRefresh()');assert.equal(t.calls.load,0);t.modal.classList.contains=()=>true;t.run('uIncomeJournal.pending={};uDBQuickRefresh()');assert.equal(t.calls.load,0);assert.equal(t.alerts.length,2)});
for(const blocker of ['uDBBusy=true','uDBPending=1','uDBSignBusy=true','navigator.onLine=false','uDBAuth.currentUser=null'])check('refresh button and action blocked: '+blocker,()=>{const t=setup();t.run(blocker+';uDBStatus();uDBQuickRefresh()');assert.equal(t.button.disabled,true);assert.equal(t.calls.load,0)});

}
