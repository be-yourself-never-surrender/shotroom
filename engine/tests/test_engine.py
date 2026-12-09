"""Unit tests for the Shotroom Python 3 Cinema Studio Engine."""

from __future__ import annotations

import unittest
from pathlib import Path

from engine.ai_router import build_openai_chat_request, estimate_production_budget
from engine.comfyui_compiler import (
    compile_flux_still_workflow,
    compile_region_inpaint_workflow,
    compile_video_i2v_workflow,
)
from engine.continuity_auditor import audit_project_continuity, format_qc_markdown
from engine.fountain_parser import (
    export_cmx3600_edl,
    export_fcpxml,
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
from engine.subtitle_engine import export_ass_karaoke, export_srt, export_webvtt
from engine.ugc_campaign import build_ab_hooks, compile_ugc_project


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
    "bgm": {"preset": "noir-synth", "muted": False, "autoDucking": True},
    "bible": {
        "characters": [
            {
                "id": "c1",
                "handle": "@sora",
                "name": "Sora",
                "visualDna": "Focused astrophysicist, sharp eyes",
                "wardrobe": "Charcoal rain parka",
                "distinguishingMarks": "Silver wristwatch",
                "lockedSeed": 442100,
                "referenceImageUrl": "data:image/jpeg;base64,sora",
            }
        ],
        "props": [
            {
                "id": "p1",
                "handle": "#beacon",
                "name": "Signal Beacon",
                "description": "Matte titanium handheld receiver",
                "material": "Anodized titanium",
            }
        ],
        "locations": [
            {
                "id": "l1",
                "handle": "@obs-lab",
                "name": "INT. OBSERVATORY LAB - NIGHT",
                "description": "Curved wet glass control room",
                "lighting": "Amber console glow + rain blue rim",
            }
        ],
        "look": {
            "fps": 24,
            "aspectRatio": "16:9",
            "cameraSpec": "ARRI Alexa Mini LF",
            "lensSpec": "35mm Anamorphic",
            "stylePrefix": "35mm live-action cinema",
        },
    },
    "shots": [
        {
            "code": "S01",
            "sceneNumber": 1,
            "title": "Observatory Wide",
            "duration": 4.0,
            "transition": "cut",
            "shotType": "Wide",
            "cameraMotion": "push-in",
            "actionPrompt": "@sora inspects #beacon beside curved rain glass.",
            "characterIds": ["c1"],
            "propIds": ["p1"],
            "locationId": "l1",
            "playbackRate": 1.0,
            "seed": 112233,
            "grade": {"lut": "kodak-2383"},
            "voice": {"speakerName": "SORA", "text": "The signal came back."},
            "subtitle": "The signal came back early.",
            "annotations": [],
        },
        {
            "code": "S02",
            "sceneNumber": 1,
            "title": "Rooftop Cut",
            "duration": 3.5,
            "transition": "dissolve",
            "shotType": "Close-Up",
            "cameraMotion": "handheld",
            "actionPrompt": "Close-up of #beacon blinking amber.",
            "characterIds": [],
            "propIds": ["p1"],
            "locationId": "l1",
            "playbackRate": 1.25,
            "seed": 445566,
            "grade": {"lut": "neutral"},
            "voice": {"speakerName": "", "text": ""},
            "subtitle": "One window left tonight.",
            "annotations": [],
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
        self.assertEqual(len(v1), 3)
        self.assertEqual(v1[1]["OTIO_SCHEMA"], "Transition.1")
        self.assertEqual(v1[1]["transition_type"], "SMPTE_Dissolve")

    def test_fcpxml_110_export(self) -> None:
        xml = export_fcpxml(SAMPLE_PROJECT)
        self.assertIn('<fcpxml version="1.10">', xml)
        self.assertIn('<asset-clip ref="r2"', xml)
        self.assertIn('tcStart="3600s"', xml)


class TestComfyUICompiler(unittest.TestCase):
    def test_flux_still_workflow_with_ipadapter(self) -> None:
        graph = compile_flux_still_workflow(SAMPLE_PROJECT["shots"][0], SAMPLE_PROJECT["bible"])
        nodes = graph["prompt"]
        self.assertEqual(nodes["5"]["inputs"]["seed"], 112233)
        self.assertIn("9", nodes)
        self.assertEqual(nodes["9"]["class_type"], "IPAdapterApply")
        self.assertIn("Signal Beacon", nodes["2"]["inputs"]["text"])

    def test_region_inpaint_workflow(self) -> None:
        graph = compile_region_inpaint_workflow(
            SAMPLE_PROJECT["shots"][0],
            SAMPLE_PROJECT["bible"],
            {"x": 0.2, "y": 0.1, "w": 0.3, "h": 0.3},
            "Add rain droplets on collar",
        )
        nodes = graph["prompt"]
        self.assertEqual(nodes["4"]["class_type"], "VAEEncodeForInpaint")
        self.assertIn("Add rain droplets on collar", nodes["5"]["inputs"]["text"])

    def test_wan_i2v_workflow(self) -> None:
        graph = compile_video_i2v_workflow(SAMPLE_PROJECT["shots"][0], SAMPLE_PROJECT["bible"])
        nodes = graph["prompt"]
        self.assertEqual(nodes["3"]["class_type"], "WanImageToVideo")
        self.assertEqual(nodes["3"]["inputs"]["length"], 96)


class TestContinuityQcAndSubtitles(unittest.TestCase):
    def test_clean_project_passes_qc(self) -> None:
        report = audit_project_continuity(SAMPLE_PROJECT)
        self.assertTrue(report.pass_broadcast_qc)
        self.assertEqual(report.overall_score, 100)
        md = format_qc_markdown(report)
        self.assertIn("PASS (100/100)", md)

    def test_qc_catches_open_revision_and_unlinked_char(self) -> None:
        broken = {
            **SAMPLE_PROJECT,
            "shots": [
                {
                    **SAMPLE_PROJECT["shots"][0],
                    "characterIds": [],
                    "annotations": [{"index": 1, "status": "open", "comment": "Fix hand"}],
                }
            ],
        }
        report = audit_project_continuity(broken)
        self.assertFalse(report.pass_broadcast_qc)
        self.assertEqual(report.metrics["openAnnotations"], 1)
        self.assertEqual(report.metrics["unlinkedCharacterMentions"], 1)

    def test_srt_vtt_and_ass_karaoke_exports(self) -> None:
        srt = export_srt(SAMPLE_PROJECT)
        vtt = export_webvtt(SAMPLE_PROJECT)
        ass = export_ass_karaoke(SAMPLE_PROJECT)
        self.assertIn("00:00:00,000 --> 00:00:04,000", srt)
        self.assertTrue(vtt.startswith("WEBVTT"))
        self.assertIn("[V4+ Styles]", ass)
        self.assertIn("{\\kf", ass)


class TestAiRouterAndUgcBatch(unittest.TestCase):
    def test_budget_estimator_scales_for_feature_length(self) -> None:
        est_30s = estimate_production_budget(30)
        est_30m = estimate_production_budget(1800)
        self.assertEqual(est_30m["estimatedShots"], 360)
        self.assertGreater(est_30m["estimatedTotalUsd"], est_30s["estimatedTotalUsd"] * 20)

    def test_9router_openai_request_builder(self) -> None:
        url, headers, payload = build_openai_chat_request(
            base_url="https://api.9router.com/v1",
            api_key="sk-test",
            model="gpt-4.1",
            system_prompt="Director",
            user_prompt="Write scene",
        )
        self.assertEqual(url, "https://api.9router.com/v1/chat/completions")
        self.assertEqual(headers["Authorization"], "Bearer sk-test")
        self.assertEqual(payload["model"], "gpt-4.1")

    def test_ugc_campaign_compiler(self) -> None:
        hooks = build_ab_hooks("Glow Serum", "kulit kusam", "id")
        self.assertEqual(len(hooks), 3)
        proj = compile_ugc_project(
            {
                "productName": "Glow Serum 30ml",
                "brandName": "Lumina",
                "framework": "pas",
                "language": "id",
                "durationSeconds": 30,
                "pricePromo": "DISKON 50% HARI INI",
            }
        )
        self.assertEqual(proj["bible"]["look"]["aspectRatio"], "9:16")
        self.assertEqual(len(proj["shots"]), 5)
        self.assertTrue(proj["captionStyle"]["karaokeHighlight"])
        self.assertTrue(proj["bgm"]["autoDucking"])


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
