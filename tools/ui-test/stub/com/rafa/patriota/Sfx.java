package com.rafa.patriota;
final class Sfx implements Game.Listener {
  float sfxVol = 1f, voiceVol = 1f, musicVol = 0.6f; boolean vibrateOn = true;
  Sfx(android.content.Context c) { }
  public void sfx(int id) { }
  public void voice(String line) { }
  public boolean hasClip(String line) { return true; }
  public void vibrate(int ms) { }
  boolean stageMusic(String n) { return true; }
  void music(int w) { }
  void pauseAll() { } void resumeAll() { } void setMusicVol(float v) { } void release() { }
}
