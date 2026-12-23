record Point(int x, int y) {
    int sum() {
        return x() + y();
    }
}
class Use {
    int x() { return 9; }
    int size() { return 0; }
    int run(Point p) {
        int a = p.x();
        return a + p.size();
    }
}
