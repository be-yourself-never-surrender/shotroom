#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace shotroom {

enum class BlendMode {
  Normal,
  Multiply,
  Screen,
  Overlay
};

struct FrameRgba {
  int width = 0;
  int height = 0;
  std::vector<uint8_t> data;  // width * height * 4 (RGBA8)

  bool empty() const noexcept {
    return width <= 0 || height <= 0 ||
           data.size() != static_cast<size_t>(width) * static_cast<size_t>(height) * 4u;
  }
};

struct ChromaKeyParams {
  float keyR = 0.08f;
  float keyG = 0.72f;
  float keyB = 0.22f;
  float similarity = 0.18f;
  float smoothness = 0.08f;
  float spillSuppress = 0.75f;
};

// Allocate a solid RGBA8 cinema canvas frame
FrameRgba createSolidFrame(int width, int height, uint8_t r, uint8_t g, uint8_t b, uint8_t a = 255);

// Porter-Duff Over + cinema blend modes (V2 Overlay over V1 Video)
void compositeOverlay(
    FrameRgba& dst,
    const FrameRgba& src,
    int dstX,
    int dstY,
    float opacity = 1.0f,
    BlendMode mode = BlendMode::Normal);

// Rec.709 YCbCr Euclidean chroma-key cutout with green/blue spill suppression
void applyChromaKeyInPlace(FrameRgba& frame, const ChromaKeyParams& params);

// Frame transitions (Cross-Dissolve, Dip-to-Black, Horizontal Wipe)
FrameRgba renderCrossDissolve(const FrameRgba& from, const FrameRgba& to, float progress);
FrameRgba renderWipeTransition(const FrameRgba& from, const FrameRgba& to, float progress, float feather = 0.04f);

// High-quality Lanczos-3 / bilinear resizer for 720p / 1080p / 4K mastering
FrameRgba resizeFrameBilinear(const FrameRgba& src, int targetWidth, int targetHeight);

// Portable Pixmap (PPM P6) export for zero-dependency frame inspection
bool writePpmFile(const std::string& path, const FrameRgba& frame, std::string& outError);

}  // namespace shotroom
