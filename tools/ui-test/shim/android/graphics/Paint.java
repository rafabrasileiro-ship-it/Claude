package android.graphics;
public class Paint {
  public enum Style {FILL,STROKE,FILL_AND_STROKE} public enum Align {LEFT,CENTER,RIGHT} public enum Cap {BUTT,ROUND,SQUARE} public enum Join {MITER,ROUND,BEVEL} public void setStrokeJoin(Join j){}
  public static final int ANTI_ALIAS_FLAG=1, FILTER_BITMAP_FLAG=2;
  public int color=0xFF000000; public Style style=Style.FILL; public float stroke=1, size=12; public Align align=Align.LEFT; public boolean bold; public Cap cap=Cap.BUTT;
  public Shader shader; public void setAlpha(int a){color=(color&0xFFFFFF)|(a<<24);} public void setShader(Shader s){shader=s;} public Paint(int f){} public Paint(){}
  public void setStyle(Style s){style=s;} public void setColor(int c){color=c;} public void setStrokeWidth(float w){stroke=w;} public void setStrokeCap(Cap c){cap=c;}
  public void setTextSize(float s){size=s;} public void setTextAlign(Align a){align=a;} public void setFakeBoldText(boolean b){bold=b;}
  public float measureText(String s){ java.awt.Font f=new java.awt.Font("SansSerif", bold?java.awt.Font.BOLD:java.awt.Font.PLAIN, Math.max(1,(int)size)); return (float)f.getStringBounds(s,new java.awt.font.FontRenderContext(null,true,true)).getWidth(); }
}
