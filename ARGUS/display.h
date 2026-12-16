// OLED pages, button and buzzer.
#pragma once
void displayBegin();
void displayLoop();
void displayToast(const char* title, const char* line);
void beep(int times, int onMs, int offMs);
void beepStop();
