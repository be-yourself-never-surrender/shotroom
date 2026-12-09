#include "shotroom/audio_dsp.hpp"

#include <algorithm>
#include <cmath>
#include <cstring>
#include <fstream>

namespace shotroom {

namespace {

constexpr double kPi = 3.14159265358979323846;

struct BiquadFilter {
  double b0 = 1.0, b1 = 0.0, b2 = 0.0;
  double a1 = 0.0, a2 = 0.0;
  double z1 = 0.0, z2 = 0.0;

  double process(double x) noexcept {
    const double y = b0 * x + z1;
    z1 = b1 * x - a1 * y + z2;
    z2 = b2 * x - a2 * y;
    return y;
  }
};

// ITU-R BS.1770-4 Stage 1 (pre-filter high shelf +4 dB @ 1681 Hz)
BiquadFilter makeKWeightStage1(double sampleRate) {
  const double db = 3.999843853973347;
  const double f0 = 1681.974450955533;
  const double q = 0.7071752369554196;
  const double k = std::tan(kPi * f0 / sampleRate);
  const double vh = std::pow(10.0, db / 20.0);
  const double vb = std::pow(vh, 0.4996667741545416);
  const double a0 = 1.0 + k / q + k * k;

  BiquadFilter f;
  f.b0 = (vh + vb * k / q + k * k) / a0;
  f.b1 = 2.0 * (k * k - vh) / a0;
  f.b2 = (vh - vb * k / q + k * k) / a0;
  f.a1 = 2.0 * (k * k - 1.0) / a0;
  f.a2 = (1.0 - k / q + k * k) / a0;
  return f;
}

// ITU-R BS.1770-4 Stage 2 (RLB high-pass @ 38.135 Hz)
BiquadFilter makeKWeightStage2(double sampleRate) {
  const double f0 = 38.13547087602444;
  const double q = 0.5003270373238773;
  const double k = std::tan(kPi * f0 / sampleRate);
  const double a0 = 1.0 + k / q + k * k;

  BiquadFilter f;
  f.b0 = 1.0 / a0;
  f.b1 = -2.0 / a0;
  f.b2 = 1.0 / a0;
  f.a1 = 2.0 * (k * k - 1.0) / a0;
  f.a2 = (1.0 - k / q + k * k) / a0;
  return f;
}

uint16_t readU16LE(const uint8_t* p) noexcept {
  return static_cast<uint16_t>(p[0] | (static_cast<uint16_t>(p[1]) << 8));
}

uint32_t readU32LE(const uint8_t* p) noexcept {
  return static_cast<uint32_t>(p[0]) |
         (static_cast<uint32_t>(p[1]) << 8) |
         (static_cast<uint32_t>(p[2]) << 16) |
         (static_cast<uint32_t>(p[3]) << 24);
}

void writeU16LE(std::ofstream& out, uint16_t v) {
  const uint8_t b[2] = {static_cast<uint8_t>(v & 0xFF), static_cast<uint8_t>((v >> 8) & 0xFF)};
  out.write(reinterpret_cast<const char*>(b), 2);
}

void writeU32LE(std::ofstream& out, uint32_t v) {
  const uint8_t b[4] = {
      static_cast<uint8_t>(v & 0xFF),
      static_cast<uint8_t>((v >> 8) & 0xFF),
      static_cast<uint8_t>((v >> 16) & 0xFF),
      static_cast<uint8_t>((v >> 24) & 0xFF),
  };
  out.write(reinterpret_cast<const char*>(b), 4);
}

}  // namespace

bool readWavFile(const std::string& path, AudioBufferStereo& outBuf, std::string& outError) {
  std::ifstream in(path, std::ios::binary);
  if (!in) {
    outError = "Unable to open WAV file: " + path;
    return false;
  }
  std::vector<uint8_t> data((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
  if (data.size() < 44 || std::memcmp(data.data(), "RIFF", 4) != 0 ||
      std::memcmp(data.data() + 8, "WAVE", 4) != 0) {
    outError = "Not a valid RIFF WAVE file.";
    return false;
  }

  uint16_t audioFormat = 0;
  uint16_t numChannels = 0;
  uint32_t sampleRate = 48000;
  uint16_t bitsPerSample = 16;
  size_t pcmOffset = 0;
  uint32_t pcmBytes = 0;

  size_t pos = 12;
  while (pos + 8 <= data.size()) {
    const uint32_t chunkSize = readU32LE(data.data() + pos + 4);
    if (std::memcmp(data.data() + pos, "fmt ", 4) == 0 && pos + 24 <= data.size()) {
      audioFormat = readU16LE(data.data() + pos + 8);
      numChannels = readU16LE(data.data() + pos + 10);
      sampleRate = readU32LE(data.data() + pos + 12);
      bitsPerSample = readU16LE(data.data() + pos + 22);
    } else if (std::memcmp(data.data() + pos, "data", 4) == 0) {
      pcmOffset = pos + 8;
      pcmBytes = std::min<uint32_t>(chunkSize, static_cast<uint32_t>(data.size() - pcmOffset));
      break;
    }
    pos += 8 + chunkSize + (chunkSize & 1u);
  }

  if (audioFormat != 1 || bitsPerSample != 16 || (numChannels != 1 && numChannels != 2) ||
      pcmOffset == 0) {
    outError = "Only 16-bit PCM mono/stereo WAV files are supported.";
    return false;
  }

  const size_t bytesPerFrame = static_cast<size_t>(numChannels) * 2;
  const size_t frames = pcmBytes / bytesPerFrame;
  AudioBufferStereo buf;
  buf.sampleRate = sampleRate;
  buf.left.resize(frames);
  buf.right.resize(frames);

  for (size_t i = 0; i < frames; ++i) {
    const size_t off = pcmOffset + i * bytesPerFrame;
    const int16_t sL = static_cast<int16_t>(readU16LE(data.data() + off));
    const int16_t sR =
        (numChannels == 2) ? static_cast<int16_t>(readU16LE(data.data() + off + 2)) : sL;
    buf.left[i] = static_cast<float>(sL) / 32768.0f;
    buf.right[i] = static_cast<float>(sR) / 32768.0f;
  }

  outBuf = std::move(buf);
  return true;
}

bool writeWavFile(const std::string& path, const AudioBufferStereo& buf, std::string& outError) {
  std::ofstream out(path, std::ios::binary);
  if (!out) {
    outError = "Unable to write WAV file: " + path;
    return false;
  }

  const uint32_t frames = static_cast<uint32_t>(buf.left.size());
  const uint32_t dataBytes = frames * 4u;
  const uint32_t riffSize = 36u + dataBytes;

  out.write("RIFF", 4);
  writeU32LE(out, riffSize);
  out.write("WAVE", 4);
  out.write("fmt ", 4);
  writeU32LE(out, 16u);
  writeU16LE(out, 1u);                      // PCM
  writeU16LE(out, 2u);                      // Stereo
  writeU32LE(out, buf.sampleRate);          // Sample rate
  writeU32LE(out, buf.sampleRate * 4u);     // Byte rate
  writeU16LE(out, 4u);                      // Block align
  writeU16LE(out, 16u);                     // Bits per sample
  out.write("data", 4);
  writeU32LE(out, dataBytes);

  for (size_t i = 0; i < buf.left.size(); ++i) {
    const float l = std::clamp(buf.left[i], -1.0f, 1.0f);
    const float r = std::clamp(buf.right[i], -1.0f, 1.0f);
    const int16_t sL = static_cast<int16_t>(std::lround(l * 32767.0f));
    const int16_t sR = static_cast<int16_t>(std::lround(r * 32767.0f));
    writeU16LE(out, static_cast<uint16_t>(sL));
    writeU16LE(out, static_cast<uint16_t>(sR));
  }
  return out.good();
}

LoudnessReport measureLoudnessR128(const AudioBufferStereo& buf) {
  LoudnessReport rep;
  const size_t n = buf.left.size();
  if (n == 0 || buf.sampleRate == 0) return rep;

  BiquadFilter l1 = makeKWeightStage1(buf.sampleRate);
  BiquadFilter l2 = makeKWeightStage2(buf.sampleRate);
  BiquadFilter r1 = makeKWeightStage1(buf.sampleRate);
  BiquadFilter r2 = makeKWeightStage2(buf.sampleRate);

  std::vector<double> kwL(n);
  std::vector<double> kwR(n);
  double peakAbs = 0.0;
  double sumSqL = 0.0;
  double sumSqR = 0.0;

  for (size_t i = 0; i < n; ++i) {
    const double sl = buf.left[i];
    const double sr = buf.right[i];
    peakAbs = std::max(peakAbs, std::max(std::abs(sl), std::abs(sr)));
    sumSqL += sl * sl;
    sumSqR += sr * sr;

    kwL[i] = l2.process(l1.process(sl));
    kwR[i] = r2.process(r1.process(sr));
  }

  rep.truePeakDbfs = (peakAbs > 1e-8) ? 20.0 * std::log10(peakAbs) : -96.0;
  const double rmsL = std::sqrt(sumSqL / static_cast<double>(n));
  const double rmsR = std::sqrt(sumSqR / static_cast<double>(n));
  rep.rmsLeftDbfs = (rmsL > 1e-8) ? 20.0 * std::log10(rmsL) : -96.0;
  rep.rmsRightDbfs = (rmsR > 1e-8) ? 20.0 * std::log10(rmsR) : -96.0;

  // 400ms gating blocks with 100ms step per ITU-R BS.1770-4
  const size_t blockSamples = std::max<size_t>(1, static_cast<size_t>(buf.sampleRate * 0.4));
  const size_t hopSamples = std::max<size_t>(1, static_cast<size_t>(buf.sampleRate * 0.1));

  std::vector<double> blockEnergies;
  double maxMomentary = -70.0;

  auto pushBlock = [&](size_t start, size_t len) {
    double eL = 0.0;
    double eR = 0.0;
    for (size_t i = start; i < start + len; ++i) {
      eL += kwL[i] * kwL[i];
      eR += kwR[i] * kwR[i];
    }
    const double z = (eL + eR) / static_cast<double>(len);
    const double lufs = (z > 1e-12) ? (-0.691 + 10.0 * std::log10(z)) : -70.0;
    if (lufs > maxMomentary) maxMomentary = lufs;
    if (lufs > -70.0) {
      blockEnergies.push_back(z);
    }
  };

  if (n < blockSamples) {
    pushBlock(0, n);
  } else {
    for (size_t pos = 0; pos + blockSamples <= n; pos += hopSamples) {
      pushBlock(pos, blockSamples);
    }
  }

  rep.momentaryMaxLufs = maxMomentary;
  if (blockEnergies.empty()) {
    rep.integratedLufs = -70.0;
    rep.gainOffsetForMinus14LufsDb = 0.0;
    return rep;
  }

  // Relative gate (-10 LU below ungated mean)
  double meanUngated = 0.0;
  for (double z : blockEnergies) meanUngated += z;
  meanUngated /= static_cast<double>(blockEnergies.size());
  const double relGateLufs = (-0.691 + 10.0 * std::log10(std::max(1e-12, meanUngated))) - 10.0;

  double gatedSum = 0.0;
  size_t gatedCount = 0;
  for (double z : blockEnergies) {
    const double blockLufs = -0.691 + 10.0 * std::log10(std::max(1e-12, z));
    if (blockLufs >= relGateLufs) {
      gatedSum += z;
      gatedCount++;
    }
  }

  const double finalZ = (gatedCount > 0) ? (gatedSum / static_cast<double>(gatedCount)) : meanUngated;
  rep.integratedLufs = -0.691 + 10.0 * std::log10(std::max(1e-12, finalZ));
  rep.gainOffsetForMinus14LufsDb = -14.0 - rep.integratedLufs;
  return rep;
}

void normalizeLoudnessInPlace(
    AudioBufferStereo& buf,
    double targetLufs,
    double truePeakCeilingDbfs) {
  const LoudnessReport rep = measureLoudnessR128(buf);
  if (rep.integratedLufs <= -69.0) return;

  const double desiredGainDb = targetLufs - rep.integratedLufs;
  const double maxSafeGainDb = truePeakCeilingDbfs - rep.truePeakDbfs;
  const double appliedGainDb = std::min(desiredGainDb, maxSafeGainDb);
  const float mult = static_cast<float>(std::pow(10.0, appliedGainDb / 20.0));

  for (size_t i = 0; i < buf.left.size(); ++i) {
    buf.left[i] = std::clamp(buf.left[i] * mult, -1.0f, 1.0f);
    buf.right[i] = std::clamp(buf.right[i] * mult, -1.0f, 1.0f);
  }
}

void applySidechainDuckingInPlace(
    AudioBufferStereo& bgm,
    const std::vector<DuckingSpan>& voiceSpans,
    const SidechainDuckConfig& cfg) {
  const size_t n = bgm.left.size();
  if (n == 0 || voiceSpans.empty() || bgm.sampleRate == 0) return;

  const double sr = static_cast<double>(bgm.sampleRate);
  const double preRollSec = std::max(0.0, static_cast<double>(cfg.preRollMs) / 1000.0);
  const float targetDuck = std::clamp(cfg.duckGainLinear, 0.05f, 0.95f);

  const float attackCoeff =
      static_cast<float>(std::exp(-1.0 / std::max(1.0, sr * (cfg.attackMs / 1000.0))));
  const float releaseCoeff =
      static_cast<float>(std::exp(-1.0 / std::max(1.0, sr * (cfg.releaseMs / 1000.0))));

  float envGain = 1.0f;
  for (size_t i = 0; i < n; ++i) {
    const double tSec = static_cast<double>(i) / sr;
    bool voiceActive = false;
    for (const auto& span : voiceSpans) {
      if (tSec >= (span.startSec - preRollSec) && tSec <= span.endSec) {
        voiceActive = true;
        break;
      }
    }

    const float desired = voiceActive ? targetDuck : 1.0f;
    const float coeff = (desired < envGain) ? attackCoeff : releaseCoeff;
    envGain = desired + coeff * (envGain - desired);

    bgm.left[i] *= envGain;
    bgm.right[i] *= envGain;
  }
}

std::vector<uint8_t> extractWaveformPeaks(const AudioBufferStereo& buf, size_t bucketCount) {
  std::vector<uint8_t> out;
  if (buf.left.empty() || bucketCount == 0) return out;

  out.resize(bucketCount, 0);
  std::vector<float> raw(bucketCount, 0.0f);
  float globalPeak = 1e-5f;
  const size_t n = buf.left.size();

  for (size_t b = 0; b < bucketCount; ++b) {
    const size_t start = (b * n) / bucketCount;
    const size_t end = std::max(start + 1, ((b + 1) * n) / bucketCount);
    float pk = 0.0f;
    for (size_t i = start; i < std::min(end, n); ++i) {
      const float m = std::max(std::abs(buf.left[i]), std::abs(buf.right[i]));
      if (m > pk) pk = m;
    }
    raw[b] = pk;
    if (pk > globalPeak) globalPeak = pk;
  }

  for (size_t b = 0; b < bucketCount; ++b) {
    out[b] = static_cast<uint8_t>(std::lround((raw[b] / globalPeak) * 100.0f));
  }
  return out;
}

AudioBufferStereo generateSineStereo(
    uint32_t sampleRate,
    double durationSec,
    double freqHz,
    float amplitude) {
  AudioBufferStereo buf;
  buf.sampleRate = sampleRate;
  const size_t frames = static_cast<size_t>(std::max(1.0, std::round(durationSec * sampleRate)));
  buf.left.resize(frames);
  buf.right.resize(frames);
  const float amp = std::clamp(amplitude, 0.0f, 1.0f);

  for (size_t i = 0; i < frames; ++i) {
    const double phase = 2.0 * kPi * freqHz * (static_cast<double>(i) / static_cast<double>(sampleRate));
    const float sample = static_cast<float>(std::sin(phase)) * amp;
    buf.left[i] = sample;
    buf.right[i] = sample;
  }
  return buf;
}

}  // namespace shotroom
