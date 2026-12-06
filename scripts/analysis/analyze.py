"""Local stream analyzer (owner's PC only). Writes review-only evidence; never touches the database.

Usage: python scripts/analysis/analyze.py <video_id>... [--out artifacts/stream-analysis]

Exit codes: 0 all done; 1 at least one stream failed (others still ran); 2 throttled, state.json
written; 3 state.json blocks today; 4 yt-dlp older than 60 days; 5 a start-up check failed.
Audio, video and frames exist only under work/<id>/ and are deleted after each stream.
"""
import argparse
import datetime as dt
import json
import os
import re
import shutil
import subprocess
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from segments import classify_error, music_score, per_second, segments_from_scores, speech_windows  # noqa: E402

THRESHOLD, MAX_GAP, MIN_LENGTH, SPEECH_VETO = 0.5, 8, 90, 0.5  # A2 + 90 s, see PRODUCT_SETUP
CHUNK_SECONDS, PREROLL_SECONDS = 600, 5
INTRO_BEFORE, MAX_HEIGHT = 90, 720
OCR_SECONDS, OCR_EVERY = 30, 2
WHISPER_MODEL = 'large-v3'
TAIWAN = dt.timezone(dt.timedelta(hours=8))  # no daylight saving; avoids needing tzdata on Windows
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))


def today():
    return dt.datetime.now(TAIWAN).date()


