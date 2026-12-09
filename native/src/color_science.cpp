#include "shotroom/color_science.hpp"

#include <algorithm>
#include <cmath>
#include <fstream>
#include <iomanip>
#include <sstream>

namespace shotroom {

namespace {

inline float clamp01(float v) noexcept {
  return std::clamp(v, 0.0f, 1.0f);
}

inline RgbFloat lerpRgb(const RgbFloat& a, const RgbFloat& b, float t) noexcept {
  return {
      a.r + (b.r - a.r) * t,
      a.g + (b.g - a.g) * t,
      a.b + (b.b - a.b) * t,
  };
}

inline RgbFloat lutAt(const CubeLut3D& lut, int r, int g, int b) noexcept {
  const int n = lut.size;
  const int ri = std::clamp(r, 0, n - 1);
  const int gi = std::clamp(g, 0, n - 1);
  const int bi = std::clamp(b, 0, n - 1);
  const size_t idx =
      static_cast<size_t>(bi) * static_cast<size_t>(n) * static_cast<size_t>(n) +
      static_cast<size_t>(gi) * static_cast<size_t>(n) +
      static_cast<size_t>(ri);
  return lut.table[idx];
}

}  // namespace

float srgbToLinear(float c) noexcept {
  const float x = clamp01(c);
  return (x <= 0.04045f) ? (x / 12.92f) : std::pow((x + 0.055f) / 1.055f, 2.4f);
}

float linearToSrgb(float c) noexcept {
  const float x = std::max(0.0f, c);
  const float encoded =
      (x <= 0.0031308f) ? (12.92f * x) : (1.055f * std::pow(x, 1.0f / 2.4f) - 0.055f);
  return clamp01(encoded);
}

float rec709Luma(const RgbFloat& rgb) noexcept {
  return 0.2126f * rgb.r + 0.7152f * rgb.g + 0.0722f * rgb.b;
}

RgbFloat rec709ToAcesCg(const RgbFloat& c) noexcept {
  // Standard sRGB/Rec.709 (D65) linear -> ACEScg AP1 (D60 adapted) 3x3 matrix
  return {
      0.613097f * c.r + 0.339523f * c.g + 0.047379f * c.b,
      0.070194f * c.r + 0.916354f * c.g + 0.013452f * c.b,
      0.020616f * c.r + 0.109570f * c.g + 0.869815f * c.b,
  };
}

RgbFloat acesCgToRec709(const RgbFloat& c) noexcept {
  // Inverse ACEScg AP1 -> Rec.709 linear 3x3 matrix
  return {
      1.704859f * c.r - 0.621716f * c.g - 0.083143f * c.b,
      -0.130077f * c.r + 1.140736f * c.g - 0.010659f * c.b,
      -0.023964f * c.r - 0.128975f * c.g + 1.152939f * c.b,
  };
}

RgbFloat applyAcesFilmicCurve(const RgbFloat& linearRgb) noexcept {
  // Narkowicz ACES filmic approximation (calibrated for real-time cinema previews)
  auto curve = [](float x) noexcept -> float {
    const float v = std::max(0.0f, x);
    constexpr float a = 2.51f;
    constexpr float b = 0.03f;
    constexpr float c = 2.43f;
    constexpr float d = 0.59f;
    constexpr float e = 0.14f;
    return clamp01((v * (a * v + b)) / (v * (c * v + d) + e));
  };
  return {curve(linearRgb.r), curve(linearRgb.g), curve(linearRgb.b)};
}

RgbFloat applyColorWheelGrade(const RgbFloat& inputSrgb, const ColorWheelGrade& grade) noexcept {
  // Convert to scene-linear for exposure & white-balance math
  RgbFloat lin{
      srgbToLinear(inputSrgb.r),
      srgbToLinear(inputSrgb.g),
      srgbToLinear(inputSrgb.b),
  };

  // Exposure stops (2^EV)
  const float evGain = std::pow(2.0f, grade.exposureEv);
  lin.r *= evGain;
  lin.g *= evGain;
  lin.b *= evGain;

  // White balance temperature & green/magenta tint
  lin.r *= (1.0f + grade.temperature * 0.26f);
  lin.b *= (1.0f - grade.temperature * 0.26f);
  lin.g *= (1.0f - grade.tint * 0.18f);

  // Lift / Gain in linear light
  lin.r = lin.r * grade.gain.r + grade.lift.r * 0.25f;
  lin.g = lin.g * grade.gain.g + grade.lift.g * 0.25f;
  lin.b = lin.b * grade.gain.b + grade.lift.b * 0.25f;

  // Gamma power wheel (safe floor to avoid NaN)
  auto applyGamma = [](float v, float g) noexcept -> float {
    const float safeG = std::clamp(g, 0.2f, 4.0f);
    return std::pow(std::max(0.0f, v), 1.0f / safeG);
  };
  lin.r = applyGamma(lin.r, grade.gamma.r);
  lin.g = applyGamma(lin.g, grade.gamma.g);
  lin.b = applyGamma(lin.b, grade.gamma.b);

  if (grade.applyAcesFilmic) {
    lin = applyAcesFilmicCurve(lin);
  }

  // Encode back to Rec.709 display space for contrast & saturation pivot
  RgbFloat out{
      linearToSrgb(lin.r),
      linearToSrgb(lin.g),
      linearToSrgb(lin.b),
  };

  // Mid-gray contrast pivot (0.5 display space)
  out.r = clamp01((out.r - 0.5f) * grade.contrast + 0.5f);
  out.g = clamp01((out.g - 0.5f) * grade.contrast + 0.5f);
  out.b = clamp01((out.b - 0.5f) * grade.contrast + 0.5f);

  // Rec.709 saturation blend
  const float y = rec709Luma(out);
  out.r = clamp01(y + (out.r - y) * grade.saturation);
  out.g = clamp01(y + (out.g - y) * grade.saturation);
  out.b = clamp01(y + (out.b - y) * grade.saturation);

  return out;
}

bool parseCubeLutText(const std::string& cubeText, CubeLut3D& outLut, std::string& outError) {
  CubeLut3D lut;
  std::istringstream stream(cubeText);
  std::string line;

  while (std::getline(stream, line)) {
    const size_t first = line.find_first_not_of(" \t\r\n");
    if (first == std::string::npos) continue;
    const std::string trimmed = line.substr(first);
    if (trimmed[0] == '#') continue;

    std::istringstream ls(trimmed);
    std::string token;
    ls >> token;

    if (token == "TITLE") {
      std::string rest;
      std::getline(ls, rest);
      const size_t q1 = rest.find('"');
      const size_t q2 = rest.rfind('"');
      if (q1 != std::string::npos && q2 != std::string::npos && q2 > q1) {
        lut.title = rest.substr(q1 + 1, q2 - q1 - 1);
      } else {
        lut.title = rest;
      }
      continue;
    }

    if (token == "LUT_3D_SIZE") {
      if (!(ls >> lut.size) || lut.size < 2 || lut.size > 129) {
        outError = "Invalid LUT_3D_SIZE (expected integer between 2 and 129).";
        return false;
      }
      lut.table.reserve(
          static_cast<size_t>(lut.size) * static_cast<size_t>(lut.size) *
          static_cast<size_t>(lut.size));
      continue;
    }

    if (token == "DOMAIN_MIN") {
      ls >> lut.domainMin.r >> lut.domainMin.g >> lut.domainMin.b;
      continue;
    }

    if (token == "DOMAIN_MAX") {
      ls >> lut.domainMax.r >> lut.domainMax.g >> lut.domainMax.b;
      continue;
    }

    // Parse RGB triplet
    try {
      const float r = std::stof(token);
      float g = 0.0f;
      float b = 0.0f;
      if (ls >> g >> b) {
        lut.table.push_back({r, g, b});
      }
    } catch (...) {
      // Ignore unrecognized metadata keywords (e.g., LUT_3D_INPUT_RANGE)
    }
  }

  if (!lut.isValid()) {
    outError = "Incomplete 3D LUT data: entry count does not match LUT_3D_SIZE^3.";
    return false;
  }

  outLut = std::move(lut);
  return true;
}

bool loadCubeLutFile(const std::string& filePath, CubeLut3D& outLut, std::string& outError) {
  std::ifstream in(filePath);
  if (!in) {
    outError = "Could not open .cube LUT file: " + filePath;
    return false;
  }
  std::ostringstream ss;
  ss << in.rdbuf();
  return parseCubeLutText(ss.str(), outLut, outError);
}

CubeLut3D generateFilmStockLut(const std::string& stockName, int cubeSize) {
  const int n = std::clamp(cubeSize, 2, 65);
  CubeLut3D lut;
  lut.title = "Shotroom_" + stockName;
  lut.size = n;
  lut.table.reserve(static_cast<size_t>(n) * static_cast<size_t>(n) * static_cast<size_t>(n));

  for (int b = 0; b < n; ++b) {
    for (int g = 0; g < n; ++g) {
      for (int r = 0; r < n; ++r) {
        RgbFloat c{
            static_cast<float>(r) / static_cast<float>(n - 1),
            static_cast<float>(g) / static_cast<float>(n - 1),
            static_cast<float>(b) / static_cast<float>(n - 1),
        };
        const float y = rec709Luma(c);
        const float hiWeight = clamp01((y - 0.18f) / 0.68f);

        if (stockName == "kodak-2383") {
          const RgbFloat shadow{0.92f, 0.99f, 1.05f};
          const RgbFloat hi{1.06f, 1.01f, 0.92f};
          const RgbFloat tint = lerpRgb(shadow, hi, hiWeight);
          c.r = std::pow(clamp01(c.r * tint.r), 1.04f);
          c.g = std::pow(clamp01(c.g * tint.g), 1.04f);
          c.b = std::pow(clamp01(c.b * tint.b), 1.04f);
        } else if (stockName == "neo-noir") {
          const RgbFloat shadow{0.84f, 1.02f, 1.12f};
          const RgbFloat hi{1.08f, 0.98f, 0.86f};
          const RgbFloat tint = lerpRgb(shadow, hi, hiWeight);
          c.r = clamp01(c.r * tint.r);
          c.g = clamp01(c.g * tint.g);
          c.b = clamp01(c.b * tint.b);
        } else if (stockName == "bleach-bypass") {
          c.r = clamp01(((y + (c.r - y) * 0.56f) - 0.5f) * 1.24f + 0.5f);
          c.g = clamp01(((y + (c.g - y) * 0.56f) - 0.5f) * 1.24f + 0.5f);
          c.b = clamp01(((y + (c.b - y) * 0.56f) - 0.5f) * 1.24f + 0.5f);
        } else if (stockName == "mono-35mm") {
          const float bw = clamp01(((0.32f * c.r + 0.56f * c.g + 0.12f * c.b) - 0.5f) * 1.18f + 0.5f);
          c = {bw, bw, bw};
        }
        lut.table.push_back(c);
      }
    }
  }
  return lut;
}

std::string serializeCubeLut(const CubeLut3D& lut) {
  std::ostringstream out;
  out << "# Generated by Shotroom Native C++20 Color Science Core\n";
  out << "TITLE \"" << (lut.title.empty() ? "ShotroomLUT" : lut.title) << "\"\n";
  out << "LUT_3D_SIZE " << lut.size << "\n";
  out << "DOMAIN_MIN " << lut.domainMin.r << " " << lut.domainMin.g << " " << lut.domainMin.b << "\n";
  out << "DOMAIN_MAX " << lut.domainMax.r << " " << lut.domainMax.g << " " << lut.domainMax.b << "\n\n";
  out << std::fixed << std::setprecision(6);
  for (const auto& c : lut.table) {
    out << c.r << " " << c.g << " " << c.b << "\n";
  }
  return out.str();
}

RgbFloat sampleLutTetrahedral(const CubeLut3D& lut, const RgbFloat& rgb) noexcept {
  if (!lut.isValid()) return rgb;

  const auto norm = [](float v, float lo, float hi) noexcept -> float {
    const float span = std::max(1e-6f, hi - lo);
    return clamp01((v - lo) / span);
  };

  const float maxIdx = static_cast<float>(lut.size - 1);
  const float rx = norm(rgb.r, lut.domainMin.r, lut.domainMax.r) * maxIdx;
  const float gy = norm(rgb.g, lut.domainMin.g, lut.domainMax.g) * maxIdx;
  const float bz = norm(rgb.b, lut.domainMin.b, lut.domainMax.b) * maxIdx;

  const int r0 = std::min(static_cast<int>(std::floor(rx)), lut.size - 2);
  const int g0 = std::min(static_cast<int>(std::floor(gy)), lut.size - 2);
  const int b0 = std::min(static_cast<int>(std::floor(bz)), lut.size - 2);
  const int r1 = r0 + 1;
  const int g1 = g0 + 1;
  const int b1 = b0 + 1;

  const float dr = rx - static_cast<float>(r0);
  const float dg = gy - static_cast<float>(g0);
  const float db = bz - static_cast<float>(b0);

  // Exact 6-tetrahedra barycentric interpolation (matches DaVinci Resolve / OCIO precision)
  const RgbFloat c000 = lutAt(lut, r0, g0, b0);
  const RgbFloat c111 = lutAt(lut, r1, g1, b1);

  auto combine = [](const RgbFloat& a, const RgbFloat& b, const RgbFloat& c, const RgbFloat& d,
                    float w1, float w2, float w3) noexcept -> RgbFloat {
    return {
        clamp01(a.r + (b.r - a.r) * w1 + (c.r - b.r) * w2 + (d.r - c.r) * w3),
        clamp01(a.g + (b.g - a.g) * w1 + (c.g - b.g) * w2 + (d.g - c.g) * w3),
        clamp01(a.b + (b.b - a.b) * w1 + (c.b - b.b) * w2 + (d.b - c.b) * w3),
    };
  };

  if (dr >= dg) {
    if (dg >= db) {
      return combine(c000, lutAt(lut, r1, g0, b0), lutAt(lut, r1, g1, b0), c111, dr, dg, db);
    } else if (dr >= db) {
      return combine(c000, lutAt(lut, r1, g0, b0), lutAt(lut, r1, g0, b1), c111, dr, db, dg);
    } else {
      return combine(c000, lutAt(lut, r0, g0, b1), lutAt(lut, r1, g0, b1), c111, db, dr, dg);
    }
  } else {
    if (db >= dg) {
      return combine(c000, lutAt(lut, r0, g0, b1), lutAt(lut, r0, g1, b1), c111, db, dg, dr);
    } else if (db >= dr) {
      return combine(c000, lutAt(lut, r0, g1, b0), lutAt(lut, r0, g1, b1), c111, dg, db, dr);
    } else {
      return combine(c000, lutAt(lut, r0, g1, b0), lutAt(lut, r1, g1, b0), c111, dg, dr, db);
    }
  }
}

void gradeRgbBufferInPlace(
    uint8_t* pixels,
    size_t pixelCount,
    int channels,
    const ColorWheelGrade& grade,
    const CubeLut3D* optionalLut) {
  if (!pixels || channels < 3) return;
  const bool useLut = optionalLut && optionalLut->isValid();

  for (size_t i = 0; i < pixelCount; ++i) {
    const size_t offset = i * static_cast<size_t>(channels);
    RgbFloat c{
        static_cast<float>(pixels[offset + 0]) / 255.0f,
        static_cast<float>(pixels[offset + 1]) / 255.0f,
        static_cast<float>(pixels[offset + 2]) / 255.0f,
    };
    c = applyColorWheelGrade(c, grade);
    if (useLut) {
      c = sampleLutTetrahedral(*optionalLut, c);
    }
    pixels[offset + 0] = static_cast<uint8_t>(std::lround(clamp01(c.r) * 255.0f));
    pixels[offset + 1] = static_cast<uint8_t>(std::lround(clamp01(c.g) * 255.0f));
    pixels[offset + 2] = static_cast<uint8_t>(std::lround(clamp01(c.b) * 255.0f));
  }
}

HistogramMetrics analyzeRgbHistogram(
    const uint8_t* pixels,
    size_t pixelCount,
    int channels) {
  HistogramMetrics m;
  if (!pixels || pixelCount == 0 || channels < 3) return m;

  uint64_t lumaSum = 0;
  uint8_t maxLuma = 0;
  uint32_t clipped = 0;
  uint32_t crushed = 0;

  for (size_t i = 0; i < pixelCount; ++i) {
    const size_t off = i * static_cast<size_t>(channels);
    const uint8_t r = pixels[off + 0];
    const uint8_t g = pixels[off + 1];
    const uint8_t b = pixels[off + 2];
    const uint8_t y = static_cast<uint8_t>(
        std::clamp<int>(static_cast<int>(std::lround(0.2126 * r + 0.7152 * g + 0.0722 * b)), 0, 255));

    m.red[r]++;
    m.green[g]++;
    m.blue[b]++;
    m.luma[y]++;

    lumaSum += y;
    if (y > maxLuma) maxLuma = y;
    if (r >= 252 || g >= 252 || b >= 252) clipped++;
    if (y <= 6) crushed++;
  }

  m.pixelCount = static_cast<uint32_t>(pixelCount);
  m.meanIre = static_cast<float>((static_cast<double>(lumaSum) / static_cast<double>(pixelCount)) / 2.55);
  m.peakIre = static_cast<float>(static_cast<double>(maxLuma) / 2.55);
  m.highlightClipPct = static_cast<float>(static_cast<double>(clipped) * 100.0 / static_cast<double>(pixelCount));
  m.shadowCrushPct = static_cast<float>(static_cast<double>(crushed) * 100.0 / static_cast<double>(pixelCount));
  return m;
}

}  // namespace shotroom
