import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
// Relative imports resolve from utils/, like the compiled module would.
const local = name => name.startsWith('@/utils/') ? load(name.slice(8)) : require(name.startsWith('.') ? fileURLToPath(new URL(name, new URL('../utils/', import.meta.url))) : name);
function load(name) {
  const code = ts.transpileModule(fs.readFileSync(new URL(`../utils/${name}.ts`, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText;
  const module = { exports: {} }; vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(local, module, module.exports); return module.exports;
}
const p = load('contentParsers');
const { selectWorks, worksBy, mvSongName } = load('contentSelectors');
const news = (title, category = 'EVENT') => `<ul class="cmn_info_list"><li><a class="cmn_info_rack" href="https://rkmusic.jp/info/123/"><div class="cmn_date_tag_box"><span class="c_fill_white">${category}</span><span>2026.07.31</span></div><h2 class="title">${title}</h2></a></li></ul>`;
test('news filters the cohort, distinguishes unrelated artists, and tags shared events', () => {
  assert.deepEqual(p.parseNewsList(news('MEDA×NEUN TWO-MAN LIVE'))[0].artists, ['NEUN', 'MEDA']);
  assert.equal(p.parseNewsList(news('HACHI concert')).length, 0);
  assert.deepEqual(p.parseNewsList(news('RK Music festival'), 'CULUA')[0].artists, ['CULUA']);
  assert.throws(() => p.parseNewsList('<html>layout changed</html>'));
});
test('event dates come from the schedule, not announcement or ticket dates', () => {
  const item = p.parseNewsList(news('CULUA concert'))[0];
  const html = '<main><h1>Concert</h1><p>2026.07.31</p><table><tr><th>日時</th><td>2026年9月23日 昼 START 14:30 / 夜 START 19:00</td></tr><tr><th>チケット受付</th><td>2026年8月1日</td></tr></table></main>';
  assert.equal(p.parseEvent(html, item).date, '2026-09-23');
  assert.equal(p.parseEvent('<main><h1>Concert</h1><p>Tickets: 2026/08/01</p></main>', item), null);
});
test('shared events without a cohort name in the title are kept for a cast check, other news is not', () => {
  assert.equal(p.parseNewsList(news('RK Music 年末SPイベント 開催のお知らせ')).length, 0);
  assert.equal(p.unattributedEvents(news('RK Music 年末SPイベント 開催のお知らせ')).length, 1);
  assert.equal(p.unattributedEvents(news('MEDA×NEUN TWO-MAN LIVE')).length, 0);
  assert.equal(p.unattributedEvents(news('グッズ販売のお知らせ', 'GOODS')).length, 0);
});
test('event cast and date are read from heading sections as well as table rows', () => {
  const item = p.unattributedEvents(news('RK Music 年末SPイベント'))[0];
  const html = '<main><h1>年末SP</h1><h3>日時</h3><p>2026年12月27日(日)<br>昼公演 START 14:30</p><h3>出演者</h3><p><a href="#">MEDA</a><br><a href="#">NEUN</a><br><a href="#">XIDEN</a></p><h3>チケット受付</h3><p>2026年10月30日 18:00</p></main>';
  assert.deepEqual(p.eventPerformers(html), ['NEUN', 'MEDA']);
  const event = p.parseEvent(html, { ...item, artists: ['NEUN', 'MEDA'] });
  assert.equal(event.date, '2026-12-27'); assert.doesNotMatch(event.detail, /10月30日/);
  assert.deepEqual(p.eventPerformers('<main><h1>Live</h1><table><tr><th>出演者</th><td>CULUA / HACHI</td></tr></table></main>'), ['CULUA']);
  assert.deepEqual(p.eventPerformers('<main><h1>Live</h1><h3>出演者</h3><p>HACHI<br>XIDEN</p></main>'), []);
  assert.throws(() => p.eventPerformers('<html>layout changed</html>'));
});
test('each talent channel feed lists singing streams by that talent title rule, with publish time and feed size', () => {
  const entry = (title, id, channel = 'UCn1Zf28m6WbhMDjMjdIjOIA') => `<entry><title>${title}</title><yt:videoId>${id}</yt:videoId><yt:channelId>${channel}</yt:channelId><published>2026-12-01T03:00:27+00:00</published></entry>`;
  const xml = `<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015"><title>CULUA</title>${entry('【AceeeZ主催歌枠リレー】うたいます', '_BXHlP4-C54')}${entry('CULUA「同じ夜にいよう」Official Music Video', '8nv2z9xC2CM')}${entry('【歌枠】fake', 'aaaaaaaaaaa', 'other')}</feed>`;
  assert.deepEqual(p.parseChannelStreams(xml), { status: 'ready', talent: 'CULUA', feedSize: 3, streams: [{ videoId: '_BXHlP4-C54', title: '【AceeeZ主催歌枠リレー】うたいます', published: '2026-12-01T03:00:27+00:00' }] });
  assert.throws(() => p.parseChannelStreams('<feed><title>Other</title></feed>'));
  const neun = 'UCFWD2vvDJqjimIzhjEvogNQ';
  const neunXml = `<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015"><title>NEUN</title>${entry('[ SINGING ] 神にちわ～ [ NEUN ]', 'NEUNsing001', neun)}${entry('此処 / のあ - Cover【NEUN / RK Music】', 'NEUNcover01', neun)}</feed>`;
  assert.deepEqual(p.parseChannelStreams(neunXml, 'neun').streams.map(s => s.videoId), ['NEUNsing001']);
  assert.throws(() => p.parseChannelStreams(neunXml), 'a feed is only read as the talent it belongs to');
});
test('dates validate actual calendar values without inventing a day from a year', () => {
  assert.equal(p.dateFromText('2026年2月30日'), null);
  assert.equal(p.dateFromText('2026年'), null);
  assert.equal(p.dateFromText('2024/02/29'), '2024-02-29');
});
test('release parsing retains cohort artists, official MV and streaming source', () => {
  const html = '<article class="release_article"><h1>EP「Q」</h1><p class="artist_name">NEUN</p><p>配信開始日：2025.06.09</p><iframe src="https://www.youtube.com/embed/Hx1KAdapT1M" title="NEUN MV"></iframe><a href="https://linkco.re/example">Release</a></article>';
  const release = p.parseRelease(html, 'https://rkmusic.jp/release/1/');
  assert.equal(release.releaseDate, '2025-06-09'); assert.deepEqual(release.artists, ['NEUN']);
  assert.equal(release.videos[0].url, 'https://www.youtube.com/watch?v=Hx1KAdapT1M');
  assert.equal(p.parseRelease(html.replace('NEUN</p>', 'HACHI</p>'), 'https://rkmusic.jp/release/1/'), null);
  const generic = p.parseRelease(html.replace('title="NEUN MV"', 'title="YouTube video player"'), 'https://rkmusic.jp/release/1/');
  assert.equal(generic.videos[0].title, release.title);
});
test('an official MV inside a second, unclosed iframe is still found', () => {
  const html = '<article class="release_article"><h1>スペクトロライト</h1><p class="artist_name">CULUA</p><iframe title="MV"><br /><iframe src="https://www.youtube.com/embed/AqTecLnlcOA" title="Official Music Video"></iframe></iframe><a href="https://linkco.re/4xSAUU5q">Release</a></article>';
  const release = p.parseRelease(html, 'https://rkmusic.jp/release/344/');
  assert.deepEqual(release.videos, [{ title: 'Official Music Video', url: 'https://www.youtube.com/watch?v=AqTecLnlcOA' }]);
  assert.equal(release.streamingUrl, 'https://linkco.re/4xSAUU5q');
});
test('distributor duplicates merge and do not fabricate a release date or MV', () => {
  const works = p.parseTuneCore('<h1>CULUA</h1><main><a href="https://linkco.re/abc?lang=ja">2026-08-31at dawnシングル • 1曲</a><a href="https://linkco.re/abc?lang=ja">at dawn2026年</a><a href="https://linkco.re/def">KALMIA2025年</a></main>');
  assert.equal(works.length, 2); assert.equal(works[0].title, 'at dawn'); assert.equal(works[0].releaseDate, '2026-08-31'); assert.equal(works[1].releaseDate, null);
  assert.deepEqual(works[0].videos, []);
});
test('RK and distributor release entries merge by streaming link without losing MV', () => {
  const official = { id: 'rk', title: '1st EP「KALMIA」', artists: ['CULUA'], sourceUrl: 'https://rkmusic.jp/release/610/', streamingUrl: 'https://linkco.re/abc', releaseDate: '2025-05-17', videos: [{ title: 'MV', url: 'video' }] };
  const extra = { ...official, id: 'tc', title: 'KALMIA', sourceUrl: 'https://linkco.re/abc', videos: [] };
  const merged = p.mergeWorks([official], [extra]); assert.equal(merged.length, 1); assert.equal(merged[0].videos.length, 1);
});
test('fan curation filters disabled, unsafe and duplicate posts and supports multi-artist work', () => {
  const posts = p.parseFanPosts('url,artists,order,enabled\nhttps://x.com/artist/status/123,"CULUA,NEUN",2,TRUE\nhttps://twitter.com/artist/status/123,NEUN,1,TRUE\nhttps://x.com/artist/status/456,MEDA,0,FALSE\njavascript:alert(1),CULUA,0,TRUE');
  assert.equal(posts.length, 1); assert.deepEqual(posts[0].artists, ['NEUN']); assert.equal(posts[0].url, 'https://x.com/artist/status/123');
  assert.deepEqual(p.parseFanPosts('url,artists,order,enabled\n,CULUA,1,FALSE'), []);
  assert.throws(() => p.parseFanPosts('<html>Sign in</html>'));
});
test('pinning changes selection order without duplicating a release', () => {
  const works = [{ id: 'new', sourceUrl: 'https://rkmusic.jp/release/2/' }, { id: 'old', sourceUrl: 'https://rkmusic.jp/release/1/' }];
  const selected = selectWorks(works, p.parseSelections('source_url,pinned,order,enabled\nhttps://rkmusic.jp/release/1/,TRUE,1,TRUE'));
  assert.deepEqual(selected.map(w => w.id), ['old', 'new']);
});
test('URL allowlists reject scripts, lookalike domains, and non-https sources', () => {
  for (const url of ['javascript:alert(1)', 'https://rkmusic.jp.example.com/release/1/', 'http://rkmusic.jp/release/1/']) assert.equal(p.safeUrl(url, ['rkmusic.jp']), null);
});
test('official YouTube feed attaches exact original MV titles and rejects covers and other channels', () => {
  const entry = (title, channel = 'UCn1Zf28m6WbhMDjMjdIjOIA') => `<entry><title>${title}</title><yt:videoId>cEeiyOp94WI</yt:videoId><yt:channelId>${channel}</yt:channelId></entry>`;
  const xml = `<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015"><title>CULUA</title>${entry('CULUA「at dawn」Official Music Video')}${entry('CULUA「cover」歌ってみた')}${entry('CULUA「fake」Official Music Video', 'other')}</feed>`;
  const videos = p.parseOfficialVideos(xml); assert.equal(videos.length, 1);
  const works = p.attachOfficialVideos([{ id: 'at-dawn', title: 'at dawn', artists: ['CULUA'], videos: [] }, { id: 'peer', title: 'at dawn', artists: ['NEUN'], videos: [] }], videos);
  assert.equal(works[0].videos[0].url, 'https://www.youtube.com/watch?v=cEeiyOp94WI'); assert.equal(works[1].videos.length, 0);
});
test('works filter by cohort talent and credit the performing talent, not CULUA by default', () => {
  const work = (id, artists, title = id) => ({ id, title, artists, sourceUrl: `https://rkmusic.jp/release/${id}/`, releaseDate: null, videos: [] });
  const works = [work('c', ['CULUA']), work('m', ['MEDA']), work('mn', ['NEUN', 'MEDA'])];
  assert.deepEqual(worksBy(works, 'all').map(w => w.id), ['c', 'm', 'mn']);
  assert.deepEqual(worksBy(works, 'MEDA').map(w => w.id), ['m', 'mn']);
  assert.deepEqual(worksBy(works, 'NEUN').map(w => w.id), ['mn']);
  assert.equal(mvSongName('CULUA「at dawn」Official Music Video', work('c', ['CULUA'], 'at dawn')), 'at dawn');
  assert.equal(mvSongName('MEDA「Sing-ularity」Official Music Video', work('m', ['MEDA'], 'Sing-ularity')), 'Sing-ularity');
  assert.equal(mvSongName('NEUN×MEDA「Duet」Official Music Video', work('mn', ['NEUN', 'MEDA'], 'Duet')), 'Duet');
  assert.equal(mvSongName('MEDA「Keep CULUA」', work('m', ['MEDA'], 'x')), 'Keep CULUA');
  assert.equal(mvSongName('Official Music Video', work('c', ['CULUA'], 'Fallback')), 'Fallback');
});
test('talent scope keeps each version with its singer and states coverage per talent', () => {
  const { songsBy, singersOf, coverageLines } = load('talentScope');
  const v = (talent, date) => ({ date, streamUrl: 'https://www.youtube.com/watch?v=GzB_HSosjw8', streamTitle: 'x', timestamp: '1:00', timestampSeconds: 60, songLink: '', ...(talent ? { talent } : {}) });
  const songs = [{ songName: 'Lemon', artist: '米津玄師', versions: [v(undefined, '2026-01-01'), v('NEUN', '2026-12-03')] }, { songName: '群青', artist: 'YOASOBI', versions: [v('MEDA', '2026-12-04')] }];
  assert.deepEqual(songsBy(songs, 'CULUA').map(s => [s.songName, s.versions.length]), [['Lemon', 1]], 'versions without a talent are CULUA');
  assert.deepEqual(songsBy(songs, 'NEUN').map(s => s.songName), ['Lemon']);
  assert.equal(songsBy(songs, 'all'), songs);
  assert.equal(songsBy(songs, 'nobody'), songs, 'an unknown talent does not hide the archive');
  assert.deepEqual(singersOf(songs[0]), ['CULUA', 'NEUN']);
  assert.deepEqual(coverageLines('zh', [{ name: 'CULUA', since: null }, { name: 'NEUN', since: '2026-12-02' }]).lines,
    ['CULUA：目前沒有已公開的歌單', 'NEUN：2026-12-02 起，目前沒有已公開的歌單', 'MEDA：歌單尚未收錄']);
  assert.match(coverageLines('en', null).lines[0], /could not be confirmed/);
});
test('talent scope runs from the earliest to the latest published stream, not from the day collection was switched on', () => {
  const { withRange, coverageLines } = load('talentScope');
  const v = (talent, date) => ({ date, talent, streamUrl: 'https://www.youtube.com/watch?v=GzB_HSosjw8', streamTitle: 'x', timestamp: '1:00', timestampSeconds: 60, songLink: '' });
  const songs = [{ songName: 'Lemon', artist: '米津玄師', versions: [v('MEDA', '2026-12-05'), v('MEDA', '2025-06-01'), v('NEUN', '2026-12-03'), v('CULUA', '2024-05-02')] }];
  const coverage = withRange([{ name: 'CULUA', since: null }, { name: 'NEUN', since: '2026-12-02' }, { name: 'MEDA', since: '2026-12-02' }], songs);
  assert.deepEqual(coverage.map(t => [t.since, t.until]), [['2024-05-02', '2024-05-02'], ['2026-12-02', '2026-12-03'], ['2025-06-01', '2026-12-05']]);
  assert.equal(withRange(null, songs), null);
  assert.equal(coverageLines('zh', coverage).lines[1], 'NEUN：2026-12-03 至 2026-12-03', 'the line names the first stream with a setlist');
  assert.equal(coverageLines('zh', coverage).lines[2], 'MEDA：2025-06-01 至 2026-12-05');
  assert.equal(coverageLines('ja', coverage).lines[2], 'MEDA：2025-06-01 ～ 2026-12-05');
  assert.equal(coverageLines('en', coverage).lines[2], 'MEDA: 2025-06-01 to 2026-12-05');
});
