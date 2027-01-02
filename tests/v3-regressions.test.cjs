const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
for(const filename of ['index.html','umoora-v2-cloud.html']){
 const html=fs.readFileSync(path.join(__dirname,'..',filename),'utf8');const script=html.match(/<script>([\s\S]*)<\/script>/)[1];
 const part=(first,last)=>{const a=script.indexOf(first),b=script.indexOf(last,a+first.length);assert.ok(a>=0&&b>a,`${first} / ${last}`);return script.slice(a,b)};
 const exec=(ctx,s)=>vm.runInContext(s,ctx);
 test(filename+' script parses',()=>new vm.Script(script));
 test(filename+' uses Moscow dates at day and year boundaries',()=>{
  const timestamp='2026-12-29T22:30:00Z';class D extends Date{constructor(...a){super(...(a.length?a:[timestamp]))}static now(){return +new Date(timestamp)}}
  const ctx=vm.createContext({Date:D,Intl});exec(ctx,part('const U_MODULES =','function uMakeId')+'\n'+part('const ymd =','const UMOORA_CLOUD_CONFIG'));
  assert.equal(exec(ctx,'uToday()'),'2026-12-30');assert.equal(exec(ctx,'uPlusDay(3)'),'2027-01-02');assert.equal(exec(ctx,'uPlusDay(-1)'),'2026-12-29');
 });
 test(filename+' focus ranks imminent dates then high priority, excludes waiting/done/demo',()=>{
  const ctx=vm.createContext({uToday:()=> '2026-12-29',uPlusDay:n=>'2027-01-01',uIsRocket:()=>false});
  exec(ctx,part('function uSort(rows)','function uDue(t)'));
  const task=(id,due,priority='normal',status='open',demo=false)=>({id,due,priority,status,demo});
  ctx.rows=[task('far','2027-02-01'),task('priority','','urgent'),task('waiting','2026-12-28','urgent','waiting'),task('done','2026-12-28','urgent','done'),task('demo','2026-12-28','urgent','open',true)];
  assert.equal(exec(ctx,'uFocus(rows).id'),'priority');ctx.rows.push(task('near','2026-12-30'));assert.equal(exec(ctx,'uFocus(rows).id'),'near');ctx.rows.push(task('late','2026-12-28','low'));assert.equal(exec(ctx,'uFocus(rows).id'),'late');
 });
 if(filename==='index.html')test('3.0 stand-up wall time survives timezone and date boundaries',()=>{
  const ctx=vm.createContext({Date,Intl});exec(ctx,part("const standupZone=", 'function eventCountdown'));
  assert.equal(exec(ctx,'uEventDateLocal("2027-01-16T15:00:00+03:00")'),'2027-01-16T15:00');
  assert.equal(exec(ctx,'uEventInstant("2027-01-17T21:00").toISOString()'),'2027-01-17T18:00:00.000Z');
  assert.equal(exec(ctx,'standupTime("2027-01-16T22:00:00Z")'),'01:00 МСК');
  assert.equal(exec(ctx,'standupDay("2027-01-16T22:00:00Z")'),'2027-01-17');
 });
 if(filename==='index.html')test('3.0 inbox turns mixed input into a review-only prompt',()=>{
  const ctx=vm.createContext({uToday:()=> '2026-12-29'});exec(ctx,part('function uInboxBrief(', 'function uBrief()'));ctx.raw='Заработал 3500, потратил 600. Придумал шутку.';
  const brief=exec(ctx,'uInboxBrief(raw)');assert.match(brief,/3500, потратил 600/);assert.match(brief,/2026-12-29/);assert.match(brief,/Не выдумывай/);assert.match(brief,/точн.*предпросмотр/);assert.match(brief,/без подтверждения/);assert.equal(exec(ctx,'uInboxBrief("  ")'),'');
 });
 function noteContext(){
  const elements={};let html='';const fresh=()=>Object.fromEntries(['noteTitle','noteText','noteTags','notesSearch'].map(id=>[id,{value:''}]));Object.assign(elements,fresh());
  elements['legacy-notes']={set innerHTML(v){html=v;Object.assign(elements,fresh())},get innerHTML(){return html}};
  const ctx=vm.createContext({$:(s)=>elements[s.slice(1)],state:{notes:[]},notesQuery:'',notesTag:'',uDBSession:{},uDBEpoch:1,uDBOwn:()=>true,uLegalReserved:()=>false,notesFormOwner:null,notesFormEpoch:-1,uRenderArmyTemplates:()=>{}});
  exec(ctx,(filename==='index.html'?part('/* SAVES_MODULE_START */','/* SAVES_MODULE_END */')+'\n':'')+part('const esc =','const fmtDate')+'\n'+part('function renderNotes(','/* ============================================================\n   ACTIONS'));
  return {ctx,elements,run:s=>exec(ctx,s),getHtml:()=>html};
 }
 test(filename+' ordinary note filter keeps typed draft for the same profile',()=>{
  const t=noteContext();t.run('renderNotes()');t.elements.noteTitle.value='Набранный заголовок';t.elements.noteText.value='Набранный текст';t.elements.noteTags.value='тег';t.run('notesQuery="поиск";renderNotes()');
  assert.equal(t.elements.noteTitle.value,'Набранный заголовок');assert.equal(t.elements.noteText.value,'Набранный текст');assert.equal(t.elements.noteTags.value,'тег');
 });
 test(filename+' new session does not retain prior profile draft',()=>{
  const t=noteContext();t.run('renderNotes()');t.elements.noteText.value='личный черновик A';t.run('uDBSession={};uDBEpoch++;renderNotes()');assert.equal(t.elements.noteText.value,'');
 });
 test(filename+' notes render data as text and keep tag and ID out of handler code',()=>{
  const t=noteContext();t.ctx.note={id:"n_a'\"",title:'Тест <тег>',text:'текст',date:'<b>дата</b>',tags:["тег'\""]};t.run('state.notes=[note];renderNotes()');const h=t.getHtml();
  assert.match(h,/data-note-tag="тег&#39;&quot;"\s+onclick="toggleTag\(this\.dataset\.noteTag\)"/);assert.match(h,/data-note-id="n_a&#39;&quot;"\s+onclick="editNote\(this\.dataset\.noteId\)"/);assert.match(h,/&lt;b&gt;дата&lt;\/b&gt;/);assert.ok(!h.includes('<b>дата</b>'));
 });
}
