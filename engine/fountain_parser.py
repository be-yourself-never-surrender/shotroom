#!/usr/bin/env python3
"""Shotroom Fountain Screenplay Parser & NLE Timeline Interchange Engine.

Parses standard Fountain screenplays into structured Shotroom scenes, characters,
and duration-budgeted shot lists, and exports Shotroom projects to:
  1. CMX 3600 Edit Decision List (.edl) for DaVinci Resolve / Premiere Pro / Avid
  2. Academy Software Foundation OpenTimelineIO (.otio) JSON schema
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

SCENE_HEADING_RE = re.compile(
    r"^(INT\.|EXT\.|INT\./EXT\.|I/E\.|EST\.)\s+(.+?)(?:\s+-\s+(.+))?$",
    re.IGNORECASE,
)
CHARACTER_CUE_RE = re.compile(r"^([A-Z][A-Z0-9 .'\-]{1,32})(?:\s*\([^)]+\))?$")
TRANSITION_RE = re.compile(r"^[A-Z0-9 ]+TO:$")


@dataclass
class DialogueBeat:
    speaker: str
    parenthetical: str = ""
    line: str = ""


@dataclass
class ParsedScene:
    scene_number: int
    heading: str
    location: str
    time_of_day: str
    is_interior: bool
    actions: list[str] = field(default_factory=list)
    dialogues: list[DialogueBeat] = field(default_factory=list)
    characters: list[str] = field(default_factory=list)
    estimated_seconds: float = 6.0


@dataclass
class ParsedScreenplay:
    title: str
    scenes: list[ParsedScene]
    characters: list[str]
    locations: list[str]
    total_estimated_seconds: float


def format_smpte_timecode(seconds: float, fps: int = 24) -> str:
    """Convert floating seconds to non-drop-frame SMPTE HH:MM:SS:FF timecode."""
    safe_fps = max(1, int(fps))
    total_frames = max(0, int(round(seconds * safe_fps)))
    ff = total_frames % safe_fps
    total_sec = total_frames // safe_fps
    ss = total_sec % 60
    mm = (total_sec // 60) % 60
    hh = total_sec // 3600
    return f"{hh:02d}:{mm:02d}:{ss:02d}:{ff:02d}"


def parse_fountain_script(
    script_text: str,
    target_duration_seconds: float | None = None,
) -> ParsedScreenplay:
    """Parse a Fountain screenplay into scenes, character lists, and duration budgets."""
    lines = script_text.replace("\r\n", "\n").split("\n")
    title = "UNTITLED PROJECT"
    scenes: list[ParsedScene] = []
    current_scene: ParsedScene | None = None
    active_speaker: str | None = None
    active_paren = ""

    for raw in lines:
        line = raw.strip()
        if not line:
            active_speaker = None
            active_paren = ""
            continue

        if line.lower().startswith("title:"):
            parsed_title = line.split(":", 1)[1].strip()
            if parsed_title:
                title = parsed_title
            continue

        if re.match(r"^(credit|author|draft date|contact|notes):", line, re.IGNORECASE):
            continue

        heading_match = SCENE_HEADING_RE.match(line)
        if heading_match:
            prefix = heading_match.group(1).upper()
            location = heading_match.group(2).strip().upper()
            tod = (heading_match.group(3) or "DAY").strip().upper()
            current_scene = ParsedScene(
                scene_number=len(scenes) + 1,
                heading=line.upper(),
                location=location,
                time_of_day=tod,
                is_interior=prefix.startswith("INT"),
            )
            scenes.append(current_scene)
            active_speaker = None
            active_paren = ""
            continue

        if TRANSITION_RE.match(line):
            active_speaker = None
            continue

        if current_scene is None:
            current_scene = ParsedScene(
                scene_number=1,
                heading="INT. STUDIO STAGE - DAY",
                location="STUDIO STAGE",
                time_of_day="DAY",
                is_interior=True,
            )
            scenes.append(current_scene)

        cue_match = CHARACTER_CUE_RE.match(line)
        if (
            cue_match
            and active_speaker is None
            and len(line.split()) <= 4
            and not line.endswith(".")
            and not line.startswith("FADE ")
        ):
            active_speaker = cue_match.group(1).strip()
            if active_speaker not in current_scene.characters:
                current_scene.characters.append(active_speaker)
            continue

        if active_speaker:
            if line.startswith("(") and line.endswith(")"):
                active_paren = line[1:-1].strip()
            else:
                current_scene.dialogues.append(
                    DialogueBeat(
                        speaker=active_speaker,
                        parenthetical=active_paren,
                        line=line,
                    )
                )
                active_paren = ""
            continue

        current_scene.actions.append(line)

    # Estimate natural duration from word count (~2.4 spoken words/sec + action beats)
    for sc in scenes:
        spoken_words = sum(len(d.line.split()) for d in sc.dialogues)
        action_words = sum(len(a.split()) for a in sc.actions)
        raw_sec = max(3.5, (spoken_words / 2.4) + (action_words * 0.14) + 1.5)
        sc.estimated_seconds = round(raw_sec, 2)

    raw_total = sum(sc.estimated_seconds for sc in scenes) or 1.0
    if target_duration_seconds and target_duration_seconds > 0 and scenes:
        scale = float(target_duration_seconds) / raw_total
        for sc in scenes:
            sc.estimated_seconds = round(max(1.5, sc.estimated_seconds * scale), 2)

    all_chars: list[str] = []
    all_locs: list[str] = []
    for sc in scenes:
        if sc.location not in all_locs:
            all_locs.append(sc.location)
        for ch in sc.characters:
            if ch not in all_chars:
                all_chars.append(ch)

    total_est = round(sum(sc.estimated_seconds for sc in scenes), 2)
    return ParsedScreenplay(
        title=title,
        scenes=scenes,
        characters=all_chars,
        locations=all_locs,
        total_estimated_seconds=total_est,
    )


def export_cmx3600_edl(project: dict[str, Any]) -> str:
    """Export a Shotroom project dictionary to a CMX 3600 Edit Decision List (.edl)."""
    look = project.get("bible", {}).get("look", {})
    fps = int(look.get("fps") or 24)
    title = re.sub(r"[^A-Z0-9 _-]", "", str(project.get("title") or "SHOTROOM").upper())[:64]

    lines = [
        f"TITLE: {title}",
        "FCM: NON-DROP FRAME",
        "",
    ]

    record_cursor = 3600.0  # Standard 01:00:00:00 broadcast master start
    shots = project.get("shots") or []

    for idx, shot in enumerate(shots):
        event_num = f"{idx + 1:03d}"
        code = str(shot.get("code") or f"S{idx + 1:02d}")
        reel = re.sub(r"[^A-Z0-9]", "", code.upper()).ljust(8)[:8]
        duration = max(0.5, float(shot.get("duration") or 4.0))

        src_in = format_smpte_timecode(0.0, fps)
        src_out = format_smpte_timecode(duration, fps)
        rec_in = format_smpte_timecode(record_cursor, fps)
        rec_out = format_smpte_timecode(record_cursor + duration, fps)

        transition = str(shot.get("transition") or "cut")
        if transition == "dissolve" and idx > 0:
            trans_field = f"D    {int(round(fps * 0.5)):03d}"
        else:
            trans_field = "C        "

        clip_slug = re.sub(r"[^a-zA-Z0-9_-]", "_", str(shot.get("title") or "SHOT"))
        lines.append(
            f"{event_num}  {reel} V     {trans_field} {src_in} {src_out} {rec_in} {rec_out}"
        )
        lines.append(f"* FROM CLIP NAME: {code}_{clip_slug}")

        grade = shot.get("grade") or {}
        lut = str(grade.get("lut") or "neutral")
        if lut != "neutral":
            rate = float(shot.get("playbackRate") or 1.0)
            motion = str(shot.get("cameraMotion") or "static")
            lines.append(
                f"* COMMENT: SHOTROOM LUT={lut} MOTION={motion} SPEED={rate:.2f}x"
            )

        voice = shot.get("voice") or {}
        vo_text = str(voice.get("text") or "").strip()
        if vo_text:
            speaker = str(voice.get("speakerName") or "VO")
            lines.append(f"* COMMENT: DIALOGUE ({speaker}): {vo_text[:110]}")

        lines.append("")
        record_cursor += duration

    return "\n".join(lines)


def export_opentimelineio(project: dict[str, Any]) -> dict[str, Any]:
    """Export a Shotroom project dictionary to ASWF OpenTimelineIO (.otio) JSON format."""
    look = project.get("bible", {}).get("look", {})
    fps = float(look.get("fps") or 24)
    shots = project.get("shots") or []

    def rational_time(sec: float) -> dict[str, Any]:
        return {
            "OTIO_SCHEMA": "RationalTime.1",
            "rate": fps,
            "value": round(sec * fps, 3),
        }

    def time_range(start_sec: float, dur_sec: float) -> dict[str, Any]:
        return {
            "OTIO_SCHEMA": "TimeRange.1",
            "start_time": rational_time(start_sec),
            "duration": rational_time(dur_sec),
        }

    v1_children: list[dict[str, Any]] = []
    a1_children: list[dict[str, Any]] = []

    for idx, shot in enumerate(shots):
        code = str(shot.get("code") or f"S{idx + 1:02d}")
        title = str(shot.get("title") or f"Shot {idx + 1}")
        dur = max(0.5, float(shot.get("duration") or 4.0))
        transition = str(shot.get("transition") or "cut")

        if transition == "dissolve" and idx > 0:
            half = round(fps * 0.25)
            v1_children.append(
                {
                    "OTIO_SCHEMA": "Transition.1",
                    "name": f"Dissolve_{code}",
                    "transition_type": "SMPTE_Dissolve",
                    "in_offset": {"OTIO_SCHEMA": "RationalTime.1", "rate": fps, "value": half},
                    "out_offset": {"OTIO_SCHEMA": "RationalTime.1", "rate": fps, "value": half},
                }
            )

        v1_children.append(
            {
                "OTIO_SCHEMA": "Clip.2",
                "name": f"{code} - {title}",
                "source_range": time_range(0.0, dur),
                "media_reference": {
                    "OTIO_SCHEMA": "ExternalReference.1",
                    "target_url": str(shot.get("mediaUrl") or "")[:256],
                    "available_range": time_range(0.0, dur),
                },
                "metadata": {
                    "shotroom": {
                        "code": code,
                        "shotType": shot.get("shotType", "Medium"),
                        "cameraMotion": shot.get("cameraMotion", "static"),
                        "lut": (shot.get("grade") or {}).get("lut", "neutral"),
                        "playbackRate": shot.get("playbackRate", 1.0),
                        "seed": shot.get("seed", 0),
                    }
                },
            }
        )

        voice = shot.get("voice") or {}
        if str(voice.get("text") or "").strip() or voice.get("audioUrl"):
            a1_children.append(
                {
                    "OTIO_SCHEMA": "Clip.2",
                    "name": f"VO_{code}_{voice.get('speakerName', 'Speaker')}",
                    "source_range": time_range(0.0, dur),
                    "metadata": {
                        "shotroom": {
                            "speaker": voice.get("speakerName", ""),
                            "text": voice.get("text", ""),
                        }
                    },
                }
            )
        else:
            a1_children.append(
                {
                    "OTIO_SCHEMA": "Gap.1",
                    "name": f"Gap_{code}",
                    "source_range": time_range(0.0, dur),
                }
            )

    return {
        "OTIO_SCHEMA": "Timeline.1",
        "name": str(project.get("title") or "UNTITLED PROJECT"),
        "global_start_time": rational_time(3600.0),
        "metadata": {
            "shotroom": {
                "aspectRatio": look.get("aspectRatio", "16:9"),
                "cameraSpec": look.get("cameraSpec", "ARRI Alexa Mini LF"),
                "lensSpec": look.get("lensSpec", "35mm Anamorphic"),
                "engineVersion": "2.0.0",
            }
        },
        "tracks": {
            "OTIO_SCHEMA": "Stack.1",
            "name": "tracks",
            "children": [
                {
                    "OTIO_SCHEMA": "Track.1",
                    "name": "V1 Video",
                    "kind": "Video",
                    "children": v1_children,
                },
                {
                    "OTIO_SCHEMA": "Track.1",
                    "name": "A1 Voice",
                    "kind": "Audio",
                    "children": a1_children,
                },
            ],
        },
    }


def export_fcpxml(project: dict[str, Any]) -> str:
    """Export a Shotroom project to Final Cut Pro / DaVinci Resolve FCPXML 1.10."""
    look = project.get("bible", {}).get("look", {})
    fps = int(look.get("fps") or 24)
    ratio = str(look.get("aspectRatio") or "16:9")
    width, height = (1080, 1920) if ratio == "9:16" else (1920, 1080)
    title = str(project.get("title") or "SHOTROOM PROJECT").replace("&", "&amp;").replace('"', "&quot;")
    shots = project.get("shots") or []

    frame_dur = f"100/{fps * 100}s"
    total_frames = sum(max(1, int(round(float(s.get("duration") or 4.0) * fps))) for s in shots)
    seq_dur = f"{total_frames * 100}/{fps * 100}s"

    asset_lines: list[str] = []
    clip_lines: list[str] = []
    offset_frames = 0

    for idx, shot in enumerate(shots):
        code = str(shot.get("code") or f"SH{idx + 1:02d}")
        name = str(shot.get("title") or code).replace("&", "&amp;").replace('"', "&quot;")
        frames = max(1, int(round(float(shot.get("duration") or 4.0) * fps)))
        dur_str = f"{frames * 100}/{fps * 100}s"
        off_str = f"{offset_frames * 100}/{fps * 100}s"
        rid = f"r{idx + 2}"
        asset_lines.append(
            f'    <asset id="{rid}" name="{code}_{name}" start="0s" duration="{dur_str}" hasVideo="1" format="r1" />'
        )
        clip_lines.append(
            f'            <asset-clip ref="{rid}" offset="{off_str}" name="{code} - {name}" start="0s" duration="{dur_str}" />'
        )
        offset_frames += frames

    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        "<!DOCTYPE fcpxml>",
        '<fcpxml version="1.10">',
        "  <resources>",
        f'    <format id="r1" name="FFVideoFormat{height}p{fps}" frameDuration="{frame_dur}" width="{width}" height="{height}" />',
        *asset_lines,
        "  </resources>",
        "  <library>",
        f'    <event name="{title}">',
        f'      <project name="{title}">',
        f'        <sequence format="r1" duration="{seq_dur}" tcStart="3600s" tcFormat="NDF">',
        "          <spine>",
        *clip_lines,
        "          </spine>",
        "        </sequence>",
        "      </project>",
        "    </event>",
        "  </library>",
        "</fcpxml>",
    ]
    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Shotroom Fountain parser & DaVinci Resolve EDL/OTIO exporter."
    )
    parser.add_argument("input_path", type=Path, help="Path to .fountain or .shotroom.json file")
    parser.add_argument("--edl", type=Path, help="Write CMX 3600 .edl output path")
    parser.add_argument("--otio", type=Path, help="Write OpenTimelineIO .otio output path")
    parser.add_argument("--duration", type=float, default=None, help="Target duration in seconds")
    args = parser.parse_args(argv)

    if not args.input_path.exists():
        print(f"[shotroom-engine] File not found: {args.input_path}", file=sys.stderr)
        return 1

    raw_text = args.input_path.read_text(encoding="utf-8")

    if args.input_path.suffix.lower() == ".json":
        project = json.loads(raw_text)
        if args.edl:
            args.edl.write_text(export_cmx3600_edl(project), encoding="utf-8")
            print(f"[shotroom-engine] Wrote CMX 3600 EDL -> {args.edl}")
        if args.otio:
            args.otio.write_text(
                json.dumps(export_opentimelineio(project), indent=2),
                encoding="utf-8",
            )
            print(f"[shotroom-engine] Wrote OpenTimelineIO -> {args.otio}")
        if not args.edl and not args.otio:
            print(export_cmx3600_edl(project))
        return 0

    parsed = parse_fountain_script(raw_text, target_duration_seconds=args.duration)
    print(json.dumps(asdict(parsed), indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
