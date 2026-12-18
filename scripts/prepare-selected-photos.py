"""Create website copies only; never alter owner source photographs."""
from pathlib import Path
from PIL import Image, ImageOps
import json

project = Path(__file__).resolve().parents[1]
source = project.parent / '01 SLIKE' / 'SAJT SLIKE'
target = project / 'public' / 'images'
selection = {
 'hero':'hero.png',
 'dnevna-5':'dnevna 5.png',
 'dnevna-6':'dnevna6.png',
 'terasa':'TERASA.png',
 'jelke':'356112536.jpg',
 'kompleks':'kompleks.png',
 'kraljevi-cardaci-spa':'kraljevi cardaci spa.png',
 'spa-kraljevi-cardaci':'spa kraljevi cardaci.png',
 'dnevna-4':'dnevna 4.png',
 'dnevna-2':'dnevna 2.png',
 'kuhinja':'kuhinja.png',
 'sto-stolice':'sto stolice.png','hodnik':'hodnik.webp','kupatilo':'kupatilo.webp',
 'bazen-2':'bazen 2.png','bazen-1':'bazen 1.png','bazen':'bazen.png',
 'restoran':'RESTORAN.png','planina':'planina.png',
 'planine':'planine.webp',
}
target.mkdir(exist_ok=True, parents=True)
sizes = {}
for name, filename in selection.items():
    with Image.open(source / filename) as original:
        image = ImageOps.exif_transpose(original).convert('RGB')
        image.thumbnail((1800, 2304), Image.Resampling.LANCZOS)
        image.save(target / (name + '.webp'), 'WEBP', quality=88)
        sizes[name] = {'width': image.width, 'height': image.height}
(project / 'src' / 'config' / 'photo-sizes.json').write_text(json.dumps(sizes, indent=2), encoding='utf-8')
print(f'Prepared {len(sizes)} selected photographs. Source files unchanged.')
