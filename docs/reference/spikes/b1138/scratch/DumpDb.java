// Throwaway (B1138): every record of a Bedrock world's LevelDB as one flat file
// (u32 key length, key, u32 value length, value; little-endian), read with the LevelDB library
// inside the Chunker CLI jar, so the spike needs no reader of its own to count a world.
// Run it on a copy of the db folder: opening a database may rewrite its log.
//   java -cp chunker-cli-<version>.jar DumpDb.java <db folder> <out file>
import java.io.BufferedOutputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.util.Map;
import org.iq80.leveldb.CompressionType;
import org.iq80.leveldb.DB;
import org.iq80.leveldb.DBIterator;
import org.iq80.leveldb.Options;
import org.iq80.leveldb.ReadOptions;
import org.iq80.leveldb.impl.Iq80DBFactory;

public class DumpDb {
    static void le(DataOutputStream out, int v) throws Exception {
        out.write(v & 0xff);
        out.write((v >>> 8) & 0xff);
        out.write((v >>> 16) & 0xff);
        out.write((v >>> 24) & 0xff);
    }

    public static void main(String[] args) throws Exception {
        Options options = new Options();
        options.compressionType(CompressionType.ZLIB_RAW);
        options.blockSize(160 * 1024);
        options.createIfMissing(false);
        long records = 0;
        long bytes = 0;
        try (DB db = new Iq80DBFactory().open(new File(args[0]), options);
             DataOutputStream out = new DataOutputStream(new BufferedOutputStream(new FileOutputStream(args[1]), 1 << 20));
             DBIterator it = db.iterator(new ReadOptions().fillCache(false))) {
            for (it.seekToFirst(); it.hasNext(); ) {
                Map.Entry<byte[], byte[]> e = it.next();
                le(out, e.getKey().length);
                out.write(e.getKey());
                le(out, e.getValue().length);
                out.write(e.getValue());
                records++;
                bytes += e.getValue().length;
            }
        }
        System.out.println(records + " records, " + bytes + " value bytes");
    }
}
