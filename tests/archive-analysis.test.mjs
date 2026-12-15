import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {backfillBacklog,nearestSegment,canAdoptEnd,startFlag,titleIndex,titleGuesses,analysisCandidates,descriptionCandidates,calibrate,calibrationTotals,meetsThresholds,evidenceResult} from '../modules/analytics/analysis.mjs';
import {parseDescriptionSetlist,parseSetlist} from '../modules/archive/ingestion.mjs';

test('backfillBacklog counts backfilled streams by bucket; capped and finished scans only in total',()=>{
  const hidden=over=>({listed:false,retry_requested:false,scan_cursor:null,scan_count:0,scan_complete:false,scan_status:'pending',...over});
  const streams=[
    hidden({retry_requested:true}),
    hidden({scan_cursor:'next',scan_count:300}),
    hidden({scan_status:'comments_disabled'}),
    hidden({scan_status:'error'}),
    hidden({scan_cursor:'next',scan_count:1000}),
    hidden({scan_complete:true,scan_status:'ready',scan_count:120}),
    hidden({scan_status:'ready'}),
    {listed:true,retry_requested:true},{listed:null,retry_requested:true},
  ];
  assert.deepEqual(backfillBacklog(streams),{waiting:2,commentsDisabled:1,stopped:1,total:7});
  assert.deepEqual(backfillBacklog([]),{waiting:0,commentsDisabled:0,stopped:0,total:0});
});

const result=JSON.parse(await readFile(new URL('./fixtures/analysis-result.json',import.meta.url),'utf8'));
const catalog=[{id:'romeo',name:'ロミオとシンデレラ',artist:'doriko'},{id:'cinderella',name:'シンデレラ',artist:'DECO*27'},{id:'lemon',name:'Lemon',artist:'米津玄師'},{id:'idol',name:'アイドル',artist:'YOASOBI'},{id:'gunjo',name:'群青',artist:'YOASOBI'},{id:'love',name:'愛',artist:'Singer'},
  {id:'haruka-a',name:'ハルカ',artist:'YOASOBI'},{id:'haruka-b',name:'ハルカ',artist:'米津玄師'}];
const aliases=[{song_id:'idol',name:'IDOL',artist:'YOASOBI'}];

