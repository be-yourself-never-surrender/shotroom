#!/usr/bin/env python3
"""Shotroom Quantitative Continuity & Broadcast QC Auditor.

Inspects a .shotroom.json production project before final render and scores:
  1. Character & Hero Prop Identity Lock coverage (seeds + reference images)
  2. Set / Architectural Location continuity across consecutive shots
  3. Subtitle pacing & reading speed compliance (Characters Per Second <= 21 CPS)
  4. Audio track balance (A1 Voice vs A3 BGM auto-ducking verification)
  5. Open unresolved AI Region Revision annotations
"""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any


@dataclass
class QcFinding:
    severity: str  # "error" | "warning" | "info"
    category: str
    shot_code: str
    message: str


@dataclass
class ContinuityQcReport:
    project_title: str
    shot_count: int
    total_duration_sec: float
    overall_score: int
    pass_broadcast_qc: bool
    findings: list[QcFinding] = field(default_factory=list)
    metrics: dict[str, Any] = field(default_factory=dict)


def audit_project_continuity(project: dict[str, Any]) -> ContinuityQcReport:
    """Run quantitative continuity, pacing, and broadcast readiness checks."""
    title = str(project.get("title") or "UNTITLED PROJECT")
    bible = project.get("bible") or {}
    shots = project.get("shots") or []
    bgm = project.get("bgm") or {}

    chars_by_id = {c.get("id"): c for c in (bible.get("characters") or []) if c.get("id")}
    locs_by_id = {l.get("id"): l for l in (bible.get("locations") or []) if l.get("id")}
    props_by_id = {p.get("id"): p for p in (bible.get("props") or []) if p.get("id")}

    findings: list[QcFinding] = []
    penalty = 0

    total_dur = round(sum(float(s.get("duration") or 0.0) for s in shots), 2)
    voiced_shots = 0
    open_annotations = 0
    unlinked_char_mentions = 0
    overpaced_subtitles = 0

    if not shots:
        findings.append(
            QcFinding("error", "timeline", "REEL", "Project timeline contains zero shots.")
        )
        return ContinuityQcReport(
            project_title=title,
            shot_count=0,
            total_duration_sec=0.0,
            overall_score=0,
            pass_broadcast_qc=False,
            findings=findings,
            metrics={"voicedShots": 0, "openAnnotations": 0},
        )

    # Check Character Bible completeness
    for ch in chars_by_id.values():
        if not ch.get("referenceImageUrl"):
            findings.append(
                QcFinding(
                    "warning",
                    "casting",
                    "BIBLE",
                    f"Character {ch.get('name')} ({ch.get('handle')}) is missing an approved reference portrait.",
                )
            )
            penalty += 4
        if not ch.get("lockedSeed"):
            findings.append(
                QcFinding(
                    "warning",
                    "casting",
                    "BIBLE",
                    f"Character {ch.get('name')} has no deterministic lockedSeed.",
                )
            )
            penalty += 3

    prev_scene = None
    prev_loc_id = None

    for shot in shots:
        code = str(shot.get("code") or "SH??")
        dur = max(0.1, float(shot.get("duration") or 0.0))
        action = str(shot.get("actionPrompt") or "")
        scene_num = shot.get("sceneNumber")
        loc_id = shot.get("locationId")

        # 1. Check character handle mentions vs characterIds wiring
        wired_char_ids = set(shot.get("characterIds") or [])
        for cid, ch in chars_by_id.items():
            handle = str(ch.get("handle") or "")
            if handle and handle.lower() in action.lower() and cid not in wired_char_ids:
                unlinked_char_mentions += 1
                findings.append(
                    QcFinding(
                        "warning",
                        "continuity",
                        code,
                        f"Action prompt mentions {handle} without wiring characterId into the shot node.",
                    )
                )
                penalty += 4

        # 2. Check prop handle mentions vs propIds wiring
        wired_prop_ids = set(shot.get("propIds") or [])
        for pid, pr in props_by_id.items():
            handle = str(pr.get("handle") or "")
            if handle and handle.lower() in action.lower() and pid not in wired_prop_ids:
                findings.append(
                    QcFinding(
                        "warning",
                        "continuity",
                        code,
                        f"Action prompt references {handle} without linking hero prop lock.",
                    )
                )
                penalty += 3

        # 3. Check scene-level spatial location consistency
        if prev_scene is not None and scene_num == prev_scene and prev_loc_id and loc_id and loc_id != prev_loc_id:
            loc_a = locs_by_id.get(prev_loc_id, {}).get("handle", prev_loc_id)
            loc_b = locs_by_id.get(loc_id, {}).get("handle", loc_id)
            findings.append(
                QcFinding(
                    "warning",
                    "spatial",
                    code,
                    f"Location jumped from {loc_a} to {loc_b} inside the same Scene {scene_num}.",
                )
            )
            penalty += 5

        prev_scene = scene_num
        prev_loc_id = loc_id

        # 4. Subtitle reading speed check (Broadcast standard <= 21 chars/sec)
        sub = str(shot.get("subtitle") or "").strip()
        if sub:
            cps = len(sub) / dur
            if cps > 21.0:
                overpaced_subtitles += 1
                findings.append(
                    QcFinding(
                        "warning",
                        "subtitles",
                        code,
                        f"Subtitle reading speed is {cps:.1f} CPS (recommended <= 21 CPS for legibility).",
                    )
                )
                penalty += 3

        # 5. Voice & unresolved region fixes
        voice = shot.get("voice") or {}
        if str(voice.get("text") or "").strip() or voice.get("audioUrl"):
            voiced_shots += 1

        for ann in shot.get("annotations") or []:
            if ann.get("status") == "open":
                open_annotations += 1
                findings.append(
                    QcFinding(
                        "error",
                        "revision",
                        code,
                        f"Unresolved AI region fix #{ann.get('index', '?')}: {ann.get('comment', '')}",
                    )
                )
                penalty += 8

    # 6. Auto-ducking recommendation when both BGM and Voice exist
    if (
        voiced_shots > 0
        and bgm.get("preset") not in (None, "none")
        and not bgm.get("muted")
        and bgm.get("autoDucking") is False
    ):
        findings.append(
            QcFinding(
                "info",
                "audio",
                "MIX",
                "A3 Music is active alongside A1 Voice with Auto-Ducking disabled; enable Auto-Ducking for clear dialogue.",
            )
        )
        penalty += 2

    score = max(0, min(100, 100 - penalty))
    has_errors = any(f.severity == "error" for f in findings)

    return ContinuityQcReport(
        project_title=title,
        shot_count=len(shots),
        total_duration_sec=total_dur,
        overall_score=score,
        pass_broadcast_qc=(not has_errors and score >= 75),
        findings=findings,
        metrics={
            "charactersDefined": len(chars_by_id),
            "propsDefined": len(props_by_id),
            "locationsDefined": len(locs_by_id),
            "voicedShots": voiced_shots,
            "openAnnotations": open_annotations,
            "unlinkedCharacterMentions": unlinked_char_mentions,
            "overpacedSubtitles": overpaced_subtitles,
        },
    )


