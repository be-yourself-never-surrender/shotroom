"""Shotroom Python 3 Cinema Studio Engine.

Provides local studio HTTP serving, SSRF-hardened AI relay, ComfyUI workflow graph
compilation, quantitative continuity QC auditing, CapCut/TikTok ASS karaoke subtitles,
headless 9:16 UGC campaign generation, Fountain parsing, CMX 3600 EDL, OpenTimelineIO
(.otio), FCPXML 1.10 interchange, and FFmpeg broadcast mastering.
"""

__version__ = "2.0.0"

from .ai_router import build_openai_chat_request, estimate_production_budget
from .comfyui_compiler import (
    compile_flux_still_workflow,
    compile_region_inpaint_workflow,
    compile_video_i2v_workflow,
)
from .continuity_auditor import audit_project_continuity, format_qc_markdown
from .fountain_parser import (
    export_cmx3600_edl,
    export_fcpxml,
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
from .subtitle_engine import export_ass_karaoke, export_srt, export_webvtt
from .ugc_campaign import build_ab_hooks, compile_ugc_project

__all__ = [
    "__version__",
    "MASTER_PROFILES",
    "audit_project_continuity",
    "build_ab_hooks",
    "build_contact_sheet_command",
    "build_loudness_filter",
    "build_master_command",
    "build_openai_chat_request",
    "compile_flux_still_workflow",
    "compile_region_inpaint_workflow",
    "compile_ugc_project",
    "compile_video_i2v_workflow",
    "estimate_production_budget",
    "export_ass_karaoke",
    "export_cmx3600_edl",
    "export_fcpxml",
    "export_opentimelineio",
    "export_srt",
    "export_webvtt",
    "format_qc_markdown",
    "format_smpte_timecode",
    "parse_fountain_script",
]
