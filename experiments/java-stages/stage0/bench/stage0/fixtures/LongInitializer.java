class Config {
    String build(Loader loader) {
        String summary = loader.fetch("alpha").trim() + ":" + loader.fetch("beta").trim() + ":" + loader.fetch("gamma").trim() + ":" + loader.fetch("delta").trim();
        return summary;
    }
}
