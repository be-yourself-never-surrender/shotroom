cmake_minimum_required(VERSION 3.18)
project(shotroom_native_core VERSION 2.0.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

add_library(shotroom_core STATIC
  src/color_science.cpp
  src/audio_dsp.cpp
  src/timeline_math.cpp
  src/compositor.cpp
)

target_include_directories(shotroom_core PUBLIC include)
if(MSVC)
  target_compile_options(shotroom_core PRIVATE /W4 /O2)
else()
  target_compile_options(shotroom_core PRIVATE -Wall -Wextra -Wpedantic -O2)
endif()

add_executable(shotroom-core src/main.cpp)
target_link_libraries(shotroom-core PRIVATE shotroom_core)

enable_testing()
add_executable(test_native_core tests/test_native_core.cpp)
target_link_libraries(test_native_core PRIVATE shotroom_core)
add_test(NAME shotroom_native_unit_tests COMMAND test_native_core)
