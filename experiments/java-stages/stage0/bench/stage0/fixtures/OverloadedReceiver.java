import java.util.List;

class Registry {
    void clear(String key) { }
    void add(int id) { }
    void add(String name, int qty) { }
    void run(Registry other, List<String> names) {
        other.clear("k");
        names.clear();
        add("pen", 2);
    }
}
