import Entities.Catalog;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.stream.Stream;

/** Shared helpers: the real catalog and temporary copies of the data folder. */
final class TestData {
    static final Path DATA = Path.of("resources/data");
    private static Catalog catalog;

    private TestData() {}

    static synchronized Catalog catalog() {
        if (catalog == null) {
            catalog = Catalog.load();
        }
        return catalog;
    }

    /** Copy of resources/data in a temporary folder. */
    static Path copyData() throws IOException {
        Path target = Files.createTempDirectory("life-game-data");
        try (Stream<Path> paths = Files.walk(DATA)) {
            paths.forEach(source -> {
                try {
                    Path dest = target.resolve(DATA.relativize(source).toString());
                    if (Files.isDirectory(source)) {
                        Files.createDirectories(dest);
                    } else {
                        Files.copy(source, dest);
                    }
                } catch (IOException e) {
                    throw new UncheckedIOException(e);
                }
            });
        }
        return target;
    }

    static void replace(Path file, String from, String to) throws IOException {
        String text = Files.readString(file);
        if (!text.contains(from)) {
            throw new IllegalStateException(file + " does not contain " + from);
        }
        Files.writeString(file, text.replace(from, to));
    }

    static void delete(Path dir) throws IOException {
        try (Stream<Path> paths = Files.walk(dir)) {
            paths.sorted(Comparator.reverseOrder()).forEach(p -> p.toFile().delete());
        }
    }
}
