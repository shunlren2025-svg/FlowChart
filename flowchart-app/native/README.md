# Optional C++ native core

FlowChart is still a JavaScript/React Native app for Expo Go and the web. The browser cannot run native C++ directly.

The `flowchart_core` library contains small, reusable calculations for a future custom Expo native module. It can be compiled for Android, iOS, or desktop native builds with CMake, while the current JavaScript implementation remains the fallback for Expo Go and web.

Do not add this library to the web bundle. A native module would need a development build or prebuild workflow; Expo Go cannot load an unbundled custom native module.
