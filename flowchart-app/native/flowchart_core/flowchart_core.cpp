#include "flowchart_core.h"

#include <cstring>

int flowchart_progress_percent(int completed, int total) {
  if (total <= 0 || completed <= 0) return 0;
  if (completed >= total) return 100;
  return (completed * 100) / total;
}

int flowchart_repeat_interval_days(const char* repeat_name) {
  if (repeat_name == nullptr) return 0;
  if (std::strcmp(repeat_name, "Every day") == 0) return 1;
  if (std::strcmp(repeat_name, "Every week") == 0) return 7;
  return 0;
}
