"""Unit tests for the Shotroom Python 3 Cinema Studio Engine."""

from __future__ import annotations

import unittest
from pathlib import Path

from engine.fountain_parser import (
    export_cmx3600_edl,
    export_opentimelineio,
    format_smpte_timecode,
    parse_fountain_script,
)
from engine.mastering import (
    build_contact_sheet_command,
    build_loudness_filter,
    build_master_command,
)
from engine.shotroom_server import is_safe_upstream_url, sanitize_project_id


SAMPLE_FOUNTAIN = """Title: SIGNAL AT ZERO

INT. OBSERVATORY LAB - NIGHT

Rain taps against tall curved glass. A monitor blinks amber.

SORA
(quietly)
The signal came back three minutes early.

EXT. ROOFTOP HELIPAD - NIGHT

Wind whips across the wet concrete pad.

DARIUS
Then we only have one window left.
"""

SAMPLE_PROJECT = {
    "title": "Signal At Zero",
    "bible": {
        "look": {
            "fps": 24,
            "aspectRatio": "16:9",
            "cameraSpec": "ARRI Alexa Mini LF",
            "lensSpec": "35mm Anamorphic",
        }
    },
    "shots": [
        {
            "code": "S01",
            "title": "Observatory Wide",
            "duration": 4.0,
            "transition": "cut",
            "shotType": "Wide",
            "cameraMotion": "push-in",
            "playbackRate": 1.0,
            "seed": 112233,
            "grade": {"lut": "kodak-2383"},
            "voice": {"speakerName": "SORA", "text": "The signal came back."},
        },
        {
            "code": "S02",
            "title": "Rooftop Cut",
            "duration": 3.5,
            "transition": "dissolve",
            "shotType": "Close-Up",
            "cameraMotion": "handheld",
            "playbackRate": 1.25,
            "seed": 445566,
            "grade": {"lut": "neutral"},
            "voice": {"speakerName": "", "text": ""},
        },
    ],
}


class TestFountainAndInterchange(unittest.TestCase):
    def test_smpte_timecode_conversion(self) -> None:
        self.assertEqual(format_smpte_timecode(0, 24), "00:00:00:00")
        self.assertEqual(format_smpte_timecode(3600 + 65.5, 24), "01:01:05:12")
        self.assertEqual(format_smpte_timecode(10.5, 30), "00:00:10:15")

    def test_parse_fountain_and_unlimited_duration_scaling(self) -> None:
        parsed = parse_fountain_script(SAMPLE_FOUNTAIN, target_duration_seconds=1800)
        self.assertEqual(parsed.title, "SIGNAL AT ZERO")
        self.assertEqual(len(parsed.scenes), 2)
        self.assertEqual(parsed.characters, ["SORA", "DARIUS"])
        self.assertEqual(parsed.locations, ["OBSERVATORY LAB", "ROOFTOP HELIPAD"])
        self.assertAlmostEqual(parsed.total_estimated_seconds, 1800.0, delta=1.0)

    def test_cmx3600_edl_output(self) -> None:
        edl = export_cmx3600_edl(SAMPLE_PROJECT)
        self.assertIn("TITLE: SIGNAL AT ZERO", edl)
        self.assertIn("FCM: NON-DROP FRAME", edl)
        self.assertIn("001  S01      V     C         00:00:00:00 00:00:04:00 01:00:00:00 01:00:04:00", edl)
        self.assertIn("002  S02      V     D    012 00:00:00:00 00:00:03:12 01:00:04:00 01:00:07:12", edl)
        self.assertIn("SHOTROOM LUT=kodak-2383", edl)

    def test_opentimelineio_schema(self) -> None:
        otio = export_opentimelineio(SAMPLE_PROJECT)
        self.assertEqual(otio["OTIO_SCHEMA"], "Timeline.1")
        tracks = otio["tracks"]["children"]
        self.assertEqual(len(tracks), 2)
        v1 = tracks[0]["children"]
        # S01 Clip + Dissolve Transition + S02 Clip = 3 children
        self.assertEqual(len(v1), 3)
        self.assertEqual(v1[1]["OTIO_SCHEMA"], "Transition.1")
        self.assertEqual(v1[1]["transition_type"], "SMPTE_Dissolve")


class TestMasteringCommands(unittest.TestCase):
    def test_prores_422_hq_command(self) -> None:
        cmd, out = build_master_command(Path("cut.mp4"), "prores-422-hq")
        self.assertEqual(out.name, "cut_prores-422-hq.mov")
        self.assertIn("prores_ks", cmd)
        self.assertIn("yuv422p10le", cmd)
        self.assertNotIn("-af", cmd)

    def test_tiktok_vertical_with_lufs(self) -> None:
        cmd, out = build_master_command(Path("ugc.mp4"), "tiktok-9x16")
        self.assertEqual(out.suffix, ".mp4")
        self.assertIn("-af", cmd)
        self.assertIn(build_loudness_filter(-14.0), cmd)

    def test_unknown_profile_raises(self) -> None:
        with self.assertRaises(ValueError):
            build_master_command(Path("a.mp4"), "nonexistent-codec")

    def test_contact_sheet_command(self) -> None:
        cmd, out = build_contact_sheet_command(Path("film.mp4"), cols=4, rows=3)
        self.assertEqual(out.name, "film_contact_sheet.jpg")
        self.assertIn("tile=4x3:padding=6:margin=10:color=#0B0D12", " ".join(cmd))


class TestProxySecurity(unittest.TestCase):
    def test_ssrf_guard(self) -> None:
        self.assertFalse(is_safe_upstream_url("http://169.254.169.254/latest/meta-data")[0])
        self.assertFalse(is_safe_upstream_url("http://127.0.0.1:8080/api")[0])
        self.assertFalse(is_safe_upstream_url("http://10.0.0.5/internal")[0])
        self.assertFalse(is_safe_upstream_url("file:///etc/passwd")[0])
        self.assertTrue(is_safe_upstream_url("http://127.0.0.1:11434/api/chat", allow_local_ai=True)[0])
        self.assertTrue(is_safe_upstream_url("https://api.openai.com/v1/chat/completions")[0])

    def test_project_id_sanitizer(self) -> None:
        self.assertEqual(sanitize_project_id("../../etc/passwd"), "etcpasswd")
        self.assertEqual(sanitize_project_id("ugc_campaign-01"), "ugc_campaign-01")


if __name__ == "__main__":
    unittest.main()
