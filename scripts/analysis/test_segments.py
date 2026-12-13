"""Run with: python -m unittest scripts/analysis/test_segments.py"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from segments import classify_error, music_score, per_second, segments_from_scores, speech_windows  # noqa: E402


class Segments(unittest.TestCase):
    def score(self, pattern):
        return [1.0 if c == '#' else 0.0 for c in pattern]

    def test_gap_filling_and_minimum_length(self):
        scores = self.score('..' + '#' * 4 + '...' + '#' * 4 + '....' + '##' + '..')
        # The 3 s gap is filled (max_gap 4); the 4 s gap is not; the 2 s run is dropped.
        self.assertEqual([(s, e) for s, e, _ in segments_from_scores(scores, 0.5, 4, 3)], [(2, 13)])

    def test_mean_includes_filled_gap(self):
        [(start, end, mean)] = segments_from_scores([1, 1, 0, 1, 1], 0.5, 2, 1)
        self.assertEqual((start, end), (0, 5))
        self.assertAlmostEqual(mean, 0.8)

    def test_song_at_start_and_end(self):
        scores = self.score('###...###')
        self.assertEqual([(s, e) for s, e, _ in segments_from_scores(scores, 0.5, 2, 3)], [(0, 3), (6, 9)])

    def test_all_silence_and_all_music(self):
        self.assertEqual(segments_from_scores(self.score('.' * 10), 0.5, 8, 3), [])
        self.assertEqual([(s, e) for s, e, _ in segments_from_scores(self.score('#' * 10), 0.5, 8, 3)], [(0, 10)])


class MusicScore(unittest.TestCase):
    def test_talk_over_background_music_is_not_music(self):
        self.assertEqual(music_score(0.9, 0.05, 0.6, 0.5), 0.0)

    def test_song_and_quiet_talk_keep_the_higher_score(self):
        self.assertEqual(music_score(0.9, 0.05, 0.1, 0.5), 0.9)
        self.assertEqual(music_score(0.4, 0.7, 0.8, 0.5), 0.7)  # singing over speech still counts


class PerSecond(unittest.TestCase):
    def test_max_per_whole_second(self):
        self.assertEqual(per_second([0.1, 0.4, 0.2, 0.3, 0.9], 2), [0.4, 0.3])


class SpeechWindows(unittest.TestCase):
    def test_windows_stop_at_song_start_and_skip_previous_song(self):
        segments = [(30, 300, 0.9), (330, 600, 0.9), (800, 900, 0.9)]
        self.assertEqual(speech_windows(segments, 90), [[0, 30], [300, 330], [710, 800]])

    def test_back_to_back_songs_give_empty_window(self):
        self.assertEqual(speech_windows([(0, 100, 1), (100, 200, 1)], 90), [[0, 0], [100, 100]])


class HTTPError(Exception):
    def __init__(self, status):
        super().__init__(f'HTTP Error {status}')
        self.status = status


class ExtractorError(Exception):
    def __init__(self, message, expected=False, cause=None):
        super().__init__(message)
        self.expected = expected
        self.cause = cause


class GeoRestrictedError(ExtractorError):
    pass


class ClassifyError(unittest.TestCase):
    def test_throttle(self):
        self.assertEqual(classify_error(HTTPError(429), False), 'throttle')
        bot = ExtractorError('ERROR: [youtube] abcdefghijk: Sign in to confirm you’re not a bot. Use --cookies', expected=True)
        self.assertEqual(classify_error(bot, False), 'throttle')
        limited = ExtractorError("[youtube] abcdefghijk: This content isn't available, try again later. The current session has been rate-limited", expected=True)
        self.assertEqual(classify_error(limited, False), 'throttle')

    def test_403_first_skips_second_throttles(self):
        self.assertEqual(classify_error(HTTPError(403), False), 'skip')
        self.assertEqual(classify_error(HTTPError(403), True), 'throttle')
        nested = ExtractorError('Unable to download video data', cause=HTTPError(403))
        self.assertEqual(classify_error(nested, False), 'skip')

    def test_unavailable(self):
        members = ExtractorError('[youtube] abcdefghijk: Join this channel to get access to members-only content like this video, and other exclusive perks.', expected=True)
        private = ExtractorError('[youtube] abcdefghijk: Private video. Sign in if you\'ve been granted access to this video', expected=True)
        self.assertEqual(classify_error(members, False), 'unavailable')
        self.assertEqual(classify_error(private, False), 'unavailable')
        self.assertEqual(classify_error(GeoRestrictedError('The uploader has not made this video available in your country'), False), 'unavailable')

    def test_not_expected_or_network_is_other(self):
        self.assertEqual(classify_error(ExtractorError('[youtube] abcdefghijk: Private video', expected=False), False), 'other')
        timeout = ExtractorError('[youtube] abcdefghijk: Unable to download webpage: The read operation timed out')
        self.assertEqual(classify_error(timeout, False), 'other')


if __name__ == '__main__':
    unittest.main()
