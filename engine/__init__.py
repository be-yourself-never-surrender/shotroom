"""Shotroom Python 3 Cinema Studio Engine.

Provides local studio HTTP serving, SSRF-hardened AI relay, Fountain screenplay parsing,
CMX 3600 EDL and OpenTimelineIO (.otio) timeline interchange for DaVinci Resolve and
Adobe Premiere Pro, plus FFmpeg broadcast mastering (ProRes 422 HQ, DNxHR, HEVC 10-bit,
and EBU R128 -14 LUFS loudness normalization).
"""

__version__ = "2.0.0"

from .fountain_parser import (
    export_cmx3600_edl,
    export_opentimelineio,
    format_smpte_timecode,
    parse_fountain_script,
)
from .mastering import (
    MASTER_PROFILES,
    build_contact_sheet_command,
    build_loudness_filter,
    build_master_command,
)

__all__ = [
    "__version__",
    "MASTER_PROFILES",
    "build_contact_sheet_command",
    "build_loudness_filter",
    "build_master_command",
    "export_cmx3600_edl",
    "export_opentimelineio",
    "format_smpte_timecode",
    "parse_fountain_script",
]
