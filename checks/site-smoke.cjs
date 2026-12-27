// Unit tests. Uses no browser state, network or third-party library.
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const read=file=>fs.readFileSync(file,'utf8');
const main=read('fusion/dist/index.html');
const white=read('fusion/dist/white/index.html');
let count=0;
for(const [html,base] of [[main,'fusion/dist/'],[white,'fusion/dist/white/']]){
  for(const [,tag,src] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
    if(/text\/plain|application\/(json|ld\+json)|text\/template/.test(tag))continue;
    const url=tag.match(/\bsrc="([^"]+)"/);
    new vm.Script(url?read(base+url[1]):src,{filename:'script-'+count++});
  }
}
for (const file of ['shell.js','storage.js','shell.css','entry.html','window.html']) assert.ok(main.includes(read('fusion/bridge/'+file)));
assert(white.includes('id="root"'));
assert(main.includes("const DB_NAME='IBW1_InternalBeyondDB'"));
assert(main.includes("()=>openConv(c)"));
assert(main.includes("()=>openConv(groupAsCfg(g))"));
assert(!main.includes('k){return k!==IB_CACHE}'));
assert(!read('fusion/bridge/shell.js').match(/fetch\(|localStorage|sessionStorage|postMessage\(|indexedDB|XMLHttpRequest/));
console.log('PASS syntax',count,'scripts; IB classic and group routes; navigation has no chat or data API');
const other=new Map([['ib_lockOn','test'],['white-inter:api-key','untouched'],['ib_coldtx_old','saved']]);
const storage={get length(){return other.size},key:i=>[...other.keys()][i],setItem:(k,v)=>other.set(k,v),getItem:k=>other.get(k)??null,removeItem:k=>other.delete(k)};
const s=vm.runInNewContext(read('fusion/bridge/storage.js')+';ibwLocal',{localStorage:storage});
assert.equal(s.length,0);
assert.equal(s.getItem('ib_lockOn'),null);
s.setItem('ib_lockOn','0'); assert.equal(s.length,1); assert.equal(s.key(0),'ib_lockOn');
assert.equal(s.getItem('ib_lockOn'),'0');s.removeItem('ib_lockOn');
assert.equal(other.get('ib_lockOn'),'test'); assert.equal(other.size,3);
console.log('PASS IB namespace and pre-existing keys');
const prefix='dswi-shell-';
class El extends EventTarget {
  constructor(){super();this.children=[];this.classList={add(){},remove(){},toggle(){}};this.style={setProperty(){}};}
  showModal(){this.open=true}
  close(){this.open=false}
  append(item){this.children.push(item);item.parent=this}
  remove(){this.parent.children=this.parent.children.filter(x=>x!==this)}
  focus(){this.focused=true}
  trigger(event){this.dispatchEvent(new Event(event,{cancelable:true}))}
}
function demo(bad=false){
 const el={};
 for(const m of main.matchAll(/id="dswi-shell-([^"]+)"/g)){assert(!el[m[1]]);el[m[1]]=new El()}
 for(const key of ['open','window','desk','list','stage','state','note','sub','retry'])assert(el[key]&&main.split('id="'+prefix+key+'"').length===2);
 const win=new El(),app=[],frames=[];
 const doc={body:new El(),documentElement:new El(),getElementById:id=>id.startsWith(prefix)?el[id.slice(prefix.length)]:null,
 createElement:tag=>{assert.equal(tag,'iframe');const f=new El();frames.push(f);
 const root={firstElementChild:{},ownerDocument:{body:{},documentElement:{dataset:{}}}};
 f.contentDocument={getElementById:id=>(bad&&frames.length===1)||id!=='root'?null:root};
 f.contentWindow={getComputedStyle:()=>({backgroundColor:'rgb(255, 255, 255)'})};return f}};
 const history={state:null,pushState(o){this.state=o},back(){this.state=null;win.trigger('popstate')}};
 const sec={profile:'set'};
 vm.runInNewContext(read('fusion/bridge/shell.js'),{document:doc,window:win,navTo:p=>app.push(p),_sec:sec,history,MutationObserver:class{observe(){}disconnect(){}},setTimeout(){return 1},clearTimeout(){}});
 assert.equal(frames.length,0);
 el.open.trigger('click'); assert(el.window.open);
 assert.equal(frames[0].src,'./white/index.html'); frames[0].trigger('load');
 if(bad){assert(!el.retry.hidden);assert(!el.direct.hidden);el.retry.trigger('click');frames[1].trigger('load')}
 assert(el.direct.hidden);
 assert(el.state.hidden);
 const f=frames.at(-1);f.draft='草稿';f.request={aborted:false};
 el.desk.trigger('click');assert(!el.window.open);assert.deepEqual(app,['profile']);assert.equal(sec.profile,'cal');
 for(let i=0;i<4;i++){
   el.open.trigger('click');assert(el.window.open);
   assert.deepEqual(el.stage.children,[f]);assert.equal(f.draft,'草稿');assert.equal(f.request.aborted,false);
   if(i===1)el.window.trigger('cancel');
   else if(i===2)history.back();
   else el.list.trigger('click');
   assert(!el.window.open);
 }
 assert.equal(frames.length,bad?2:1);
}
demo();demo(true);
console.log('PASS mocked DOM: lazy init, desk, dialog, browser back, cancel, failure/retry, one persistent frame');
async function swcheck(path,scope,old){
 const events={},removed=[],cached=['ib-cache-v3','unrelated','white-inter-pwa-inter-v3.2',old];
 const ctx={self:{registration:{scope},location:{origin:new URL(scope).origin},addEventListener:(kind,fn)=>events[kind]=fn,clients:{claim(){}}},
    caches:{keys:async()=>cached,delete:async k=>removed.push(k)},URL,Response,clearTimeout,setTimeout};
 vm.runInNewContext(read(path),ctx);
 let pending;events.activate({waitUntil:p=>pending=p});await pending;
 assert.deepEqual(removed,[old]);
 const ib=path.endsWith('ib-sw.js');
 const name=vm.runInContext(ib?'IB_CACHE':'CACHE',ctx);
 const other=ib?scope+'white/static/main.js':'https://host.test/fusion/static/main.js';
 for(const [method,url] of [
   ['POST',scope+'x'],['GET',other],['GET','https://host.test/fusion-sibling/static/main.js'],
   ['GET','https://api.deepseek.com/anthropic/v1/messages'],['GET','https://host.test/DS-White-Inter/static/main.js']
 ]){
    events.fetch({request:{url,method},respondWith(){throw Error('foreign or POST request captured')}});
 }
 assert.equal(name,ib?'ibw1-ib-cache-v4':'ibw1-white-inter-pwa-inter-v3.3.1-favorites');
 const hit=new Response('local');
 ctx.fetch=async()=>{throw Error('offline')};
 ctx.caches.match=async(req,opts)=>{assert.equal(opts.cacheName,name);return hit};
 let result;const waits=[];
 events.fetch({request:{method:'GET',url:scope+'static/main.js'},waitUntil:p=>waits.push(p),respondWith(p){result=p}});
 assert.equal(await result,hit);
 await Promise.all(waits);
}
// Run the emitted worker against an isolated in-memory CacheStorage and network.
// White may be loaded before its own, narrower service worker is installed.
async function ibCacheRegression(worker,scope,upgrade){
 const name='ibw1-ib-cache-v4',old='ibw1-ib-cache-v3',whiteCache='ibw1-white-inter-pwa-inter-v3.2.1';
 const page=scope+'index.html',asset=scope+'apps/catalog.js',peer=scope+'whiteboard.js';
 const nested=['white','white/','white/index.html','white/static/js/main.js','white/index.html?v=2'];
 const stores=new Map(),events={},calls=[],writes=[],lookups=[],removed=[];
 let online=true,claimed=false;
 const put=(n,url,response)=>{
   if(!stores.has(n))stores.set(n,new Map());
   stores.get(n).set(url,response.clone());
 };
 if(upgrade){
   put(old,scope+'white/index.html',new Response('polluted White'));
   put(old,page,new Response('stale IB'));
   put(whiteCache,scope+'white/index.html',new Response('White shell'));
   put(whiteCache,asset,new Response('wrong owner'));
   put('unrelated',page,new Response('wrong owner'));
   put('ib-cache-v3',page,new Response('original IB'));
 }
 const caches={
   keys:async()=>[...stores.keys()],
   delete:async n=>{removed.push(n);return stores.delete(n)},
   open:async n=>({put:async(r,v)=>{writes.push([n,r.url]);put(n,r.url,v)}}),
   match:async(r,o={})=>{
     lookups.push(o.cacheName);
     const key=u=>{const parsed=new URL(u);if(o.ignoreSearch)parsed.search='';return parsed.href};
     for(const store of o.cacheName?[stores.get(o.cacheName)]:stores.values())
       for(const [u,v] of store||[])if(key(u)===key(r.url))return v.clone();
   }
 };
 vm.runInNewContext(worker,{
   self:{registration:{scope},location:{origin:new URL(scope).origin},addEventListener:(k,f)=>events[k]=f,
     skipWaiting(){},clients:{claim(){claimed=true}}},
   caches,URL,Response,fetch:async r=>{
     calls.push(r.url);
     if(!online)throw Error('offline');
     return new Response('network '+r.url);
   },setTimeout:(fn,ms)=>setTimeout(fn,ms).unref(),clearTimeout
 });
 events.install({});
 let activation;events.activate({waitUntil:p=>activation=p});await activation;
 assert(claimed);assert.deepEqual(removed,upgrade?[old]:[]);
 if(upgrade){
   assert(!stores.has(old));
   assert.equal(await stores.get(whiteCache).get(scope+'white/index.html').clone().text(),'White shell');
   assert(stores.has('unrelated')&&stores.has('ib-cache-v3'));
 }
 function dispatch(url,mode='navigate',method='GET'){
   let response;const waits=[];
   events.fetch({request:{url,method,mode,destination:mode==='navigate'?'document':'script'},
     respondWith:p=>{response=p},waitUntil:p=>waits.push(p)});
   return {response,waits};
 }
 function bypass(url,mode,method){
   const before=[calls.length,writes.length,lookups.length];
   const r=dispatch(url,mode,method);
   assert.equal(r.response,undefined,'IB captured '+url);
   assert.equal(r.waits.length,0);
   assert.deepEqual([calls.length,writes.length,lookups.length],before);
 }
 function checkWhite(){
   for(const rel of nested)bypass(scope+rel,rel.endsWith('.js')?'cors':'navigate');
 }
 async function body(url,mode){
   const r=dispatch(url,mode);
   assert(r.response,'IB did not handle '+url);
   if(online)assert(r.waits.length,'cache write must extend fetch lifetime');
   const text=await (await r.response).text();
   await Promise.all(r.waits);await new Promise(setImmediate);
   return text;
 }
 checkWhite();
 bypass('https://api.deepseek.com/anthropic/v1/messages','cors');
 bypass(page,'cors','POST');
 if(new URL(scope).pathname!=='/')bypass(new URL('../sibling/index.html',scope).href,'navigate');
 assert(!stores.has(name),'White first load polluted IB cache');
 online=false;checkWhite();
 // A cold cache must not return a sibling app or the previous release.
 assert.match(await body(page,'navigate'),/没有离线副本/);
 await assert.rejects(dispatch(asset,'cors').response,/offline/);
 online=true;
 for(const [url,mode] of [[page,'navigate'],[asset,'cors'],[peer,'cors']])
   assert.equal(await body(url,mode),'network '+url);
 assert.deepEqual([...stores.get(name).keys()],[page,asset,peer]);
 online=false;
 assert.equal(await body(page+'?v=2','navigate'),'network '+page);
 assert.equal(await body(asset,'cors'),'network '+asset);
 checkWhite();
 assert(lookups.length&&lookups.every(n=>n===name));
 assert(writes.length&&writes.every(([n])=>n===name));
 if(upgrade)assert.equal(await stores.get(whiteCache).get(scope+'white/index.html').clone().text(),'White shell');
}
async function checkIBTemplates(main,worker){
 const shown=[...main.matchAll(/<pre\b[^>]*>(\/\* InternalBeyond Mobile — ib-sw\.js[\s\S]*?)<\/pre>/g)];
 assert.equal(shown.length,2);
 for(const [,code] of shown)
   assert.equal(code.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&'),worker);
 const declarations=[...main.matchAll(/var _IB_SW_TPL="(?:\\.|[^"\\])*";/g)];
 assert.equal(declarations.length,1);
 // Execute the actual pinned download click binding, not just a string comparison.
 const start=main.indexOf("try{var _swb=document.getElementById('pwa-sw-dl');");
 const end=main.indexOf('/* 工具分区 */',start);
 assert(start>=0&&end>start);
 let click,blob,link;
 vm.runInNewContext(declarations[0][0]+'\n'+main.slice(start,end),{
   Blob,URL:{createObjectURL:b=>{blob=b;return 'blob:test'}},
   document:{getElementById:()=>({addEventListener:(kind,fn)=>{assert.equal(kind,'click');click=fn}}),
     createElement:()=>link={click(){},remove(){}},body:{appendChild(){}}},
   setTimeout(){},toast(){throw Error('download failed')}
 });
 assert(click);click();assert.equal(link.download,'ib-sw.js');assert(blob);
 const downloaded=await blob.text();
 assert.equal(downloaded,worker);
 for(const scope of ['https://host.test/fusion/','https://host.test/']){
   await ibCacheRegression(worker,scope,false);
   await ibCacheRegression(downloaded,scope,true);
 }
}
(async()=>{
 await swcheck('fusion/dist/ib-sw.js','https://host.test/fusion/','ibw1-ib-cache-old');
 await swcheck('fusion/dist/white/sw.js','https://host.test/fusion/white/','ibw1-white-inter-pwa-old');
 await checkIBTemplates(main,read('fusion/dist/ib-sw.js'));
 console.log('PASS scoped cache cleanup, nested first load, offline fallback, upgrade and PWA download');
})().catch(e=>{console.error(e.message);process.exitCode=1});
