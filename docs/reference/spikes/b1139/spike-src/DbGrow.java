import java.io.File;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.iq80.leveldb.CompressionType;
import org.iq80.leveldb.DB;
import org.iq80.leveldb.DBIterator;
import org.iq80.leveldb.Options;
import org.iq80.leveldb.ReadOptions;
import org.iq80.leveldb.impl.Iq80DBFactory;

/**
 * B1139 spike, throwaway. Makes a large Bedrock `db/` to time the reader on: every Overworld chunk
 * record of a Chunker-written world is written again at `copies` by `copies` offsets of 32 chunks,
 * with the same library and options Chunker's writer uses (raw zlib, 160 KB blocks, a final
 * compaction). The chunks are real Chunker output; only their coordinates repeat.
 *
 *   java -cp <chunker lib>/*:. DbGrow <source db> <new db> <copies>
 */
public class DbGrow {
    public static void main(String[] args) throws Exception {
        Options read = new Options();
        read.compressionType(CompressionType.ZLIB_RAW);
        read.blockSize(160 * 1024);
        read.createIfMissing(false);
        List<Map.Entry<byte[], byte[]>> records = new ArrayList<>();
        try (DB source = Iq80DBFactory.factory.open(new File(args[0]), read);
             DBIterator it = source.iterator(new ReadOptions().fillCache(false))) {
            for (it.seekToFirst(); it.hasNext(); ) {
                Map.Entry<byte[], byte[]> entry = it.next();
                int length = entry.getKey().length;
                // Overworld chunk records: 8 bytes of coordinates, a tag, and for sub-chunks an index.
                if (length == 9 || length == 10) records.add(entry);
            }
        }
        int copies = Integer.parseInt(args[2]);
        Options write = new Options();
        write.compressionType(CompressionType.ZLIB_RAW);
        write.blockSize(160 * 1024);
        write.writeBufferSize(64 * 1024 * 1024);
        write.createIfMissing(true);
        long keys = 0, bytes = 0;
        try (DB target = Iq80DBFactory.factory.open(new File(args[1]), write)) {
            for (int i = 0; i < copies; i++) {
                for (int j = 0; j < copies; j++) {
                    for (Map.Entry<byte[], byte[]> entry : records) {
                        byte[] key = entry.getKey().clone();
                        ByteBuffer buffer = ByteBuffer.wrap(key).order(ByteOrder.LITTLE_ENDIAN);
                        buffer.putInt(0, buffer.getInt(0) + i * 32);
                        buffer.putInt(4, buffer.getInt(4) + j * 32);
                        target.put(key, entry.getValue());
                        keys++;
                        bytes += key.length + entry.getValue().length;
                    }
                }
            }
            target.compactRange(null, null);
        }
        System.out.println("{\"records\":" + records.size() + ",\"keys\":" + keys + ",\"keyAndValueBytes\":" + bytes + "}");
    }
}
