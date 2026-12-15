import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {createRequire} from 'node:module';
import path from 'node:path';
import {resolveObjectURL} from 'node:buffer';
import {createHash,randomBytes} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import * as ingestion from '../modules/archive/ingestion.mjs';
import * as requests from '../utils/archive/adminRequest.mjs';
const require=createRequire(import.meta.url);
let oauth;
const modules=new Map();
const repo=fileURLToPath(new URL('../',import.meta.url));
function loadModule(filename) {
  if(modules.has(filename))return modules.get(filename).exports;
  const mod={exports:{}};modules.set(filename,mod);
  const code=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  const resolver=name=>{
    if(name.endsWith('.css'))return {};
    if(name==='next/cache')return {revalidateTag:()=>{}};
    if(name.includes('adminRequest'))return requests;
    if(name.includes('supabaseBrowser'))return {browserClient:()=>({auth:{signInWithOAuth:async options=>{oauth=options;return {};},signOut:async()=>({})}})};
    if(name.includes('ingestion'))return ingestion;
    if(name.startsWith('.')||name.startsWith('@/')){
      const base=name.startsWith('@/')?path.join(repo,name.slice(2)):path.resolve(path.dirname(filename),name);
      const target=['.tsx','.ts'].map(ext=>base+ext).find(f=>fs.existsSync(f));
      if(target)return loadModule(target);
      if(name.endsWith('.mjs'))return require(base);
    }
    return require(name);
  };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(resolver,mod,mod.exports);
  return mod.exports;
}
const Admin=loadModule(path.join(repo,'app/admin/Admin.tsx')).default;
const {inspectQuality:report,packQuality}=loadModule(path.join(repo,'modules/archive/quality.ts'));
// What /api/admin/quality sends.
const inspect=data=>packQuality(report(data));
const {LanguageProvider}=loadModule(path.join(repo,'modules/i18n/LanguageContext.tsx'));
const dashboard=role=>({role,streams:[{video_id:'GzB_HSosjw8',title:'歌枠',stream_date:'2026-09-08',duration:4414,version:1,scan_status:'ready',scan_complete:true}],songs:[],aliases:[],unavailable:[],performances:[],evidence:[],candidates:[{id:'candidate',video_id:'GzB_HSosjw8',position:1,name:'深海少女',artist:'ゆうゆ',timestamp_seconds:753,status:'review',reasons:[],version:2}],members:[{id:'owner',email:'owner@example.com',role:'owner',active:true}],revisions:[],jobs:[],settings:{auto_publish:false,dry_run_started_at:'2026-10-10'}});
async function mount(props,role='editor',data=dashboard(role)) {
  const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost:3000'});
  const prior={window:globalThis.window,document:globalThis.document,fetch:globalThis.fetch,FormData:globalThis.FormData,IS_REACT_ACT_ENVIRONMENT:globalThis.IS_REACT_ACT_ENVIRONMENT};
  globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.FormData=dom.window.FormData;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  const uncaught=[];
  window.addEventListener('error', event => uncaught.push(event.error ?? event.message));
  window.confirm=()=>true;
  window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  const calls=[];
  globalThis.fetch=async(url,options)=>{calls.push({url,options});return new Response(JSON.stringify(String(url).includes('/quality')?inspect(data):data),{headers:{'Content-Type':'application/json'}});};
  // React DOM checks native input support once, so initialize it after installing the JSDOM window.
  const {createRoot}=await import('react-dom/client');
  const root=createRoot(document.getElementById('root'));
  await act(async()=>root.render(React.createElement(LanguageProvider,null,React.createElement(Admin,props))));
  return {dom,calls,close:async()=>{window.localStorage.clear();await act(async()=>window.dispatchEvent(new window.StorageEvent('storage',{key:'app-language'})));await act(async()=>root.unmount());dom.window.close();Object.assign(globalThis,prior);assert.deepEqual(uncaught,[]);}};
}
const setting=text=>[...document.querySelectorAll('.admin-row-open')].find(b=>b.querySelector('strong').textContent===text);
const button=text=>[...document.querySelectorAll('button')].find(b=>b.textContent===text);
const row=text=>[...document.querySelectorAll('.overview-open')].find(b=>b.textContent.includes(text));
const openRow=async text=>act(async()=>row(text).click());
const setLanguage=lang=>act(async()=>{window.localStorage.setItem('app-language',lang);window.dispatchEvent(new window.StorageEvent('storage',{key:'app-language'}));});
const reply=(url,data)=>new Response(JSON.stringify(String(url).includes('/quality')?inspect(data):data));
async function chooseStream(){
  await openRow('歌枠');
  await act(async()=>document.querySelector('.overview-song button').click());
}
const candidateForm=()=>document.querySelector('form[data-record="candidate"]');

test('three sections have distinct titles, content and focus in every language',async()=>{
 const {translate}=loadModule(path.join(repo,'app/admin/copy.ts'));
 for(const lang of ['zh','ja','en']) {
  const app=await mount({authenticated:true,allowed:true,demo:true});
  try {
   await setLanguage(lang);
   const content={直播:{zh:'新增直播',ja:'配信を追加',en:'Add stream'},歌曲庫:{zh:'新增歌曲',ja:'曲を追加',en:'Add song'},設定:{zh:'每日匯入',ja:'毎日の取り込み',en:'Daily import'}};
   for(const name of ['歌曲庫','設定','直播']) {
    const nav=[...document.querySelectorAll('#admin-navigation button')].find(b=>b.textContent===translate(lang,name));
    await act(async()=>nav.click());
    assert.equal(document.getElementById('admin-page-title').textContent,translate(lang,name));
    assert.match(document.querySelector('.admin-main').textContent,new RegExp(content[name][lang]));
    assert.equal(document.querySelector('#admin-navigation [aria-current="page"]'),nav);
    assert.equal(document.activeElement,document.getElementById('admin-page-title'));
    const fieldset=document.querySelector('fieldset');assert.equal(fieldset.lastElementChild.classList.contains('admin-demo-controls'),true);
   }
  }finally{await app.close();}
 }
});

