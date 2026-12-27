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
 assert.equal(name,ib?'ibw1-ib-cache-v3':'ibw1-white-inter-pwa-inter-v3.3.1');
 const hit=new Response('local');
 ctx.fetch=async()=>{throw Error('offline')};
 ctx.caches.match=async(req,opts)=>{assert.equal(opts.cacheName,name);return hit};
 let result;
 events.fetch({request:{method:'GET',url:scope+'static/main.js'},respondWith(p){result=p}});
 assert.equal(await result,hit);
}
(async()=>{
 await swcheck('fusion/dist/ib-sw.js','https://host.test/fusion/','ibw1-ib-cache-old');
 await swcheck('fusion/dist/white/sw.js','https://host.test/fusion/white/','ibw1-white-inter-pwa-old');
 console.log('PASS scoped cache cleanup and request boundaries');
})().catch(e=>{console.error(e.message);process.exitCode=1});
