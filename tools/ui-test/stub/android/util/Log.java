package android.util;
public class Log { public static int e(String tag, String msg, Throwable t) { System.out.println("     [Log.e " + tag + "] " + msg + ": " + t); return 0; } }
