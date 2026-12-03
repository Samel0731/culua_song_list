import { splitLine, type LyricLine, type LyricScene } from './scenes';

// The same lookup is used by the renderer and screen-reader text, including after a backward seek.
export function lyricAt(lyrics: readonly LyricLine[], duration: number, seconds: number): { line: LyricLine; end: number } | null {
  if (seconds < 0 || seconds >= duration) return null;
  for (let i = lyrics.length - 1; i >= 0; i--) {
    if (seconds >= lyrics[i].seconds) return { line: lyrics[i], end: lyrics[i + 1]?.seconds ?? duration };
  }
  return null;
}

// The owner's MV times only set the chapters when every chapter has one and they rise strictly within the song.
export function hasMvTimeline(scene: LyricScene): boolean {
  let previous = -1;
  for (const zone of scene.zones) {
    const seconds = zone.mvSeconds;
    if (seconds === null || seconds <= previous || seconds >= scene.durationSeconds) return false;
    previous = seconds;
  }
  return scene.zones.length > 0;
}

// Chapter start times in seconds: the MV timeline when it is complete, otherwise equal parts of the song.
export function chapterStarts(scene: LyricScene): number[] {
  if (hasMvTimeline(scene)) return scene.zones.map(zone => zone.mvSeconds as number);
  return scene.zones.map((_, i) => scene.durationSeconds * i / scene.zones.length);
}

// Which chapter is playing at `seconds`, and how far through it (0..1). Time before the first start belongs to chapter 0.
export function chapterAt(starts: readonly number[], duration: number, seconds: number): { index: number; progress: number } {
  if (!starts.length) return { index: 0, progress: 0 };
  const time = Math.min(duration, Math.max(0, seconds));
  let index = 0;
  while (index < starts.length - 1 && time >= starts[index + 1]) index++;
  const start = starts[index], end = index < starts.length - 1 ? starts[index + 1] : duration;
  return { index, progress: end > start ? Math.min(1, Math.max(0, (time - start) / (end - start))) : 1 };
}

// Position in the beat grid: whole beats since the first downbeat and how far through the current beat (0..1).
// Null while the owner has not entered a tempo.
// How each lyric line arrives. Lines take turns so that neighbouring lines never enter the same way.
export const entrances = ['burst', 'drop', 'zoom', 'sweep', 'flip'] as const;
export type Entrance = typeof entrances[number];
export function entranceFor(lineIndex: number): Entrance {
  return entrances[((lineIndex % entrances.length) + entrances.length) % entrances.length];
}

// Lines that earn the landing sparks and floor rings: the first line of each part and every line that sings the title.
export function keyLines(scene: Pick<LyricScene, 'songName' | 'lyrics' | 'zones'>): Set<number> {
  const plain = (text: string) => text.replace(/[\s、。，．！？!?,.「」『』]/gu, '');
  const title = plain(scene.songName), keys = new Set<number>();
  for (const zone of scene.zones) {
    if (zone.mvSeconds === null) continue;
    const first = scene.lyrics.findIndex(line => line.seconds >= (zone.mvSeconds as number));
    if (first >= 0) keys.add(first);
  }
  scene.lyrics.forEach((line, i) => { if (title && plain(line.text).includes(title)) keys.add(i); });
  return keys;
}

// The lasers change formation at the start and the middle of every part, so they do not stay on the floor.
export const laserPatterns = ['floor', 'ceiling', 'cross', 'tunnel'] as const;
export type LaserPattern = typeof laserPatterns[number];
export function laserPatternAt(chapter: number, progress: number): { pattern: LaserPattern; fade: number } {
  const second = progress >= .5, half = second ? (progress - .5) / .5 : progress / .5;
  const step = Math.max(0, chapter) * 2 + (second ? 1 : 0);
  // Fade out and back in around each change so one formation never snaps into the next.
  const fade = Math.min(1, half / .06, (1 - half) / .06);
  return { pattern: laserPatterns[(step * 3) % laserPatterns.length], fade: Math.max(0, fade) };
}

