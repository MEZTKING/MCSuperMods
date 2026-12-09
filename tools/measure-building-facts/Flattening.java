import com.mojang.serialization.Dynamic;
import java.lang.reflect.Field;
import java.util.Map;
import java.util.TreeMap;

/**
 * Prints what the game's own flattening tables hold, for tools/measure-building-facts: the
 * names the tool then feeds to the game. Run with the target's server classes on the class path
 * (`java -cp <game jar and libraries> Flattening.java`); it reads three private tables by
 * reflection and writes one tab-separated line for each entry:
 *
 * <pre>
 * old   &lt;id * 16 + data&gt;  &lt;a 1.12 named state&gt;   every named state the game upgrades
 * new   &lt;id * 16 + data&gt;  &lt;a 1.13 state&gt;         what the pair became in 1.13
 * name  &lt;id&gt;              &lt;a 1.12 block name&gt;
 * entity &lt;a 1.10 block entity id&gt; &lt;its 1.11 id&gt;
 * </pre>
 *
 * Only the lists of names come from here. What each name becomes on the target is measured on
 * the running server, never read from these tables.
 */
public class Flattening {
  static String text(Dynamic<?> state) {
    String name = state.get("Name").asString("");
    Map<String, String> properties =
        new TreeMap<>(state.get("Properties").asMap(k -> k.asString(""), v -> v.asString("")));
    if (properties.isEmpty()) return name;
    StringBuilder out = new StringBuilder(name).append('[');
    boolean first = true;
    for (Map.Entry<String, String> property : properties.entrySet()) {
      if (!first) out.append(',');
      first = false;
      out.append(property.getKey()).append('=').append(property.getValue());
    }
    return out.append(']').toString();
  }

  static Object table(String type, String field) throws Exception {
    Field found = Class.forName(type).getDeclaredField(field);
    found.setAccessible(true);
    return found.get(null);
  }

  @SuppressWarnings("unchecked")
  public static void main(String[] args) throws Exception {
    String states = "net.minecraft.util.datafix.fixes.BlockStateData";
    Dynamic<?>[] byId = (Dynamic<?>[]) table(states, "MAP");
    for (int id = 0; id < byId.length; id++) {
      if (byId[id] != null) System.out.println("new\t" + id + "\t" + text(byId[id]));
    }
    for (Map.Entry<Dynamic<?>, Integer> old :
        ((Map<Dynamic<?>, Integer>) table(states, "ID_BY_OLD")).entrySet()) {
      System.out.println("old\t" + old.getValue() + "\t" + text(old.getKey()));
    }
    for (Map.Entry<String, Integer> name :
        ((Map<String, Integer>) table(states, "ID_BY_OLD_NAME")).entrySet()) {
      System.out.println("name\t" + name.getValue() + "\t" + name.getKey());
    }
    for (Map.Entry<String, String> entity :
        ((Map<String, String>) table("net.minecraft.util.datafix.fixes.BlockEntityIdFix", "ID_MAP"))
            .entrySet()) {
      System.out.println("entity\t" + entity.getKey() + "\t" + entity.getValue());
    }
  }
}
