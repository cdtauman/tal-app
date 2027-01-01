package app.tal.calendar;

import java.io.File;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;

/**
 * The file steps of the saved data, where an error must never look like a missing file.
 * The order in which they are used is in `src/platform/vaultFile.ts`. No Android classes here, so it is checked without a phone.
 */
final class VaultFiles {

    private final File folder;

    VaultFiles(File folder) {
        this.folder = folder;
    }

    private Path path(String name) throws IOException {
        if (!name.matches("vault(\\.next)?\\.json")) throw new IOException("Not a file of the saved data");
        return folder.toPath().resolve(name);
    }

    /** null only when there is no such file. */
    String read(String name) throws IOException {
        try {
            return new String(Files.readAllBytes(path(name)), StandardCharsets.UTF_8);
        } catch (NoSuchFileException e) {
            return null;
        }
    }

    /** Returns after the phone has put it on the disk. */
    void write(String name, String text) throws IOException {
        ByteBuffer bytes = ByteBuffer.wrap(text.getBytes(StandardCharsets.UTF_8));
        try (FileChannel file = FileChannel.open(path(name),
            StandardOpenOption.CREATE, StandardOpenOption.WRITE, StandardOpenOption.TRUNCATE_EXISTING)) {
            while (bytes.hasRemaining()) file.write(bytes);
            file.force(true);
        } catch (IOException e) {
            // No room, for example. A part of a file is of no use, and could be taken for a damaged one.
            try {
                Files.deleteIfExists(path(name));
            } catch (IOException ignored) {
                // The first error is the one to report.
            }
            throw e;
        }
    }

    /** One step for whoever looks: the target is the old file or the new one. */
    void move(String from, String to) throws IOException {
        Files.move(path(from), path(to), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
    }

    void delete(String name) throws IOException {
        Files.deleteIfExists(path(name));
    }
}
