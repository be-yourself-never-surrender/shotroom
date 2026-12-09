#pragma once

#include <array>
#include <cstdint>
#include <string>
#include <vector>

namespace shotroom {

struct RgbFloat {
  float r = 0.0f;
  float g = 0.0f;
  float b = 0.0f;
};

struct ColorWheelGrade {
  // 3-way lift/gamma/gain + primary color balance (DaVinci Resolve model)
  RgbFloat lift{0.0f, 0.0f, 0.0f};
  RgbFloat gamma{1.0f, 1.0f, 1.0f};
  RgbFloat gain{1.0f, 1.0f, 1.0f};
  float exposureEv = 0.0f;      // -3.0 .. +3.0 stops
  float contrast = 1.0f;        // 0.4 .. 1.8
  float saturation = 1.0f;      // 0.0 .. 2.0
  float temperature = 0.0f;     // -1.0 (cool) .. +1.0 (warm)
  float tint = 0.0f;            // -1.0 (green) .. +1.0 (magenta)
  bool applyAcesFilmic = false;
};

struct CubeLut3D {
  std::string title;
  int size = 0;
  RgbFloat domainMin{0.0f, 0.0f, 0.0f};
  RgbFloat domainMax{1.0f, 1.0f, 1.0f};
  std::vector<RgbFloat> table;  // size * size * size entries in R-fastest Adobe .cube order

  bool isValid() const noexcept {
    return size >= 2 &&
           table.size() == static_cast<size_t>(size) * static_cast<size_t>(size) *
                               static_cast<size_t>(size);
  }
};

struct HistogramMetrics {
  std::array<uint32_t, 256> red{};
  std::array<uint32_t, 256> green{};
  std::array<uint32_t, 256> blue{};
  std::array<uint32_t, 256> luma{};
  float meanIre = 0.0f;
  float peakIre = 0.0f;
  float highlightClipPct = 0.0f;
  float shadowCrushPct = 0.0f;
  uint32_t pixelCount = 0;
};

// Rec.709 & sRGB electro-optical transfer functions
float srgbToLinear(float c) noexcept;
float linearToSrgb(float c) noexcept;
float rec709Luma(const RgbFloat& rgb) noexcept;

// Color matrix transforms (Rec.709 Linear <-> ACEScg AP1)
RgbFloat rec709ToAcesCg(const RgbFloat& c) noexcept;
RgbFloat acesCgToRec709(const RgbFloat& c) noexcept;
RgbFloat applyAcesFilmicCurve(const RgbFloat& linearRgb) noexcept;

// Primary Lift / Gamma / Gain + EV / Temp / Sat grading operator
RgbFloat applyColorWheelGrade(const RgbFloat& inputSrgb, const ColorWheelGrade& grade) noexcept;

// Adobe .cube 3D LUT parser, procedural film-stock generator & tetrahedral interpolator
bool parseCubeLutText(const std::string& cubeText, CubeLut3D& outLut, std::string& outError);
bool loadCubeLutFile(const std::string& filePath, CubeLut3D& outLut, std::string& outError);
CubeLut3D generateFilmStockLut(const std::string& stockName, int cubeSize = 17);
std::string serializeCubeLut(const CubeLut3D& lut);
RgbFloat sampleLutTetrahedral(const CubeLut3D& lut, const RgbFloat& rgb) noexcept;

// 8-bit packed RGB/RGBA frame grading and 256-bin Rec.709 histogram analyzer
void gradeRgbBufferInPlace(
    uint8_t* pixels,
    size_t pixelCount,
    int channels,
    const ColorWheelGrade& grade,
    const CubeLut3D* optionalLut = nullptr);

HistogramMetrics analyzeRgbHistogram(
    const uint8_t* pixels,
    size_t pixelCount,
    int channels);

}  // namespace shotroom
