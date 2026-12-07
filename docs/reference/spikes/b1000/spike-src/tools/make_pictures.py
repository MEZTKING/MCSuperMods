"""B1000 spike: writes the spike's own flat-colour test pictures (no game art) into resources/assets/b1000/textures."""
import os
import sys
from PIL import Image

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "resources", "assets", "b1000", "textures", "gui")
os.makedirs(os.path.join(root, "container"), exist_ok=True)

panel = Image.new("RGBA", (256, 256), (0, 0, 0, 0))
for x in range(176):
    for y in range(166):
        panel.putpixel((x, y), (0, 128, 128, 255))
panel.save(os.path.join(root, "container", "test.png"))
Image.new("RGBA", (24, 16), (255, 128, 0, 255)).save(os.path.join(root, "bar.png"))
Image.new("RGBA", (16, 16), (0, 200, 0, 255)).save(os.path.join(root, "own_overlay.png"))
sys.stdout.write("pictures written\n")