// How many windows of the city across the water are lit (0..1): a few at first and more through the night,
// a wave of them as each title line is sung, as if everyone were staying up in the same night, and all dark by sunrise.
export function litWindowsAt(scene: Pick<LyricScene, 'songName' | 'lyrics' | 'windows'>, seconds: number): number {
  const windows = scene.windows;
  if (!windows) return 0;
  const ramp = (from: number, to: number) => { const k = Math.min(1, Math.max(0, (seconds - from) / (to - from))); return k * k * (3 - 2 * k); };
  const titles = titleLineSeconds(scene), first = scene.lyrics[0]?.seconds ?? 0;
  let lit = .15 + .35 * ramp(first, titles[0] ?? windows.dawn);
  for (const at of titles) lit += .25 * ramp(at, at + bulletSeconds);
  return Math.min(1, lit) * (1 - ramp(windows.dawn, windows.out));
}

// The size of a sung line on stage: character height by length, rows from splitLine, and the block's outer width and height.
export function lyricBlock(text: string): { rows: string[]; size: number; step: number; width: number; height: number } {
  const length = [...text].length, size = length > 12 ? 1.5 : length > 7 ? 1.8 : 2.1, rows = splitLine(text), step = size * .8;
  const longest = Math.max(...rows.map(row => [...row].length));
  // Each character quad is a full `size` wide, so the outer width is one quad wider than the spacing alone.
  return { rows, size, step, width: (longest - 1) * step + size, height: (rows.length - 1) * size * 1.05 + size };
}

// Scale that keeps a lyric block inside the safe area of the view at `distance`, using the narrowest field of view the camera reaches.
export const lyricSafeArea = { x: .8, y: .46 } as const;
export function lyricFit(size: { width: number; height: number }, view: { fovDeg: number; aspect: number; distance: number }): number {
  const visibleHeight = 2 * Math.tan(view.fovDeg * Math.PI / 360) * view.distance, visibleWidth = visibleHeight * view.aspect;
  return Math.min(1, visibleWidth * lyricSafeArea.x / size.width, visibleHeight * lyricSafeArea.y / size.height);
}

// The MV seconds of the lines that sing exactly the song's name.
export function titleLineSeconds(scene: Pick<LyricScene, 'songName' | 'lyrics'>): number[] {
  const plain = (text: string) => text.replace(/[\s、。，．！？!?,.「」『』]/gu, '');
  const title = plain(scene.songName);
  return scene.lyrics.filter(line => plain(line.text) === title).map(line => line.seconds);
}

// Time stops when the song's title is sung: the rain hangs in the air while the camera circles the words.
// Returns how far into that moment we are (0 outside it), easing in and out so the camera returns to its path.
export const bulletSeconds = 3.6;
export function bulletTimeAt(scene: Pick<LyricScene, 'songName' | 'lyrics'>, seconds: number): { amount: number; turn: number } {
  for (const at of titleLineSeconds(scene)) {
    const t = (seconds - at) / bulletSeconds;
    if (t < 0 || t >= 1) continue;
    const amount = Math.min(1, t / .1, (1 - t) / .2);
    // One smooth swing out and back: the camera ends where it started.
    return { amount, turn: Math.sin(Math.PI * t) };
  }
  return { amount: 0, turn: 0 };
}

export function beatAt(scene: Pick<LyricScene, 'bpm' | 'beatOffsetSeconds'>, seconds: number): { beat: number; phase: number } | null {
  if (!scene.bpm || scene.bpm <= 0) return null;
  const position = (seconds - scene.beatOffsetSeconds) * scene.bpm / 60;
  const beat = Math.floor(position);
  return { beat, phase: position - beat };
}

/** m:ss for a whole number of seconds. */
export function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}
