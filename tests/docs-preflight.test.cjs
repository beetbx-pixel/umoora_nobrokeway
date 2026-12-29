const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const script=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8').match(/<script>([\s\S]*)<\/script>/)[1];
const part=(a,b)=>{const i=script.indexOf(a),j=script.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,`${a} / ${b}`);return script.slice(i,j)};
const core=()=>{const c=vm.createContext({URL,TextEncoder});vm.runInContext(part('/* UMOORA v2 storage core.','// Stage 2 uses versioned documents')+'\n'+part('const U_LEGAL_KINDS=','/* Private Drive links')+'\n'+part('function uDriveLink(value)','function uRenderDocs')+'\n'+part('const esc =','const fmt  =')+'\n'+part('const U_INCOME_ID=', '// Keep the existing accounting-month')+'\n'+part('function uIncomeDate(v)','function uIncomeMonthBounds')+'\n'+part('const U_ARCHIVE_PAGE=','function uDBArchiveReady')+'\n'+part('function uBackupPreflight(raw','async function uDBInspectBackup'),c);return c};
const run=(c,s)=>vm.runInContext(s,c);
test('only canonical HTTPS Google Drive or Docs links',()=>{
 const c=core();
 for(const [a,b] of [
 ['https://drive.google.com/drive/u/0/folders/test_folder_12345?usp=sharing','https://drive.google.com/drive/folders/test_folder_12345'],
 ['https://drive.google.com/file/d/test_file_12345/view?usp=drive_link','https://drive.google.com/file/d/test_file_12345/view'],
 ['https://docs.google.com/document/d/test_document_12345/edit','https://docs.google.com/document/d/test_document_12345/edit'],
 ['https://drive.google.com/open?id=test_file_12345','https://drive.google.com/open?id=test_file_12345']
 ]){c.url=a;assert.equal(run(c,'uDriveLink(url)'),b)}
 for(const a of ['javascript:alert(1)','http://drive.google.com/file/d/test_file_12345/view','https://drive.google.com.evil.example/file/d/test_file_12345/view','https://evil@drive.google.com/file/d/test_file_12345/view','https://drive.google.com/file/d/test_file_12345/view?token=secret','https://drive.google.com/file/d/test_file_12345/view#private','https://drive.google.com/uc?export=download&id=test_file_12345','https://drive.google.com/file/d/%22test_file_12345/view']){c.url=a;assert.equal(run(c,'uDriveLink(url)'),null,a)}
});
test('catalog deduplicates legal and note references; no hidden malformed links',()=>{
 const c=core();run(c,`var notes=[{id:'n_a',title:'Архив',tags:['архив'],text:'https://drive.google.com/drive/folders/test_folder_12345?usp=sharing\\nСуть'},{id:'n_b',title:'Повтор',tags:['архив'],text:'https://drive.google.com/drive/folders/test_folder_12345'},{id:'n_c',title:'Чужая ссылка',tags:['архив'],text:'https://evil.example/x'},{id:'n_d',title:'Не каталог',tags:[],text:'https://drive.google.com/file/d/test_file_123456/view'},{id:'n_legal_doc',title:'Договор <тест>',text:'Детали',tags:['legal'],date:'',legalRecord:{v:1,kind:'evidence',date:'',source:'https://drive.google.com/file/d/test_file_12345/view',status:'verify'}}];`);
 assert.equal(run(c,'uDocRows(notes).length'),2);
 assert.equal(run(c,'uDocRows(notes)[0].detail'),'Суть');
 assert.equal(run(c,'uDocRows(notes)[1].kind'),'Досье');
 assert.match(run(c,'uDocAnchor(uDocRows(notes)[1].url,"<тест>")'),/noopener noreferrer.*&lt;тест&gt;/);
 assert.equal(run(c,'uDocAnchor("javascript:alert(1)","bad")'),'');
});
test('backup dry run distinguishes unchanged, absent, conflicting and current-only records without mutation',()=>{
 const c=core();run(c,`var now={finance:{kind:'finance',data:{x:1}},notes:{kind:'notes',data:{notes:[{id:'n_1'}]}},settings:{kind:'settings',data:{theme:'dark'}}};
 var raw={format:'umoora-v2-backup-v1',draft:true,records:[{id:'finance',kind:'finance',deleted:false,data:{x:1}},{id:'notes',kind:'notes',deleted:false,data:{notes:[]}},{id:'standup',kind:'standup',deleted:false,data:{jokes:[]}}]};var before=JSON.stringify([now,raw]);var plan=uBackupPreflight(raw,now);`);
 assert.equal(run(c,'JSON.stringify(plan.totals)'),JSON.stringify({same:1,missing:1,conflict:1,onlyCurrent:1}));
 assert.equal(run(c,'before===JSON.stringify([now,raw])'),true);
 assert.equal(run(c,'plan.draft'),true);
});
test('backup rejects unsupported, duplicate, demo and corrupt records',()=>{
 const c=core();run(c,`var raw={format:'umoora-v2-backup-v1',records:[{id:'finance',kind:'finance',deleted:false,data:{}}]};`);
 assert.throws(()=>run(c,'uBackupPreflight({format:"wrong",records:[]},{})'));
 assert.throws(()=>run(c,'uBackupPreflight({...raw,records:[raw.records[0],raw.records[0]]},{})'));
 assert.throws(()=>run(c,'uBackupPreflight({...raw,records:[{id:"evil",kind:"other",deleted:false,data:{}}]},{})'));
 assert.throws(()=>run(c,'uBackupPreflight({...raw,records:[{id:"finance",kind:"finance",deleted:true,data:{}}]},{})'));
});
test('income comparison reports unknown without complete read and never imports journal',()=>{
 const c=core();run(c,`var rec={id:'income_00000000-0000-4000-8000-000000000001',kind:'income',date:'2026-12-29',title:'Смена',amountMinor:400};var raw={format:'umoora-v2-backup-v1',records:[],incomeJournal:{format:'umoora-income-journal-v1',records:[rec]}};`);
 assert.equal(run(c,'uBackupPreflight(raw,{}).income.checked'),false);
 assert.equal(run(c,'uBackupPreflight(raw,{},[rec]).income.same'),1);
 assert.equal(run(c,'uBackupPreflight(raw,{},[{...rec,amountMinor:500}]).income.conflict'),1);
 assert.equal(run(c,'uBackupPreflight(raw,{},[]).income.missing'),1);
 assert.throws(()=>run(c,'uBackupPreflight({...raw,incomeJournal:{...raw.incomeJournal,records:[rec,rec]}},{})'));
});
test('private aliases never written to public code, direct backup check never saves',()=>{
 assert.match(script,/if\(!uDBOwn\(\)\|\|uDBBusy\)\{p\.replaceChildren\(\);return\}/);
 assert.doesNotMatch(part('async function uDBInspectBackup','const U_RESTORE_MAX_ROWS'),/saveState\(|\.commit\(|\.set\(/);
 assert.match(part('function uDBStatus','function uDBNotify'),/uRenderDocs\(\)/);
});
