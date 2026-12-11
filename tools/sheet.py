# usage: sheet.py out.jpg W H cols "name|query" "name|query" ...   -> runs dshot for each and pastes them into one sheet
import sys, subprocess, os
from PIL import Image
out, W, H, cols = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]); items = [a.split('|', 1) for a in sys.argv[5:]]
ims = []
for name, q in items:
    f = f'/tmp/pg/d/_{name}.png'; r = subprocess.run(['python3', 'dshot.py', str(W), str(H), f, q, os.environ.get('FRAMES', '4')], capture_output=True, text=True)
    line = [l for l in r.stdout.split('\n') if 'ok=' in l or 'ERROR' in l or 'error' in l]; print(name, ' '.join(line)[:300])
    ims.append(Image.open(f).convert('RGB'))
rows = (len(ims) + cols - 1) // cols; s = Image.new('RGB', (W * cols, H * rows))
for i, im in enumerate(ims): s.paste(im, ((i % cols) * W, (i // cols) * H))
s.save(out, quality=88)
