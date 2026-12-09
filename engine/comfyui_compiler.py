#!/usr/bin/env python3
"""Shotroom ComfyUI Workflow Graph Compiler.

Compiles Shotroom Continuity Bible entities (locked Character sheets, Hero Props,
Architectural Set Clean Plates) and Shot definitions into executable ComfyUI API
prompt graphs supporting:
  - Flux.1 Dev / Schnell still keyframes with deterministic locked seeds
  - SDXL + IP-Adapter FaceID character identity anchoring
  - Localized Region Inpainting (right-click box mask -> VAEEncodeForInpaint)
  - Wan 2.1 / CogVideoX Image-to-Video animation graphs
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

ASPECT_DIMENSIONS: dict[str, tuple[int, int]] = {
    "16:9": (1344, 768),
    "9:16": (768, 1344),
    "1:1": (1024, 1024),
    "2.39:1": (1536, 640),
    "4:3": (1152, 896),
}


def compile_shot_prompt_text(shot: dict[str, Any], bible: dict[str, Any]) -> tuple[str, str]:
    """Assemble continuity-locked positive and negative prompts from a Shot + Bible."""
    look = bible.get("look") or {}
    chars = bible.get("characters") or []
    props = bible.get("props") or []
    locs = bible.get("locations") or []

    shot_char_ids = set(shot.get("characterIds") or [])
    shot_prop_ids = set(shot.get("propIds") or [])
    loc_id = shot.get("locationId")

    sections: list[str] = []
    style_prefix = look.get("stylePrefix") or "Photorealistic 35mm cinema still"
    camera = look.get("cameraSpec") or "ARRI Alexa Mini LF"
    lens = look.get("lensSpec") or "35mm Anamorphic"
    sections.append(f"{style_prefix}, {camera}, {lens}, {look.get('lightingStyle') or 'motivated cinema key'}")

    sections.append(
        f"{shot.get('shotType') or 'Medium Shot'}: {shot.get('actionPrompt') or 'cinematic scene'}"
    )

    for ch in chars:
        if ch.get("id") in shot_char_ids:
            sections.append(
                f"Character {ch.get('name')} ({ch.get('handle')}): "
                f"{ch.get('visualDna', '')}. Wardrobe: {ch.get('wardrobe', '')}. "
                f"Marks: {ch.get('distinguishingMarks', '')}"
            )

    for pr in props:
        if pr.get("id") in shot_prop_ids:
            sections.append(
                f"Hero Prop {pr.get('name')} ({pr.get('handle')}): "
                f"{pr.get('description', '')}, material: {pr.get('material', '')}"
            )

    for loc in locs:
        if loc.get("id") == loc_id:
            sections.append(
                f"Set {loc.get('name')}: {loc.get('description', '')}. "
                f"Lighting: {loc.get('lighting', '')}"
            )
            break

    positive = ". ".join(s.strip().rstrip(".") for s in sections if s.strip()) + "."
    negative = (
        look.get("negativePrompt")
        or "watermark, text artifacts, deformed anatomy, inconsistent wardrobe, oversaturated cartoon"
    )
    return positive, negative


def compile_flux_still_workflow(
    shot: dict[str, Any],
    bible: dict[str, Any],
    *,
    checkpoint: str = "flux1-dev-fp8.safetensors",
    steps: int = 26,
    cfg: float = 3.5,
    sampler: str = "euler",
    scheduler: str = "simple",
) -> dict[str, Any]:
    """Compile a Shotroom shot into a ComfyUI Flux.1 / SDXL still generation graph."""
    look = bible.get("look") or {}
    ratio = str(look.get("aspectRatio") or "16:9")
    width, height = ASPECT_DIMENSIONS.get(ratio, (1344, 768))
    positive, negative = compile_shot_prompt_text(shot, bible)
    seed = int(shot.get("seed") or 424242)
    code = str(shot.get("code") or "SH01")

    workflow: dict[str, Any] = {
        "1": {
            "class_type": "CheckpointLoaderSimple",
            "inputs": {"ckpt_name": checkpoint},
            "_meta": {"title": "Shotroom Base Model"},
        },
        "2": {
            "class_type": "CLIPTextEncode",
            "inputs": {"text": positive, "clip": ["1", 1]},
            "_meta": {"title": f"Positive Continuity Prompt ({code})"},
        },
        "3": {
            "class_type": "CLIPTextEncode",
            "inputs": {"text": negative, "clip": ["1", 1]},
            "_meta": {"title": "Negative Look Guard"},
        },
        "4": {
            "class_type": "EmptyLatentImage",
            "inputs": {"width": width, "height": height, "batch_size": 1},
            "_meta": {"title": f"Aspect Gate ({ratio})"},
        },
        "5": {
            "class_type": "KSampler",
            "inputs": {
                "seed": seed,
                "steps": steps,
                "cfg": cfg,
                "sampler_name": sampler,
                "scheduler": scheduler,
                "denoise": 1.0,
                "model": ["1", 0],
                "positive": ["2", 0],
                "negative": ["3", 0],
                "latent_image": ["4", 0],
            },
            "_meta": {"title": f"Locked Seed Sampler (#{seed})"},
        },
        "6": {
            "class_type": "VAEDecode",
            "inputs": {"samples": ["5", 0], "vae": ["1", 2]},
            "_meta": {"title": "VAE Decode"},
        },
        "7": {
            "class_type": "SaveImage",
            "inputs": {"filename_prefix": f"shotroom_{code}", "images": ["6", 0]},
            "_meta": {"title": "Save Shotroom Frame"},
        },
    }

    # Optional IP-Adapter FaceID hook when a linked character has a reference sheet
    linked_chars = [
        c for c in (bible.get("characters") or [])
        if c.get("id") in set(shot.get("characterIds") or []) and c.get("referenceImageUrl")
    ]
    if linked_chars:
        lead = linked_chars[0]
        workflow["8"] = {
            "class_type": "LoadImage",
            "inputs": {"image": f"{lead.get('id', 'char')}_ref.png"},
            "_meta": {"title": f"Character Reference ({lead.get('handle', '@lead')})"},
        }
        workflow["9"] = {
            "class_type": "IPAdapterApply",
            "inputs": {
                "weight": 0.78,
                "noise": 0.05,
                "weight_type": "original",
                "start_at": 0.0,
                "end_at": 0.92,
                "model": ["1", 0],
                "image": ["8", 0],
            },
            "_meta": {"title": "Shotroom Identity Lock"},
        }
        workflow["5"]["inputs"]["model"] = ["9", 0]

    return {"prompt": workflow, "client_id": "shotroom-engine-v2"}


def compile_region_inpaint_workflow(
    shot: dict[str, Any],
    bible: dict[str, Any],
    box: dict[str, float],
    instruction: str,
    *,
    base_image_filename: str = "shot_source.png",
    mask_filename: str = "shot_region_mask.png",
    checkpoint: str = "sd_xl_inpaint_1.0.safetensors",
    denoise: float = 0.72,
) -> dict[str, Any]:
    """Compile a right-click boxed Region Revision into a ComfyUI VAEEncodeForInpaint graph."""
    base_pos, negative = compile_shot_prompt_text(shot, bible)
    region_pos = (
        f"[LOCAL REGION FIX x={box.get('x', 0):.2f} y={box.get('y', 0):.2f} "
        f"w={box.get('w', 0.2):.2f} h={box.get('h', 0.2):.2f}] {instruction.strip()}. {base_pos}"
    )
    seed = int(shot.get("seed") or 424242) + 17
    code = str(shot.get("code") or "SH01")

    workflow: dict[str, Any] = {
        "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": checkpoint}},
        "2": {"class_type": "LoadImage", "inputs": {"image": base_image_filename}},
        "3": {"class_type": "LoadImageMask", "inputs": {"image": mask_filename, "channel": "red"}},
        "4": {
            "class_type": "VAEEncodeForInpaint",
            "inputs": {
                "grow_mask_by": 12,
                "pixels": ["2", 0],
                "vae": ["1", 2],
                "mask": ["3", 0],
            },
        },
        "5": {"class_type": "CLIPTextEncode", "inputs": {"text": region_pos, "clip": ["1", 1]}},
        "6": {"class_type": "CLIPTextEncode", "inputs": {"text": negative, "clip": ["1", 1]}},
        "7": {
            "class_type": "KSampler",
            "inputs": {
                "seed": seed,
                "steps": 28,
                "cfg": 5.5,
                "sampler_name": "dpmpp_2m",
                "scheduler": "karras",
                "denoise": max(0.25, min(0.98, denoise)),
                "model": ["1", 0],
                "positive": ["5", 0],
                "negative": ["6", 0],
                "latent_image": ["4", 0],
            },
        },
        "8": {"class_type": "VAEDecode", "inputs": {"samples": ["7", 0], "vae": ["1", 2]}},
        "9": {
            "class_type": "SaveImage",
            "inputs": {"filename_prefix": f"shotroom_{code}_fix", "images": ["8", 0]},
        },
    }
    return {"prompt": workflow, "client_id": "shotroom-engine-v2"}


def compile_video_i2v_workflow(
    shot: dict[str, Any],
    bible: dict[str, Any],
    *,
    source_image_filename: str = "shot_keyframe.png",
    model_name: str = "wan2.1_i2v_480p_14B_fp8.safetensors",
) -> dict[str, Any]:
    """Compile a Shotroom keyframe shot into a Wan 2.1 Image-to-Video ComfyUI graph."""
    look = bible.get("look") or {}
    fps = int(look.get("fps") or 24)
    duration = max(1.0, min(10.0, float(shot.get("duration") or 4.0)))
    frame_count = max(17, int(round(duration * min(24, fps))))
    positive, negative = compile_shot_prompt_text(shot, bible)
    motion = str(shot.get("cameraMotion") or "push-in")
    seed = int(shot.get("seed") or 424242)
    code = str(shot.get("code") or "SH01")

    workflow: dict[str, Any] = {
        "1": {"class_type": "UNETLoader", "inputs": {"unet_name": model_name, "weight_dtype": "fp8_e4m3fn"}},
        "2": {"class_type": "LoadImage", "inputs": {"image": source_image_filename}},
        "3": {
            "class_type": "WanImageToVideo",
            "inputs": {
                "positive_prompt": f"{positive} Camera movement: {motion}.",
                "negative_prompt": negative,
                "length": frame_count,
                "fps": fps,
                "seed": seed,
                "start_image": ["2", 0],
                "model": ["1", 0],
            },
        },
        "4": {
            "class_type": "VHS_VideoCombine",
            "inputs": {
                "frame_rate": fps,
                "format": "video/h264-mp4",
                "filename_prefix": f"shotroom_{code}_i2v",
                "images": ["3", 0],
            },
        },
    }
    return {"prompt": workflow, "client_id": "shotroom-engine-v2"}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Compile a Shotroom project into ComfyUI API graphs.")
    parser.add_argument("project_json", type=Path, help="Path to .shotroom.json file")
    parser.add_argument("--shot", type=str, default=None, help="Shot code (e.g. SH01); defaults to first shot")
    parser.add_argument("--mode", choices=["still", "i2v"], default="still")
    parser.add_argument("-o", "--output", type=Path, default=None, help="Output ComfyUI workflow JSON")
    args = parser.parse_args(argv)

    if not args.project_json.exists():
        print(f"[comfyui-compiler] Not found: {args.project_json}", file=sys.stderr)
        return 1

    project = json.loads(args.project_json.read_text(encoding="utf-8"))
    shots = project.get("shots") or []
    if not shots:
        print("[comfyui-compiler] Project has 0 shots.", file=sys.stderr)
        return 1

    target = next((s for s in shots if s.get("code") == args.shot), shots[0]) if args.shot else shots[0]
    bible = project.get("bible") or {}
    graph = (
        compile_video_i2v_workflow(target, bible)
        if args.mode == "i2v"
        else compile_flux_still_workflow(target, bible)
    )
    rendered = json.dumps(graph, indent=2)
    if args.output:
        args.output.write_text(rendered, encoding="utf-8")
        print(f"[comfyui-compiler] Wrote ComfyUI graph -> {args.output}")
    else:
        print(rendered)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
