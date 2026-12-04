package android.view;
import android.content.Context;
import android.graphics.Canvas;
public class View {
  private final Context ctx;
  public int frames;
  public View(Context c) { ctx = c; }
  public Context getContext() { return ctx; }
  protected void onSizeChanged(int w, int h, int ow, int oh) { }
  protected void onDraw(Canvas c) { }
  protected void onAttachedToWindow() { }
  public WindowInsets onApplyWindowInsets(WindowInsets i) { return i; }
  public WindowInsets getRootWindowInsets() { return null; }
  public void requestApplyInsets() { }
  public void postInvalidateOnAnimation() { }
  public void setKeepScreenOn(boolean b) { }
  public boolean onTouchEvent(MotionEvent e) { return false; }
}
