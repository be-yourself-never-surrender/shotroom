#!/usr/bin/env python3
"""Shotroom Broadcast FFmpeg Mastering Pipeline.

Transcodes browser-exported Shotroom videos into broadcast & social delivery masters:
  - prores-422-hq : Apple ProRes 422 HQ 10-bit 4:2:2 (.mov) + PCM 48kHz audio
  - dnxhr-hq      : Avid DNxHR HQ (.mov) for Premiere Pro / Media Composer
  - hevc-10bit    : H.265 Main10 4K archival master (.mp4)
  - tiktok-9x16   : 1080x1920 vertical H.264 High + EBU R128 -14 LUFS loudness
  - youtube-4k    : 3840x2160 H.264 High + EBU R128 -14 LUFS loudness
  - contact-sheet : Generates a 4x3 director storyboard proof sheet (.jpg)
"""

from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

MASTER_PROFILES: dict[str, dict[str, Any]] = {
    "prores-422-hq": {
        "ext": ".mov",
        "video_args": [
            "-c:v", "prores_ks",
            "-profile:v", "3",
            "-vendor", "apl0",
            "-pix_fmt", "yuv422p10le",
        ],
        "audio_args": ["-c:a", "pcm_s24le", "-ar", "48000"],
        "loudness_lufs": None,
        "description": "Apple ProRes 422 HQ 10-bit 4:2:2 finishing master",
    },
    "dnxhr-hq": {
        "ext": ".mov",
        "video_args": [
            "-c:v", "dnxhd",
            "-profile:v", "dnxhr_hq",
            "-pix_fmt", "yuv422p",
        ],
        "audio_args": ["-c:a", "pcm_s16le", "-ar", "48000"],
        "loudness_lufs": None,
        "description": "Avid DNxHR HQ mezzanine master for Resolve / Premiere",
    },
    "hevc-10bit": {
        "ext": ".mp4",
        "video_args": [
            "-c:v", "libx265",
            "-preset", "slow",
            "-crf", "17",
            "-pix_fmt", "yuv420p10le",
            "-tag:v", "hvc1",
            "-movflags", "+faststart",
        ],
        "audio_args": ["-c:a", "aac", "-b:a", "256k", "-ar", "48000"],
        "loudness_lufs": -14.0,
        "description": "10-bit HEVC archival delivery master",
    },
    "tiktok-9x16": {
        "ext": ".mp4",
        "video_args": [
            "-vf",
            "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:black",
            "-c:v", "libx264",
            "-profile:v", "high",
            "-crf", "18",
            "-pix_fmt", "yuv420p",
            "-movflags", "+faststart",
        ],
        "audio_args": ["-c:a", "aac", "-b:a", "192k", "-ar", "48000"],
        "loudness_lufs": -14.0,
        "description": "9:16 TikTok Shop / Shopee Video / Reels social master (-14 LUFS)",
    },
    "youtube-4k": {
        "ext": ".mp4",
        "video_args": [
            "-vf",
            "scale=3840:2160:force_original_aspect_ratio=decrease,pad=3840:2160:(ow-iw)/2:(oh-ih)/2:black",
            "-c:v", "libx264",
            "-profile:v", "high",
            "-crf", "16",
            "-pix_fmt", "yuv420p",
            "-movflags", "+faststart",
        ],
        "audio_args": ["-c:a", "aac", "-b:a", "320k", "-ar", "48000"],
        "loudness_lufs": -14.0,
        "description": "4K UHD YouTube / Vimeo cinema delivery master (-14 LUFS)",
    },
}


def build_loudness_filter(target_lufs: float = -14.0, true_peak: float = -1.0) -> str:
    """Build an EBU R128 loudnorm audio filter string."""
    return f"loudnorm=I={target_lufs:.1f}:TP={true_peak:.1f}:LRA=11"


