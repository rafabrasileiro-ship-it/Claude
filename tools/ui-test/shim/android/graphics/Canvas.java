package android.graphics;
import java.awt.*; import java.awt.geom.*; import java.awt.image.BufferedImage; import java.util.ArrayDeque;
public class Canvas {
  public BufferedImage img; public Graphics2D g; ArrayDeque<AffineTransform> tx=new ArrayDeque<>(); ArrayDeque<Shape> clips=new ArrayDeque<>();
  public Canvas(int w,int h){ img=new BufferedImage(w,h,BufferedImage.TYPE_INT_ARGB); g=img.createGraphics(); g.setRenderingHint(RenderingHints.KEY_ANTIALIASING,RenderingHints.VALUE_ANTIALIAS_ON); g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);}
  public void save(){tx.push(g.getTransform()); clips.push(g.getClip()==null?new Rectangle(-100000,-100000,200000,200000):g.getClip());}
  public void restore(){g.setTransform(tx.pop()); g.setClip(clips.pop());} public int getSaveCount(){return tx.size()+1;} public void restoreToCount(int n){ while(tx.size()+1>n) restore(); }
  public void translate(float x,float y){g.translate(x,y);} public void scale(float x,float y){g.scale(x,y);} public void rotate(float d){g.rotate(Math.toRadians(d));}
  public void clipRect(float l,float t,float r,float b){g.clip(new Rectangle2D.Float(l,t,r-l,b-t));}
  void set(Paint p){ g.setColor(new Color(p.color,true)); if(p.shader instanceof RadialGradient){ RadialGradient rg=(RadialGradient)p.shader; int a=p.color>>>24; Color[] cs=new Color[rg.cols.length]; for(int i=0;i<cs.length;i++){int c=rg.cols[i]; cs[i]=new Color((c>>16)&255,(c>>8)&255,c&255,((c>>>24)*a)/255);} g.setPaint(new RadialGradientPaint(new java.awt.geom.Point2D.Float(rg.tx,rg.ty), Math.max(0.01f,rg.sx), rg.pos, cs)); } g.setStroke(new BasicStroke(p.stroke, p.cap==Paint.Cap.ROUND?BasicStroke.CAP_ROUND:BasicStroke.CAP_BUTT, BasicStroke.JOIN_ROUND)); }
  void draw(Shape s,Paint p){ set(p); if(p.style==Paint.Style.STROKE) g.draw(s); else { g.fill(s); if(p.style==Paint.Style.FILL_AND_STROKE) g.draw(s);} }
  public void drawColor(int c){ AffineTransform t=g.getTransform(); g.setTransform(new AffineTransform()); g.setColor(new Color(c,true)); g.fillRect(0,0,img.getWidth(),img.getHeight()); g.setTransform(t);}
  public void drawRect(float l,float t,float r,float b,Paint p){draw(new Rectangle2D.Float(l,t,r-l,b-t),p);}
  public void drawRoundRect(float l,float t,float r,float b,float rx,float ry,Paint p){draw(new RoundRectangle2D.Float(l,t,r-l,b-t,rx*2,ry*2),p);}
  public void drawCircle(float x,float y,float r,Paint p){draw(new Ellipse2D.Float(x-r,y-r,2*r,2*r),p);}
  public void drawOval(RectF r,Paint p){draw(new Ellipse2D.Float(r.left,r.top,r.right-r.left,r.bottom-r.top),p);}
  public void drawArc(RectF r,float st,float sw,boolean c,Paint p){ draw(new Arc2D.Float(r.left,r.top,r.right-r.left,r.bottom-r.top,-st,-sw,Arc2D.OPEN),p);}
  public void drawPath(Path pa,Paint p){draw(pa.p,p);}
  public void drawLine(float x1,float y1,float x2,float y2,Paint p){ set(p); g.draw(new Line2D.Float(x1,y1,x2,y2)); }
  public void drawText(String s,float x,float y,Paint p){ set(p); g.setFont(new Font("SansSerif", p.bold?Font.BOLD:Font.PLAIN, Math.max(1,(int)p.size))); float w=(float)g.getFontMetrics().getStringBounds(s,g).getWidth(); float xx=p.align==Paint.Align.CENTER?x-w/2:p.align==Paint.Align.RIGHT?x-w:x; g.drawString(s,xx,y); }
}
