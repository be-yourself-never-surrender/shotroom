#include "shotroom/timeline_math.hpp"

#include <algorithm>
#include <cctype>
#include <cmath>
#include <iomanip>
#include <sstream>

namespace shotroom {

int nominalFps(FrameRateMode mode) noexcept {
  switch (mode) {
    case FrameRateMode::Fps24: return 24;
    case FrameRateMode::Fps25: return 25;
    case FrameRateMode::Fps2997Drop: return 30;
    case FrameRateMode::Fps30: return 30;
    case FrameRateMode::Fps60: return 60;
  }
  return 24;
}

double exactFps(FrameRateMode mode) noexcept {
  if (mode == FrameRateMode::Fps2997Drop) return 30000.0 / 1001.0;
  return static_cast<double>(nominalFps(mode));
}

int64_t timecodeToFrameNumber(const SmpteTimecode& tc, FrameRateMode mode) noexcept {
  const int64_t fps = nominalFps(mode);
  const int64_t totalMinutes = static_cast<int64_t>(tc.hours) * 60 + tc.minutes;
  int64_t rawFrames =
      (totalMinutes * 60 + tc.seconds) * fps + tc.frames;

  if (mode == FrameRateMode::Fps2997Drop) {
    // SMPTE 29.97 DF drops 2 frame numbers every minute except every 10th minute
    const int64_t dropped = 2 * (totalMinutes - totalMinutes / 10);
    rawFrames -= dropped;
  }
  return std::max<int64_t>(0, rawFrames);
}

SmpteTimecode frameNumberToTimecode(int64_t frameIndex, FrameRateMode mode) noexcept {
  SmpteTimecode tc;
  tc.dropFrame = (mode == FrameRateMode::Fps2997Drop);
  int64_t f = std::max<int64_t>(0, frameIndex);

  if (mode == FrameRateMode::Fps2997Drop) {
    constexpr int64_t framesPer10Min = 17982;
    constexpr int64_t framesPerMin = 1798;
    const int64_t d = f / framesPer10Min;
    const int64_t m = f % framesPer10Min;
    int64_t adjusted = f + 18 * d;
    if (m >= 2) {
      adjusted += 2 * ((m - 2) / framesPerMin);
    }
    tc.frames = static_cast<int>(adjusted % 30);
    const int64_t totalSec = adjusted / 30;
    tc.seconds = static_cast<int>(totalSec % 60);
    const int64_t totalMin = totalSec / 60;
    tc.minutes = static_cast<int>(totalMin % 60);
    tc.hours = static_cast<int>(totalMin / 60);
    return tc;
  }

  const int64_t fps = nominalFps(mode);
  tc.frames = static_cast<int>(f % fps);
  const int64_t totalSec = f / fps;
  tc.seconds = static_cast<int>(totalSec % 60);
  const int64_t totalMin = totalSec / 60;
  tc.minutes = static_cast<int>(totalMin % 60);
  tc.hours = static_cast<int>(totalMin / 60);
  return tc;
}

std::string formatSmpte(const SmpteTimecode& tc) {
  std::ostringstream os;
  const char sep = tc.dropFrame ? ';' : ':';
  os << std::setfill('0')
     << std::setw(2) << tc.hours << ':'
     << std::setw(2) << tc.minutes << ':'
     << std::setw(2) << tc.seconds << sep
     << std::setw(2) << tc.frames;
  return os.str();
}

bool parseSmpte(const std::string& text, SmpteTimecode& outTc) {
  if (text.size() != 11) return false;
  if (text[2] != ':' || text[5] != ':' || (text[8] != ':' && text[8] != ';')) {
    return false;
  }
  try {
    SmpteTimecode tc;
    tc.hours = std::stoi(text.substr(0, 2));
    tc.minutes = std::stoi(text.substr(3, 2));
    tc.seconds = std::stoi(text.substr(6, 2));
    tc.frames = std::stoi(text.substr(9, 2));
    tc.dropFrame = (text[8] == ';');
    if (tc.minutes < 0 || tc.minutes >= 60 || tc.seconds < 0 || tc.seconds >= 60 || tc.frames < 0) {
      return false;
    }
    outTc = tc;
    return true;
  } catch (...) {
    return false;
  }
}

float solveCubicBezierY(float t, float x1, float y1, float x2, float y2) noexcept {
  const float xTarget = std::clamp(t, 0.0f, 1.0f);
  if (xTarget <= 0.0f) return 0.0f;
  if (xTarget >= 1.0f) return 1.0f;

  auto sampleX = [&](float u) noexcept -> float {
    const float inv = 1.0f - u;
    return 3.0f * inv * inv * u * x1 + 3.0f * inv * u * u * x2 + u * u * u;
  };
  auto sampleDx = [&](float u) noexcept -> float {
    const float inv = 1.0f - u;
    return 3.0f * inv * inv * x1 + 6.0f * inv * u * (x2 - x1) + 3.0f * u * u * (1.0f - x2);
  };
  auto sampleY = [&](float u) noexcept -> float {
    const float inv = 1.0f - u;
    return 3.0f * inv * inv * u * y1 + 3.0f * inv * u * u * y2 + u * u * u;
  };

  float u = xTarget;
  for (int iter = 0; iter < 8; ++iter) {
    const float err = sampleX(u) - xTarget;
    if (std::abs(err) < 1e-5f) break;
    const float dx = sampleDx(u);
    if (std::abs(dx) < 1e-6f) break;
    u = std::clamp(u - err / dx, 0.0f, 1.0f);
  }
  return sampleY(u);
}

EvaluatedTransform evaluateKeyframeSegment(const KeyframeSegment& seg, float progress) noexcept {
  const float eased = solveCubicBezierY(progress, seg.p1x, seg.p1y, seg.p2x, seg.p2y);
  return {
      seg.startScale + (seg.endScale - seg.startScale) * eased,
      seg.startX + (seg.endX - seg.startX) * eased,
      seg.startY + (seg.endY - seg.startY) * eased,
  };
}

SnapResult solveMagneticSnap(
    double candidateSec,
    const std::vector<double>& cutPointsSec,
    double toleranceSec) {
  SnapResult res;
  res.snappedTimeSec = std::max(0.0, candidateSec);
  double bestDist = toleranceSec;

  for (double cut : cutPointsSec) {
    const double d = std::abs(res.snappedTimeSec - cut);
    if (d <= bestDist) {
      bestDist = d;
      res.didSnap = true;
      res.snapTargetSec = cut;
      res.snappedTimeSec = cut;
    }
  }
  return res;
}

std::string generateCmx3600Edl(
    const std::string& projectTitle,
    const std::vector<TimelineClipSpec>& clips,
    FrameRateMode mode) {
  std::ostringstream out;
  std::string safeTitle;
  for (char ch : projectTitle) {
    if (std::isalnum(static_cast<unsigned char>(ch)) || ch == ' ' || ch == '_' || ch == '-') {
      safeTitle.push_back(static_cast<char>(std::toupper(static_cast<unsigned char>(ch))));
    }
  }
  if (safeTitle.empty()) safeTitle = "SHOTROOM_MASTER";

  out << "TITLE: " << safeTitle.substr(0, 64) << "\n";
  out << "FCM: " << (mode == FrameRateMode::Fps2997Drop ? "DROP FRAME" : "NON-DROP FRAME") << "\n\n";

  const double fps = exactFps(mode);
  int64_t recordCursorFrames = static_cast<int64_t>(std::llround(3600.0 * fps));

  for (size_t i = 0; i < clips.size(); ++i) {
    const auto& clip = clips[i];
    const int64_t durFrames = std::max<int64_t>(1, static_cast<int64_t>(std::llround(clip.durationSec * fps)));

    std::string reel;
    for (char ch : clip.code) {
      if (std::isalnum(static_cast<unsigned char>(ch))) {
        reel.push_back(static_cast<char>(std::toupper(static_cast<unsigned char>(ch))));
      }
    }
    if (reel.empty()) reel = "SHOT" + std::to_string(i + 1);
    if (reel.size() < 8) reel.append(8 - reel.size(), ' ');
    if (reel.size() > 8) reel = reel.substr(0, 8);

    const bool isDissolve = (clip.transition == "dissolve" && i > 0);
    std::ostringstream trans;
    if (isDissolve) {
      trans << "D    " << std::setw(3) << std::setfill('0') << std::max(1, nominalFps(mode) / 2);
    } else {
      trans << "C        ";
    }

    const std::string srcIn = formatSmpte(frameNumberToTimecode(0, mode));
    const std::string srcOut = formatSmpte(frameNumberToTimecode(durFrames, mode));
    const std::string recIn = formatSmpte(frameNumberToTimecode(recordCursorFrames, mode));
    const std::string recOut = formatSmpte(frameNumberToTimecode(recordCursorFrames + durFrames, mode));

    out << std::setw(3) << std::setfill('0') << (i + 1)
        << "  " << reel << " V     " << trans.str() << " "
        << srcIn << " " << srcOut << " " << recIn << " " << recOut << "\n";
    out << "* FROM CLIP NAME: " << clip.code << "_" << clip.title << "\n";
    if (!clip.lut.empty() && clip.lut != "neutral") {
      out << "* COMMENT: SHOTROOM LUT=" << clip.lut
          << " SPEED=" << std::fixed << std::setprecision(2) << clip.playbackRate << "x\n";
    }
    out << "\n";
    recordCursorFrames += durFrames;
  }

  return out.str();
}

bool validateCmx3600Edl(const std::string& edlText, int& outEventCount, std::string& outError) {
  std::istringstream in(edlText);
  std::string line;
  bool hasTitle = false;
  bool hasFcm = false;
  int events = 0;

  while (std::getline(in, line)) {
    if (line.rfind("TITLE:", 0) == 0) {
      hasTitle = true;
    } else if (line.rfind("FCM:", 0) == 0) {
      hasFcm = true;
    } else if (line.size() >= 3 && std::isdigit(static_cast<unsigned char>(line[0])) &&
               std::isdigit(static_cast<unsigned char>(line[1])) &&
               std::isdigit(static_cast<unsigned char>(line[2]))) {
      events++;
    }
  }

  if (!hasTitle) {
    outError = "Missing TITLE: header in CMX 3600 EDL.";
    return false;
  }
  if (!hasFcm) {
    outError = "Missing FCM: timecode mode header in CMX 3600 EDL.";
    return false;
  }
  outEventCount = events;
  return true;
}

}  // namespace shotroom
