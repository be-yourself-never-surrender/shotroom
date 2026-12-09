#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace shotroom {

struct AudioBufferStereo {
  uint32_t sampleRate = 48000;
  std::vector<float> left;
  std::vector<float> right;

  size_t frameCount() const noexcept { return left.size(); }
  double durationSeconds() const noexcept {
    return sampleRate > 0 ? static_cast<double>(left.size()) / static_cast<double>(sampleRate) : 0.0;
  }
};

struct LoudnessReport {
  double integratedLufs = -70.0;
  double momentaryMaxLufs = -70.0;
  double truePeakDbfs = -96.0;
  double rmsLeftDbfs = -96.0;
  double rmsRightDbfs = -96.0;
  double gainOffsetForMinus14LufsDb = 0.0;
};

struct DuckingSpan {
  double startSec = 0.0;
  double endSec = 0.0;
};

struct SidechainDuckConfig {
  float duckGainLinear = 0.32f;     // Target gain multiplier during voice activity (~ -10 dB)
  float attackMs = 85.0f;           // Smooth ramp-down into voice cue
  float releaseMs = 240.0f;         // Natural swell back up after voice ends
  float preRollMs = 90.0f;          // Lookahead anticipation before voice starts
};

// Standard RIFF 16-bit PCM stereo WAV I/O (zero external dependencies)
bool readWavFile(const std::string& path, AudioBufferStereo& outBuf, std::string& outError);
bool writeWavFile(const std::string& path, const AudioBufferStereo& buf, std::string& outError);

// ITU-R BS.1770-4 / EBU R128 K-weighted stereo loudness & true-peak metering
LoudnessReport measureLoudnessR128(const AudioBufferStereo& buf);

// Normalize audio buffer to target integrated LUFS with brickwall peak ceiling
void normalizeLoudnessInPlace(
    AudioBufferStereo& buf,
    double targetLufs = -14.0,
    double truePeakCeilingDbfs = -1.0);

// Apply smooth lookahead sidechain auto-ducking on A3 Music driven by A1 Voice spans
void applySidechainDuckingInPlace(
    AudioBufferStereo& bgm,
    const std::vector<DuckingSpan>& voiceSpans,
    const SidechainDuckConfig& cfg = SidechainDuckConfig{});

// Extract normalized waveform peak bars (0..100) for NLE timeline clip thumbnails
std::vector<uint8_t> extractWaveformPeaks(const AudioBufferStereo& buf, size_t bucketCount);

// Procedural cinema test-tone & ambient pink-noise synthesis for calibration and unit tests
AudioBufferStereo generateSineStereo(uint32_t sampleRate, double durationSec, double freqHz, float amplitude);

}  // namespace shotroom
