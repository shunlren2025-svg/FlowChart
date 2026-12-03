#pragma once

extern "C" {
int flowchart_progress_percent(int completed, int total);
int flowchart_repeat_interval_days(const char* repeat_name);
}
