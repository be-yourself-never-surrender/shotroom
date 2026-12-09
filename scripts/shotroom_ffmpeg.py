#!/usr/bin/env python3
"""
Shotroom Broadcast Mastering Companion (FFmpeg CLI Wrapper).

Converts browser-exported Shotroom .mp4 / .webm renders into cinema mastering
formats (Apple ProRes 422 HQ, H.265 10-bit, or TikTok/Shopee 9:16 high-bitrate H.264)
with optional .srt subtitle burn-in and EBU R128 loudness normalization (-14 LUFS).

Usage:
    python3 scripts/shotroom_ffmpeg.py input.mp4 --preset prores422 --output master.mov
    python3 scripts/shotroom_ffmpeg.py input.mp4 --preset social916 --srt captions.srt
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
from pathlib import Path

PRESETS = {
    "prores422": {
        "ext": ".mov",
        "video": ["-c:v", "prores_ks", "-profile:v", "3", "-pix_fmt", "yuv422p10le"],
        "audio": ["-c:a", "pcm_s24le", "-ar", "48000"],
    },
    "hevc10": {
        "ext": ".mp4",
        "video": ["-c:v", "libx265", "-crf", "18", "-pix_fmt", "yuv420p10le", "-tag:v", "hvc1"],
        "audio": ["-c:a", "aac", "-b:a", "192k", "-ar", "48000"],
    },
    "social916": {
        "ext": ".mp4",
        "video": [
            "-c:v",
            "libx264",
            "-preset",
            "slow",
            "-crf",
            "17",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
        ],
        "audio": ["-c:a", "aac", "-b:a", "192k", "-ar", "48000"],
    },
}


def build_command(
    input_path: Path,
    output_path: Path,
    preset_key: str,
    srt_path: Path | None,
    normalize_audio: bool,
) -> list[str]:
    preset = PRESETS[preset_key]
    cmd = ["ffmpeg", "-y", "-i", str(input_path)]

    vf_filters: list[str] = []
    if srt_path:
        escaped = str(srt_path).replace("\\", "/").replace(":", "\\:")
        vf_filters.append(f"subtitles='{escaped}'")
    if vf_filters:
        cmd.extend(["-vf", ",".join(vf_filters)])

    if normalize_audio:
        cmd.extend(["-af", "loudnorm=I=-14:TP=-1.5:LRA=11"])

    cmd.extend(preset["video"])
    cmd.extend(preset["audio"])
    cmd.append(str(output_path))
    return cmd


def main() -> int:
    parser = argparse.ArgumentParser(description="Shotroom FFmpeg Broadcast Mastering CLI")
    parser.add_argument("input", type=Path, help="Input .mp4 or .webm exported from Shotroom")
    parser.add_argument(
        "--preset",
        choices=sorted(PRESETS.keys()),
        default="prores422",
        help="Target mastering preset",
    )
    parser.add_argument("--srt", type=Path, default=None, help="Optional .srt file to burn in")
    parser.add_argument("--output", type=Path, default=None, help="Optional output file path")
    parser.add_argument(
        "--no-loudnorm",
        action="store_true",
        help="Disable EBU R128 -14 LUFS loudness normalization",
    )
    args = parser.parse_args()

    if not shutil.which("ffmpeg"):
        print("Error: ffmpeg is not installed or not in PATH.", file=sys.stderr)
        return 1
    if not args.input.exists():
        print(f"Error: input file not found: {args.input}", file=sys.stderr)
        return 1

    ext = PRESETS[args.preset]["ext"]
    out_path = args.output or args.input.with_name(f"{args.input.stem}-{args.preset}{ext}")
    cmd = build_command(args.input, out_path, args.preset, args.srt, not args.no_loudnorm)
    print("Running:", " ".join(cmd))
    return subprocess.call(cmd)


if __name__ == "__main__":
    raise SystemExit(main())
