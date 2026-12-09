CXX ?= g++
CXXFLAGS ?= -std=c++17 -O2 -Wall -Wextra -Wpedantic -Iinclude

CORE_SRCS := src/color_science.cpp src/audio_dsp.cpp src/timeline_math.cpp src/compositor.cpp
BUILD_DIR := build

.PHONY: all test clean

all: $(BUILD_DIR)/shotroom-core

$(BUILD_DIR):
	mkdir -p $(BUILD_DIR)

$(BUILD_DIR)/shotroom-core: $(CORE_SRCS) src/main.cpp | $(BUILD_DIR)
	$(CXX) $(CXXFLAGS) $(CORE_SRCS) src/main.cpp -o $@

$(BUILD_DIR)/test_native_core: $(CORE_SRCS) tests/test_native_core.cpp | $(BUILD_DIR)
	$(CXX) $(CXXFLAGS) $(CORE_SRCS) tests/test_native_core.cpp -o $@

test: $(BUILD_DIR)/test_native_core
	./$(BUILD_DIR)/test_native_core

clean:
	rm -rf $(BUILD_DIR)
