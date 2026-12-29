const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const script=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8').match(/<script>([\s\S]*)<\/script>/)[1];
const part=(a,b)=>{const i=script.indexOf(a),j=script.indexOf(b,i+a.length);assert.ok(i>=0&&j>i);return script.slice(i,j)};
const context=()=>{const c=vm.createContext({uToday:()=> '2026-12-29',uPlusDay:()=> '2027-01-01',uMod:g=>({name:g}),esc:x=>String(x),Date});vm.runInContext(part('const U_BACKLOG_PREFIX=','function uBacklogTitle')+'\n'+part('function uSort(rows)','function uDue(t)')+'\n'+part('function viewGroup(t)','function cat(t)'),c);return c};
const run=(c,s)=>vm.runInContext(s,c);
test('EU 2v2 only: player confirms 19 Moscow; Epic and weekend slots need verification',()=>{
 const c=context();
 assert.equal(run(c,'JSON.stringify(uRocketSlots("2026-12-29").map(x=>[x.time,x.verified,x.format,x.region]))'),JSON.stringify([['18:00',false,'2×2','Europe'],['19:00',true,'2×2','Europe'],['22:00',false,'2×2','Europe']]));
 for(const d of ['2027-01-02','2027-01-03']){c.day=d;assert.equal(run(c,'JSON.stringify(uRocketSlots(day).map(x=>[x.time,x.verified]))'),JSON.stringify([['14:00',false],['18:00',false],['19:00',true],['22:00',false]]))}
 assert.equal(run(c,'uRocketSlots("2026-02-31").length'),0);
 assert.equal(run(c,'uRocketSlots("abc").length'),0);
 assert.match(run(c,'uRocketScheduleHTML("2027-01-02")'),/проверь в меню игры/);
});
test('prefix maps only life records, not other categories or demo',()=>{
 const c=context();run(c,'var rl={id:"r",group:"life",title:"[RL] Турнир",demo:false,status:"open",due:"2026-12-29",priority:"urgent"};var ordinary={id:"n",group:"life",title:"Дело",demo:false,status:"open",due:"2027-01-01",priority:"normal"}');
 assert.equal(run(c,'uIsRocket(rl)'),true);
 assert.equal(run(c,'viewGroup(rl)'), 'rocket');
 assert.equal(run(c,'uTaskDisplay(rl)'), 'Турнир');
 assert.equal(run(c,'uTaskGroup(rl)'), 'Rocket League');
 assert.equal(run(c,'uRocketTitle("[RL] [RL] Турнир")'),'[RL] Турнир');
 assert.equal(run(c,'uIsRocket({...rl,demo:true})'),false);
 assert.equal(run(c,'uIsRocket({...rl,group:"finance"})'),false);
 assert.equal(run(c,'uFocus([rl,ordinary]).id'),'n');
 assert.equal(run(c,'uFocus([rl])'),undefined);
});
test('community tasks use existing schema, calendar renders recurring public events without writes',()=>{
 assert.match(part('function uEdit(id','function uDelete'),/rocket\?uRocketTitle\(d.title\)/);
 assert.match(part('function uEdit(id','function uDelete'),/technical\|\|rocket\|\|title\.startsWith/);
 assert.match(part('function uGroupView','function uBacklogView'),/!uIsBacklog\(x\)&&!uIsRocket\(x\)/);
 assert.match(part('function drawCalendar','function miniCal'),/uRocketScheduleHTML\(selected\|\|uToday\(\)\)/);
 assert.doesNotMatch(part('function uRocketSlots','function uRocketView'),/saveState\(|state\.|\.commit\(/);
});