def build_master_command(
    input_path: Path,
    profile_name: str,
    output_path: Path | None = None,
    lufs_override: float | None = None,
    ffmpeg_bin: str = "ffmpeg",
) -> tuple[list[str], Path]:
    """Construct the exact FFmpeg CLI command for a broadcast mastering profile."""
    if profile_name not in MASTER_PROFILES:
        valid = ", ".join(sorted(MASTER_PROFILES.keys()))
        raise ValueError(f"Unknown mastering profile '{profile_name}'. Choose from: {valid}")

    profile = MASTER_PROFILES[profile_name]
    out = output_path or input_path.with_name(
        f"{input_path.stem}_{profile_name}{profile['ext']}"
    )

    cmd: list[str] = [ffmpeg_bin, "-y", "-i", str(input_path)]
    cmd.extend(profile["video_args"])

    target_lufs = lufs_override if lufs_override is not None else profile["loudness_lufs"]
    if target_lufs is not None:
        cmd.extend(["-af", build_loudness_filter(target_lufs)])

    cmd.extend(profile["audio_args"])
    cmd.append(str(out))
    return cmd, out


def build_contact_sheet_command(
    input_path: Path,
    output_path: Path | None = None,
    cols: int = 4,
    rows: int = 3,
    tile_width: int = 480,
    ffmpeg_bin: str = "ffmpeg",
) -> tuple[list[str], Path]:
    """Construct an FFmpeg command that extracts a director storyboard contact sheet."""
    out = output_path or input_path.with_name(f"{input_path.stem}_contact_sheet.jpg")
    total_frames = max(1, cols * rows)
    vf = (
        f"fps=1/{max(1, total_frames // 4)},"
        f"scale={tile_width}:-1:flags=lanczos,"
        f"tile={cols}x{rows}:padding=6:margin=10:color=#0B0D12"
    )
    cmd = [
        ffmpeg_bin,
        "-y",
        "-i",
        str(input_path),
        "-vf",
        vf,
        "-frames:v",
        "1",
        "-q:v",
        "2",
        str(out),
    ]
    return cmd, out


def probe_media(input_path: Path, ffprobe_bin: str = "ffprobe") -> dict[str, Any]:
    """Inspect a media file using ffprobe and return parsed JSON streams & format info."""
    if not shutil.which(ffprobe_bin):
        raise RuntimeError(f"{ffprobe_bin} is not installed or not on PATH.")
    cmd = [
        ffprobe_bin,
        "-v",
        "error",
        "-show_format",
        "-show_streams",
        "-of",
        "json",
        str(input_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    return json.loads(res.stdout)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Shotroom Broadcast FFmpeg Mastering Pipeline.")
    parser.add_argument("input_path", type=Path, help="Source .mp4 or .webm file")
    parser.add_argument(
        "--profile",
        choices=[*MASTER_PROFILES.keys(), "contact-sheet"],
        default="prores-422-hq",
        help="Target mastering profile",
    )
    parser.add_argument("-o", "--output", type=Path, default=None, help="Output file path")
    parser.add_argument("--lufs", type=float, default=None, help="Override EBU R128 LUFS target")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Print the FFmpeg command without executing it",
    )
    args = parser.parse_args(argv)

    if args.profile == "contact-sheet":
        cmd, out = build_contact_sheet_command(args.input_path, args.output)
    else:
        cmd, out = build_master_command(
            args.input_path,
            args.profile,
            output_path=args.output,
            lufs_override=args.lufs,
        )

    print("[shotroom-master]", " ".join(cmd))
    if args.dry_run:
        return 0

    if not args.input_path.exists():
        print(f"[shotroom-master] Source not found: {args.input_path}", file=sys.stderr)
        return 1

    if not shutil.which("ffmpeg"):
        print("[shotroom-master] ffmpeg not found on PATH.", file=sys.stderr)
        return 2

    proc = subprocess.run(cmd, check=False)
    if proc.returncode == 0:
        print(f"[shotroom-master] Master ready -> {out}")
    return proc.returncode


if __name__ == "__main__":
    raise SystemExit(main())
