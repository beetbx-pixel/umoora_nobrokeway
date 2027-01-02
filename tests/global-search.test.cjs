const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const script=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8').match(/<script>([\s\S]*)<\/script>/)[1];
const part=(a,b)=>{const i=script.indexOf(a),j=script.indexOf(b,i+a.length);assert.ok(i>=0&&j>i);return script.slice(i,j)};
const context=()=>{const c=vm.createContext({URL});vm.runInContext(part('/* SAVES_MODULE_START */','/* SAVES_MODULE_END */')+'\n'+
 part('const U_MODULES =','function uMakeId')+'\n'+part('const U_BACKLOG_PREFIX=','function uBacklogTitle')+'\n'+part('const U_LEGAL_KINDS=','function uLegalHTML')+'\n'+part('const menuSections=[','const vInitial=')+'\n'+part('function viewGroup(t)','function cat(t)')+'\n'+part('function uDriveLink(value)','function uDocAnchor')+'\n'+part('function categoryLabel(cat)','/* ============================================================')+'\n'+part('function uIncomeRub','function uIncomeRender')+'\n'+part('const U_SEARCH_EN=','function uSearchOwn(t)'),c);return c};
const run=(c,s)=>vm.runInContext(s,c);
test('Russian/English layout, case, ё and middle two letters',()=>{
 const c=context();c.rows=[{title:'Стендап',kind:'Раздел',detail:'',tab:'standup'},{title:'Единство',kind:'Доказательство',detail:'Ёлка',tab:'legal'},{title:'English',kind:'Заметка',detail:'',tab:'notes'}];
 for(const [q,expected] of [['енд','Стендап'],['TLBYCNDJ','Единство'],['Единство елка','Единство'],['утпдшыр','English'],['Сте','Стендап']]){
  c.q=q;const found=run(c,'uSearchRank(rows,q).rows');assert.equal(found[0]?.title,expected,q);
 }
 c.q='нд';assert.equal(run(c,'uSearchRank(rows,q).rows[0].title'),'Стендап');
 assert.equal(run(c,'uSearchLayout("tlbycndj",U_SEARCH_EN,U_SEARCH_RU)'),'единство');
 assert.equal(run(c,'U_SEARCH_EN.length'),run(c,'U_SEARCH_RU.length'));
});
test('exact and title matches before body and layout; multiple words across fields',()=>{
 const c=context();c.rows=[{title:'Документы',kind:'Заметка',detail:'договор единство',tab:'notes'},{title:'Единство',kind:'Доказательство',detail:'договор',tab:'legal'},{title:'Единство проект',kind:'Задача',detail:'договор',tab:'legal'}];
 assert.equal(run(c,'uSearchRank(rows,"единство договор").rows[0].title'),'Единство');
 assert.equal(run(c,'uSearchRank(rows,"tlbycndj договор").rows[0].title'),'Единство');
 assert.equal(run(c,'uSearchRank(rows,"несуществующее").total'),0);
 assert.equal(run(c,'uSearchRank(rows,"").total'),0);
 assert.equal(run(c,'uSearchRank(rows,"единство",1).total'),3);
 assert.equal(run(c,'uSearchRank(rows,"единство",1).rows.length'),1);
});
test('all supported data sections, legal evidence source, text, tags and income',()=>{
 const c=context();c.state={lifeTasks:[{id:'a',group:'work',title:'Монтаж',next:'Новый заказ',status:'open',demo:false},{id:'b',group:'life',title:'демо секрет',demo:true}],notes:[{id:'n',title:'Мысль',text:'ход конём',tags:['муха']},{id:'n_legal_doc',title:'Договор',text:'расчёт',tags:['legal'],date:'',legalRecord:{v:1,kind:'evidence',date:'',source:'Папка альфа',status:'verify'}},{id:'n_legal_bad',title:'несовместимая секретная карточка',legalRecord:{v:100}}],jokes:[{title:'Шутка про кота',text:'панчлайн',tags:['юмор']}],oneTime:[{type:'standup',name:'Открытый микрофон',date:'2027-01-03T19:00'}],debts:[{id:'d',name:'Кредитор',note:'кредит',current:123}],payments:[{debtId:'d',note:'внесено',amount:12}],spends:[{merchant:'Булочная',category:'food',amount:45}],shifts:[{total:999,hours:14}],reserve:{log:[{type:'in',note:'Накопления',amount:100}]},budget:{monthlyIncome:42,expenses:[{name:'Интернет',amount:100}]},settings:{sheetsUrl:'secret-webhook'},fcmToken:'secret-token',screens:[{text:'secret-screen'}]};
 c.state.notes.push({id:'n_archive',title:'Приватный архив',text:'https://drive.google.com/drive/folders/test_folder_12345\nХранение',tags:['архив']});
 c.income=[{title:'Подработка',amountMinor:350000,date:'2026-12-29'}];
 const checks={заказ:'Задача',коном:'Заметка',муха:'Заметка',альфа:'Доказательство',панчлайн:'Шутка',микрофон:'Выступление',кредитор:'Долг',внесено:'Платёж',булочная:'Расход',999:'Смена',накопления:'Резерв',интернет:'Бюджет',подработка:'Доход',хранение:'Документ'};
 // ё folds to е, but plain е in ход конём is a real substring.
 for(const [q,k] of Object.entries(checks)){c.q=q==='коном'?'конем':q;const found=run(c,'uSearchRank(uSearchRows(state,income),q).rows');assert.ok(found.some(r=>r.kind===k),q)}
 for(const q of ['secret','демо секрет','несовместимая']){c.q=q;assert.equal(run(c,'uSearchRank(uSearchRows(state,income),q).total'),0)}
});
test('result excerpt is bounded and includes found words',()=>{
 const c=context();c.body='а '.repeat(200)+'Единство'+' б'.repeat(200);
 const excerpt=run(c,'uSearchExcerpt(body,"tlbycndj")');assert.ok(excerpt.length<200);assert.match(excerpt,/Единство/);
});
test('session scope rejects stale profile, epoch, session, closed overlay and busy',()=>{
 const c=context();vm.runInContext(part('function uSearchOwn(t)','function searchBox()'),c);
 run(c,'var overlay={open:true},uDBSession={},uDBProfile="A",uDBEpoch=1,uDBBusy=false,own=true,uDBOwn=()=>own,searchSession={session:uDBSession,owner:"A",epoch:1};var t=searchSession');
 assert.equal(run(c,'uSearchOwn(t)'),true);
 for(const [set,reset] of [['uDBProfile="B"','uDBProfile="A"'],['uDBEpoch=2','uDBEpoch=1'],['uDBBusy=true','uDBBusy=false'],['overlay.open=false','overlay.open=true'],['own=false','own=true'],['searchSession=null','searchSession=t'],['uDBSession={}','uDBSession=t.session']]){run(c,set);assert.equal(run(c,'uSearchOwn(t)'),false,set);run(c,reset)}
});
test('UI uses text nodes and drops search session on overlay close',()=>{
 assert.match(part('function matchesFor(query','document.addEventListener(\'keydown\',e=>{'),/strong\.textContent=row\.title/);
 assert.match(part('function closeOverlay','function showOverlay'),/searchSession=null/);
});
test('journal search reads own profile once, never sends query or writes records',async()=>{
 const c=context();vm.runInContext(part('function uSearchOwn(t)','function matchesFor(query'),c);
 c.calls=[];c.getPage=async()=>({docs:[{id:'one',data:()=>({title:'Тест'})}]});
 run(c,`var overlay={open:true},uDBSession={},uDBProfile='A',uDBEpoch=1,uDBBusy=false,uDBOwn=()=>true,searchSession={session:uDBSession,owner:'A',epoch:1,status:'idle',income:[]};var t=searchSession;
 var navigator={onLine:true},firebase={firestore:{FieldPath:{documentId:()=>'ID'}}},U_ARCHIVE_PAGE=200,U_ARCHIVE_MAX_INCOME=2000;
 var uIncomeCollection=owner=>{calls.push(owner);return {orderBy:k=>{calls.push(k);return {limit:n=>{calls.push(n);return {get:opts=>{calls.push(opts.source);return getPage()}}}}}}};
 var uIncomeRow=(id,row)=>({id,...row}),$=()=>({value:'private search query'}),matchesFor=(q,load)=>{calls.push('render')};`);
 await run(c,'uSearchLoadIncome(t)');await run(c,'uSearchLoadIncome(t)');
 assert.deepEqual(c.calls,['A','ID',200,'server','render']);
 assert.equal(run(c,'t.income[0].title'),'Тест');
 assert.equal(run(c,'t.status'),'ready');
});
test('journal read in flight cannot display rows after profile switch',async()=>{
 const c=context();vm.runInContext(part('function uSearchOwn(t)','function matchesFor(query'),c);
 let finish;c.getPage=()=>new Promise(r=>finish=r);c.calls=[];
 run(c,`var overlay={open:true},uDBSession={},uDBProfile='A',uDBEpoch=1,uDBBusy=false,uDBOwn=()=>true,searchSession={session:uDBSession,owner:'A',epoch:1,status:'idle',income:[]};var t=searchSession;
 var navigator={onLine:true},firebase={firestore:{FieldPath:{documentId:()=>'ID'}}},U_ARCHIVE_PAGE=200,U_ARCHIVE_MAX_INCOME=2000;
 var uIncomeCollection=owner=>({orderBy:()=>({limit:()=>({get:()=>getPage()})})});
 var uIncomeRow=(id,row)=>({id,...row}),$=()=>({value:'test'}),matchesFor=()=>calls.push('render');`);
 const pending=run(c,'uSearchLoadIncome(t)');run(c,'searchSession=null;uDBProfile="B";uDBEpoch++');finish({docs:[{id:'one',data:()=>({title:'Private A'})}]});await pending;
 assert.equal(run(c,'t.income.length'),0);assert.deepEqual(c.calls,[]);
});