test('nearestSegment: closest start, ties go to the earlier segment, empty or null start give null',()=>{
  const segments=[{start:100,end:200},{start:110,end:300}];
  assert.deepEqual(nearestSegment(105,segments),{segment:segments[0],difference:5});
  assert.deepEqual(nearestSegment(112,segments),{segment:segments[1],difference:2});
  assert.equal(nearestSegment(null,segments),null);assert.equal(nearestSegment(5,[]),null);
});
test('canAdoptEnd and startFlag',()=>{
  assert.equal(canAdoptEnd({status:'review'},{retry_requested:false,scan_complete:true}),true);
  assert.equal(canAdoptEnd({status:'review'},{retry_requested:false,scan_complete:false,scan_status:'comments_disabled'}),true);
  assert.equal(canAdoptEnd({status:'published'},{retry_requested:false,scan_complete:true}),false);
  assert.equal(canAdoptEnd({status:'review'},{retry_requested:true,scan_complete:true}),false);
  assert.equal(canAdoptEnd({status:'review'},{retry_requested:false,scan_complete:false,scan_count:12}),false,'a rescan still paging is not finished');
  assert.equal(startFlag({timestamp_seconds:103},{start:100}),false);
  assert.equal(startFlag({timestamp_seconds:103.5},{start:100}),true);
  assert.equal(startFlag({timestamp_seconds:null},{start:100}),false);
});
test('titleIndex resolves aliases to their song; one name with two artists keeps both songs',()=>{
  const index=titleIndex(catalog,aliases);
  assert.deepEqual(index.get('idol').map(s=>s.id),['idol']);
  assert.deepEqual(index.get('ハルカ').map(s=>s.id),['haruka-a','haruka-b']);
});
test('titleGuesses: intro before OCR, longest key wins, short names only match a whole line',()=>{
  const index=titleIndex(catalog,aliases);
  assert.deepEqual(titleGuesses(result.segments[1],index).map(g=>[g.source,g.songs[0].id]),[['intro','lemon'],['ocr','gunjo']]);
  assert.deepEqual(titleGuesses(result.segments[0],index),[],'愛 inside a sentence is not a title');
  assert.deepEqual(titleGuesses({intro_text:[{text:'アイドル IDOL'}]},index).map(g=>g.songs[0].id),['idol']);
  assert.deepEqual(titleGuesses({intro_text:[{text:'Lemonと群青'}]},index).map(g=>g.songs[0].id),['lemon']);
});
test('analysisCandidates: start order, reasons per case, end clamped to duration, no positions',()=>{
  const candidates=analysisCandidates(result,catalog,aliases,3600);
  assert.deepEqual(candidates,[
    {name:'Lemon',artist:'米津玄師',song_id:'lemon',timestamp_seconds:120,end_seconds:381,reasons:['機器分析，未經留言確認']},
    {name:'アイドル',artist:'YOASOBI',song_id:null,timestamp_seconds:500,end_seconds:760,reasons:['機器分析，未經留言確認','只有畫面文字，未確認']},
    {name:'未辨識的歌曲',artist:'',song_id:null,timestamp_seconds:1400,end_seconds:1650,reasons:['機器分析，未經留言確認','未能辨識歌名']},
    {name:'未辨識的歌曲',artist:'',song_id:null,timestamp_seconds:3300,end_seconds:3600,reasons:['機器分析，未經留言確認','未能辨識歌名']},
  ]);
  // Overlays keep listing songs already sung: an OCR title used earlier is skipped, the next guess wins; a spoken one still counts
  // unless the segment just before also named it.
  const overlay=analysisCandidates({segments:[
    {start:10,end:200,intro_text:[],ocr_text:[{text:'Lemon'}]},
    {start:300,end:500,intro_text:[],ocr_text:[{text:'Lemon'},{text:'群青'}]},
    {start:600,end:800,intro_text:[],ocr_text:[{text:'Lemon'}]},
    {start:900,end:1000,intro_text:[],ocr_text:[]},
    {start:1100,end:1300,intro_text:[{text:'Lemon'}],ocr_text:[]}]},catalog,aliases,3600);
  assert.deepEqual(overlay.map(c=>c.name),['Lemon','群青','未辨識的歌曲','未辨識的歌曲','Lemon']);
  // Any title in the previous segment's text is the song just sung, even from speech: the next guess wins.
  const justSung=analysisCandidates({segments:[
    {start:10,end:200,intro_text:[{text:'アイドル'}],ocr_text:[]},
    {start:300,end:500,intro_text:[{text:'アイドル'}],ocr_text:[{text:'群青'}]}]},catalog,aliases,3600);
  assert.deepEqual(justSung.map(c=>c.name),['アイドル','群青']);
  const twoOnOneLine=analysisCandidates({segments:[
    {start:10,end:200,intro_text:[{text:'Lemon アイドル'}],ocr_text:[]},
    {start:300,end:500,intro_text:[{text:'アイドル'}],ocr_text:[{text:'群青'}]}]},catalog,aliases,3600);
  assert.deepEqual(twoOnOneLine.map(c=>c.name),['Lemon','群青'],'every title on a line counts, not only the longest');
  const inside=analysisCandidates({segments:[
    {start:10,end:200,intro_text:[{text:'ロミオとシンデレラ'}],ocr_text:[]},
    {start:300,end:500,intro_text:[{text:'シンデレラ'}],ocr_text:[]}]},catalog,aliases,3600);
  assert.deepEqual(inside.map(c=>c.name),['ロミオとシンデレラ','シンデレラ'],'a title inside a longer one was not mentioned');
  const shared=analysisCandidates({segments:[{start:10,end:200,intro_text:[{text:'ハルカ'}],ocr_text:[]}]},catalog,aliases,3600);
  assert.deepEqual(shared[0],{name:'ハルカ',artist:'',song_id:null,timestamp_seconds:10,end_seconds:200,reasons:['機器分析，未經留言確認','同名歌曲有多位歌手']});
});
test('calibrate on a hand-computed result',()=>{
  const truth=[{position:1,name:'Lemon',artist:'米津玄師',song_id:'lemon',timestamp_seconds:122},
    {position:2,name:'アイドル',artist:'YOASOBI',song_id:'idol',timestamp_seconds:505},
    {position:3,name:'群青',artist:'YOASOBI',song_id:'gunjo',timestamp_seconds:1395},
    {position:4,name:'Lemon',artist:'米津玄師',song_id:'lemon',timestamp_seconds:2500}];
  const metrics=calibrate({result,truth,endTimes:[{position:1,end:384},{position:2,end:770}],catalog,aliases,endTolerance:5});
  // Pairs: 122↔120.4 (1.6 s), 505↔500 (5 s), 1395↔1400.2 (5.2 s); 2500 has no segment within 60 s.
  assert.deepEqual({...metrics,start_errors:metrics.start_errors.map(e=>Math.round(e*10)/10)},{
    truth:4,start_errors:[1.6,5,5.2],title_hits:1,wrong_titles:1,ends_checked:2,ends_within:1,
    starts_within_3s:0.25,median_start_error:5,ends_within_tolerance:0.5,title_hit_rate:0.25,wrong_title_rate:0.25,missed:1,extra:1});
  const totals=calibrationTotals([metrics,metrics]);
  assert.equal(totals.truth,8);assert.equal(totals.title_hit_rate,0.25);assert.equal(totals.median_start_error,5);
  const loose={min_starts_within_3s:0.25,max_median_start_error:5,min_ends_within_tolerance:0.5,min_title_hit_rate:0.25,max_wrong_title_rate:0.25};
  assert.equal(meetsThresholds(totals,loose),true);
  assert.equal(meetsThresholds(totals,{...loose,min_starts_within_3s:0.9}),false);
  assert.equal(meetsThresholds(totals,{min_title_hit_rate:0.25}),false,'a missing threshold fails');
  assert.equal(meetsThresholds({...totals,ends_within_tolerance:null},loose),false,'no end times recorded cannot pass');
  assert.equal(meetsThresholds(calibrationTotals([]),loose),false,'no truth rows cannot pass');
  const extra=calibrate({result:{duration_seconds:3600,segments:[{start:120,end:300,intro_text:[{text:'Lemon'}],ocr_text:[]},{start:900,end:1100,intro_text:[{text:'アイドル'}],ocr_text:[]}]},
    truth:[truth[0]],catalog,aliases,endTolerance:5});
  assert.deepEqual([extra.title_hits,extra.wrong_titles,extra.extra],[1,1,1],'a titled guess on an extra segment is a wrong title');
});
// Shaped like MEDA's own descriptions (B2FSSELP6B8, s5csHTGJuiw): talk and announcement lines carry times but no number.
const description=['☾ TIME STAMP','00:00:00 START','00:03:54 01. 群青日和／東京事変','00:07:37 オープニングトーク','00:24:05 02. 女の子は誰でも／東京事変',
  '00:28:00 アナウンス','00:28:46 03. 空と君のあいだに／中島みゆき','00:30:00 声入り','00:37:55 05. 猫／DISH//','01:58:00 エンディングトーク','1:23 Lemon / 米津玄師'].join('\r\n');