test('backfill backlog line states its scope and is absent without backfilled streams',async()=>{
 let app=await mount({authenticated:true,allowed:true});
 try{assert.equal(document.querySelector('.admin-backlog'),null);}finally{await app.close();}
 app=await mount({authenticated:true,allowed:true,demo:true});
 try{
  assert.equal(document.querySelector('.admin-backlog').textContent,'補抓直播：1 部等待留言掃描、1 部留言已關閉、0 部已停止，共 2 部');
  await setLanguage('en');
  assert.equal(document.querySelector('.admin-backlog').textContent,'Backfilled streams: 1 waiting for comment scan, 1 comments disabled, 0 stopped, of 2');
 }finally{await app.close();}
});
test('the saved notice can be dismissed and never follows the user to another section',async()=>{
 const app=await mount({authenticated:true,allowed:true,demo:true});
 try {
  const save=async name=>{
   await act(async()=>button('新增歌曲').click());const form=button('儲存名稱（舊網址會保留導向）').closest('form');
   form.elements.namedItem('name').value=name;form.elements.namedItem('artist').value='Artist';
   await act(async()=>form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
   assert.match(document.getElementById('saved-result').textContent,new RegExp(name));
  };
  await act(async()=>button('歌曲庫').click());
  await save('Scoped song');await act(async()=>button('關閉').click());assert.equal(document.getElementById('saved-result'),null);
  await save('Second song');await act(async()=>button('直播').click());assert.equal(document.getElementById('saved-result'),null);
 }finally{await app.close();}
});

test('quality reads every page and rejects incomplete scans instead of showing zero', async()=>{
 const {readAll}=loadModule(path.join(repo,'utils/archive/readAll.ts'));
 const {inspectQuality}=loadModule(path.join(repo,'modules/archive/quality.ts'));
 const source=Array.from({length:1002},(_,i)=>({id:`c${i}`,video_id:'GzB_HSosjw8',name:'Song',artist:'',timestamp_seconds:null,position:i+1,status:'review',reasons:[]}));
 const ranges=[];const rows=await readAll(async(a,b)=>{ranges.push([a,b]);return {data:source.slice(a,b+1),error:null};});
 assert.equal(rows.length,1002);assert.equal(ranges.length,2);
 const data=dashboard('editor');data.candidates=rows;data.performances=[{video_id:'GzB_HSosjw8',position:1,published:true}];
 data.unavailable=[{id:'resolved',resolved_video_id:'GzB_HSosjw8',raw_data:{}},{id:'open',resolved_video_id:null,raw_data:{}}];
 const report=inspectQuality(data);
 assert.equal(report.records,1003);assert.equal(report.counts.artist,1002);assert.equal(report.counts.position,1);assert.equal(report.counts.legacy,1);
 data.candidates[0].status='rejected';assert.equal(inspectQuality(data).counts.position,0);
 await assert.rejects(readAll(async(a,b)=>({data:a?null:source.slice(a,b+1),error:a?new Error('offline'):null})),error=>/incomplete/.test(error.message)&&error.cause.message==='offline');
});

test('public projection includes newest empty stream but never unpublished rows or private fields',()=>{
 const {projectStreams}=loadModule(path.join(repo,'utils/archive/publicStreams.ts'));
 const streams=[{video_id:'oldstream01',title:'Old',stream_date:'2026-10-01',last_error:'secret'},{video_id:'newstream01',title:'New',stream_date:'2026-10-13',storage_path:'private'}];
 const performances=[{id:'a',video_id:'oldstream01',position:2,song_id:'song',timestamp_seconds:90,song_link:'',published:true},{id:'b',video_id:'oldstream01',position:1,song_id:'song',timestamp_seconds:30,song_link:'',published:true},{id:'secret',video_id:'newstream01',position:1,song_id:'song',timestamp_seconds:0,published:false}];
 const projected=projectStreams(streams,performances,[{id:'song',name:'Test',artist:'Artist',email:'secret'}]);
 assert.equal(projected[0].videoId,'newstream01');assert.equal(projected[0].count,0);
 assert.deepEqual(projected[1].songs.map(p=>p.position),[1,2]);assert.doesNotMatch(JSON.stringify(projected),/secret|storage_path|last_error|email/);
});

test('quality does not flag hidden backfilled streams as empty; visible ones still are',()=>{
 const {inspectQuality}=loadModule(path.join(repo,'modules/archive/quality.ts'));
 const stream=(video_id,listed)=>({video_id,title:video_id,stream_date:'2025-01-01',duration:3600,scan_status:'ready',scan_complete:true,last_error:null,version:1,listed});
 const report=inspectQuality({streams:[stream('hidden00001',false),stream('visible0001',true),stream('nulllisted1',null)],candidates:[],performances:[],unavailable:[],songs:[],aliases:[]});
 assert.deepEqual(report.items.filter(i=>i.entity==='stream').map(i=>[i.id,i.codes]).sort(),[['nulllisted1',['empty']],['visible0001',['empty']]]);
});
test('an adopted end time and an unidentified machine song are shown in the overview in the chosen language',async()=>{
 const data=dashboard('editor');data.streams[0].retry_requested=false;
 data.candidates[0].end_seconds=1013;data.candidates.push({...data.candidates[0],id:'unknown',position:2,name:'未辨識的歌曲',artist:'',timestamp_seconds:1500,end_seconds:null});
 const app=await mount({authenticated:true,allowed:true},'editor',data);
 try{
  await openRow('歌枠');
  assert.match(document.querySelector('.overview-songs').textContent,/深海少女ゆうゆ · 12:33 – 16:53/);
  await setLanguage('en');
  assert.match(document.querySelector('.overview-songs').textContent,/Unidentified song/);
  assert.match(document.querySelector('.overview-songs').textContent,/深海少女/,'real song names stay original');
 }finally{await app.close();}
});
test('hidden backfilled streams are not listed as streams without songs',async()=>{
 const data=dashboard('editor');data.streams.push({...data.streams[0],video_id:'hidden00001',title:'補抓',listed:false},{...data.streams[0],video_id:'visible0001',title:'空場',listed:true},{...data.streams[0],video_id:'nosetlist01',title:'沒有歌單的舊直播',listed:false,scan_status:'no_setlist'});
 const app=await mount({authenticated:true,allowed:true},'editor',data);
 try{
  await act(async()=>[...document.querySelectorAll('.overview-filters button')].find(b=>b.textContent.startsWith('還沒有歌')).click());
  assert.ok(row('空場'));assert.equal(row('補抓'),undefined);
  assert.ok(row('沒有歌單的舊直播'),'searched without a setlist: waiting for a person to fill in');
  await act(async()=>[...document.querySelectorAll('.overview-filters button')].find(b=>b.textContent.startsWith('全部直播')).click());
  assert.ok(row('補抓'),'still reachable from all streams');
 }finally{await app.close();}
});
test('public projection hides backfilled streams until a song is published',()=>{
 const {projectStreams}=loadModule(path.join(repo,'utils/archive/publicStreams.ts'));
 const streams=[{video_id:'hiddenempty',title:'A',stream_date:'2026-01-01',listed:false},{video_id:'hiddensong1',title:'B',stream_date:'2026-01-02',listed:false},
  {video_id:'nulllisted1',title:'C',stream_date:'2026-01-03',listed:null},{video_id:'truelisted1',title:'D',stream_date:'2026-01-04',listed:true}];
 const performances=[{id:'p',video_id:'hiddensong1',position:1,song_id:'song',timestamp_seconds:30,song_link:'',published:true}];
 const projected=projectStreams(streams,performances,[{id:'song',name:'Test',artist:'Artist'}]);
 assert.deepEqual(projected.map(s=>s.videoId),['truelisted1','nulllisted1','hiddensong1']);
 assert.ok(projected.every(s=>!("listed" in s)));
});

test('timeout receipt locates a newly created song without a second write',async()=>{
 const app=await mount({authenticated:true,allowed:true});
 try {
  await act(async()=>button('歌曲庫').click());await act(async()=>button('新增歌曲').click());
  const form=button('儲存名稱（舊網址會保留導向）').closest('form');
  form.elements.namedItem('name').value='Receipt song';form.elements.namedItem('artist').value='Artist';
  let posts=0;
  const song={id:'receipt-song',name:'Receipt song',artist:'Artist',version:1};
  globalThis.fetch=async(url,options)=>{if(options?.method==='POST'){posts++;throw new Error('timeout');}if(String(url).includes('?request='))return new Response(JSON.stringify({found:true,result:song}));const data=dashboard('editor');data.songs=[song];return reply(url,data);};
  await act(async()=>form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
  await act(async()=>button('確認操作結果').click());
  assert.equal(posts,1);assert.equal(document.querySelector('.admin-row-open[aria-expanded="true"]').textContent,'Receipt songArtist');
  assert.match(document.getElementById('saved-result').textContent,/Receipt song/);
 }finally{await app.close();}
});

test('saved stream receipt remains inspectable when reload fails',async()=>{
 const app=await mount({authenticated:true,allowed:true});
 try {
  await act(async()=>button('新增直播').click());
  const form=button('儲存直播').closest('form');form.elements.namedItem('video').value='https://youtu.be/newstream01';form.elements.namedItem('title').value='New stream';form.elements.namedItem('date').value='2026-10-13';
  globalThis.fetch=async(url,options)=>{if(options?.method==='POST')return new Response(JSON.stringify({video_id:'newstream01',title:'New stream',stream_date:'2026-10-13',duration:null,version:1,scan_status:'pending',scan_complete:false}));throw new Error('read failed');};
  await act(async()=>form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
  assert.match(document.getElementById('saved-result').textContent,/New stream/);
  assert.match(document.body.textContent,/已儲存，清單更新失敗/);
 }finally{await app.close();}
});

test('confirming a timed-out new candidate clears the create form and retains the saved record',async()=>{
 const app=await mount({authenticated:true,allowed:true});
 try {
  await openRow('歌枠');
  const addForm=()=>[...document.querySelectorAll('.stream-fold')].find(f=>f.textContent.startsWith('新增歌曲')).querySelector('form');
  const form=addForm();assert.equal(form.elements.namedItem('position').value,'2','the next free position is suggested');
  form.elements.namedItem('name').value='New candidate';let candidate;let posts=0;
  globalThis.fetch=async(url,options)=>{
   if(options?.method==='POST'){posts++;const {input}=JSON.parse(options.body);candidate={...input,status:'review',source_id:null,reasons:[],human_edited:true,version:1};throw new Error('timeout');}
   if(String(url).includes('?request='))return new Response(JSON.stringify({found:true,result:candidate}));
   const data=dashboard('editor');data.candidates.push(candidate);return reply(url,data);
  };
  await act(async()=>form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
  await act(async()=>button('確認操作結果').click());
  const nextForm=addForm();
  assert.notEqual(nextForm,form);assert.equal(nextForm.elements.namedItem('name').value,'');assert.equal(posts,1);
  assert.match(document.getElementById('saved-result').textContent,/New candidate/);
  assert.equal(document.getElementById('saved-result').querySelector('a'),null);
  assert.match(document.getElementById('saved-result').textContent,/待補項目: 缺少歌手 · 缺少或無效時間/);
  assert.ok(!document.querySelector('.admin-alerts [role=alert]'));
 }finally{await app.close();}
});

test('an occupied setlist position disables publishing and explains the repair',async()=>{
 const app=await mount({authenticated:true,allowed:true});
 try {
  globalThis.fetch=async url=>{const data=dashboard('editor');data.performances=[{id:'p',video_id:'GzB_HSosjw8',position:1,song_id:'song',timestamp_seconds:20,published:true,version:1}];return reply(url,data);};
  await act(async()=>button('重新讀取資料').click());await chooseStream();assert.equal(button('發布已儲存版本').disabled,true);
  assert.match(candidateForm().textContent,/演唱順序已被使用/);
 }finally{await app.close();}
});

test('a published song moves to the published list of the same open stream and stays editable there',async()=>{
 const app=await mount({authenticated:true,allowed:true,demo:true});
 try {
  await openRow('示範直播');
  await act(async()=>document.querySelector('button[aria-label="編輯 深海少女"]').click());
  await act(async()=>button('發布已儲存版本').click());
  assert.match(document.getElementById('saved-result').textContent,/深海少女[\s\S]*已發布/);
  assert.equal(row('示範直播').getAttribute('aria-expanded'),'true','the stream stays open although it left the to-publish view');
  const published=[...document.querySelectorAll('.stream-fold')].find(f=>f.textContent.startsWith('已發布的歌'));
  assert.match(published.textContent,/已發布的歌 1[\s\S]*深海少女/);assert.ok(published.querySelector('input[name="published"]').checked);
 }finally{await app.close();}
});
test('Google login uses basic identity scopes; uninvited user gets no content controls',async()=>{
  const app=await mount({authenticated:false,allowed:false});
  try{await act(async()=>button('使用 Google 登入').click());assert.equal(oauth.provider,'google');assert.equal(oauth.options.scopes,'openid email profile');assert.equal(app.calls.length,0);}finally{await app.close();}
  const denied=await mount({authenticated:true,allowed:false});
  try{assert.match(document.body.textContent,/此帳號尚未受邀/);assert.equal(denied.calls.length,0);}finally{await denied.close();}
});

test('all three languages preserve stream selection and an unsaved candidate',async()=>{
 const app=await mount({authenticated:true,allowed:true});
 try{
  await chooseStream();
  const form=candidateForm(),input=form.elements.namedItem('name');input.value='手動の下書き';
  await act(async()=>input.dispatchEvent(new window.Event('input',{bubbles:true})));
  for(const [lang,label] of [['ja','保存済みの内容を公開'],['en','Publish saved version'],['zh','發布已儲存版本']]){
   await setLanguage(lang);
   assert.equal(candidateForm(),form);assert.equal(input.value,'手動の下書き');assert.equal(button(label).disabled,true);
   assert.equal(document.documentElement.lang,lang==='zh'?'zh-Hant':lang);
  }
 }finally{await app.close();}
});

test('refresh keeps dirty values and their original version; successful save unlocks publication',async()=>{
 const app=await mount({authenticated:true,allowed:true});
 try{
  await chooseStream();let current=dashboard('editor');let writes=[];
  const form=candidateForm(),input=form.elements.namedItem('name');input.value='Local edit';
  await act(async()=>input.dispatchEvent(new window.Event('input',{bubbles:true})));
  current.candidates[0].version=3;current.candidates[0].name='Remote edit';
  globalThis.fetch=async(url,options)=>{
   if(options?.method==='POST'){const body=JSON.parse(options.body);writes.push(body);current.candidates[0]={...current.candidates[0],...body.input,version:4};return new Response('{}');}
   return reply(url,current);
  };
  await act(async()=>button('重新讀取資料').click());
  assert.equal(candidateForm(),form);assert.equal(input.value,'Local edit');
  await act(async()=>form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
  assert.equal(writes[0].input.version,2);assert.equal(writes[0].input.name,'Local edit');
  assert.equal(button('發布已儲存版本').disabled,false);assert.equal(candidateForm().elements.namedItem('name').value,'Local edit');
 }finally{await app.close();}
});

test('unconfirmed writes retry the captured payload with exactly the same request ID',async()=>{
 const app=await mount({authenticated:true,allowed:true});
 try{
  await chooseStream();const form=candidateForm();form.elements.namedItem('name').value='Captured draft';let bodies=[];
  globalThis.fetch=async(url,options)=>{
   if(options?.method==='POST'){bodies.push(JSON.parse(options.body));if(bodies.length===1)return new Response(JSON.stringify({error:'upstream request timeout'}),{status:504});return new Response('{}');}
   if(String(url).includes('?request='))return new Response('{"found":false}');
   return reply(url,dashboard('editor'));
  };
  await act(async()=>form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
  assert.equal(document.querySelector('fieldset').disabled,true);
  await act(async()=>button('確認操作結果').click());assert.equal(bodies.length,1);
  await act(async()=>button('以同一識別碼重試').click());
  assert.equal(bodies.length,2);assert.deepEqual(bodies[0],bodies[1]);
 }finally{await app.close();}
});

test('a dirty deleted candidate remains visible and cannot be silently recreated',async()=>{
 const app=await mount({authenticated:true,allowed:true});
 try{
  await chooseStream();const form=candidateForm();form.elements.namedItem('name').value='Keep deleted draft';
  await act(async()=>form.elements.namedItem('name').dispatchEvent(new window.Event('input',{bubbles:true})));
  let sent;globalThis.fetch=async(url,options)=>{if(options?.method==='POST'){sent=JSON.parse(options.body);return new Response(JSON.stringify({error:'Candidate no longer exists',current:{deleted:true}}),{status:409});}const fresh=dashboard('editor');fresh.candidates=[];return reply(url,fresh);};
  await act(async()=>button('重新讀取資料').click());assert.equal(candidateForm(),form);
  await act(async()=>form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
  assert.equal(sent.input.create,false);assert.equal(sent.input.id,'candidate');assert.ok(!button('重新確認並儲存'));
  assert.equal(form.elements.namedItem('name').value,'Keep deleted draft');
 }finally{await app.close();}
});

test('navigation cancellation keeps a dirty draft and its stream',async()=>{
 const app=await mount({authenticated:true,allowed:true});
 try{
  await chooseStream();const form=candidateForm();
  await act(async()=>form.elements.namedItem('name').dispatchEvent(new window.Event('input',{bubbles:true})));
  let prompts=0;window.confirm=()=>{prompts++;return false;};
  await act(async()=>button('歌曲庫').click());assert.equal(candidateForm(),form);assert.equal(prompts,1);
 }finally{await app.close();}
});

test('publication is blocked for unknown duration and timestamps outside the video',async()=>{
 for(const duration of [null,500]){
  const app=await mount({authenticated:true,allowed:true});
  try{
   globalThis.fetch=async url=>{const fresh=dashboard('editor');fresh.streams[0].duration=duration;return reply(url,fresh);};
   await act(async()=>button('重新讀取資料').click());await chooseStream();assert.equal(button('發布已儲存版本').disabled,true);
   assert.match(document.body.textContent,duration===null?/這場缺少影片長度/:/時間超出影片範圍/);
  }finally{await app.close();}
 }
});

test('explicit conflict review adopts the server version only for the next save',async()=>{
 const app=await mount({authenticated:true,allowed:true});
 try{
  await chooseStream();const form=candidateForm();form.elements.namedItem('name').value='Reviewed draft';let bodies=[];let fresh=dashboard('editor');
  await act(async()=>form.elements.namedItem('name').dispatchEvent(new window.Event('input',{bubbles:true})));
  globalThis.fetch=async(url,options)=>{if(options?.method==='POST'){const body=JSON.parse(options.body);bodies.push(body);if(bodies.length===1)return new Response(JSON.stringify({error:'Version conflict',current:{version:3,name:'Remote change'}}),{status:409});fresh.candidates[0]={...fresh.candidates[0],...body.input,version:body.input.version+1};return new Response('{}');}return reply(url,fresh);};
  await act(async()=>form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
  await act(async()=>button('重新確認並儲存').click());assert.equal(bodies.length,1);
  await act(async()=>form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
  assert.equal(bodies[1].input.version,3);
  const next=candidateForm();await act(async()=>next.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
  assert.equal(bodies[2].input.version,4);
 }finally{await app.close();}
});

test('a malformed success response for a write remains unconfirmed',async()=>{
 const {readResponse}=loadModule(path.join(repo,'app/admin/ui.tsx'));
 const response=Object.assign(new Response('not JSON'),{archiveWrite:true,archiveRequestId:'receipt-id'});
 await assert.rejects(readResponse(response),error=>error.uncertain===true&&error.requestId==='receipt-id');
});

test('consecutive song edits use the refreshed version rather than a stale form version',async()=>{
 const app=await mount({authenticated:true,allowed:true});
 try{
  let fresh=dashboard('editor');fresh.songs=[{id:'song',name:'Original',artist:'Artist',version:1}];const bodies=[];
  globalThis.fetch=async(url,options)=>{if(options?.method==='POST'){const body=JSON.parse(options.body);bodies.push(body);fresh.songs[0]={...fresh.songs[0],...body.input,version:body.input.version+1};return new Response(JSON.stringify(fresh.songs[0]));}return reply(url,fresh);};
  await act(async()=>button('重新讀取資料').click());await act(async()=>button('歌曲庫').click());
  await act(async()=>document.querySelector('.admin-row-open').click());
  for(const name of ['First edit','Second edit']){
   const form=document.querySelector('form[data-record="song"]');form.elements.namedItem('name').value=name;
   await act(async()=>form.elements.namedItem('name').dispatchEvent(new window.Event('input',{bubbles:true})));
   await act(async()=>form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
  }
  assert.deepEqual(bodies.map(body=>body.input.version),[1,2]);
 }finally{await app.close();}
});

test('demo setlist creation and publication never call live APIs',async()=>{
 const app=await mount({authenticated:true,allowed:true,demo:true});
 try{
  globalThis.fetch=async()=>{throw new Error('Demo must not fetch');};
  await openRow('示範直播');await act(async()=>document.querySelector('button[aria-label="編輯 深海少女"]').click());
  await act(async()=>button('發布已儲存版本').click());
  assert.match(document.body.textContent,/已發布/);assert.equal(app.calls.length,0);
  await act(async()=>button('設定').click());await act(async()=>setting('匯出與備份').click());
  assert.equal(document.querySelector('a[href^="/api/admin"]'),null);
 }finally{await app.close();}
});
test('editor gets content workflow and export; owner alone gets membership and restore controls',async()=>{
  for(const role of ['editor','owner']){
    const app=await mount({authenticated:true,allowed:true},role);
    try{
      await act(async()=>button('設定').click());
      assert.equal(!!setting('成員'),role==='owner');
      await act(async()=>setting('匯出與備份').click());
      assert.ok(document.querySelector('a[href="/api/admin/export"]'));
      assert.equal(!!button('下載目前資料的加密備份'),role==='owner');
      assert.equal(document.body.textContent.includes('首次匯入 Google Sheet'),role==='owner');
    }finally{await app.close();}
  }
});
test('the backup button saves the file, or explains in every language why it is too large',async()=>{
  const app=await mount({authenticated:true,allowed:true},'owner');
  try{
    await act(async()=>button('設定').click());await act(async()=>setting('匯出與備份').click());
    const saved=[];window.HTMLAnchorElement.prototype.click=function(){saved.push([this.download,this.href]);};
    const dashboardFetch=globalThis.fetch;let answer=new Response('encrypted');
    globalThis.fetch=async(url,options)=>url==='/api/admin/backup'?answer:dashboardFetch(url,options);
    await act(async()=>button('下載目前資料的加密備份').click());
    assert.equal(saved.length,1);assert.match(saved[0][0],/^culua-\d{4}-\d\d-\d\d\.enc$/);
    assert.equal(await resolveObjectURL(saved[0][1]).text(),'encrypted');
    const {BACKUP_DOWNLOAD_ERROR}=loadModule(path.join(repo,'app/admin/copy.ts'));
    answer=Response.json({error:BACKUP_DOWNLOAD_ERROR},{status:413});
    await act(async()=>button('下載目前資料的加密備份').click());
    assert.equal(saved.length,1);
    for(const [lang,pattern] of [['zh',/命令列/],['ja',/コマンドライン/],['en',/command line/]]){
      await setLanguage(lang);
      const error=document.querySelector('.admin-alerts [role=alert]').textContent;
      assert.match(error,pattern);assert.match(error,/4\.4 MB.*scripts\/archive-backup\.mjs backup/);
    }
  }finally{await app.close();}
});
test('the backup route refuses a download over 4.4 MB and restores rows without sending images to the database',async()=>{
  const key='01'.repeat(32),previous=process.env.ARCHIVE_BACKUP_KEY;process.env.ARCHIVE_BACKUP_KEY=key;
  const storage_path=`${'a'.repeat(36)}/GzB_HSosjw8/${'b'.repeat(36)}.png`;
  const image=size=>Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),randomBytes(size)]);
  let stored=image(1000);const uploads=[],restores=[];
  const evidence=[{id:'e1',kind:'image',storage_path}];
  const db={
    from:table=>{let rows=table==='archive_evidence'?evidence:[];const query={select:()=>query,order:()=>query,limit:()=>query,lte:()=>query,gt:()=>{rows=[];return query;},then:done=>done({data:rows,error:null})};return query;},
    storage:{from:()=>({download:async()=>({data:new Blob([stored],{type:'image/png'}),error:null}),upload:async(name,bytes)=>{uploads.push([name,bytes]);return {error:null};}})},
    rpc:async(name,input)=>{restores.push([name,JSON.parse(JSON.stringify(input))]);return {data:{songs:0},error:null};},
  };
  class AccessError extends Error{constructor(message,status=403){super(message);this.status=status;}}
  modules.set(path.join(repo,'utils/archive/supabaseServer.ts'),{exports:{AccessError,checkOrigin(){},requireMember:async()=>({db}),serviceClient:()=>db}});
  try{
    const {GET,POST}=loadModule(path.join(repo,'app/api/admin/backup/route.ts'));
    const download=await GET();assert.equal(download.status,200);
    const bytes=Buffer.from(await download.arrayBuffer());
    const form=new FormData();
    for(const [name,value] of Object.entries({file:new File([bytes],'backup.enc'),commit:'true',digest:createHash('sha256').update(bytes).digest('hex'),revision:'0',request_id:'c'.repeat(36)}))form.set(name,value);
    assert.equal((await POST(new Request('http://localhost/api/admin/backup',{method:'POST',body:form}))).status,200);
    assert.deepEqual(uploads,[[storage_path,stored]]);
    assert.equal(restores[0][0],'archive_restore_backup_request');
    assert.equal(restores[0][1].backup.evidence.length,1);assert.equal('assets' in restores[0][1].backup,false);
    stored=image(4.4*1024*1024);
    const refused=await GET();assert.equal(refused.status,413);assert.match((await refused.json()).error,/4\.4 MB.*archive-backup\.mjs backup/);
  }finally{if(previous===undefined)delete process.env.ARCHIVE_BACKUP_KEY;else process.env.ARCHIVE_BACKUP_KEY=previous;}
});
test('admin overview and export read every page in a stable order and keep the timeout message',async()=>{
  const rows=Array.from({length:1002},(_,id)=>({id}));let failure=null,reads=[];
  const db={from:table=>{
    const read={table,orders:[],range:null};
    const query={select:()=>query,limit:()=>query,order:column=>{read.orders.push(column);return query;},range:(a,b)=>{read.range=[a,b];return query;},
      then:done=>{reads.push({...read});done(read.range?.[0]&&failure?{data:null,error:failure}:{data:read.range?rows.slice(read.range[0],read.range[1]+1):[],error:null});}};
    return query;
  }};
  const server=path.join(repo,'utils/archive/supabaseServer.ts'),previous=modules.get(server);
  modules.set(server,{exports:{AccessError:class extends Error{},checkOrigin(){},requireMember:async()=>({db,role:'editor'})}});
  try{
    const overview=loadModule(path.join(repo,'app/api/admin/route.ts')),backup=loadModule(path.join(repo,'app/api/admin/export/route.ts'));
    for(const [GET,tables] of [
      [()=>overview.GET(new Request('http://localhost/api/admin')),{streams:['stream_date','video_id'],songs:['name','id'],aliases:['name','id']}],
      [()=>backup.GET(),{songs:['id'],aliases:['id'],streams:['video_id'],candidates:['id'],performances:['id'],unavailable:['id']}],
    ]){
      failure=null;reads=[];
      const response=await GET();assert.equal(response.status,200);
      const bytes=Buffer.from(await response.arrayBuffer());
      const data=JSON.parse(response.headers.get('content-encoding')==='gzip'?gunzipSync(bytes):bytes);
      for(const [table,orders] of Object.entries(tables)){
        assert.deepEqual(data[table],rows,table);
        const pages=reads.filter(read=>read.table===`archive_${table}`&&read.range);
        assert.deepEqual(pages.map(read=>read.range),[[0,999],[1000,1999]],table);
        for(const page of pages)assert.deepEqual(page.orders.slice(-orders.length),orders,table);
      }
      failure={message:'canceling statement due to statement timeout'};
      const failed=await GET();assert.equal(failed.status,500);assert.match((await failed.json()).error,/服務等待逾時/);
    }
  }finally{modules.set(server,previous);}
});
test('restore accepts 4 MB and clears the preview without uploading larger backups',async()=>{
  const app=await mount({authenticated:true,allowed:true},'owner');
  try{
    await act(async()=>button('設定').click());await act(async()=>setting('匯出與備份').click());
    const input=document.querySelector('input[accept=".enc"]');
    const select=async size=>{
      Object.defineProperty(input,'files',{configurable:true,value:[new window.File([new Uint8Array(size)],'backup.enc')]});
      await act(async()=>input.dispatchEvent(new window.Event('change',{bubbles:true})));
    };
    await select(4*1024*1024);assert.ok(button('確認以此備份還原資料'));
    await select(4*1024*1024+1);
    assert.equal(app.calls.filter(call=>call.url==='/api/admin/backup').length,1);
    assert.ok(!button('確認以此備份還原資料'));
    for(const [lang,pattern] of [['zh',/命令列/],['ja',/コマンドライン/],['en',/command line/]]){
      await setLanguage(lang);
      const error=document.querySelector('.admin-alerts [role=alert]').textContent;
      assert.match(error,pattern);assert.match(error,/4 MB.*scripts\/archive-backup\.mjs restore/);
    }
  }finally{await app.close();}
});
test('unsaved candidate changes disable publication; publish submits the saved version',async()=>{
  const app=await mount({authenticated:true,allowed:true});
  try {
    await chooseStream();
    const publish=button('發布已儲存版本');assert.ok(publish);assert.equal(publish.disabled,false);
    await act(async()=>publish.click());
    const request=app.calls.find(c=>c.options?.method==='POST');const sent=JSON.parse(request.options.body);assert.equal(sent.command,'candidate_publish');assert.equal(sent.input.id,'candidate');assert.equal(sent.input.version,2);assert.match(sent.input.request_id,/^[a-f0-9-]{36}$/);
    const form=button('發布已儲存版本').closest('form');
    await act(async()=>form.querySelector('input[name="name"]').dispatchEvent(new window.Event('input',{bubbles:true})));
    assert.equal(button('發布已儲存版本').disabled,true);assert.match(form.textContent,/修改尚未儲存/);
  }finally{await app.close();}
});


test('successful save followed by failed reload keeps the draft and unlocks controls',async()=>{
 const app=await mount({authenticated:true,allowed:true});
 try {
  await chooseStream();
  const form=candidateForm();form.elements.namedItem('name').value='Draft survives';
  globalThis.fetch=async(url,options)=>{if(options?.method==='POST')return new Response('{}');throw new Error('Reload unavailable');};
  await act(async()=>form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
  assert.match(document.body.textContent,/已儲存，清單更新失敗/);
  assert.equal(form.elements.namedItem('name').value,'Draft survives');
  assert.equal(document.querySelector('fieldset').disabled,false);
 }finally{await app.close();}
});

test('409 preserves submitted draft and exposes current version without a second write',async()=>{
 const app=await mount({authenticated:true,allowed:true});
 try {
  await chooseStream();
  const form=candidateForm();form.elements.namedItem('name').value='Local draft';let writes=0;
  globalThis.fetch=async()=>{writes++;return new Response(JSON.stringify({error:'Version conflict',current:{version:3,name:'Remote change'}}),{status:409});};
  await act(async()=>form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
  assert.match(document.body.textContent,/Local draft/);assert.match(document.body.textContent,/Remote change/);
  assert.equal(writes,1);assert.equal(form.elements.namedItem('name').value,'Local draft');
 }finally{await app.close();}
});
test('machine segment: Adopt sends exactly the candidate fields plus the end time; an end-time error is not a conflict',async()=>{
 const withMedia=(retry)=>{const data=dashboard('editor');data.streams[0].retry_requested=retry;
  data.evidence=[{id:'media',video_id:'GzB_HSosjw8',kind:'media',status:'ready',source_url:null,storage_path:null,raw_text:null,submitted_by:null,
   segments:{schema:1,video_id:'GzB_HSosjw8',duration_seconds:4414,status:'ok',tool:{},timing_seconds:{},segments:[{start:748.6,end:1012.6,music_score:0.9,intro_text:[],ocr_text:[]}]}}];return data;};
 let app=await mount({authenticated:true,allowed:true},'editor',withMedia(true));
 try{
  await chooseStream();
  assert.equal(document.querySelector('button.admin-adopt-end'),null);
  assert.match(document.body.textContent,/留言重新掃描尚未完成/);
 }finally{await app.close();}
 app=await mount({authenticated:true,allowed:true},'editor',withMedia(false));
 try{
  await chooseStream();
  assert.match(document.body.textContent,/機器分段：開始 12:29、結束 16:53、相差 \+4\.4 秒/);
  assert.match(document.body.textContent,/開始時間相差超過 3 秒/);
  const posts=[];
  globalThis.fetch=async(url,options)=>{if(options?.method==='POST'){posts.push(JSON.parse(options.body));return new Response(JSON.stringify({error:'End time must be after the start and inside the video'}),{status:400});}return reply(url,withMedia(false));};
  await act(async()=>document.querySelector('button.admin-adopt-end').click());
  assert.equal(posts.length,1);
  const {request_id,...input}=posts[0].input;
  assert.equal(posts[0].command,'candidate_save');assert.match(request_id,/^[a-f0-9-]{36}$/);
  assert.deepEqual(input,{id:'candidate',version:2,video_id:'GzB_HSosjw8',name:'深海少女',artist:'ゆうゆ',position:1,timestamp_seconds:753,end_seconds:1013});
  assert.match(document.querySelector('[role=alert].admin-warning').textContent,/結束時間必須晚於開始時間，並在影片長度內。/);
  assert.equal(document.querySelector('.admin-conflict'),null);
 }finally{await app.close();}
 // A segment running into the next song: the adopted end stops at the next candidate's start; rejected rows do not count.
 const merged=withMedia(false);const base=merged.candidates[0];
 merged.candidates.push({...base,id:'alternative',position:1,timestamp_seconds:756},{...base,id:'rejected',position:2,timestamp_seconds:850,status:'rejected'},{...base,id:'next',position:3,timestamp_seconds:900});
 app=await mount({authenticated:true,allowed:true},'editor',merged);
 try{
  await chooseStream();
  const posts=[];
  globalThis.fetch=async(url,options)=>{if(options?.method==='POST'){posts.push(JSON.parse(options.body));return new Response(JSON.stringify({error:'End time must be after the start and inside the video'}),{status:400});}return reply(url,merged);};
  await act(async()=>document.querySelector('button.admin-adopt-end').click());
  assert.match(document.querySelector('button.admin-adopt-end').textContent,/15:00/,'the button shows the end it will save');
  assert.equal(posts[0].input.end_seconds,900);
 }finally{await app.close();}
});
test('a candidate form save keeps the end time on other edits and clears it when the start changes',async()=>{
 const data=dashboard('editor');data.candidates[0].end_seconds=1000;
 const app=await mount({authenticated:true,allowed:true},'editor',data);
 try{
  await chooseStream();
  const posts=[];
  globalThis.fetch=async(url,options)=>{if(options?.method==='POST'){posts.push(JSON.parse(options.body).input);return new Response(JSON.stringify({result:{...data.candidates[0],version:3}}));}return new Response(JSON.stringify(data));};
  let form=candidateForm();form.elements.namedItem('name').value='深海少女 (edit)';
  await act(async()=>form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
  assert.equal('end_seconds' in posts[0],false);
  form=candidateForm();form.elements.namedItem('time').value='20:00';
  await act(async()=>form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
  assert.equal(posts.at(-1).timestamp_seconds,1200);assert.equal(posts.at(-1).end_seconds,null);
 }finally{await app.close();}
});
test('workbench shows whether the daily import is running and the notes from its latest run',async()=>{
 const {default:ImportStatus,ImportAlert}=loadModule(path.join(repo,'app/admin/ImportStatus.tsx'));
 const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost:3000'});
 const prior={window:globalThis.window,document:globalThis.document,IS_REACT_ACT_ENVIRONMENT:globalThis.IS_REACT_ACT_ENVIRONMENT};
 globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const {createRoot}=await import('react-dom/client');
 const root=createRoot(document.getElementById('root'));
 let opened=0;
 const render=jobs=>act(async()=>root.render(React.createElement(LanguageProvider,null,React.createElement(ImportAlert,{jobs,open:()=>opened++}),React.createElement(ImportStatus,{jobs}))));
 try {
  await render([]);
  assert.match(document.body.textContent,/最近 30 天沒有成功紀錄/);
  await act(async()=>document.querySelector('.admin-import-alert button').click());assert.equal(opened,1,'the alert opens the import details');
  assert.match(document.body.textContent,/超過 48 小時沒有完全成功的匯入/);
  const recent=new Date(Date.now()-3600000).toISOString(), old=new Date(Date.now()-3*86400000).toISOString();
  const note='_BXHlP4-C54: 影片不屬於設定的 CULUA 官方頻道，請人工整理';
  await render([{id:'old',status:'success',started_at:old,finished_at:old,details:{}},{id:'new',status:'success',started_at:recent,finished_at:recent,details:{warnings:[note]}}]);
  assert.doesNotMatch(document.body.textContent,/超過 48 小時/);assert.ok(!document.querySelector('.admin-import-alert'));
  assert.match(document.body.textContent,/最後成功：/);
  assert.deepEqual([...document.querySelectorAll('.admin-import-status li')].map(li=>li.textContent),[note]);
  await render([{id:'failed',status:'error',started_at:recent,finished_at:recent,details:{}},{id:'old',status:'success',started_at:old,finished_at:old,details:{}}]);
  assert.match(document.body.textContent,/超過 48 小時沒有完全成功的匯入/);
  assert.match(document.body.textContent,/最近一次執行：失敗/);
  // Worker notes follow the interface language; raw YouTube error codes stay as written.
  await act(async()=>{window.localStorage.setItem('app-language','en');window.dispatchEvent(new window.StorageEvent('storage',{key:'app-language'}));});
  await render([{id:'new',status:'success',started_at:recent,finished_at:recent,details:{warnings:[note,'abc12345678: YouTube 404: videoNotFound']}}]);
  assert.deepEqual([...document.querySelectorAll('.admin-import-status li')].map(li=>li.textContent),['_BXHlP4-C54: The video is not on the configured CULUA channel. Organize it by hand','abc12345678: YouTube 404: videoNotFound']);
  window.localStorage.clear();
 } finally { await act(async()=>root.unmount()); dom.window.close(); Object.assign(globalThis,prior); }
});
test('streams name their singer; only the owner can start collecting a singer, after confirming the effect',async()=>{
  const talents=[{id:'culua',name:'CULUA',channel_id:'UCn1Zf28m6WbhMDjMjdIjOIA',activation_at:'2026-10-10T00:00:00Z',coverage_since:null,version:1},{id:'neun',name:'NEUN',channel_id:'UCFWD2vvDJqjimIzhjEvogNQ',activation_at:null,coverage_since:null,version:3}];
  for(const role of ['editor','owner']){
    const data={...dashboard(role),talents,streams:[{...dashboard(role).streams[0],talent_id:'neun'}]};
    const app=await mount({authenticated:true,allowed:true},role,data);
    const read=globalThis.fetch;
    globalThis.fetch=async(url,options)=>{if(options?.method!=='POST')return read(url,options);app.calls.push({url,options});return new Response(JSON.stringify({...talents[1],activation_at:'2026-12-02T00:00:00Z',coverage_since:'2026-12-02',version:4}));};
    try{
      assert.match(row('歌枠').textContent,/NEUN/);
      await openRow('歌枠');
      assert.equal(document.querySelector('select[name="talent"]').value,'neun','editing keeps the stream singer');
      await act(async()=>button('設定').click());
      assert.equal(!!setting('收錄對象'),role==='owner');
      if(role!=='owner')continue;
      await act(async()=>setting('收錄對象').click());
      assert.match(document.body.textContent,/含匯入的歷史資料/);assert.match(document.body.textContent,/尚未收錄/);
      await act(async()=>button('從現在開始收錄').click());
      assert.match(document.querySelector('dialog').textContent,/之前的直播不會補收[\s\S]*自動發布未開啟時，一律人工審核/);
      assert.equal(app.calls.filter(c=>c.options?.method==='POST').length,0,'nothing is written before confirmation');
      await act(async()=>[...document.querySelectorAll('dialog button')].find(b=>b.textContent==='確認').click());
      const post=app.calls.find(c=>c.options?.method==='POST');
      assert.deepEqual((({command,input})=>({command,id:input.id,version:input.version}))(JSON.parse(post.options.body)),{command:'talent_activate',id:'neun',version:3});
    }finally{await app.close();}
  }
});

test('duplicate candidates are review items whose occupied position holds the same song name',()=>{
 const {inspectQuality}=loadModule(path.join(repo,'modules/archive/quality.ts'));
 const data=dashboard('owner');
 data.songs=[{id:'s1',name:'深海少女',artist:'ゆうゆ'},{id:'s2',name:'ロキ',artist:'みきとP'}];
 data.performances=[{video_id:'GzB_HSosjw8',position:1,song_id:'s1',published:true},{video_id:'GzB_HSosjw8',position:2,song_id:'s2',published:true},{video_id:'GzB_HSosjw8',position:4,song_id:'s1',published:false}];
 data.candidates=[
  {id:'same',video_id:'GzB_HSosjw8',position:1,name:' 深海少女 ',artist:'',timestamp_seconds:1,status:'review',reasons:[],version:4},
  {id:'other',video_id:'GzB_HSosjw8',position:2,name:'千本桜',artist:'',timestamp_seconds:2,status:'review',reasons:[],version:1},
  {id:'closed',video_id:'GzB_HSosjw8',position:1,name:'深海少女',artist:'',timestamp_seconds:1,status:'rejected',reasons:[],version:2},
  {id:'free',video_id:'GzB_HSosjw8',position:3,name:'深海少女',artist:'',timestamp_seconds:3,status:'review',reasons:[],version:1},
  {id:'hidden',video_id:'GzB_HSosjw8',position:4,name:'深海少女',artist:'',timestamp_seconds:4,status:'review',reasons:[],version:1},
 ];
 const report=inspectQuality(data);
 assert.equal(report.counts.position,3);
 assert.deepEqual(report.duplicates.map(d=>({id:d.id,version:d.version,existing:d.existing.name})),[{id:'same',version:4,existing:'深海少女'}]);
});

function duplicateData(role){
 const data=dashboard(role);
 data.songs=[{id:'s1',name:'深海少女',artist:'ゆうゆ'}];
 data.performances=[1,2,3].map(position=>({id:`p${position}`,video_id:'GzB_HSosjw8',position,song_id:'s1',published:true}));
 data.candidates=[1,2,3].map(position=>({id:`d${position}`,video_id:'GzB_HSosjw8',position,name:'深海少女',artist:'ゆうゆ',timestamp_seconds:position,status:'review',reasons:[],version:position}));
 return data;
}
async function mountDuplicates(role,post){
 const data=duplicateData(role);
 const app=await mount({authenticated:true,allowed:true},role,data);
 const bodies=[];
 globalThis.fetch=async(url,options)=>{
  if(options?.method==='POST'){const body=JSON.parse(options.body);bodies.push(body);return post(body,bodies.length);}
  if(String(url).includes('?request='))return new Response('{"found":false}');
  if(String(url).includes('/quality'))return new Response(JSON.stringify(inspect(data)));
  return new Response(JSON.stringify(data));
 };
 await act(async()=>button('重新讀取資料').click());
 return {app,bodies,data};
}
const accept=()=>act(async()=>document.querySelector('dialog .admin-primary').click());

test('only the owner sees bulk exclusion; it previews, confirms, rejects one by one and skips conflicts',async()=>{
 const editor=await mountDuplicates('editor',()=>new Response('{}'));
 try{assert.ok(document.querySelector('.overview-filters'),'the report loaded');assert.equal(document.querySelector('section.admin-batch'),null);}finally{await editor.app.close();}
 const {app,bodies,data}=await mountDuplicates('owner',(body,n)=>n===2?new Response(JSON.stringify({error:'Version conflict',current:{id:body.input.id,version:9}}),{status:409}):new Response(JSON.stringify({id:body.input.id,status:'rejected'})));
 try{
  await act(async()=>button('預覽重複候選').click());
  assert.equal(document.querySelectorAll('.admin-batch-table tbody tr').length,3);
  await act(async()=>button('排除這 3 筆候選').click());
  assert.match(document.querySelector('dialog').textContent,/3[\s\S]*前台內容不變/);
  assert.equal(bodies.length,0,'nothing is written before confirmation');
  data.performances[2].song_id='other';data.songs.push({id:'other',name:'ロキ',artist:'みきとP'});
  await accept();
  assert.deepEqual(bodies.map(b=>[b.command,b.input.id,b.input.version]),[['candidate_reject','d1',1],['candidate_reject','d2',2]],'a row whose public performance changed after the preview is not sent');
  assert.equal(new Set(bodies.map(b=>b.input.request_id)).size,2,'each reject has its own request ID');
  const status=document.querySelector('section.admin-batch [role=status]').textContent;
  assert.match(status,/已排除 1 筆/);assert.match(status,/2 筆在預覽後已有變動/);
  assert.equal(document.querySelector('.admin-conflict'),null,'a skipped conflict does not open the single-record conflict view');
 }finally{await app.close();}
});

test('a timed-out bulk reject stops and retries only that row with its original request ID',async()=>{
 const {app,bodies}=await mountDuplicates('owner',(body,n)=>n===2?new Response(JSON.stringify({error:'upstream request timeout'}),{status:504}):new Response(JSON.stringify({id:body.input.id,status:'rejected'})));
 try{
  await act(async()=>button('預覽重複候選').click());
  await act(async()=>button('排除這 3 筆候選').click());
  await accept();
  assert.deepEqual(bodies.map(b=>b.input.id),['d1','d2'],'the batch stops at the unconfirmed write');
  assert.match(document.querySelector('section.admin-batch [role=status]').textContent,/已排除 1 筆[\s\S]*停止/);
  assert.ok(button('以同一識別碼重試'));
  await act(async()=>button('以同一識別碼重試').click());
  assert.equal(bodies.length,3);assert.deepEqual(bodies[2],bodies[1],'retry resends exactly the timed-out row');
  const status=document.querySelector('section.admin-batch [role=status]').textContent;
  assert.match(status,/已排除 2 筆/);assert.doesNotMatch(status,/停止/,'the recovered row counts as excluded');
 }finally{await app.close();}
});

const V1='GzB_HSosjw8',V2='AAAAAAAAAAA';
function overviewData(){
 const data=dashboard('editor');
 const song=(id,video_id,position,extra={})=>({id,video_id,position,name:id,artist:'A',timestamp_seconds:position*10,status:'review',reasons:[],version:1,...extra});
 data.streams=[{...data.streams[0]},{...data.streams[0],video_id:V2,title:'長さ不明',stream_date:'2026-09-20',duration:null},{...data.streams[0],video_id:'BBBBBBBBBBB',title:'done'},{...data.streams[0],video_id:'CCCCCCCCCCC',title:'empty'}];
 data.songs=[{id:'s1',name:'公開曲',artist:'A'}];
 data.performances=[{id:'p1',video_id:V1,position:1,song_id:'s1',published:true},{id:'p9',video_id:V1,position:9,song_id:'s1',published:false},{id:'p2',video_id:'BBBBBBBBBBB',position:1,song_id:'s1',published:true}];
 data.candidates=[song('公開曲',V1,1),song('ready1',V1,2),song('ready2',V1,3),song('check',V1,4,{reasons:['需要兩位不同作者']}),song('notime',V1,5,{timestamp_seconds:null}),song('twinA',V1,6),song('twinB',V1,6),song('closed',V1,7,{status:'rejected'}),song('nolength',V2,1)];
 return data;
}
const publishedReply=(body,skip=[])=>new Response(JSON.stringify({published:body.input.items.map(i=>i.id).filter(id=>!skip.includes(id)),skipped:skip.map(id=>({id,reason:'Version conflict'}))}));
async function mountOverview(post=body=>publishedReply(body)){
 const data=overviewData(),bodies=[],state={fail:false};
 const app=await mount({authenticated:true,allowed:true},'editor',data);
 globalThis.fetch=async(url,options)=>{
  if(options?.method==='POST'){const body=JSON.parse(options.body);bodies.push(body);return post(body,bodies.length,data);}
  if(String(url).includes('/quality'))return state.fail?new Response('{}',{status:500}):new Response(JSON.stringify(inspect(data)));
  return new Response(JSON.stringify(data));
 };
 await act(async()=>button('重新讀取資料').click());
 return {app,bodies,data,state};
}
const tick=label=>act(async()=>document.querySelector(`input[aria-label="${label}"]`).click());

test('collaborators can select blocked non-song fragments and review them before bulk exclusion',async()=>{
 const {app,bodies,data}=await mountOverview((body,n,data)=>{
  if(n===2)return new Response(JSON.stringify({error:'Version conflict',current:{id:body.input.id,version:9}}),{status:409});
  data.candidates.find(c=>c.id===body.input.id).status='rejected';
  return new Response(JSON.stringify({id:body.input.id,status:'rejected'}));
 });
 try{
  await act(async()=>button('批次排除非歌曲片段').click());await openRow('歌枠');
  await tick('選取「notime」');await tick('選取「twinA」');await tick('選取「twinB」');
  assert.match(document.querySelector('.overview-bar').textContent,/共 3 個片段/);
  assert.equal(button('檢查並發布'),undefined);
  await act(async()=>button('檢查並排除').click());
  assert.match(document.querySelector('dialog').textContent,/歌枠[\s\S]*notime[\s\S]*twinA[\s\S]*twinB/);
  assert.equal(bodies.length,0);
  await act(async()=>button('取消').click());assert.equal(bodies.length,0);
  await act(async()=>button('檢查並排除').click());
  data.candidates.find(c=>c.id==='twinB').version=2;
  await accept();
  assert.deepEqual(bodies.map(b=>[b.command,b.input.id,b.input.version]),[['candidate_reject','notime',1],['candidate_reject','twinA',1]]);
  assert.equal(new Set(bodies.map(b=>b.input.request_id)).size,2);
  assert.match(document.querySelector('.overview-outcome').textContent,/已排除 1 個片段[\s\S]*2 個片段/);
  assert.equal(data.performances.length,3,'published and hidden performances are unchanged');
 }finally{await app.close();}
});

test('non-song exclusion stops at a timeout and retries only that fragment with the original request ID',async()=>{
 const {app,bodies}=await mountOverview((body,n)=>n===1?new Response(JSON.stringify({error:'upstream request timeout'}),{status:504}):new Response(JSON.stringify({id:body.input.id,status:'rejected'})));
 try{
  await act(async()=>button('批次排除非歌曲片段').click());await openRow('歌枠');
  await tick('選取「notime」');await tick('選取「twinA」');
  await act(async()=>button('檢查並排除').click());await accept();
  assert.equal(bodies.length,1);assert.match(document.querySelector('.overview-outcome').textContent,/已排除 0 個片段[\s\S]*停止/);
  await act(async()=>button('以同一識別碼重試').click());
  assert.deepEqual(bodies[1],bodies[0]);assert.equal(bodies.length,2);
  assert.match(document.querySelector('.overview-outcome').textContent,/已排除 1 個片段/);
 }finally{await app.close();}
});

test('non-song selection excludes drafts and stale reports and resets when returning to publishing',async()=>{
 const {app,state}=await mountOverview();
 try{
  await act(async()=>button('批次排除非歌曲片段').click());await openRow('歌枠');
  await tick('選取「notime」');
  await act(async()=>document.querySelector('button[aria-label="修正 notime"]').click());
  const form=document.querySelector('form[data-record="notime"]');
  await act(async()=>{form.elements.namedItem('name').value='Draft';form.elements.namedItem('name').dispatchEvent(new window.Event('input',{bubbles:true}));});
  assert.equal(document.querySelector('input[aria-label="選取「notime」"]').disabled,true);
  assert.equal(document.querySelector('.overview-bar'),null);
  state.fail=true;await act(async()=>button('重新讀取資料').click());
  assert.equal(document.querySelector('input[aria-label="選取「twinA」"]').disabled,true);
  state.fail=false;await act(async()=>button('重新讀取資料').click());
  await tick('選取「twinA」');await act(async()=>button('結束批次排除').click());
  assert.equal(document.querySelector('.overview-bar'),null);
  assert.equal(document.querySelector('input[aria-label="選取「twinA」"]').disabled,true);
 }finally{await app.close();}
});

test('a song from the description setlist is ready unless another reason remains',()=>{
 const {inspectQuality}=loadModule(path.join(repo,'modules/archive/quality.ts'));
 const D='曲目與開始時間取自影片說明欄，未經確認',U='曲名或歌手尚未核准',C='曲目與開始時間取自一則觀眾留言，未經確認';
 const data=overviewData(),base=data.candidates.find(c=>c.id==='ready1');
 data.performances=[];
 const song=(reasons,extra={})=>{data.candidates=[{...base,reasons,...extra}];return inspectQuality(data).overview.streams.flatMap(s=>s.songs).find(s=>s.id==='ready1');};
 const state=(...args)=>song(...args).state;
 assert.equal(state([D]),'ready');assert.equal(state([D,U]),'ready');
 for(const reasons of [[U],[C],[C,U],['需要兩位不同作者',U]])assert.equal(state(reasons),'new',reasons.join());
 for(const reasons of [[D,U,'說明欄的編號或時間順序不連續'],[D,'曲目存在衝突'],[C,'曲目存在衝突']])assert.equal(state(reasons),'check',reasons.join());
 assert.equal(state([D,U],{artist:''}),'blocked');
 // Known songs: exact, width variant or approved alias. Anything merely similar is never treated as the same song.
 data.songs=[{id:'s1',name:'Lemon Tree',artist:'米津玄師'}];data.aliases=[{id:'a',song_id:'s1',name:'レモンの木',artist:'米津玄師'}];
 for(const name of ['Lemon Tree','Ｌｅｍｏｎ Tree ','レモンの木'])assert.equal(state([C,U],{name,artist:'米津玄師'}),'ready',name);
 for(const [name,artist] of [['lemon tree','米津玄師'],['LemonTree','米津玄師'],['Lemon Tree (feat. X)','米津玄師'],['米津玄師','Lemon Tree']]){const s=song([C,U],{name,artist});assert.deepEqual([s.state,s.codes],['check',['match']],name);}
 assert.equal(state([C,U],{name:'Lemon Tree',artist:'別人'}),'new');
 data.songs=[{id:'s1',name:'Ａｂ',artist:'A'},{id:'s2',name:'Aｂ',artist:'A'}];data.aliases=[];
 assert.equal(state([C,U],{name:'Ab'}),'check','two songs match, so neither is chosen');
});

test('a start out of order, or under a minute from a neighbour or the end, is left for a person to check',()=>{
 const {inspectQuality}=loadModule(path.join(repo,'modules/archive/quality.ts'));
 const C='曲目與開始時間取自一則觀眾留言，未經確認',data=overviewData(),base=data.candidates.find(c=>c.id==='ready1');
 const states=(times,performances=[])=>{data.performances=performances;data.candidates=times.map((t,i)=>({...base,id:`c${i}`,position:i+2,timestamp_seconds:t,reasons:[C]}));return inspectQuality(data).overview.streams.flatMap(s=>s.songs).filter(s=>s.candidate).map(s=>s.state).join();};
 assert.equal(states([100,400,700]),'new,new,new');
 assert.equal(states([100,159,700]),'check,check,new');
 assert.equal(states([100,700,400]),'new,check,check');
 assert.equal(states([100,4355]),'new,check','the stream is 4414 seconds long');
 assert.equal(states([100,400],[{id:'p1',video_id:V1,position:1,song_id:'s1',timestamp_seconds:90,published:true}]),'check,new');
});

test('the packed quality report keeps every review song and count, and an incomplete one is refused',()=>{
 const {inspectQuality,packQuality,unpackQuality}=loadModule(path.join(repo,'modules/archive/quality.ts'));
 const data=overviewData();data.candidates.push(...Array.from({length:11000},(_,i)=>({id:`00000000-0000-4000-8000-${String(i).padStart(12,'0')}`,video_id:V1,position:100+i,name:`とても長い曲名の歌 ${i}`,artist:'ながいアーティスト名',timestamp_seconds:i,end_seconds:i%2?null:i+9,status:'review',reasons:['只有一位留言者提供','歌名或歌手尚未核准'],version:3})));
 const {items,...expected}=inspectQuality(data),sent=JSON.stringify(packQuality({items,...expected})),received=unpackQuality(JSON.parse(sent));
 assert.ok(Buffer.byteLength(sent)<3*1024*1024,`${Buffer.byteLength(sent)} bytes`);
 const plain=report=>JSON.parse(JSON.stringify({...report,overview:{others:report.overview.others,streams:report.overview.streams.map(s=>({...s,songs:s.songs.map(({candidate:c,...song})=>({...song,...(c&&{candidate:[c.id,c.video_id,c.position,c.name,c.artist,c.timestamp_seconds,c.end_seconds??null,c.status,c.reasons,c.version]})}))}))}}));
 assert.deepEqual(plain(received),plain(expected));
 assert.ok(received.counts.review>11000);
 for(const broken of [{},{error:'x'},{...JSON.parse(sent),complete:false},{...JSON.parse(sent),streams:undefined}])assert.throws(()=>unpackQuality(broken));
});

test('overview separates streams with songs left and never offers a song that cannot be published',()=>{
 const {inspectQuality}=loadModule(path.join(repo,'modules/archive/quality.ts'));
 const {streams,others}=inspectQuality(overviewData()).overview;
 assert.deepEqual([streams.map(s=>s.video),others.map(s=>[s.video,s.count,s.songs.length])],[[V2,V1],[['BBBBBBBBBBB',1,0],['CCCCCCCCCCC',0,0]]],'newest first; finished and empty streams carry a count but no songs');
 assert.deepEqual(streams[1].songs.map(s=>[s.id,s.state]),[['p1','published'],['ready1','ready'],['ready2','ready'],['check','check'],['notime','blocked'],['twinA','blocked'],['twinB','blocked'],['p9','hidden']],'a duplicate of a public song is not counted as unpublished');
 assert.deepEqual(streams[0].songs[0].codes,['duration']);
});

test('overview publishes the selected songs of a stream in one write after one confirmation',async()=>{
 const {app,bodies,data}=await mountOverview((body,n,data)=>{
  data.candidates.find(c=>c.id==='ready1').status='published';return publishedReply(body,['ready2']);});
 try{
  assert.match(document.querySelector('.admin-overview h2').textContent,/2 場直播，7 首未發布/);
  await act(async()=>button('選取可發布的 2 首').click());
  assert.match(document.querySelector('.overview-bar').textContent,/已選 1 場，共 2 首/);
  await tick('選取「歌枠」可發布的歌曲');
  assert.match(document.querySelector('.overview-bar').textContent,/共 3 首/,'the stream checkbox also includes songs to check');
  await act(async()=>button('檢查並發布').click());
  assert.match(document.querySelector('dialog').textContent,/3 首[\s\S]*歌枠: 3 首\n2\. ready1 — A\n3\. ready2 — A\n4\. check — A[\s\S]*1 首建議先確認：check/,'every song is named before publishing');
  assert.equal(document.querySelector('dialog .admin-primary').textContent,'發布 3 首');
  assert.equal(bodies.length,0,'nothing is written before confirmation');
  data.candidates.find(c=>c.id==='check').version=2;
  await accept();
  assert.deepEqual(bodies.map(b=>[b.command,b.input.items]),[['candidate_publish_batch',[{id:'ready1',version:1},{id:'ready2',version:1}]]],'a song changed after selection is not sent');
  assert.match(document.querySelector('.overview-outcome').textContent,/已發布 1 首[\s\S]*2 首已有變動或無法發布，已略過：check、ready2/);
  assert.match(document.querySelector('.admin-overview h2').textContent,/6 首未發布/);
 }finally{await app.close();}
});

test('bulk publishing sends 50 songs per write, at most 500 a round, and selects each new title once',async()=>{
 const C='曲目與開始時間取自一則觀眾留言，未經確認',U='曲名或歌手尚未核准';
 const {app,bodies,data}=await mountOverview((body,n,data)=>{for(const i of body.input.items)data.candidates.find(c=>c.id===i.id).status='published';return publishedReply(body);});
 try{
  const base=data.candidates.find(c=>c.id==='ready1');data.performances=[];
  data.streams=[{...data.streams[0],duration:99999},{...data.streams[0],video_id:V2,duration:99999}];
  data.candidates=[...Array.from({length:520},(_,i)=>({...base,id:`k${i}`,position:i+1,name:'公開曲',timestamp_seconds:i*100,reasons:[C]})),
   ...['新曲','新曲','別の曲'].map((name,i)=>({...base,id:`n${i}`,video_id:V2,position:i+1,name,timestamp_seconds:i*100,reasons:[C,U]}))];
  await act(async()=>button('重新讀取資料').click());
  assert.match(document.querySelector('.overview-new summary').textContent,/2 種，共 3 首/);
  await tick('選取所有「新曲」');
  assert.match(document.querySelector('.overview-bar').textContent,/共 2 首/);
  await act(async()=>button('檢查並發布').click());
  assert.match(document.querySelector('dialog').textContent,/其中 2 首不在歌曲庫，發布時會加入/);
  await accept();
  assert.deepEqual(bodies.map(b=>b.input.items.map(i=>i.id)),[['n0','n1']]);
  await act(async()=>button('選取可發布的 500 首').click());
  assert.match(document.querySelector('.overview-bar').textContent,/共 500 首[\s\S]*每次最多發布 500 首/);
  // A group cut short by the limit can still be cleared.
  const group=()=>document.querySelector('input[aria-label="選取「歌枠」可發布的歌曲"]');
  assert.equal(group().indeterminate,true);await act(async()=>group().click());assert.equal(document.querySelector('.overview-bar'),null);
  await act(async()=>button('選取可發布的 500 首').click());
  await act(async()=>button('檢查並發布').click());await accept();
  assert.deepEqual(bodies.slice(1).map(b=>b.input.items.length),Array(10).fill(50));
  assert.equal(new Set(bodies.map(b=>b.input.request_id)).size,11);
  assert.match(document.querySelector('.overview-outcome').textContent,/已發布 500 首/);
  assert.ok(button('選取可發布的 20 首'),'published songs do not use up the next round');
 }finally{await app.close();}
});

test('a timed-out bulk publish stops and retries only that write with its original request ID',async()=>{
 const {app,bodies}=await mountOverview((body,n)=>n===1?new Response(JSON.stringify({error:'upstream request timeout'}),{status:504}):publishedReply(body,['ready2']));
 try{
  await act(async()=>button('選取可發布的 2 首').click());await act(async()=>button('檢查並發布').click());await accept();
  assert.equal(bodies.length,1);
  assert.match(document.querySelector('.overview-outcome').textContent,/已發布 0 首[\s\S]*從「ready1」開始的這一批停止/);
  await act(async()=>button('以同一識別碼重試').click());
  assert.deepEqual(bodies[1],bodies[0]);
  assert.match(document.querySelector('.overview-outcome').textContent,/已發布 1 首[\s\S]*略過：ready2/);assert.doesNotMatch(document.querySelector('.overview-outcome').textContent,/停止/);
 }finally{await app.close();}
});

test('overview keeps an unsaved fix through closing, filtering and a refresh that drops the song',async()=>{
 const {app,data}=await mountOverview();
 try{
  await act(async()=>button('選取可發布的 2 首').click());
  const open=[...document.querySelectorAll('.overview-open')].find(b=>b.textContent.includes('歌枠'));
  await act(async()=>open.click());
  await act(async()=>document.querySelector('button[aria-label="編輯 ready1"]').click());
  const artist=()=>document.querySelector('form[data-record="ready1"]')?.elements.namedItem('artist');
  await act(async()=>{artist().value='Draft';artist().dispatchEvent(new window.Event('input',{bubbles:true}));});
  assert.equal(document.querySelector('input[aria-label="選取「ready1」"]').disabled,true,'an unsaved song cannot be bulk published');
  assert.match(document.querySelector('.overview-bar').textContent,/共 1 首/);
  await act(async()=>open.click());
  data.candidates=data.candidates.filter(c=>c.video_id!==V1);
  await act(async()=>button('重新讀取資料').click());
  assert.equal(artist()?.value,'Draft');
 }finally{await app.close();}
});

test('a failed overview read is reported and never shown as nothing left',async()=>{
 const {app,state,data}=await mountOverview();
 try{
  state.fail=true;await act(async()=>button('重新讀取資料').click());
  const overview=document.querySelector('.admin-overview').textContent;
  assert.match(overview,/這不代表沒有未發布的歌曲/);assert.match(overview,/7 首未發布/);assert.doesNotMatch(overview,/沒有待發布的候選歌曲/);
  state.fail=false;data.candidates=[];await act(async()=>button('重新讀取資料').click());
  assert.equal(document.querySelector('.admin-overview h2').textContent,'沒有待發布的候選歌曲','a hidden performance remains, so it never claims everything is public');
 }finally{await app.close();}
});

test('every stream is reachable from the overview, including finished, empty and incomplete ones',async()=>{
 const {app}=await mountOverview();
 try{
  const titles=()=>[...document.querySelectorAll('.overview-open .overview-name')].map(n=>n.firstChild.textContent);
  assert.deepEqual(titles(),['長さ不明','歌枠']);
  await act(async()=>button('還沒有歌 1').click());assert.deepEqual(titles(),['empty']);
  await act(async()=>button('資料有缺 1').click());assert.deepEqual(titles(),['長さ不明']);
  const search=document.querySelector('.overview-filters input');
  await act(async()=>{search[Object.keys(search).find(key=>key.startsWith('__reactProps'))].onChange({target:{value:'done'}});});
  assert.deepEqual(titles(),[]);await act(async()=>button('在全部直播找到 1 場').click());assert.deepEqual(titles(),['done']);
 }finally{await app.close();}
});

test('an opened stream shows its songs only after its complete rows arrive, and keeps drafts unless leaving is confirmed',async()=>{
 const {app,data}=await mountOverview();
 try{
  const read=globalThis.fetch;let release;
  globalThis.fetch=async(url,options)=>{if(String(url).includes('?video='))await new Promise(done=>{release=done;});return read(url,options);};
  await openRow('歌枠');
  assert.match(document.querySelector('.overview-songs').textContent,/正在讀取這場的完整資料/);assert.equal(document.querySelector('.stream-details'),null,'the truncated sample is never shown as the whole setlist');
  await act(async()=>release());assert.match(document.querySelector('.stream-details').textContent,/已發布的歌 1[\s\S]*未公開的演唱紀錄 1/);
  globalThis.fetch=read;
  const title=document.querySelector('form[data-record="'+V1+'"]').elements.namedItem('title');
  await act(async()=>{title.value='Draft title';title.dispatchEvent(new window.Event('input',{bubbles:true}));});
  window.confirm=()=>false;await openRow('長さ不明');
  assert.equal(title.isConnected,true);assert.equal(row('歌枠').getAttribute('aria-expanded'),'true');
  window.confirm=()=>true;await openRow('長さ不明');
  assert.equal(title.isConnected,false);assert.equal(row('長さ不明').getAttribute('aria-expanded'),'true');
  assert.equal(data.streams[0].title,'歌枠');
 }finally{await app.close();}
});

test('stream duration accepts a clock time or seconds and rejects anything else before writing',async()=>{
 const {app,bodies}=await mountOverview(body=>new Response(JSON.stringify({...body.input,version:2})));
 try{
  await openRow('長さ不明');
  const submit=async value=>{const form=document.querySelector('form[data-record="'+V2+'"]');form.elements.namedItem('duration').value=value;await act(async()=>form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));};
  await submit('soon');assert.equal(bodies.length,0);assert.match(document.querySelector('form[data-record="'+V2+'"] [role=alert]').textContent,/時間格式/);
  await submit('1:30:00');await submit('5400');
  assert.deepEqual(bodies.map(b=>b.input.duration),[5400,5400]);
 }finally{await app.close();}
});

test('saving one form never discards an unsaved draft in another',async()=>{
 const {app,bodies,data}=await mountOverview(body=>{
  const row={...body.input,version:1,...(body.command==='candidate_save'?{status:'review',reasons:[]}:{scan_status:'pending',scan_complete:false})};
  (body.command==='candidate_save'?data.candidates:data.streams).push(row);return new Response(JSON.stringify(row));});
 const type=(form,values)=>act(async()=>{for(const [name,value] of Object.entries(values))form.elements.namedItem(name).value=value;form.elements.namedItem(Object.keys(values)[0]).dispatchEvent(new window.Event('input',{bubbles:true}));});
 const submit=form=>act(async()=>form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
 try{
  await openRow('歌枠');await act(async()=>button('新增直播').click());
  const added=button('儲存直播').closest('form');
  await type(added,{title:'New stream',video:'https://youtu.be/newstream01',date:'2026-10-13'});
  const song=[...document.querySelectorAll('.stream-fold')].find(f=>f.textContent.startsWith('新增歌曲')).querySelector('form');
  await type(song,{name:'Added song'});await submit(song);
  assert.equal(added.isConnected,true);assert.equal(added.elements.namedItem('title').value,'New stream','saving a song keeps the new stream form');
  await act(async()=>document.querySelector('button[aria-label="編輯 ready1"]').click());
  const draft=document.querySelector('form[data-record="ready1"]');await type(draft,{artist:'Draft'});
  await submit(added);
  assert.deepEqual(bodies.map(b=>b.command),['candidate_save','stream_save']);
  assert.equal(draft.isConnected,true);assert.equal(draft.elements.namedItem('artist').value,'Draft');
  assert.equal(row('歌枠').getAttribute('aria-expanded'),'true');assert.ok(document.querySelector('.stream-details'),'the open stream keeps its complete rows');
  assert.match(document.getElementById('saved-result').textContent,/New stream/);
 }finally{await app.close();}
});

test('a song whose tier got worse while the confirmation was open is skipped, not published',async()=>{
 const C='曲目與開始時間取自一則觀眾留言，未經確認';
 const {app,bodies,data}=await mountOverview();
 try{
  data.performances=[];data.aliases=[{id:'a',song_id:'s1',name:'別名',artist:'A'}];
  data.candidates=['別名','公開曲'].map((name,i)=>({...data.candidates[0],id:`k${i}`,position:i+1,name,timestamp_seconds:(i+1)*100,reasons:[C]}));
  await act(async()=>button('重新讀取資料').click());
  await act(async()=>button('選取可發布的 2 首').click());await act(async()=>button('檢查並發布').click());
  data.aliases=[];
  await accept();
  assert.deepEqual(bodies.map(b=>b.input.items.map(i=>i.id)),[['k1']]);
  assert.match(document.querySelector('.overview-outcome').textContent,/已發布 1 首[\s\S]*略過：別名/);
 }finally{await app.close();}
});
test('renaming a song to an existing one asks before merging and opens the remaining song',async()=>{
 const data=dashboard('editor');data.songs=[{id:'old',name:'🎶Lemon',artist:'米津玄師',version:2},{id:'kept',name:'Lemon',artist:'米津玄師',version:1}];
 const app=await mount({authenticated:true,allowed:true},'editor',data);
 try {
  await act(async()=>button('歌曲庫').click());
  await act(async()=>[...document.querySelectorAll('.admin-row-open')].find(b=>b.textContent.startsWith('🎶Lemon')).click());
  const posts=[];
  globalThis.fetch=async(url,options)=>{if(options?.method==='POST'){posts.push(JSON.parse(options.body));data.songs=[{...data.songs[1],version:2}];return new Response(JSON.stringify(data.songs[0]));}return reply(url,data);};
  const submit=async()=>{const form=button('儲存名稱（舊網址會保留導向）').closest('form');form.elements.namedItem('name').value='Lemon';await act(async()=>form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));};
  const dialog=()=>document.querySelector('dialog');
  await submit();assert.match(dialog().textContent,/合併到既有歌曲.*🎶Lemon \/ 米津玄師 → Lemon/s);
  await act(async()=>[...dialog().querySelectorAll('button')].find(b=>b.textContent==='取消').click());
  assert.equal(posts.length,0,'cancelling writes nothing');
  await submit();await act(async()=>[...dialog().querySelectorAll('button')].find(b=>b.textContent!=='取消').click());
  assert.deepEqual(posts.map(({command,input})=>[command,input.id,input.version,input.name,input.merge]),[['song_save','old',2,'Lemon','kept']]);
  assert.equal(document.querySelector('.admin-row-open[aria-expanded="true"]').textContent,'Lemon米津玄師');
 }finally{await app.close();}
});
