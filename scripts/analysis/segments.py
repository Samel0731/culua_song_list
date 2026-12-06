"""Pure helpers for analyze.py: music segments from per-second scores, and download-error
classification. Standard library only, so they can be tested without models or yt-dlp."""
import re

# Checked 2026-12-05 against yt-dlp 2026.11.23 (yt_dlp/extractor/youtube/_video.py): YouTube's
# playability reason is raised as ExtractorError(expected=True), sign-in reasons get a login hint
# appended, geo-blocks raise GeoRestrictedError. The last two throttle sentences are yt-dlp's own.
# Messages are compared after the "[youtube] <id>: " prefix is removed. Re-check when the pin changes.
THROTTLE_MESSAGES = (
    'Sign in to confirm you’re not a bot',
    "Sign in to confirm you're not a bot",
    "This content isn't available, try again later",
    'All player responses are invalid. Your IP is likely being blocked by Youtube',
)
UNAVAILABLE_MESSAGES = (
    'Join this channel to get access to members-only content',
    "This video is available to this channel's members",
    'Sign in to confirm your age',
    'Private video',
    'This video is private',
    'Video unavailable',
    'This video has been removed',
)

_PREFIX = re.compile(r'^(?:ERROR: )?\[[^\]]+\] [^:\s]+: ')


def segments_from_scores(scores, threshold, max_gap, min_length):
    """Per-second music scores -> [(start, end, mean_score)], end exclusive, in seconds.

    Seconds at or above threshold are music; gaps shorter than max_gap between music runs are
    filled, then runs shorter than min_length are dropped.
    """
    runs = []
    start = None
    for second, score in enumerate(list(scores) + [float('-inf')]):
        if score >= threshold and start is None:
            start = second
        elif score < threshold and start is not None:
            runs.append([start, second])
            start = None
    merged = []
    for run in runs:
        if merged and run[0] - merged[-1][1] < max_gap:
            merged[-1][1] = run[1]
        else:
            merged.append(run)
    return [(s, e, sum(scores[s:e]) / (e - s)) for s, e in merged if e - s >= min_length]


def _chain(cause):
    """The exception and up to 3 levels of its .cause / __cause__ chain."""
    seen = []
    while cause is not None and len(seen) < 4 and cause not in seen:
        seen.append(cause)
        cause = getattr(cause, 'cause', None) or cause.__cause__
    return seen


def _message(error):
    return _PREFIX.sub('', str(error).strip())


def classify_error(cause, seen_403):
    """'throttle', 'skip', 'unavailable' or 'other' for the exception under a yt-dlp DownloadError.

    seen_403 is true once a 403 has hit a different video in this run.
    """
    chain = _chain(cause)
    statuses = [getattr(e, 'status', None) for e in chain]
    if 429 in statuses or any(_message(e).startswith(THROTTLE_MESSAGES) for e in chain):
        return 'throttle'
    if 403 in statuses:
        return 'throttle' if seen_403 else 'skip'
    if any(type(e).__name__ == 'GeoRestrictedError' for e in chain):
        return 'unavailable'
    if any(getattr(e, 'expected', False) is True and _message(e).startswith(UNAVAILABLE_MESSAGES) for e in chain):
        return 'unavailable'
    return 'other'


def speech_windows(segments, before):
    """[(start, end, score)] -> one [a, b] talk window per segment: up to `before` seconds ending at
    the song start, never reaching back into the previous song. Whisper hallucinates over music."""
    windows, previous_end = [], 0
    for start, end, _ in segments:
        windows.append([max(previous_end, start - before), start])
        previous_end = end
    return windows


def per_second(frames, fps):
    """Frame scores -> the highest score in each whole second (a trailing partial second is dropped)."""
    return [max(frames[i * fps:(i + 1) * fps]) for i in range(len(frames) // fps)]


def music_score(music, singing, speech, speech_veto):
    """Per-second score used for segmenting: music or singing, except seconds where speech is at or above
    speech_veto without singing (talk over background music). Calibrated 2026-12-05/06 on 7 streams."""
    if speech >= speech_veto and singing < speech_veto:
        return 0.0
    return max(music, singing)
