cmake_minimum_required(VERSION 3.18)
project(flowchart_core LANGUAGES CXX)

add_library(flowchart_core STATIC flowchart_core.cpp)
target_include_directories(flowchart_core PUBLIC ${CMAKE_CURRENT_SOURCE_DIR})
target_compile_features(flowchart_core PUBLIC cxx_std_17)
