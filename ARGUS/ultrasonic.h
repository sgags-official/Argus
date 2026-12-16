#pragma once
struct UsResult {
  bool  valid;       // a usable median exists
  bool  tared;
  bool  ok;          // confidence
  float distMm, spreadMm, heightMm, residualMm, pct;
  int   count;
};
void            ultrasonicBegin();
void            ultrasonicLoop();
void            ultrasonicReset();
bool            ultrasonicTare();
const UsResult& ultrasonicResult();
