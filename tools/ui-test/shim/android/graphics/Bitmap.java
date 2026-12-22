package android.graphics;
public class Bitmap {
  public enum Config { ARGB_8888, RGB_565 }
  public java.awt.image.BufferedImage img; public static long bytes;
  public static Bitmap createBitmap(int w, int h, Config c) { if (w <= 0 || h <= 0) throw new IllegalArgumentException("bitmap " + w + "x" + h); Bitmap b = new Bitmap(); b.img = new java.awt.image.BufferedImage(w, h, java.awt.image.BufferedImage.TYPE_INT_ARGB); bytes += 4L * w * h; return b; }
  public int getWidth() { return img.getWidth(); } public int getHeight() { return img.getHeight(); }
  public void setPixels(int[] p, int off, int stride, int x, int y, int w, int h) { img.setRGB(x, y, w, h, p, off, stride); }
  public void recycle() { if (img != null) bytes -= 4L * img.getWidth() * img.getHeight(); img = null; } public boolean isRecycled() { return img == null; }
}
