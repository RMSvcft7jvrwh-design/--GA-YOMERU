import java.util.List;

class Report {
    List<String> names;
    Report filter(String s) { return this; }
    int size() { return 0; }
    void run() {
        int n = names.stream().filter(s -> s.isEmpty()).map(s -> s.trim()).toList().size();
        names.forEach(s -> size());
    }
}
