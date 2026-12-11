# 两张截图逐像素比较：输出不同像素数、占比和包围盒，并生成标红的差异图
import sys
from PIL import Image, ImageChops
a, b, out = Image.open(sys.argv[1]).convert("RGB"), Image.open(sys.argv[2]).convert("RGB"), sys.argv[3]
if a.size != b.size:
    print(f"pixels: size differs {a.size} vs {b.size}"); sys.exit(0)
d = ImageChops.difference(a, b).convert("L").point(lambda v: 255 if v > 24 else 0)
n = sum(1 for v in d.get_flattened_data() if v)
box = d.getbbox()
m = Image.blend(a, Image.new("RGB", a.size, (255, 255, 255)), 0.6)
m.paste(Image.new("RGB", a.size, (230, 30, 30)), mask=d)
m.save(out)
print(f"pixels: {n} differ ({n / (a.size[0] * a.size[1]) * 100:.3f}%) bbox={box}")
