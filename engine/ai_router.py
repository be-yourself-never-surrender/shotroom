#!/usr/bin/env python3
"""Shotroom Multi-Provider AI Router & Production Cost Estimator.

Provides headless Python routing across 9router / OpenAI-compatible gateways,
Google Gemini, Anthropic Claude, Fal.ai, Kling, ElevenLabs, and local Ollama,
plus deterministic production budget estimation for unlimited-length films.
"""

from __future__ import annotations

import json
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class ProviderRateCard:
    provider: str
    category: str
    unit_label: str
    usd_per_unit: float


# Reference API rate cards for offline pre-production cost budgeting
RATE_CARDS: dict[str, ProviderRateCard] = {
    "openai-script": ProviderRateCard("openai", "script", "1k tokens", 0.005),
    "gemini-script": ProviderRateCard("gemini", "script", "1k tokens", 0.0015),
    "9router-script": ProviderRateCard("9router", "script", "1k tokens", 0.002),
    "ollama-script": ProviderRateCard("ollama", "script", "local", 0.0),
    "fal-flux-pro": ProviderRateCard("fal", "image", "frame", 0.04),
    "openai-gpt-image-1": ProviderRateCard("openai", "image", "frame", 0.042),
    "comfyui-local": ProviderRateCard("comfyui", "image", "local", 0.0),
    "kling-v2": ProviderRateCard("kling", "video", "5s clip", 0.35),
    "runway-gen4": ProviderRateCard("runway", "video", "5s clip", 0.40),
    "luma-ray2": ProviderRateCard("luma", "video", "5s clip", 0.32),
    "elevenlabs-tts": ProviderRateCard("elevenlabs", "voice", "1k chars", 0.18),
    "openai-tts": ProviderRateCard("openai", "voice", "1k chars", 0.015),
}


def estimate_production_budget(
    target_duration_seconds: float,
    *,
    avg_shot_seconds: float = 5.0,
    character_count: int = 3,
    set_count: int = 2,
    image_tier: str = "fal-flux-pro",
    video_tier: str = "kling-v2",
    voice_tier: str = "elevenlabs-tts",
    revision_multiplier: float = 1.25,
) -> dict[str, Any]:
    """Estimate shot count and approximate BYOK API spend for any film duration (30s to 2h+)."""
    safe_dur = max(5.0, float(target_duration_seconds))
    safe_beat = max(1.5, float(avg_shot_seconds))
    shot_count = max(1, int(round(safe_dur / safe_beat)))
    casting_frames = max(0, character_count) * 2 + max(0, set_count) * 2

    img_rate = RATE_CARDS.get(image_tier, RATE_CARDS["fal-flux-pro"]).usd_per_unit
    vid_rate = RATE_CARDS.get(video_tier, RATE_CARDS["kling-v2"]).usd_per_unit
    vo_rate = RATE_CARDS.get(voice_tier, RATE_CARDS["elevenlabs-tts"]).usd_per_unit

    # Roughly 13 spoken characters per second when voiceover runs ~70% of runtime
    est_vo_chars = safe_dur * 13.0 * 0.7
    image_cost = (shot_count + casting_frames) * img_rate * revision_multiplier
    video_cost = shot_count * (safe_beat / 5.0) * vid_rate * revision_multiplier
    voice_cost = (est_vo_chars / 1000.0) * vo_rate
    total_usd = round(image_cost + video_cost + voice_cost, 2)

    return {
        "targetDurationSeconds": safe_dur,
        "estimatedShots": shot_count,
        "castingAndSetPlates": casting_frames,
        "revisionMultiplier": revision_multiplier,
        "breakdownUsd": {
            "imagesAndCasting": round(image_cost, 2),
            "videoAnimation": round(video_cost, 2),
            "voiceoverTts": round(voice_cost, 2),
        },
        "estimatedTotalUsd": total_usd,
    }


def build_openai_chat_request(
    *,
    base_url: str,
    api_key: str,
    model: str,
    system_prompt: str,
    user_prompt: str,
    temperature: float = 0.7,
) -> tuple[str, dict[str, str], dict[str, Any]]:
    """Build a normalized OpenAI / 9router / OpenRouter chat completions payload."""
    clean_base = base_url.rstrip("/")
    url = clean_base if clean_base.endswith("/chat/completions") else f"{clean_base}/chat/completions"
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}",
        "User-Agent": "ShotroomPythonEngine/2.0",
    }
    payload = {
        "model": model,
        "temperature": temperature,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    return url, headers, payload


def post_json_with_retry(
    url: str,
    headers: dict[str, str],
    payload: dict[str, Any],
    *,
    max_retries: int = 2,
    timeout_sec: int = 90,
) -> dict[str, Any]:
    """Execute an HTTPS JSON POST with exponential backoff on transient 429/5xx responses."""
    raw = json.dumps(payload).encode("utf-8")
    last_error: Exception | None = None

    for attempt in range(max_retries + 1):
        req = urllib.request.Request(url, data=raw, headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=timeout_sec) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            last_error = exc
            if exc.code in (429, 500, 502, 503, 504) and attempt < max_retries:
                time.sleep(0.8 * (2**attempt))
                continue
            raise
        except Exception as exc:
            last_error = exc
            if attempt < max_retries:
                time.sleep(0.8 * (2**attempt))
                continue
            raise

    raise RuntimeError(f"AI router failed after retries: {last_error}")
