const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const script=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8').match(/<script>([\s\S]*)<\/script>/)[1];
const part=(a,b)=>{const i=script.indexOf(a),j=script.indexOf(b,i+a.length);assert.ok(i>=0&&j>i);return script.slice(i,j)};
const context=()=>{const c=vm.createContext({URL,URLSearchParams,settings:[]});vm.runInContext(part('function uDBConnectionMode','function uDBStatus'),c);return c};
const run=(c,s)=>vm.runInContext(s,c);
test('compat explicitly enabled, default unchanged and no authentication or cache changes',()=>{
 const c=context();assert.equal(run(c,'uDBConnectionMode("")'),'auto');assert.equal(run(c,'uDBConnectionMode("?connection=wrong")'),'auto');assert.equal(run(c,'uDBConnectionMode("?connection=compat")'),'compat');
 run(c,'var db={settings:x=>settings.push(x)};uDBConfigureTransport(db,"auto");');assert.equal(c.settings.length,0);
 run(c,'uDBConfigureTransport(db,"compat")');assert.equal(c.settings.length,1);assert.deepEqual(JSON.parse(JSON.stringify(c.settings[0])),{experimentalForceLongPolling:true,experimentalAutoDetectLongPolling:false,experimentalLongPollingOptions:{timeoutSeconds:20}});
 assert.match(part('async function uDBInit','async function uDBLogin'),/app\.firestore\(\);uDBConfigureTransport\(uDBFirestore,uDBConnectionMode\(\)\);uDBDriver=/);
 assert.match(part('async read(uid)','async commit(uid,writes)'),/get\(\{source:'server'\}\)/);
});
test('network errors localized but permission and schema errors not disguised',()=>{
 const c=context();
 assert.match(run(c,'uDBLoadError({code:"unavailable",message:"Failed to get documents from server"})'),/совместимое подключение/);
 assert.match(run(c,'uDBLoadError({code:"permission-denied",message:"Missing permissions"})'),/Missing permissions/);
 assert.match(run(c,'uDBLoadError({message:"Неизвестный формат записи."})'),/Неизвестный формат/);
});
test('switch before successful load only, same origin route and no profile changes',()=>{
 const c=context();run(c,'var uDBBusy=false,uDBPending=0,uDBSession=null,uDBSignBusy=false,uDBAccount={};var location={href:"https://beetbx-pixel.github.io/umoora_nobrokeway/",search:"",replace:x=>settings.push(x)}');
 run(c,'uDBSwitchConnection()');assert.equal(c.settings[0],'https://beetbx-pixel.github.io/umoora_nobrokeway/?connection=compat');
 run(c,'uDBSession={};uDBSwitchConnection()');assert.equal(c.settings.length,1);
 run(c,'uDBSession=null;uDBPending=1;uDBSwitchConnection()');assert.equal(c.settings.length,1);
 run(c,'uDBPending=0;location.search="?connection=compat";location.href+="?connection=compat";uDBSwitchConnection()');assert.equal(c.settings[1],'https://beetbx-pixel.github.io/umoora_nobrokeway/');
});