test('parseDescriptionSetlist keeps only numbered lines; comments keep parseSetlist',()=>{
  assert.deepEqual(parseDescriptionSetlist(description).map(s=>[s.position,s.number,s.name,s.artist,s.timestamp_seconds]),[
    [1,1,'群青日和','東京事変',234],[2,2,'女の子は誰でも','東京事変',1445],[3,3,'空と君のあいだに','中島みゆき',1726],[4,5,'猫','DISH//',2275]]);
  assert.deepEqual(parseSetlist(description).map(s=>s.name).slice(0,4),['群青日和','オープニングトーク','女の子は誰でも','アナウンス'],'the comment parser is unchanged');
  assert.deepEqual(parseDescriptionSetlist('no setlist here'),[]);
  assert.deepEqual(parseDescriptionSetlist('00:02:51 01. 1/3の純情な感情／SIAM SHADE').map(s=>[s.name,s.artist]),[['1/3の純情な感情','SIAM SHADE']],'a / inside the title survives');
  assert.deepEqual(parseDescriptionSetlist('00:02:51 01. Lemon / 米津玄師').map(s=>[s.name,s.artist]),[['Lemon','米津玄師']]);
  assert.deepEqual(parseDescriptionSetlist('00:02:51 01. 1/3の純情な感情 / SIAM SHADE').map(s=>[s.name,s.artist]),[['1/3の純情な感情','SIAM SHADE']]);
  assert.deepEqual(parseDescriptionSetlist('00:02:51 01. ハロ／ハワユ / ナノウ\n00:06:00 02. ハロ／ハワユ／ナノウ').map(s=>[s.name,s.artist]),[['ハロ/ハワユ','ナノウ'],['ハロ/ハワユ','ナノウ']]);
});
test('descriptionCandidates: description titles and starts, analyzer ends and cross-checks',()=>{
  const songs=parseDescriptionSetlist(description);
  const segments=[{start:1446.4,end:1649.2},{start:1731.2,end:2047},{start:2100,end:2200},{start:2276,end:2500}];
  const meda=[...catalog,{id:'gunjo-biyori',name:'群青日和',artist:'東京事変'}];
  const D='曲目與開始時間取自影片說明欄，結束時間為機器分析，未經確認',U='曲名或歌手尚未核准';
  assert.deepEqual(descriptionCandidates({segments},songs,meda,aliases,2400),[
    {name:'群青日和',artist:'東京事変',song_id:'gunjo-biyori',timestamp_seconds:234,end_seconds:1445,reasons:[D,'機器分析找不到這首歌，結束時間暫定為下一首開始']},
    {name:'女の子は誰でも',artist:'東京事変',song_id:null,timestamp_seconds:1445,end_seconds:1649,reasons:[D,U]},
    {name:'空と君のあいだに',artist:'中島みゆき',song_id:null,timestamp_seconds:1726,end_seconds:2047,reasons:[D,U,'說明欄與機器分析的開始時間相差超過 3 秒','機器分析在這首歌之後找到說明欄沒有的音樂段落']},
    {name:'猫',artist:'DISH//',song_id:null,timestamp_seconds:2275,end_seconds:2400,reasons:[D,'說明欄的編號或時間順序不連續',U]},
  ]);
  const merged=descriptionCandidates({segments:[{start:235,end:2000}]},songs.slice(0,2),meda,aliases,2400);
  assert.equal(merged[0].end_seconds,1445,'an end never runs past the next described song');
  const unordered=descriptionCandidates({segments:[{start:100,end:350}]},[{number:1,name:'a',artist:'x',timestamp_seconds:100},{number:2,name:'b',artist:'x',timestamp_seconds:400},{number:3,name:'c',artist:'x',timestamp_seconds:200}],[],[],600);
  assert.deepEqual(unordered.map(c=>c.end_seconds),[200,600,400],'the cap is the next later start, as the RPC orders by start');
  const late=descriptionCandidates({segments:[{start:100,end:190},{start:480,end:580}]},[{number:1,name:'a',artist:'x',timestamp_seconds:100},{number:2,name:'b',artist:'x',timestamp_seconds:400},{number:3,name:'c',artist:'x',timestamp_seconds:200}],[],[],600);
  assert.equal(late[1].reasons.includes('機器分析在這首歌之後找到說明欄沒有的音樂段落'),true,'flagged on the song just before in time');
  assert.equal(late[2].reasons.includes('機器分析在這首歌之後找到說明欄沒有的音樂段落'),false);
  const opening=descriptionCandidates({segments:[{start:0,end:150},{start:300,end:500}]},[{number:1,name:'a',artist:'x',timestamp_seconds:300}],[],[],600);
  assert.deepEqual(opening[0].reasons.slice(-1),['機器分析在第一首之前找到說明欄沒有的音樂段落']);
});
test('evidenceResult keeps the score curves out of the database',()=>{
  const stored=evidenceResult({...result,scores:{music:[0.9],singing:[0.8],speech:[0.1]}});
  assert.equal('scores' in stored,false);
  assert.deepEqual(stored.segments,result.segments);
});
