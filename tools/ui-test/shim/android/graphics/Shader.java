package android.graphics;
public class Shader { public enum TileMode {CLAMP,REPEAT,MIRROR} public float sx=1,tx,ty; public void setLocalMatrix(Matrix m){sx=m.sx;tx=m.tx;ty=m.ty;} }
