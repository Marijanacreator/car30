"""Generate small WebP sources from approved website copies, never owner originals."""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1] / 'public' / 'images'
output = root / 'responsive'
output.mkdir(exist_ok=True)
for source in root.glob('*.webp'):
    with Image.open(source) as original:
        for width in (480, 900):
            image = original.copy()
            image.thumbnail((width, 2304), Image.Resampling.LANCZOS)
            image.save(output / f'{source.stem}-{width}.webp', 'WEBP', quality=84)
print('Responsive WebP sources prepared from approved website photographs.')
