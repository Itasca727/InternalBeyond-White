// Test harness only. The browser app includes no hooks, fixture or telemetry.
const {readFileSync:read, readdirSync:ls}=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
function main(dir) {
  const base=path.join(dir,'static/js');
  return read(path.join(base,ls(base).find(x=>/^main\..+js$/.test(x))),'utf8');
}
const plain = main('upstream/white'), built=main('fusion/dist/white');
assert.equal(built.replaceAll('ibw1-',''),plain);
const asPlain=o=>JSON.parse(JSON.stringify(o));
function harness(code) {
  // Export the real Inter send function at its declaration before bootstrapping UI.
  // Persistence is the only replaced store function. No DOM rendering or real network.
  const target=',t0=async(e,t)=>{let n=to(e);';
  assert.equal(code.split(target).length,2);
  code=code.replace(target,';tS=async()=>{};globalThis.api={send:tJ,get:tr,set:ti,read:to,settings:u.t0,threshold:eA};return;let t0=async(e,t)=>{let n=to(e);');
  const document={currentScript:{tagName:'SCRIPT',src:'https://local.test/white/static/js/main.js'},documentElement:{classList:{},style:{},lang:'zh-CN'},visibilityState:'hidden',addEventListener(){},createElement:()=>({style:{},setAttribute(){}})};
  const map=new Map(), storage={setItem(k,v){map.set(k,String(v))},getItem(k){return map.get(k)??null}, removeItem(k){map.delete(k)}};
  const calls=[];
  let events=[], callback;
  const now=Date.UTC(2026,10,25,3,29);
  const ctx={document,console,URL,URLSearchParams,TextEncoder,TextDecoder,localStorage:storage,sessionStorage:storage,
   navigator:{language:'zh-CN',languages:['zh-CN'],userAgent:'node-test',platform:'Linux'},screen:{width:400,height:800},
   addEventListener(){},matchMedia(){return {matches:false,addEventListener(){},removeEventListener(){}}},location:new URL('https://local.test/'),
   AbortController, AbortSignal,Date:class extends Date{constructor(...a){super(...(a.length?a:[now]))}static now(){return now}},
   setTimeout,clearTimeout,queueMicrotask,performance,crypto,structuredClone,
   fetch:async (url,opts)=>{
     const {headers,method,body,signal}=opts;
     const safe={...headers};delete safe['x-api-key'];
     calls.push({url,method,headers:safe,body:JSON.parse(body)});
     if (callback) await callback(signal);
     const data=events.map(ev=>'event: '+ev.type+'\ndata: '+JSON.stringify(ev)+'\n\n').join('');
     return new Response(data,{headers:{'content-type':'text/event-stream'}});
   }};
  ctx.window=ctx.self=ctx;
  vm.runInNewContext(code,ctx,{timeout:4000,filename:"inter-qa.js",displayErrors:false});
  ctx.api.settings.setState({apiKey:'fixture-only',locale:'zh-CN',location:null,autoCompact:true});
  return {...ctx.api,calls,events(v){events=v},intercept(fn){callback=fn}};
}
const txt=t=>({type:'text',text:t});
const SSE=(blocks,final='end_turn')=>[
 {type:'message_start',message:{id:'mock',role:'assistant',content:[],model:'deepseek-flash',type:'message',usage:{input_tokens:12,cache_creation_input_tokens:3,cache_read_input_tokens:9,output_tokens:0}}},
 ...blocks.flatMap((block,index)=>[{type:'content_block_start',index,content_block:block},
 ...(block.type==='text'?[{type:'content_block_delta',index,delta:{type:'text_delta',text:'。'}}]:[]),{type:'content_block_stop',index}]),
 {type:'message_delta',delta:{stop_reason:final,stop_sequence:null},usage:{input_tokens:12,cache_creation_input_tokens:3,cache_read_input_tokens:9,output_tokens:7}},
 {type:'message_stop'}];
