#!/usr/bin/env python3
"""Shotroom Subtitle & CapCut/TikTok Word-by-Word Karaoke Engine.

Exports Shotroom project captions into:
  - SubRip (.srt) for YouTube, Premiere Pro, DaVinci Resolve
  - WebVTT (.vtt) for HTML5 video players
  - Advanced SubStation Alpha (.ass) with \\kf word-by-word karaoke timing tags
    for high-impact 9:16 TikTok Shop / Shopee Video / Reels FFmpeg burn-in.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any


def _fmt_srt(seconds: float) -> str:
    ms_total = max(0, int(round(seconds * 1000)))
    ms = ms_total % 1000
    sec_total = ms_total // 1000
    ss = sec_total % 60
    mm = (sec_total // 60) % 60
    hh = sec_total // 3600
    return f"{hh:02d}:{mm:02d}:{ss:02d},{ms:03d}"


def _fmt_vtt(seconds: float) -> str:
    return _fmt_srt(seconds).replace(",", ".")


def _fmt_ass(seconds: float) -> str:
    cs_total = max(0, int(round(seconds * 100)))
    cs = cs_total % 100
    sec_total = cs_total // 100
    ss = sec_total % 60
    mm = (sec_total // 60) % 60
    hh = sec_total // 3600
    return f"{hh:d}:{mm:02d}:{ss:02d}.{cs:02d}"


def _hex_to_ass_bgr(hex_color: str, fallback: str = "&H004DE4FF") -> str:
    cleaned = hex_color.strip().lstrip("#")
    if len(cleaned) != 6:
        return fallback
    r, g, b = cleaned[0:2], cleaned[2:4], cleaned[4:6]
    return f"&H00{b.upper()}{g.upper()}{r.upper()}"


def export_srt(project: dict[str, Any]) -> str:
    """Export project shots to standard SubRip (.srt) format."""
    cursor = 0.0
    blocks: list[str] = []
    idx = 1
    for shot in project.get("shots") or []:
        dur = max(0.5, float(shot.get("duration") or 4.0))
        text = str(shot.get("subtitle") or "").strip()
        if text:
            blocks.append(f"{idx}\n{_fmt_srt(cursor)} --> {_fmt_srt(cursor + dur)}\n{text}\n")
            idx += 1
        cursor += dur
    return "\n".join(blocks)


def export_webvtt(project: dict[str, Any]) -> str:
    """Export project shots to WebVTT (.vtt) format."""
    cursor = 0.0
    blocks: list[str] = ["WEBVTT", ""]
    for shot in project.get("shots") or []:
        dur = max(0.5, float(shot.get("duration") or 4.0))
        text = str(shot.get("subtitle") or "").strip()
        if text:
            blocks.append(f"{_fmt_vtt(cursor)} --> {_fmt_vtt(cursor + dur)}\n{text}\n")
        cursor += dur
    return "\n".join(blocks)


def export_ass_karaoke(
    project: dict[str, Any],
    *,
    play_res_x: int = 1080,
    play_res_y: int = 1920,
    words_per_page: int = 4,
) -> str:
    """Export CapCut/TikTok-style word-by-word karaoke captions as ASS (.ass) for FFmpeg."""
    caption_style = project.get("captionStyle") or {}
    look = project.get("bible", {}).get("look", {})
    ratio = str(look.get("aspectRatio") or "16:9")

    if ratio == "16:9" and play_res_x == 1080 and play_res_y == 1920:
        play_res_x, play_res_y = 1920, 1080
        words_per_page = max(words_per_page, 7)

    highlight_hex = str(caption_style.get("highlightColor") or "#FFE44D")
    highlight_ass = _hex_to_ass_bgr(highlight_hex)
    position = str(caption_style.get("position") or "bottom")
    alignment = 8 if position == "top" else (5 if position == "middle" else 2)
    margin_v = 260 if ratio == "9:16" else 72
    font_size = int(caption_style.get("fontSize") or 22) * (3 if ratio == "9:16" else 2)

    header = [
        "[Script Info]",
        f"Title: {project.get('title') or 'Shotroom Captions'}",
        "ScriptType: v4.00+",
        f"PlayResX: {play_res_x}",
        f"PlayResY: {play_res_y}",
        "WrapStyle: 2",
        "ScaledBorderAndShadow: yes",
        "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, "
        "Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, "
        "Alignment, MarginL, MarginR, MarginV, Encoding",
        f"Style: Karaoke,Inter,{font_size},{highlight_ass},&H00FFFFFF,&H00000000,&H80000000,"
        f"-1,0,0,0,100,100,0,0,1,4,2,{alignment},64,64,{margin_v},1",
        "",
        "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ]

    events: list[str] = []
    cursor = 0.0

    for shot in project.get("shots") or []:
        dur = max(0.5, float(shot.get("duration") or 4.0))
        subtitle = str(shot.get("subtitle") or "").strip()
        if not subtitle:
            cursor += dur
            continue

        words = subtitle.split()
        pages = [
            words[i : i + max(1, words_per_page)]
            for i in range(0, len(words), max(1, words_per_page))
        ]
        total_words = max(1, len(words))
        page_cursor = cursor

        for page in pages:
            page_dur = dur * (len(page) / total_words)
            word_cs = max(8, int(round((page_dur * 100.0) / max(1, len(page)))))
            karaoke_tokens = " ".join(f"{{\\kf{word_cs}}}{w}" for w in page)
            events.append(
                f"Dialogue: 0,{_fmt_ass(page_cursor)},{_fmt_ass(page_cursor + page_dur)},"
                f"Karaoke,,0,0,0,,{karaoke_tokens}"
            )
            page_cursor += page_dur

        cursor += dur

    return "\n".join(header + events) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Export Shotroom subtitles (.srt, .vtt, .ass karaoke).")
    parser.add_argument("project_json", type=Path)
    parser.add_argument("--format", choices=["srt", "vtt", "ass"], default="ass")
    parser.add_argument("-o", "--output", type=Path, default=None)
    args = parser.parse_args(argv)

    if not args.project_json.exists():
        print(f"[subtitle-engine] Not found: {args.project_json}", file=sys.stderr)
        return 1

    project = json.loads(args.project_json.read_text(encoding="utf-8"))
    if args.format == "srt":
        out_text = export_srt(project)
    elif args.format == "vtt":
        out_text = export_webvtt(project)
    else:
        out_text = export_ass_karaoke(project)

    if args.output:
        args.output.write_text(out_text, encoding="utf-8")
        print(f"[subtitle-engine] Wrote {args.format.upper()} -> {args.output}")
    else:
        print(out_text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
