class Sync {
    void run(Queue queue, Custom c) {
        queue.clear();
        c.add("x");
        Widget w = make();
        w.size();
    }
    Widget make() { return null; }
}
