#include "shotroom/audio_dsp.hpp"
#include "shotroom/color_science.hpp"
#include "shotroom/timeline_math.hpp"

#include <iomanip>
#include <iostream>
#include <string>

namespace {

void printUsage() {
  std::cout << "Shotroom Native C++20 Media & Color Science Core (shotroom-core v2.0.0)\n"
            << "Usage:\n"
            << "  shotroom-core lut-gen <kodak-2383|neo-noir|bleach-bypass|mono-35mm> [size]\n"
            << "  shotroom-core lut-info <file.cube>\n"
            << "  shotroom-core wav-lufs <file.wav>\n"
            << "  shotroom-core timecode <frame_index> <24|25|29.97|30|60>\n";
}

shotroom::FrameRateMode parseFpsArg(const std::string& s) {
  if (s == "25") return shotroom::FrameRateMode::Fps25;
  if (s == "29.97" || s == "29.97df") return shotroom::FrameRateMode::Fps2997Drop;
  if (s == "30") return shotroom::FrameRateMode::Fps30;
  if (s == "60") return shotroom::FrameRateMode::Fps60;
  return shotroom::FrameRateMode::Fps24;
}

}  // namespace

int main(int argc, char** argv) {
  if (argc < 2) {
    printUsage();
    return 0;
  }

  const std::string cmd = argv[1];

  if (cmd == "lut-gen" && argc >= 3) {
    const std::string stock = argv[2];
    const int size = (argc >= 4) ? std::stoi(argv[3]) : 17;
    const auto lut = shotroom::generateFilmStockLut(stock, size);
    std::cout << shotroom::serializeCubeLut(lut);
    return 0;
  }

  if (cmd == "lut-info" && argc >= 3) {
    shotroom::CubeLut3D lut;
    std::string err;
    if (!shotroom::loadCubeLutFile(argv[2], lut, err)) {
      std::cerr << "[shotroom-core] Error: " << err << "\n";
      return 1;
    }
    const auto mid = shotroom::sampleLutTetrahedral(lut, {0.5f, 0.5f, 0.5f});
    std::cout << "{\"title\":\"" << lut.title << "\",\"size\":" << lut.size
              << ",\"entries\":" << lut.table.size()
              << ",\"midGray\":[" << std::fixed << std::setprecision(4)
              << mid.r << "," << mid.g << "," << mid.b << "]}\n";
    return 0;
  }

  if (cmd == "wav-lufs" && argc >= 3) {
    shotroom::AudioBufferStereo buf;
    std::string err;
    if (!shotroom::readWavFile(argv[2], buf, err)) {
      std::cerr << "[shotroom-core] Error: " << err << "\n";
      return 1;
    }
    const auto rep = shotroom::measureLoudnessR128(buf);
    std::cout << std::fixed << std::setprecision(2)
              << "{\"sampleRate\":" << buf.sampleRate
              << ",\"durationSec\":" << buf.durationSeconds()
              << ",\"integratedLufs\":" << rep.integratedLufs
              << ",\"momentaryMaxLufs\":" << rep.momentaryMaxLufs
              << ",\"truePeakDbfs\":" << rep.truePeakDbfs
              << ",\"gainOffsetForMinus14Db\":" << rep.gainOffsetForMinus14LufsDb << "}\n";
    return 0;
  }

  if (cmd == "timecode" && argc >= 3) {
    const int64_t frame = std::stoll(argv[2]);
    const auto mode = (argc >= 4) ? parseFpsArg(argv[3]) : shotroom::FrameRateMode::Fps24;
    const auto tc = shotroom::frameNumberToTimecode(frame, mode);
    std::cout << shotroom::formatSmpte(tc) << "\n";
    return 0;
  }

  printUsage();
  return 1;
}
