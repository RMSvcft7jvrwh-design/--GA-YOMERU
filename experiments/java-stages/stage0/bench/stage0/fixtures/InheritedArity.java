class Base {
    void save(String a, String b) { }
}
class Child extends Base {
    void save(String a) { }
    void run() {
        save("x", "y");
        save("only");
    }
}
