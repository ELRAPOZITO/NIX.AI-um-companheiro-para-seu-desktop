"""Gera os recursos Android a partir do PNG mestre sem alterar o original."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
MASTER = ROOT / "assets/brand/nix-app-icon.png"
OUTPUT = ROOT / "apps/nsh/native/android/icons"
source = Image.open(MASTER).convert("RGB")
assert source.width == source.height
side = source.width


def save(image, folder, name):
    path = OUTPUT / folder
    path.mkdir(parents=True, exist_ok=True)
    image.save(path / (name + ".png"), optimize=True)


for density, size in (("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)):
    icon = source.resize((size, size), Image.Resampling.LANCZOS)
    save(icon, "mipmap-" + density, "nix_launcher")
    circle = Image.new("L", (size * 4, size * 4))
    ImageDraw.Draw(circle).ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255)
    icon.putalpha(circle.resize((size, size), Image.Resampling.LANCZOS))
    save(icon, "mipmap-" + density, "nix_launcher_round")

# Android reserva os 66 dp centrais do plano adaptativo de 108 dp.
# A redução única preserva a proporção e as cores da arte dentro dessa área.
layer_side = 432
art_side = 294
offset = (layer_side - art_side) // 2
art = source.resize((art_side, art_side), Image.Resampling.LANCZOS)
layer = Image.new("RGBA", (layer_side, layer_side))
edge = Image.new("L", (art_side, art_side))
ImageDraw.Draw(edge).rectangle((12, 12, art_side - 13, art_side - 13), fill=255)
art.putalpha(edge.filter(ImageFilter.GaussianBlur(4)))
layer.paste(art, (offset, offset))
save(layer, "drawable-nodpi", "nix_launcher_foreground")

# O núcleo luminoso do mestre fornece a máscara temática e a silhueta de notificação.
mask = source.getchannel("G").point(lambda green: min(255, max(0, (green - 186) * 13)))
mono = Image.new("RGBA", (layer_side, layer_side))
mono_mask = Image.new("L", (layer_side, layer_side))
mono_mask.paste(mask.resize((art_side, art_side), Image.Resampling.LANCZOS), (offset, offset))
for x in range(layer_side):
    for y in range(layer_side):
        if mono_mask.getpixel((x, y)) >= 127:
            assert (x + 0.5 - 216) ** 2 + (y + 0.5 - 216) ** 2 < 132 ** 2, (x, y)
mono = Image.new("RGBA", mono_mask.size, "white")
mono.putalpha(mono_mask)
save(mono, "drawable-nodpi", "nix_launcher_monochrome")

mark = mask.crop(mask.getbbox())
mark.thumbnail((78, 78), Image.Resampling.LANCZOS)
notification = Image.new("RGBA", (96, 96), (255, 255, 255, 0))
notification_mask = Image.new("L", notification.size)
notification_mask.paste(mark, ((96 - mark.width) // 2, (96 - mark.height) // 2))
notification.putalpha(notification_mask)
save(notification, "drawable-xxxhdpi", "nix_notification")
