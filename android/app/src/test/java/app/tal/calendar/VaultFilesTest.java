package app.tal.calendar;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

/** Runs on a computer, without Android: `javac` both files and run this one. The workflow does it before every build. */
public final class VaultFilesTest {

    private interface Step {
        void run() throws IOException;
    }

    private static void check(boolean ok, String what) {
        if (!ok) throw new AssertionError(what);
        System.out.println("ok: " + what);
    }

    private static boolean fails(Step step) {
        try {
            step.run();
            return false;
        } catch (IOException e) {
            return true;
        }
    }

    public static void main(String[] args) throws Exception {
        Path folder = Files.createTempDirectory("vault");
        VaultFiles files = new VaultFiles(folder.toFile());

        check(files.read("vault.json") == null, "a missing file is null");
        files.delete("vault.json");
        check(true, "deleting a missing file is not an error");

        files.write("vault.next.json", "{\"a\":\"שלום\"}");
        check("{\"a\":\"שלום\"}".equals(files.read("vault.next.json")), "what was written is read");
        files.write("vault.next.json", "{}");
        check("{}".equals(files.read("vault.next.json")), "a shorter text leaves nothing of the longer one");

        files.write("vault.json", "old");
        files.move("vault.next.json", "vault.json");
        check("{}".equals(files.read("vault.json")), "a move replaces the old file");
        check(files.read("vault.next.json") == null, "and the source is gone");
        check(fails(() -> files.move("vault.next.json", "vault.json")), "a move without a source is an error");
        check("{}".equals(files.read("vault.json")), "and leaves the file as it was");

        check(fails(() -> files.read("../secret")), "other files are refused");

        // A folder in place of the file: it is there and cannot be read. This must not look like a missing file.
        files.delete("vault.json");
        Files.createDirectory(folder.resolve("vault.json"));
        check(fails(() -> files.read("vault.json")), "a file that cannot be read is an error and not a missing file");
        Files.createFile(folder.resolve("vault.json").resolve("x"));
        check(fails(() -> files.delete("vault.json")), "a file that was not deleted is an error");

        VaultFiles nowhere = new VaultFiles(new File(folder.toFile(), "no such folder"));
        check(fails(() -> nowhere.write("vault.json", "x")), "a file that was not written is an error");
    }
}