def format_qc_markdown(report: ContinuityQcReport) -> str:
    """Render a human-readable Director QC report in Markdown."""
    status = "PASS" if report.pass_broadcast_qc else "NEEDS ATTENTION"
    lines = [
        f"# Shotroom Continuity QC Report: {report.project_title}",
        "",
        f"- **QC Status**: {status} ({report.overall_score}/100)",
        f"- **Shots**: {report.shot_count} ({report.total_duration_sec:.1f}s total)",
        f"- **Open AI Region Fixes**: {report.metrics.get('openAnnotations', 0)}",
        "",
    ]
    if not report.findings:
        lines.append("All continuity, pacing, and broadcast readiness checks passed cleanly.")
    else:
        lines.append("## Findings")
        lines.append("")
        for f in report.findings:
            lines.append(f"- **[{f.severity.upper()}]** `{f.shot_code}` ({f.category}): {f.message}")
    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Audit a .shotroom.json file for continuity & QC issues.")
    parser.add_argument("project_json", type=Path)
    parser.add_argument("--format", choices=["json", "markdown"], default="markdown")
    args = parser.parse_args(argv)

    if not args.project_json.exists():
        print(f"[continuity-auditor] Not found: {args.project_json}", file=sys.stderr)
        return 1

    project = json.loads(args.project_json.read_text(encoding="utf-8"))
    report = audit_project_continuity(project)
    if args.format == "json":
        print(json.dumps(asdict(report), indent=2))
    else:
        print(format_qc_markdown(report))
    return 0 if report.pass_broadcast_qc else 2


if __name__ == "__main__":
    raise SystemExit(main())
