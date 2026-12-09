// The world converter's parity check (B1148): every record of a Bedrock world's LevelDB as one
// line `<key as hex> <value length> <value SHA-256>`, read with the LevelDB library inside the
// pinned converter's jar, so the check can compare MSM's own reader with it on the same world.
// Run it on a copy of the db folder: opening a database may rewrite its log.
//   java -cp chunker-cli-<version>.jar DumpDb.java <db folder> <out file>
import java.io.BufferedWriter;
import java.io.File;
import java.io.FileWriter;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Map;
import org.iq80.leveldb.CompressionType;
import org.iq80.leveldb.DB;
import org.iq80.leveldb.DBIterator;
import org.iq80.leveldb.Options;
import org.iq80.leveldb.ReadOptions;
import org.iq80.leveldb.impl.Iq80DBFactory;

public class DumpDb {
    public static void main(String[] args) throws Exception {
        Options options = new Options();
        options.compressionType(CompressionType.ZLIB_RAW);
        options.blockSize(160 * 1024);
        options.createIfMissing(false);
        HexFormat hex = HexFormat.of();
        long records = 0;
        try (DB db = new Iq80DBFactory().open(new File(args[0]), options);
             BufferedWriter out = new BufferedWriter(new FileWriter(args[1]), 1 << 20);
             DBIterator it = db.iterator(new ReadOptions().fillCache(false))) {
            for (it.seekToFirst(); it.hasNext(); ) {
                Map.Entry<byte[], byte[]> e = it.next();
                byte[] digest = MessageDigest.getInstance("SHA-256").digest(e.getValue());
                out.write(hex.formatHex(e.getKey()) + " " + e.getValue().length + " " + hex.formatHex(digest));
                out.newLine();
                records++;
            }
        }
        System.out.println(records + " records");
    }
}
