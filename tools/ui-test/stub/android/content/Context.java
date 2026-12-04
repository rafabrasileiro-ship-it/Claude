package android.content;
import java.util.HashMap;
public class Context {
  public static final int MODE_PRIVATE = 0;
  private static final HashMap<String,Integer> store = new HashMap<>();
  public SharedPreferences getSharedPreferences(String n, int m) {
    return new SharedPreferences() {
      public int getInt(String k, int d) { Integer v = store.get(k); return v == null ? d : v; }
      public Editor edit() { return new Editor() {
        public Editor putInt(String k, int v) { store.put(k, v); return this; }
        public void apply() { } }; }
    };
  }
  public static void clearPrefs() { store.clear(); }
}
