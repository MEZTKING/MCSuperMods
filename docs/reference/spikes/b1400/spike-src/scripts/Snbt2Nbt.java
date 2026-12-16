public class Snbt2Nbt {
    public static void main(String[] a) throws Exception {
        var tag = net.minecraft.nbt.NbtUtils.snbtToStructure(java.nio.file.Files.readString(java.nio.file.Path.of(a[0])));
        java.nio.file.Files.createDirectories(java.nio.file.Path.of(a[1]).getParent());
        net.minecraft.nbt.NbtIo.writeCompressed(tag, java.nio.file.Path.of(a[1]));
        System.out.println("wrote " + a[1]);
    }
}
