package android.view;
public class MotionEvent {
  public static final int ACTION_DOWN = 0, ACTION_UP = 1, ACTION_MOVE = 2, ACTION_CANCEL = 3, ACTION_POINTER_DOWN = 5, ACTION_POINTER_UP = 6;
  final int action, index; final float[] xs, ys; final int[] ids;
  public MotionEvent(int action, int index, float[] xs, float[] ys, int[] ids) { this.action = action; this.index = index; this.xs = xs; this.ys = ys; this.ids = ids; }
  public int getActionMasked() { return action; }
  public int getActionIndex() { return index; }
  public int getPointerId(int i) { return ids[i]; }
  public float getX(int i) { return xs[i]; }
  public float getY(int i) { return ys[i]; }
  public int getPointerCount() { return xs.length; }
}