def write_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    temp = f'{path}.tmp'
    with open(temp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    os.replace(temp, path)


def run(*command):
    subprocess.run(command, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def startup(out):
    """Returns (exit code or None, yt-dlp version)."""
    shutil.rmtree(os.path.join(out, 'work'), ignore_errors=True)
    state_path = os.path.join(out, 'state.json')
    if os.path.exists(state_path):
        with open(state_path, encoding='utf-8') as f:
            state = json.load(f)
        if dt.date.fromisoformat(state['next_allowed_date']) > today():
            print(f"Throttled on {state['stopped_video']} ({state['reason']}); next run allowed {state['next_allowed_date']}.")
            return 3, None
    try:
        import yt_dlp.version
        import torch
    except ImportError as error:
        print(f'Missing package ({error.name}). Install: .venv-analysis\\Scripts\\pip install -r scripts/analysis/requirements.txt')
        return 5, None
    version = yt_dlp.version.__version__
    released = dt.date(*map(int, version.split('.')[:3]))
    if (today() - released).days > 60:
        print(f'yt-dlp {version} is more than 60 days old. Update the pin in scripts/analysis/requirements.txt and reinstall.')
        return 4, version
    if not shutil.which('node'):
        print('Node.js 22+ is not on PATH; yt-dlp needs it to read YouTube formats.')
        return 5, version
    if not shutil.which('ffmpeg'):
        print('ffmpeg is not on PATH. Install: winget install Gyan.FFmpeg (then open a new terminal).')
        return 5, version
    if not torch.cuda.is_available():
        print('CUDA is not available to torch. Check the NVIDIA driver and that torch came from the cu124 index.')
        return 5, version
    try:
        ensure_panns_files()
    except OSError as error:
        print(f'Could not fetch the PANNs model files into {PANNS_DIR}: {error}')
        return 5, version
    return None, version


def download(video_id, work):
    import yt_dlp
    url = f'https://www.youtube.com/watch?v={video_id}'
    # No cookies, login or proxy: only what an anonymous viewer can fetch.
    # YouTube needs a JavaScript runtime (yt-dlp >= 2025.11); the repo's Node.js 22+ is supported, so no Deno.
    common = {'quiet': True, 'no_warnings': True, 'noprogress': True, 'noplaylist': True, 'js_runtimes': {'node': {}}}
    with yt_dlp.YoutubeDL({**common, 'format': 'ba', 'outtmpl': os.path.join(work, 'audio.%(ext)s')}) as ydl:
        info = ydl.extract_info(url, download=True)
        audio = ydl.prepare_filename(info)
        # The description can be edited after the stream: keep when it was read.
        description = {'text': info.get('description') or '', 'read_at': dt.datetime.now(TAIWAN).isoformat(timespec='seconds')}
    with yt_dlp.YoutubeDL({**common, 'format': f'bv*[height<={MAX_HEIGHT}]', 'outtmpl': os.path.join(work, 'video.%(ext)s')}) as ydl:
        video = ydl.prepare_filename(ydl.extract_info(url, download=True))
    return audio, video, info.get('duration'), description


# panns_inference fetches these with an external `wget`, which Windows lacks; fetch them here instead.
# Paths and URLs copied from panns_inference 0.1.1 (config.py, inference.py); re-check when the pin changes.
PANNS_DIR = os.path.join(os.path.expanduser('~'), 'panns_data')
PANNS_FILES = {
    'class_labels_indices.csv': ('http://storage.googleapis.com/us_audioset/youtube_corpus/v1/csv/class_labels_indices.csv', 1),
    'Cnn14_DecisionLevelMax.pth': ('https://zenodo.org/record/3987831/files/Cnn14_DecisionLevelMax_mAP%3D0.385.pth?download=1', 3e8),
}


def ensure_panns_files():
    import urllib.request
    os.makedirs(PANNS_DIR, exist_ok=True)
    for name, (url, minimum) in PANNS_FILES.items():
        path = os.path.join(PANNS_DIR, name)
        if not os.path.exists(path) or os.path.getsize(path) < minimum:
            print(f'Downloading {name} (one time)...')
            with urllib.request.urlopen(url, timeout=60) as response, open(f'{path}.tmp', 'wb') as f:
                shutil.copyfileobj(response, f)
            os.replace(f'{path}.tmp', path)


def music_segments(wav32):
    """Returns (segments, per-second scores). The scores are kept so calibration can try other rules without downloading again."""
    import soundfile
    import torch
    from panns_inference import SoundEventDetection, labels
    model = SoundEventDetection(checkpoint_path=None, device='cuda')  # Cnn14_DecisionLevelMax
    classes = {'music': labels.index('Music'), 'singing': labels.index('Singing'), 'speech': labels.index('Speech')}
    total = soundfile.info(wav32).frames // 32000
    scores = {name: [] for name in classes}
    for start in range(0, total, CHUNK_SECONDS):
        # Each chunk starts 5 s early and the overlap is dropped, so no second is scored only at an edge.
        lead = min(PREROLL_SECONDS, start)
        audio, _ = soundfile.read(wav32, start=(start - lead) * 32000, stop=min(start + CHUNK_SECONDS, total) * 32000, dtype='float32')
        frames = model.inference(audio[None, :])[0]  # 100 frames per second
        for name, column in classes.items():
            scores[name].extend(per_second(frames[:, column].tolist(), 100)[lead:])
    del model
    torch.cuda.empty_cache()
    scores = {name: values[:total] for name, values in scores.items()}
    combined = [music_score(m, s, p, SPEECH_VETO) for m, s, p in zip(scores['music'], scores['singing'], scores['speech'])]  # full precision
    saved = {name: [round(float(v), 3) for v in values] for name, values in scores.items()}
    return segments_from_scores(combined, THRESHOLD, MAX_GAP, MIN_LENGTH), saved


def intro_lines(wav16, segments):
    import torch
    from faster_whisper import WhisperModel
    windows = speech_windows(segments, INTRO_BEFORE)
    clips = [t for a, b in windows if b - a >= 1 for t in (a, b)]
    if not clips:
        return [[] for _ in segments]
    model = WhisperModel(WHISPER_MODEL, device='cuda', compute_type='float16')
    # Only the talk before each song is transcribed; over music Whisper invents lines, and vad_filter would not help.
    pieces, _ = model.transcribe(wav16, language='ja', vad_filter=False, clip_timestamps=clips)
    lines = [(p.start, p.text.strip()) for p in pieces if p.text.strip()]
    del model
    torch.cuda.empty_cache()
    return [[{'t': round(t, 1), 'text': text} for t, text in lines if a <= t < b] for a, b in windows]


def screen_lines(video, work, segments):
    from rapidocr_onnxruntime import RapidOCR
    engine = RapidOCR()
    result = []
    for index, (start, _, _) in enumerate(segments):
        folder = os.path.join(work, 'frames', str(index))
        os.makedirs(folder)
        run('ffmpeg', '-v', 'error', '-ss', str(start), '-t', str(OCR_SECONDS), '-i', video, '-vf', f'fps=1/{OCR_EVERY}', os.path.join(folder, '%03d.png'))
        seen, lines = set(), []
        for n, name in enumerate(sorted(os.listdir(folder))):
            found, _ = engine(os.path.join(folder, name))
            for _, text, _ in found or []:
                text = text.strip()
                if len(text) >= 2 and text not in seen:
                    seen.add(text)
                    lines.append({'t': start + n * OCR_EVERY, 'text': text})
        result.append(lines)
    return result


def analyze(video_id, out, yt_version):
    work = os.path.join(out, 'work', video_id)
    os.makedirs(work, exist_ok=True)
    timing = {}
    try:
        clock = time.monotonic()
        audio, video, duration, description = download(video_id, work)
        timing['download'] = round(time.monotonic() - clock)
        wav32, wav16 = os.path.join(work, 'audio32.wav'), os.path.join(work, 'audio16.wav')
        run('ffmpeg', '-v', 'error', '-i', audio, '-ac', '1', '-ar', '32000', wav32)
        run('ffmpeg', '-v', 'error', '-i', audio, '-ac', '1', '-ar', '16000', wav16)
        clock = time.monotonic()
        segments, scores = music_segments(wav32)
        timing['segment'] = round(time.monotonic() - clock)
        clock = time.monotonic()
        intros = intro_lines(wav16, segments)
        timing['transcribe'] = round(time.monotonic() - clock)
        clock = time.monotonic()
        screens = screen_lines(video, work, segments)
        timing['ocr'] = round(time.monotonic() - clock)
    finally:
        shutil.rmtree(work, ignore_errors=True)
    from importlib.metadata import version as package_version
    write_json(os.path.join(out, 'results', f'{video_id}.json'), {
        'schema': 1, 'video_id': video_id, 'duration_seconds': duration, 'status': 'ok',
        'tool': {'analyzer': commit(), 'yt_dlp': yt_version, 'whisper_model': WHISPER_MODEL, 'tagger': 'panns-cnn14',
                 'ocr': f'rapidocr-{package_version("rapidocr-onnxruntime")}',
                 'smoothing': {'threshold': THRESHOLD, 'max_gap': MAX_GAP, 'min_length': MIN_LENGTH, 'speech_veto': SPEECH_VETO},
                 # Changing what is transcribed or the frame size changes the results: calibrate again.
                 'capture': {'talk_before_song': INTRO_BEFORE, 'max_height': MAX_HEIGHT, 'ocr_seconds': OCR_SECONDS, 'ocr_every': OCR_EVERY}},
        'timing_seconds': timing,
        'description': description,
        'segments': [{'start': float(s), 'end': float(e), 'music_score': round(score, 3), 'intro_text': i, 'ocr_text': o}
                     for (s, e, score), i, o in zip(segments, intros, screens)],
        'scores': scores,  # per second from 0: PANNs Music, Singing, Speech; local only, not sent to the database
    })


def commit():
    try:
        return subprocess.run(['git', 'rev-parse', 'HEAD'], cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return 'unknown'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('video_ids', nargs='+')
    parser.add_argument('--out', default=os.path.join(ROOT, 'artifacts', 'stream-analysis'))
    args = parser.parse_args()
    out = os.path.abspath(args.out)
    bad = [v for v in args.video_ids if not re.fullmatch(r'[\w-]{11}', v)]
    if bad:  # IDs become folder names under work/, which is deleted recursively
        print(f'Not YouTube video IDs: {" ".join(bad)}')
        return 5
    code, yt_version = startup(out)
    if code is not None:
        return code
    import yt_dlp
    failed, forbidden = False, set()
    for video_id in args.video_ids:
        try:
            analyze(video_id, out, yt_version)
            print(f'{video_id}: ok')
        except yt_dlp.utils.DownloadError as error:
            cause = (error.exc_info or (None, None))[1] or error
            kind = classify_error(cause, bool(forbidden - {video_id}))
            if kind == 'throttle':
                write_json(os.path.join(out, 'state.json'), {'stopped_video': video_id, 'reason': str(cause)[:300], 'stopped_at': dt.datetime.now(TAIWAN).isoformat(),
                                                             'next_allowed_date': (today() + dt.timedelta(days=1)).isoformat()})
                print(f'{video_id}: throttled; stopping. Try again tomorrow.')
                return 2
            if kind == 'skip':
                forbidden.add(video_id)
                print(f'{video_id}: HTTP 403, skipped for this run')
            elif kind == 'unavailable':
                write_json(os.path.join(out, 'results', f'{video_id}.json'), {'schema': 1, 'video_id': video_id, 'status': 'unavailable', 'reason': str(cause)[:300], 'segments': []})
                print(f'{video_id}: unavailable ({cause})')
            else:
                failed = True
                print(f'{video_id}: failed ({cause})')
        except Exception as error:  # noqa: BLE001 - one stream's failure must not stop the others
            failed = True
            print(f'{video_id}: failed ({type(error).__name__}: {error})')
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
