package android.graphics;
public class Matrix { public float sx=1,tx,ty; public void setScale(float a,float b){sx=a;tx=0;ty=0;} public boolean postTranslate(float x,float y){tx+=x;ty+=y;return true;} }
