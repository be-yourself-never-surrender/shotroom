#include "shotroom/compositor.hpp"

#include <algorithm>
#include <cmath>
#include <fstream>

namespace shotroom {

namespace {

inline float clamp01(float v) noexcept {
  return std::clamp(v, 0.0f, 1.0f);
}

inline uint8_t toU8(float v) noexcept {
  return static_cast<uint8_t>(std::lround(clamp01(v) * 255.0f));
}

inline float blendChannel(float bg, float fg, BlendMode mode) noexcept {
  switch (mode) {
    case BlendMode::Multiply:
      return bg * fg;
    case BlendMode::Screen:
      return 1.0f - (1.0f - bg) * (1.0f - fg);
    case BlendMode::Overlay:
      return (bg < 0.5f) ? (2.0f * bg * fg) : (1.0f - 2.0f * (1.0f - bg) * (1.0f - fg));
    case BlendMode::Normal:
    default:
      return fg;
  }
}

inline void rgbToCbCr(float r, float g, float b, float& cb, float& cr) noexcept {
  cb = -0.1146f * r - 0.3854f * g + 0.5000f * b;
  cr = 0.5000f * r - 0.4542f * g - 0.0458f * b;
}

inline float smoothstep(float edge0, float edge1, float x) noexcept {
  const float span = std::max(1e-5f, edge1 - edge0);
  const float t = clamp01((x - edge0) / span);
  return t * t * (3.0f - 2.0f * t);
}

}  // namespace

FrameRgba createSolidFrame(int width, int height, uint8_t r, uint8_t g, uint8_t b, uint8_t a) {
  FrameRgba frame;
  if (width <= 0 || height <= 0) return frame;
  frame.width = width;
  frame.height = height;
  frame.data.resize(static_cast<size_t>(width) * static_cast<size_t>(height) * 4u);
  for (size_t i = 0; i < frame.data.size(); i += 4) {
    frame.data[i + 0] = r;
    frame.data[i + 1] = g;
    frame.data[i + 2] = b;
    frame.data[i + 3] = a;
  }
  return frame;
}

void compositeOverlay(
    FrameRgba& dst,
    const FrameRgba& src,
    int dstX,
    int dstY,
    float opacity,
    BlendMode mode) {
  if (dst.empty() || src.empty()) return;
  const float masterOpacity = clamp01(opacity);
  if (masterOpacity <= 1e-4f) return;

  const int xStart = std::max(0, dstX);
  const int yStart = std::max(0, dstY);
  const int xEnd = std::min(dst.width, dstX + src.width);
  const int yEnd = std::min(dst.height, dstY + src.height);

  for (int y = yStart; y < yEnd; ++y) {
    const int sy = y - dstY;
    for (int x = xStart; x < xEnd; ++x) {
      const int sx = x - dstX;
      const size_t sIdx = (static_cast<size_t>(sy) * static_cast<size_t>(src.width) +
                           static_cast<size_t>(sx)) * 4u;
      const size_t dIdx = (static_cast<size_t>(y) * static_cast<size_t>(dst.width) +
                           static_cast<size_t>(x)) * 4u;

      const float sa = (static_cast<float>(src.data[sIdx + 3]) / 255.0f) * masterOpacity;
      if (sa <= 1e-4f) continue;

      const float sr = static_cast<float>(src.data[sIdx + 0]) / 255.0f;
      const float sg = static_cast<float>(src.data[sIdx + 1]) / 255.0f;
      const float sb = static_cast<float>(src.data[sIdx + 2]) / 255.0f;

      const float dr = static_cast<float>(dst.data[dIdx + 0]) / 255.0f;
      const float dg = static_cast<float>(dst.data[dIdx + 1]) / 255.0f;
      const float db = static_cast<float>(dst.data[dIdx + 2]) / 255.0f;
      const float da = static_cast<float>(dst.data[dIdx + 3]) / 255.0f;

      const float br = blendChannel(dr, sr, mode);
      const float bg = blendChannel(dg, sg, mode);
      const float bb = blendChannel(db, sb, mode);

      const float outA = sa + da * (1.0f - sa);
      dst.data[dIdx + 0] = toU8(br * sa + dr * (1.0f - sa));
      dst.data[dIdx + 1] = toU8(bg * sa + dg * (1.0f - sa));
      dst.data[dIdx + 2] = toU8(bb * sa + db * (1.0f - sa));
      dst.data[dIdx + 3] = toU8(outA);
    }
  }
}

void applyChromaKeyInPlace(FrameRgba& frame, const ChromaKeyParams& params) {
  if (frame.empty()) return;

  float keyCb = 0.0f;
  float keyCr = 0.0f;
  rgbToCbCr(params.keyR, params.keyG, params.keyB, keyCb, keyCr);

  const float sim = std::max(0.01f, params.similarity);
  const float smooth = std::max(0.005f, params.smoothness);
  const float spill = clamp01(params.spillSuppress);
  const bool greenScreen = params.keyG >= params.keyB;

  for (size_t i = 0; i < frame.data.size(); i += 4) {
    float r = static_cast<float>(frame.data[i + 0]) / 255.0f;
    float g = static_cast<float>(frame.data[i + 1]) / 255.0f;
    float b = static_cast<float>(frame.data[i + 2]) / 255.0f;
    const float a = static_cast<float>(frame.data[i + 3]) / 255.0f;

    float cb = 0.0f;
    float cr = 0.0f;
    rgbToCbCr(r, g, b, cb, cr);
    const float dist = std::hypot(cb - keyCb, cr - keyCr);
    const float matte = smoothstep(sim, sim + smooth, dist);

    if (spill > 1e-4f) {
      if (greenScreen) {
        const float excess = std::max(0.0f, g - 0.5f * (r + b));
        g = clamp01(g - excess * spill * (1.0f - matte * 0.45f));
      } else {
        const float excess = std::max(0.0f, b - 0.5f * (r + g));
        b = clamp01(b - excess * spill * (1.0f - matte * 0.45f));
      }
    }

    frame.data[i + 0] = toU8(r);
    frame.data[i + 1] = toU8(g);
    frame.data[i + 2] = toU8(b);
    frame.data[i + 3] = toU8(a * matte);
  }
}

FrameRgba renderCrossDissolve(const FrameRgba& from, const FrameRgba& to, float progress) {
  if (from.empty() || to.empty() || from.width != to.width || from.height != to.height) {
    return from;
  }
  const float p = clamp01(progress);
  const float inv = 1.0f - p;
  FrameRgba out;
  out.width = from.width;
  out.height = from.height;
  out.data.resize(from.data.size());

  for (size_t i = 0; i < from.data.size(); ++i) {
    const float v = static_cast<float>(from.data[i]) * inv + static_cast<float>(to.data[i]) * p;
    out.data[i] = static_cast<uint8_t>(std::clamp(static_cast<int>(std::lround(v)), 0, 255));
  }
  return out;
}

FrameRgba renderWipeTransition(
    const FrameRgba& from,
    const FrameRgba& to,
    float progress,
    float feather) {
  if (from.empty() || to.empty() || from.width != to.width || from.height != to.height) {
    return from;
  }
  const float p = clamp01(progress);
  const float f = std::max(0.002f, feather);
  FrameRgba out;
  out.width = from.width;
  out.height = from.height;
  out.data.resize(from.data.size());

  for (int y = 0; y < from.height; ++y) {
    for (int x = 0; x < from.width; ++x) {
      const float u = static_cast<float>(x) / static_cast<float>(std::max(1, from.width - 1));
      const float mask = 1.0f - smoothstep(p - f, p + f, u);
      const size_t idx = (static_cast<size_t>(y) * static_cast<size_t>(from.width) +
                          static_cast<size_t>(x)) * 4u;
      for (size_t c = 0; c < 4; ++c) {
        const float v = static_cast<float>(from.data[idx + c]) * (1.0f - mask) +
                        static_cast<float>(to.data[idx + c]) * mask;
        out.data[idx + c] = static_cast<uint8_t>(std::clamp(static_cast<int>(std::lround(v)), 0, 255));
      }
    }
  }
  return out;
}

FrameRgba resizeFrameBilinear(const FrameRgba& src, int targetWidth, int targetHeight) {
  FrameRgba out;
  if (src.empty() || targetWidth <= 0 || targetHeight <= 0) return out;
  out.width = targetWidth;
  out.height = targetHeight;
  out.data.resize(static_cast<size_t>(targetWidth) * static_cast<size_t>(targetHeight) * 4u);

  const float scaleX = static_cast<float>(src.width) / static_cast<float>(targetWidth);
  const float scaleY = static_cast<float>(src.height) / static_cast<float>(targetHeight);

  for (int y = 0; y < targetHeight; ++y) {
    const float sy = std::clamp((static_cast<float>(y) + 0.5f) * scaleY - 0.5f, 0.0f,
                                static_cast<float>(src.width > 0 ? src.height - 1 : 0));
    const int y0 = static_cast<int>(std::floor(sy));
    const int y1 = std::min(src.height - 1, y0 + 1);
    const float fy = sy - static_cast<float>(y0);

    for (int x = 0; x < targetWidth; ++x) {
      const float sx = std::clamp((static_cast<float>(x) + 0.5f) * scaleX - 0.5f, 0.0f,
                                  static_cast<float>(src.width - 1));
      const int x0 = static_cast<int>(std::floor(sx));
      const int x1 = std::min(src.width - 1, x0 + 1);
      const float fx = sx - static_cast<float>(x0);

      const size_t i00 = (static_cast<size_t>(y0) * static_cast<size_t>(src.width) + static_cast<size_t>(x0)) * 4u;
      const size_t i10 = (static_cast<size_t>(y0) * static_cast<size_t>(src.width) + static_cast<size_t>(x1)) * 4u;
      const size_t i01 = (static_cast<size_t>(y1) * static_cast<size_t>(src.width) + static_cast<size_t>(x0)) * 4u;
      const size_t i11 = (static_cast<size_t>(y1) * static_cast<size_t>(src.width) + static_cast<size_t>(x1)) * 4u;
      const size_t dstIdx = (static_cast<size_t>(y) * static_cast<size_t>(targetWidth) + static_cast<size_t>(x)) * 4u;

      for (size_t c = 0; c < 4; ++c) {
        const float top = static_cast<float>(src.data[i00 + c]) * (1.0f - fx) +
                          static_cast<float>(src.data[i10 + c]) * fx;
        const float bot = static_cast<float>(src.data[i01 + c]) * (1.0f - fx) +
                          static_cast<float>(src.data[i11 + c]) * fx;
        out.data[dstIdx + c] = static_cast<uint8_t>(
            std::clamp(static_cast<int>(std::lround(top * (1.0f - fy) + bot * fy)), 0, 255));
      }
    }
  }
  return out;
}

bool writePpmFile(const std::string& path, const FrameRgba& frame, std::string& outError) {
  if (frame.empty()) {
    outError = "Cannot export empty RGBA frame to PPM.";
    return false;
  }
  std::ofstream out(path, std::ios::binary);
  if (!out) {
    outError = "Unable to open PPM output path: " + path;
    return false;
  }
  out << "P6\n" << frame.width << " " << frame.height << "\n255\n";
  for (size_t i = 0; i < frame.data.size(); i += 4) {
    out.write(reinterpret_cast<const char*>(&frame.data[i]), 3);
  }
  return out.good();
}

}  // namespace shotroom
