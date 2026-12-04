package com.rafa.patriota;
public class MainActivity extends android.content.Context {
  public boolean askedVertical = true; public int orientCalls;
  void setVertical(boolean v) { askedVertical = v; orientCalls++; }
  void openBtSettings() { }
  boolean hasBtPerm() { return true; }
  void askBtPerm() { }
}
