#include "shotroom/audio_dsp.hpp"
#include "shotroom/color_science.hpp"
#include "shotroom/compositor.hpp"
#include "shotroom/timeline_math.hpp"

#include <cmath>
#include <cstdio>
#include <iostream>
#include <string>
#include <vector>

namespace {

int gFailures = 0;

void expect(bool cond, const std::string& label) {
  if (cond) {
    std::cout << "[PASS] " << label << "\n";
  } else {
    std::cerr << "[FAIL] " << label << "\n";
    gFailures++;
  }
}

void testColorScience() {
  // 1. Rec.709 <-> ACEScg matrix roundtrip accuracy
  const shotroom::RgbFloat orig{0.62f, 0.34f, 0.18f};
  const auto roundtrip = shotroom::acesCgToRec709(shotroom::rec709ToAcesCg(orig));
  expect(
      std::abs(roundtrip.r - orig.r) < 1e-3f &&
          std::abs(roundtrip.g - orig.g) < 1e-3f &&
          std::abs(roundtrip.b - orig.b) < 1e-3f,
      "Rec.709 <-> ACEScg 3x3 matrix roundtrip");

  // 2. Procedural Kodak 2383 .cube serialization, parsing & tetrahedral interpolation
  const auto generated = shotroom::generateFilmStockLut("kodak-2383", 17);
  const std::string cubeText = shotroom::serializeCubeLut(generated);
  shotroom::CubeLut3D parsed;
  std::string err;
  expect(shotroom::parseCubeLutText(cubeText, parsed, err), "Parse serialized Adobe .cube 3D LUT");
  expect(parsed.size == 17 && parsed.table.size() == 17u * 17u * 17u, "3D LUT dimensions 17^3");

  const auto shadow = shotroom::sampleLutTetrahedral(parsed, {0.15f, 0.15f, 0.15f});
  const auto highlight = shotroom::sampleLutTetrahedral(parsed, {0.85f, 0.85f, 0.85f});
  expect(shadow.b > shadow.r, "Kodak 2383 shadow cyan cool shift");
  expect(highlight.r > highlight.b, "Kodak 2383 highlight tungsten warm shift");

  // 3. Color wheel grading + 256-bin RGB histogram telemetry
  std::vector<uint8_t> frame = {
      255, 255, 255, 255,
      128, 128, 128, 255,
      2, 2, 2, 255,
      200, 100, 40, 255,
  };
  const auto hist = shotroom::analyzeRgbHistogram(frame.data(), 4, 4);
  expect(hist.pixelCount == 4 && hist.highlightClipPct == 25.0f && hist.shadowCrushPct == 25.0f,
         "Rec.709 256-bin histogram highlight clip & shadow crush metrics");

  shotroom::ColorWheelGrade grade;
  grade.exposureEv = 0.5f;
  grade.applyAcesFilmic = true;
  shotroom::gradeRgbBufferInPlace(frame.data(), 4, 4, grade, &parsed);
  expect(frame[4] > 0, "In-place RGB frame grading with 3D LUT + ACES");
}

void testCompositor() {
  auto bg = shotroom::createSolidFrame(16, 16, 20, 40, 80, 255);
  auto greenPlate = shotroom::createSolidFrame(16, 16, 22, 190, 56, 255);
  shotroom::ChromaKeyParams ck;
  shotroom::applyChromaKeyInPlace(greenPlate, ck);
  expect(greenPlate.data[3] < 20, "YCbCr chroma-key punches out green screen alpha");

  auto badge = shotroom::createSolidFrame(4, 4, 229, 169, 59, 255);
  shotroom::compositeOverlay(bg, badge, 2, 2, 1.0f, shotroom::BlendMode::Normal);
  const size_t idx = (2u * 16u + 2u) * 4u;
  expect(bg.data[idx] == 229 && bg.data[idx + 1] == 169 && bg.data[idx + 2] == 59,
         "V2 RGBA overlay composite onto V1 frame");

  auto toFrame = shotroom::createSolidFrame(16, 16, 220, 200, 180, 255);
  const auto midDissolve = shotroom::renderCrossDissolve(
      shotroom::createSolidFrame(16, 16, 20, 40, 80, 255), toFrame, 0.5f);
  expect(midDissolve.data[0] == 120 && midDissolve.data[1] == 120,
         "Cross-dissolve midpoint blend accuracy");

  const auto resized = shotroom::resizeFrameBilinear(toFrame, 8, 8);
  expect(resized.width == 8 && resized.height == 8 && resized.data[0] == 220,
         "Bilinear frame resizer preserves luminance");
}

void testAudioDsp() {
  // 1. ITU-R BS.1770-4 / EBU R128 loudness measurement & -14 LUFS normalization
  auto tone = shotroom::generateSineStereo(48000, 2.0, 1000.0, 0.25f);
  const auto before = shotroom::measureLoudnessR128(tone);
  expect(before.integratedLufs > -20.0 && before.integratedLufs < -8.0,
         "BS.1770-4 K-weighted loudness reading in expected range");

  shotroom::normalizeLoudnessInPlace(tone, -14.0, -1.0);
  const auto after = shotroom::measureLoudnessR128(tone);
  expect(std::abs(after.integratedLufs - (-14.0)) < 0.35 && after.truePeakDbfs <= -0.95,
         "EBU R128 -14 LUFS normalization with -1.0 dBFS peak ceiling");

  // 2. Lookahead sidechain auto-ducking reduces BGM energy during voice span
  auto bgm = shotroom::generateSineStereo(48000, 3.0, 220.0, 0.5f);
  const std::vector<shotroom::DuckingSpan> voiceSpans = {{1.0, 2.0}};
  shotroom::applySidechainDuckingInPlace(bgm, voiceSpans);
  auto windowPeak = [&](size_t startIdx, size_t len) {
    float pk = 0.0f;
    for (size_t i = startIdx; i < startIdx + len && i < bgm.left.size(); ++i) {
      pk = std::max(pk, std::abs(bgm.left[i]));
    }
    return pk;
  };
  const float untouchedPeak = windowPeak(4800, 1024);   // 0.1s window (before voice)
  const float duckedPeak = windowPeak(72000, 1024);     // 1.5s window (mid voice)
  expect(duckedPeak < untouchedPeak * 0.45f && duckedPeak > 0.05f,
         "Sidechain auto-ducking reduces BGM during A1 voice");

  // 3. RIFF PCM WAV write & read roundtrip + waveform peaks
  const std::string tmpWav = "shotroom_test_dsp.wav";
  std::string err;
  expect(shotroom::writeWavFile(tmpWav, bgm, err), "Write 16-bit stereo RIFF WAV");
  shotroom::AudioBufferStereo loaded;
  expect(shotroom::readWavFile(tmpWav, loaded, err) && loaded.frameCount() == bgm.frameCount(),
         "Read 16-bit stereo RIFF WAV roundtrip");
  std::remove(tmpWav.c_str());

  const auto peaks = shotroom::extractWaveformPeaks(loaded, 32);
  expect(peaks.size() == 32 && peaks[1] > peaks[16], "Waveform peaks reflect auto-ducked envelope");
}

void testTimelineMath() {
  // 1. SMPTE 24fps Non-Drop-Frame roundtrip
  const auto tc24 = shotroom::frameNumberToTimecode(24 * 65 + 12, shotroom::FrameRateMode::Fps24);
  expect(shotroom::formatSmpte(tc24) == "00:01:05:12", "SMPTE 24fps NDF formatting");

  // 2. SMPTE 29.97 Drop-Frame skips :00 and :01 at 00:01:00;02 (frame 1800)
  const auto dfMinute = shotroom::frameNumberToTimecode(1800, shotroom::FrameRateMode::Fps2997Drop);
  expect(shotroom::formatSmpte(dfMinute) == "00:01:00;02", "SMPTE 29.97 DF skips 00 & 01 at minute 1");
  expect(shotroom::timecodeToFrameNumber(dfMinute, shotroom::FrameRateMode::Fps2997Drop) == 1800,
         "SMPTE 29.97 DF inverse frame index roundtrip");

  // 3. Cubic Bezier keyframe & magnetic snap solver
  shotroom::KeyframeSegment kf;
  kf.startScale = 1.0f;
  kf.endScale = 1.4f;
  const auto mid = shotroom::evaluateKeyframeSegment(kf, 0.5f);
  expect(std::abs(mid.scale - 1.2f) < 0.02f, "Cubic Bezier symmetric ease-in-out midpoint");

  const auto snap = shotroom::solveMagneticSnap(4.11, {0.0, 4.0, 8.5}, 0.18);
  expect(snap.didSnap && snap.snappedTimeSec == 4.0, "Magnetic timeline snap within tolerance");

  // 4. CMX 3600 EDL generator & validator
  const std::vector<shotroom::TimelineClipSpec> clips = {
      {"S01", "Opening", 4.0, "cut", "kodak-2383", 1.0},
      {"S02", "Reveal", 3.5, "dissolve", "neutral", 1.25},
  };
  const std::string edl = shotroom::generateCmx3600Edl("Signal Zero", clips, shotroom::FrameRateMode::Fps24);
  int count = 0;
  std::string err;
  expect(shotroom::validateCmx3600Edl(edl, count, err) && count == 2,
         "CMX 3600 EDL generation & syntax validation (2 events)");
}

}  // namespace

int main() {
  testColorScience();
  testCompositor();
  testAudioDsp();
  testTimelineMath();

  if (gFailures > 0) {
    std::cerr << "\nNative C++20 Core Tests FAILED: " << gFailures << " failure(s).\n";
    return 1;
  }
  std::cout << "\nAll Shotroom Native C++20 Core Tests PASSED.\n";
  return 0;
}
