import java.io.File;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Random;
import org.iq80.leveldb.CompressionType;
import org.iq80.leveldb.DB;
import org.iq80.leveldb.DBIterator;
import org.iq80.leveldb.Options;
import org.iq80.leveldb.ReadOptions;
import org.iq80.leveldb.impl.Iq80DBFactory;

/**
 * B1139 spike, throwaway. Chunker leaves one compacted table and an empty log, which exercises
 * little of a LevelDB reader. This program opens a copy of a Chunker-written `db/` with the same
 * Java LevelDB library Chunker uses (com.hivemc.leveldb 1.1.0, MIT), overwrites, deletes and adds
 * keys with a small write buffer and no final compaction, so the folder ends with several tables
 * on several levels and a log that still holds writes: the state a world is in after the game
 * has played in it. It then writes the library's own view of the database (every live key and the
 * SHA-1 of its value) for the TypeScript reader to be compared against.
 *
 *   java -cp <chunker lib>/*:. DbExercise <db folder (a copy)> <truth file> <ZLIB_RAW|ZLIB|NONE> [level0]
 *
 * With `level0` the folder is a database this program has already exercised: it is opened and
 * closed twice with a few writes each time and no rounds are run. The library turns the log it
 * finds into a table on level 0 at every open, so the folder ends with tables on level 0 whose
 * keys overlap each other and the deeper levels.
 */
public class DbExercise {
    public static void main(String[] args) throws Exception {
        File folder = new File(args[0]);
        CompressionType compression = CompressionType.valueOf(args[2]);
        Options options = new Options();
        options.compressionType(compression);
        options.blockSize(160 * 1024);
        options.writeBufferSize(256 * 1024);
        options.createIfMissing(false);
        Random random = new Random(1139);
        int overwritten = 0, deleted = 0, added = 0;
        List<byte[]> deletedKeys = new ArrayList<>();
        boolean level0 = args.length > 3 && args[3].equals("level0");
        if (level0) {
            for (int session = 0; session < 2; session++) {
                try (DB db = Iq80DBFactory.factory.open(folder, options)) {
                    List<byte[]> keys = new ArrayList<>();
                    try (DBIterator it = db.iterator(new ReadOptions().fillCache(false))) {
                        for (it.seekToFirst(); it.hasNext(); ) keys.add(it.next().getKey());
                    }
                    // The same keys in both sessions, so the level 0 tables overlap.
                    for (int i = 0; i < keys.size(); i += 97) {
                        if ((i / 97 + session) % 5 == 0) db.delete(keys.get(i));
                        else db.put(keys.get(i), ("session " + session + " key " + i).getBytes(StandardCharsets.UTF_8));
                    }
                }
            }
        }
        try (DB db = Iq80DBFactory.factory.open(folder, options)) {
            List<byte[]> keys = new ArrayList<>();
            try (DBIterator it = db.iterator(new ReadOptions().fillCache(false))) {
                for (it.seekToFirst(); it.hasNext(); ) keys.add(it.next().getKey());
            }
            // Three rounds, so a key can be written, deleted and written again across tables.
            for (int round = 0; round < (level0 ? 0 : 3); round++) {
                for (byte[] key : keys) {
                    int dice = random.nextInt(100);
                    if (dice < 6) {
                        byte[] value = new byte[200 + random.nextInt(6000)];
                        random.nextBytes(value);
                        // Half compressible, as chunk data is.
                        for (int i = 0; i < value.length / 2; i++) value[i] = (byte) (i % 7);
                        db.put(key, value);
                        overwritten++;
                    } else if (dice < 9) {
                        db.delete(key);
                        deleted++;
                    }
                }
                for (int i = 0; i < 300; i++) {
                    byte[] key = ("spike_" + round + "_" + i).getBytes(StandardCharsets.UTF_8);
                    byte[] value = new byte[random.nextInt(3000)];
                    random.nextBytes(value);
                    db.put(key, value);
                    added++;
                }
            }
            // The last writes stay in the log only.
            for (int i = 0; i < 40; i++) {
                byte[] key = keys.get(random.nextInt(keys.size()));
                if (i % 4 == 0) {
                    db.delete(key);
                    deletedKeys.add(key);
                } else {
                    db.put(key, ("log only " + i).getBytes(StandardCharsets.UTF_8));
                }
            }
            MessageDigest sha1 = MessageDigest.getInstance("SHA-1");
            HexFormat hex = HexFormat.of();
            int live = 0;
            try (PrintWriter out = new PrintWriter(args[1], StandardCharsets.UTF_8);
                 DBIterator it = db.iterator(new ReadOptions().fillCache(false))) {
                for (it.seekToFirst(); it.hasNext(); ) {
                    Map.Entry<byte[], byte[]> entry = it.next();
                    out.println(hex.formatHex(entry.getKey()) + " " + hex.formatHex(sha1.digest(entry.getValue())));
                    live++;
                }
                for (byte[] key : deletedKeys) {
                    if (db.get(key) == null) out.println("deleted " + hex.formatHex(key));
                }
            }
            System.out.println("{\"compression\":\"" + compression + "\",\"overwritten\":" + overwritten
                    + ",\"deleted\":" + deleted + ",\"added\":" + added + ",\"live\":" + live + "}");
        }
    }
}