function prepare(h,history=[],content='你好',opts={}) {
  const question={id:'Q'+history.length,createdAt:1,role:'user',content,files:opts.files||[]};
  const reply={id:'R'+history.length,createdAt:2,role:'assistant',model:'deepseek-flash',thinking:!!opts.thinking,search:!!opts.search,blocks:[],status:'streaming'};
  const session={id:'s',title:history.length?'演示':'',createdAt:1,updatedAt:2,messages:[...history,question,reply],...opts.session};
  h.set({sessionCache:{s:session},activeId:'s',sessions:[session]});
  return async ()=>{
    const before=h.calls.length;
    await h.send('s',reply,{history,question});
    const messages=h.read('s').messages;
    assert.equal(messages.at(-1).status,'done',JSON.stringify(messages.at(-1)).slice(-310));
    assert.equal(h.calls.length,before+1);
    return messages;
  };
}
async function run(code) {
 const h=harness(code);
 assert.equal(h.threshold(),880000);
 const last=()=>h.calls.at(-1).body;
 const identity='该助手为DeepSeek，由深度求索公司创造。';
 const roles=()=>last().messages.map(x=>x.role).join(',');
 const url='https://example.org/reading';
 const search={type:'server_tool_use',kind:'search',name:'deepseek_web_search',id:'s1',input:{action:'search',queries:['例子']}};
 const result={type:'web_search_tool_result',kind:'search',tool_use_id:'s1',content:[{type:'web_search_result',url,title:'测试页'}]};
 const think={type:'thinking',thinking:'fixture',signature:'mock-signature'};
 const link={type:'server_tool_use',kind:'read_link',name:'deepseek_read_url',id:'l1',input:{action:'read_link',url}};
 const web={type:'web_fetch_tool_result',kind:'read_link',tool_use_id:'l1',signature:'mock-page',content:{type:'web_fetch_result',url,content:{title:'测试页'}}};
 h.events(SSE([txt('你好呀')]));
 const first=await prepare(h)();
 assert.equal(first.at(-1).blocks[0].text,'你好呀。');
 assert.equal(first.at(-1).usage.cache_read_input_tokens,9);
 assert.equal(last().tools.length,1);
 assert.equal(last().thinking.type,'disabled');
 assert.equal(last().title.enabled,true);
 assert.equal(roles(),'latest_reminder,user');
 const withSearch=SSE([think,search,result,txt('模拟引用')]);
 withSearch.splice(-3,0,{type:'content_block_delta',index:3,delta:{type:'citations_delta',citation:{type:'web_search_result_location',url,title:'测试页'}}});
 h.events(withSearch);
 const searched=await prepare(h,first,'搜索一次',{thinking:true,search:true})();
 assert.deepEqual(last().messages.slice(0,2),h.calls[0].body.messages);
 assert.equal(last().tools[1].name,'deepseek_web_search');
 assert.equal(last().thinking.type,'enabled');
 assert.equal(roles(),'latest_reminder,user,assistant,user');
 assert.equal(searched.at(-1).blocks.at(-1).citations[0].url,url);
 assert.equal(searched.at(-1).blocks.length,4);
 h.events(SSE([txt('晚安')]));
 const normal=await prepare(h,searched,'晚安')();
 assert.equal(last().thinking.type,'disabled');
 assert.equal(last().tools.length,1);
 assert.equal(roles(),'latest_reminder,user,assistant,user,assistant,user');
 assert.equal(last().messages.at(-1).content,'晚安');
 assert.deepEqual(last().messages.at(-2).content,[txt('模拟引用。')]);
 h.events(SSE([link,web,txt('链接已读')]));
 const linked=await prepare(h,normal,url)();
 assert.equal(linked.at(-1).blocks.length,3);
 h.events(SSE([txt('回复')]));
 await prepare(h,linked,'然后呢')();
 assert.equal(last().messages.at(-2).content[1].signature,'mock-page');
 assert.equal(last().messages.at(-2).content[0].id,'l1');
 const missing=structuredClone(linked);
 delete missing.at(-1).blocks[1].signature;
 await prepare(h,missing,'然后呢')();
 assert.deepEqual(last().messages.at(-2).content,[txt('链接已读。')]);
 await prepare(h,first,'读一下附件',{files:[{id:'a',serverId:'file-simulated',isImage:false,name:'demo.txt',size:23}]})();
 assert.equal(last().messages.at(-1).content[0].source.file_id,'file-simulated');
 assert.equal(h.calls.at(-1).headers['anthropic-beta'],'files-api-2025-04-14');
 const compaction={text:'第一轮的事件',msgIds:['Q0','R0'],createdAt:2,coveredTokens:33};
 await prepare(h,normal,'用摘要',{session:{compaction}})();
 assert.equal(last().system,identity+'\n\n【早期对话事件记录】\n第一轮的事件');
 assert.equal(last().messages.some(m=>m.content==='你好'),false);
 await prepare(h,normal,'换了分支',{session:{compaction:{...compaction,msgIds:['not-on-branch']}}})();
 assert.equal(last().system,identity);
 assert.equal(last().messages[1].content,'你好');
 await prepare(h,normal,'排除一轮',{session:{contextExcluded:['Q2']}})();
 assert.equal(last().messages.some(m=>m.content==='搜索一次'),false);
 assert.equal(last().messages.some(m=>m.content==='晚安'),true);
 h.events(SSE([txt('仍在这里')]));
 const gate=Promise.withResolvers(), joined=Promise.withResolvers();
 h.intercept(async signal=>{joined.resolve();await gate.promise;assert(!signal.aborted)});
 const task=prepare(h,first,'暂时切走')();
 await joined.promise;
 assert(h.get().streaming.s);
 h.set({activeId:null});
 gate.resolve();
 const reply=await task;
 assert.equal(reply.at(-1).blocks[0].text,'仍在这里。');
 assert(!h.get().streaming.s);
 for(let i=0;i<h.calls.length;i++) {
   const {url:addr,method,body}=h.calls[i];
   assert.equal(addr,'https://api.deepseek.com/anthropic/v1/messages');
   assert.equal(method,'POST');
   assert.equal(body.model,'deepseek-flash');
   assert.equal(body.safety_check.level,'high');
   assert.equal(body.stream,true);
   assert.equal(body.tools[0].type,'deepseek_read_url');
   if(i!==7) assert.equal(body.system,identity);
   assert(!/【重要格式要求】|<thinking>|［系统：|AGB|IB 经典|fixture-only/.test(JSON.stringify(body)));
 }
 return asPlain(h.calls);
}
(async()=>{
 const before=await run(plain), after=await run(built);
 assert.deepEqual(after,before);
 console.log('PASS',after.length,'paired requests, payload / URL / method / non-secret headers, mock SSE, usage, search, read-url signatures, attachments, prior summary, branch, exclusion, switch during pending response.');
})().catch(e=>{console.error(e.stack.slice(-1100));process.exitCode=1});
