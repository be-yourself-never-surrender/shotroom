#!/usr/bin/env python3
"""Shotroom Headless 9:16 UGC & Affiliate Batch Campaign Compiler.

Generates structured 9:16 TikTok Shop, Shopee Video, Instagram Reels, and YouTube Shorts
.shotroom.json production archives from product briefs with:
  - 5 conversion ad frameworks (PAS, Honest Review, Unboxing ASMR, 3 Reasons, Before/After)
  - 3 A/B viral hook variants (Pain, Curiosity, Social Proof)
  - Product Asset Lock (#product-hero) injected into every shot prompt
  - Pre-configured CapCut Karaoke captions, V2 CTA badge overlay, and auto-ducked BGM
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

UGC_FRAMEWORK_BEATS: dict[str, list[tuple[str, str, float, str]]] = {
    "pas": [
        ("HOOK", "Direct selfie close-up holding #product-hero toward camera", 3.5, "push-in"),
        ("PROBLEM", "Relatable everyday frustration before using #product-hero", 5.5, "handheld"),
        ("SOLUTION", "Hero macro reveal of #product-hero texture and build quality", 7.0, "push-in"),
        ("PROOF", "Split demonstration showing visible real-world result with #product-hero", 8.0, "pan-right"),
        ("CTA", "Creator points cleanly to lower-left checkout zone with #product-hero", 6.0, "static"),
    ],
    "honest-review": [
        ("HOOK", "Candid creator opener holding #product-hero in soft window daylight", 4.0, "handheld"),
        ("UNBOX", "Clean overhead tabletop reveal of #product-hero packaging", 6.0, "push-in"),
        ("DEMO", "Hands-on daily usage sequence showing exact ergonomics", 8.0, "handheld"),
        ("VERDICT", "Balanced pros/value breakdown with #product-hero in frame", 6.5, "static"),
        ("CTA", "Warm recommendation pointing to checkout link before promo ends", 5.5, "push-in"),
    ],
    "unboxing-asmr": [
        ("TEASER", "Crisp macro silhouette of sealed #product-hero box", 3.5, "push-in"),
        ("OPENING", "Satisfying top-down unboxing and inner tray reveal", 7.5, "static"),
        ("TEXTURE", "Macro 50mm detail shot of materials and finish on #product-hero", 7.5, "pan-left"),
        ("FIRST USE", "Immediate first-try moment in natural daylight", 6.5, "handheld"),
        ("CTA", "Clean hero tabletop composition with promo callout", 5.0, "push-in"),
    ],
    "three-reasons": [
        ("HOOK", "Energetic creator opener: 3 reasons #product-hero went viral", 3.5, "push-in"),
        ("REASON 1", "Feature spotlight #1 demonstrated live with #product-hero", 6.5, "handheld"),
        ("REASON 2", "Feature spotlight #2 macro close-up comparison", 6.5, "pan-right"),
        ("REASON 3", "Value-for-money spotlight showing daily reliability", 6.5, "push-in"),
        ("CTA", "Urgent promo callout pointing to cart icon", 5.0, "static"),
    ],
    "before-after": [
        ("HOOK", "Split-energy opener teasing dramatic transformation", 3.5, "push-in"),
        ("BEFORE", "Unfiltered relatable before situation", 6.0, "handheld"),
        ("SWITCH", "Introducing #product-hero as the simple daily upgrade", 6.5, "push-in"),
        ("AFTER", "Confident glowing after result holding #product-hero", 8.0, "pan-left"),
        ("CTA", "Clear checkout CTA with promo badge", 5.0, "static"),
    ],
}


def _stable_seed(key: str) -> int:
    digest = hashlib.sha256(key.encode("utf-8")).hexdigest()
    return 100000 + (int(digest[:8], 16) % 899999)


def build_ab_hooks(product_name: str, pain_point: str, language: str = "id") -> list[dict[str, str]]:
    """Generate 3 A/B opening hook scripts (Pain, Curiosity, Social Proof)."""
    prod = product_name.strip() or "produk ini"
    pain = pain_point.strip() or ("ribet tiap hari" if language == "id" else "daily hassle")

    if language == "id":
        return [
            {
                "id": "hook-pain",
                "angle": "Pain Agitation",
                "text": f"Masih sering kesel gara-gara {pain}? Jujur, {prod} ini langsung beresin semuanya.",
            },
            {
                "id": "hook-curiosity",
                "angle": "Curiosity Stop-Scroll",
                "text": f"Nyesel banget baru tahu {prod} ini sekarang, padahal hasilnya se-ngaruh ini.",
            },
            {
                "id": "hook-proof",
                "angle": "Social Proof",
                "text": f"Pantesan {prod} ini selalu sold out, pas aku coba sendiri ternyata memang beda kelas.",
            },
        ]

    return [
        {
            "id": "hook-pain",
            "angle": "Pain Agitation",
            "text": f"Still struggling with {pain}? Honestly, {prod} fixed my routine in one try.",
        },
        {
            "id": "hook-curiosity",
            "angle": "Curiosity Stop-Scroll",
            "text": f"I genuinely regret not finding {prod} sooner - watch what happens right here.",
        },
        {
            "id": "hook-proof",
            "angle": "Social Proof",
            "text": f"Now I see why {prod} keeps selling out every week after testing it myself.",
        },
    ]


def compile_ugc_project(brief: dict[str, Any]) -> dict[str, Any]:
    """Compile a UGC product brief dict into a full 9:16 .shotroom.json project."""
    product_name = str(brief.get("productName") or "Hero Product").strip()
    brand = str(brief.get("brandName") or "Brand").strip()
    promo = str(brief.get("pricePromo") or "PROMO HARI INI").strip()
    pain = str(brief.get("painPoint") or "").strip()
    framework = str(brief.get("framework") or "pas")
    language = str(brief.get("language") or "id")
    creator_name = str(brief.get("creatorName") or "Nadia").strip()
    cta_text = str(
        brief.get("ctaText")
        or ("Cek keranjang kuning sekarang sebelum promo habis!" if language == "id" else "Tap the cart below while the deal is live!")
    )
    selling_points = [str(p).strip() for p in (brief.get("sellingPoints") or []) if str(p).strip()]

    hooks = build_ab_hooks(product_name, pain, language)
    selected_hook = hooks[0]["text"]
    template = UGC_FRAMEWORK_BEATS.get(framework, UGC_FRAMEWORK_BEATS["pas"])

    target_dur = float(brief.get("durationSeconds") or 30.0)
    raw_total = sum(b[2] for b in template) or 30.0
    scale = max(0.4, target_dur / raw_total)

    char_id = "char-ugc-creator"
    prop_id = "prop-ugc-hero"
    loc_id = "loc-ugc-set"

    shots: list[dict[str, Any]] = []
    for idx, (beat_name, visual, base_dur, motion) in enumerate(template):
        dur = round(max(2.0, base_dur * scale), 1)
        if idx == 0:
            line = selected_hook
        elif idx == len(template) - 1:
            line = cta_text
        elif idx - 1 < len(selling_points):
            line = selling_points[idx - 1]
        else:
            line = (
                f"{product_name} dari {brand} bikin hasil jauh lebih rapi dan praktis."
                if language == "id"
                else f"{product_name} by {brand} delivers clean, effortless everyday results."
            )

        code = f"SH{idx + 1:02d}"
        shots.append(
            {
                "id": f"shot-ugc-{idx + 1}",
                "code": code,
                "sceneNumber": 1,
                "title": f"{beat_name} - {product_name[:22]}",
                "duration": dur,
                "shotType": "Vertical 9:16 Handheld, 28mm",
                "cameraMotion": motion,
                "actionPrompt": f"@creator {visual.replace('#product-hero', f'{product_name} (#product-hero)')}.",
                "characterIds": [char_id],
                "propIds": [prop_id],
                "locationId": loc_id,
                "mediaType": "image",
                "mediaUrl": "",
                "seed": _stable_seed(f"{product_name}:{code}"),
                "canvasPos": {"x": 80 + idx * 320, "y": 290},
                "grade": {
                    "lut": "golden-hour",
                    "exposure": 4,
                    "contrast": 8,
                    "saturation": 6,
                    "temperature": 4,
                    "vignette": 12,
                    "grain": 6,
                    "letterbox": False,
                },
                "transform": {"scale": 1.0, "offsetX": 0, "offsetY": 0, "flipX": False},
                "voice": {
                    "characterId": char_id,
                    "speakerName": creator_name,
                    "text": line,
                    "pitch": 1.03,
                    "rate": 1.05,
                    "volume": 0.95,
                    "status": "idle",
                },
                "sfx": {"preset": "none", "prompt": "", "volume": 0.35, "status": "idle"},
                "subtitle": line,
                "transition": "cut" if idx == 0 else "dissolve",
                "annotations": [],
                "revisions": [],
                "activeRevisionId": f"rev-ugc-{idx + 1}",
            }
        )

    return {
        "id": f"ugc-{_stable_seed(product_name)}",
        "title": f"UGC 9:16 - {product_name}",
        "genre": "UGC Affiliate Commercial (9:16)",
        "logline": f"{brand} {product_name} ({framework.upper()} framework)",
        "scriptText": "\n\n".join(f"[{s['code']} - {s['title']}]\n{s['voice']['text']}" for s in shots),
        "updatedAt": datetime.now(timezone.utc).isoformat(),
        "abHooks": hooks,
        "captionStyle": {
            "preset": "capcut-yellow",
            "position": "middle",
            "fontSize": 22,
            "karaokeHighlight": True,
            "highlightColor": "#FFE44D",
        },
        "bgm": {
            "preset": "upbeat-affiliate",
            "title": "Crisp Viral Pulse",
            "volume": 0.28,
            "muted": False,
            "autoDucking": True,
            "duckLevel": 0.3,
        },
        "overlays": [
            {
                "id": "ov-ugc-cta",
                "kind": "badge",
                "label": "Promo CTA Badge",
                "text": promo[:28],
                "accentColor": "#E5A93B",
                "startTime": 1.5,
                "duration": max(4.0, target_dur - 2.0),
                "x": 50,
                "y": 76,
                "scale": 1.0,
                "opacity": 1.0,
            }
        ],
        "bible": {
            "characters": [
                {
                    "id": char_id,
                    "handle": "@creator",
                    "name": creator_name,
                    "role": "UGC Affiliate Host",
                    "visualDna": "Authentic natural skin texture, relatable smartphone daylight framing",
                    "wardrobe": str(brief.get("creatorOutfit") or "Clean casual neutral knit top"),
                    "distinguishingMarks": "Warm expressive eye contact directly into front camera",
                    "colorTokens": ["#D4A688", "#E5A93B", "#26313E"],
                    "lockedSeed": _stable_seed(f"creator:{creator_name}"),
                    "canvasPos": {"x": 40, "y": 36},
                    "voiceProfile": {"providerVoiceId": "ugc-host", "tone": "Energetic & honest", "pitch": 1.03, "rate": 1.05},
                }
            ],
            "props": [
                {
                    "id": prop_id,
                    "handle": "#product-hero",
                    "name": product_name,
                    "description": f"Exact physical packaging & label geometry of {brand} {product_name} (NO MORPH)",
                    "material": "Authentic retail product finish",
                    "lockedSeed": _stable_seed(f"prop:{product_name}"),
                    "canvasPos": {"x": 360, "y": 36},
                }
            ],
            "locations": [
                {
                    "id": loc_id,
                    "handle": "@creator-room",
                    "name": "INT. SUNLIT CREATOR ROOM - DAY",
                    "description": "Cozy modern minimalist bedroom/vanity bathed in natural window light",
                    "lighting": "Soft 5400K window key light with clean catchlights",
                    "atmosphere": "Authentic smartphone UGC depth",
                    "palette": ["#F3EDE4", "#C8B8A2", "#E5A93B", "#28303B"],
                    "lockedSeed": _stable_seed(f"loc:{brand}"),
                    "canvasPos": {"x": 680, "y": 36},
                }
            ],
            "look": {
                "stylePrefix": "Authentic smartphone 9:16 UGC daylight video, crisp focus on product label",
                "negativePrompt": "warped text, morphed bottle logo, blurry hands, artificial plastic skin",
                "artStyle": "realistic",
                "cameraSpec": "iPhone 16 Pro 24mm f/1.78",
                "lensSpec": "24mm Natural Wide",
                "lightingStyle": "Natural Daylight Window Key",
                "aspectRatio": "9:16",
                "fps": 30,
                "defaultLut": "golden-hour",
            },
        },
        "shots": shots,
        "graphComments": [],
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Compile a 9:16 UGC Affiliate campaign .shotroom.json.")
    parser.add_argument("brief_json", type=Path, help="Input product brief JSON")
    parser.add_argument("-o", "--output", type=Path, default=None, help="Output .shotroom.json path")
    args = parser.parse_args(argv)

    if not args.brief_json.exists():
        print(f"[ugc-campaign] Not found: {args.brief_json}", file=sys.stderr)
        return 1

    brief = json.loads(args.brief_json.read_text(encoding="utf-8"))
    project = compile_ugc_project(brief)
    rendered = json.dumps(project, indent=2)
    if args.output:
        args.output.write_text(rendered, encoding="utf-8")
        print(f"[ugc-campaign] Wrote 9:16 UGC project -> {args.output}")
    else:
        print(rendered)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
