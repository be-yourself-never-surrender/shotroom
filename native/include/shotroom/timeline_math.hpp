#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace shotroom {

enum class FrameRateMode {
  Fps24,
  Fps25,
  Fps2997Drop,
  Fps30,
  Fps60
};

struct SmpteTimecode {
  int hours = 0;
  int minutes = 0;
  int seconds = 0;
  int frames = 0;
  bool dropFrame = false;
};

struct KeyframeSegment {
  float startScale = 1.0f;
  float endScale = 1.0f;
  float startX = 0.0f;
  float endX = 0.0f;
  float startY = 0.0f;
  float endY = 0.0f;
  // Cubic Bezier control points (x1, y1, x2, y2) in [0, 1]
  float p1x = 0.42f;
  float p1y = 0.0f;
  float p2x = 0.58f;
  float p2y = 1.0f;
};

struct EvaluatedTransform {
  float scale = 1.0f;
  float offsetX = 0.0f;
  float offsetY = 0.0f;
};

struct TimelineClipSpec {
  std::string code;
  std::string title;
  double durationSec = 4.0;
  std::string transition = "cut";  // cut | dissolve | fade-black
  std::string lut = "neutral";
  double playbackRate = 1.0;
};

struct SnapResult {
  double snappedTimeSec = 0.0;
  bool didSnap = false;
  double snapTargetSec = 0.0;
};

// SMPTE Drop-Frame (29.97 DF) and Non-Drop-Frame timecode math
int nominalFps(FrameRateMode mode) noexcept;
double exactFps(FrameRateMode mode) noexcept;
int64_t timecodeToFrameNumber(const SmpteTimecode& tc, FrameRateMode mode) noexcept;
SmpteTimecode frameNumberToTimecode(int64_t frameIndex, FrameRateMode mode) noexcept;
std::string formatSmpte(const SmpteTimecode& tc);
bool parseSmpte(const std::string& text, SmpteTimecode& outTc);

// Cubic Bezier easing solver (Newton-Raphson) & keyframe transform evaluator
float solveCubicBezierY(float t, float x1, float y1, float x2, float y2) noexcept;
EvaluatedTransform evaluateKeyframeSegment(const KeyframeSegment& seg, float progress) noexcept;

// Magnetic NLE timeline snapping to nearest clip cut point or playhead
SnapResult solveMagneticSnap(
    double candidateSec,
    const std::vector<double>& cutPointsSec,
    double toleranceSec = 0.18);

// CMX 3600 EDL generator & basic syntax validator
std::string generateCmx3600Edl(
    const std::string& projectTitle,
    const std::vector<TimelineClipSpec>& clips,
    FrameRateMode mode = FrameRateMode::Fps24);

bool validateCmx3600Edl(const std::string& edlText, int& outEventCount, std::string& outError);

}  // namespace shotroom
