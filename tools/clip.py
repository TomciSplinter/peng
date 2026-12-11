import sys, asyncio, time, os, json
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw
# usage: clip.py out.jpg W H cols "clip:second[@px,py,pz;lx,ly,lz[;fov]]" ...
# Draws single frames of the real page (its clock stopped), and pastes them into one sheet.
# env: UI=0 hides the words; WAIT=sec after each seek; SCALE=width of each cell
NM = '/home/claude/der/tools/node_modules/'
async def main():
    out, W, H, cols = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]); items = sys.argv[5:]
    ui = os.environ.get('UI', '1') != '0'; wait = float(os.environ.get('WAIT', '1.3' if ui else '0.05')); cw = int(os.environ.get('SCALE', '390' if W < H else '640'))
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
        ctx = await b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=1, has_touch=(W < 700), is_mobile=(W < 700))
        async def cdn(route):
            u = route.request.url
            if 'cdn.jsdelivr.net/npm/three@0.170.0/' in u:
                rel = u.split('three@0.170.0/')[1]; await route.fulfill(path=NM + 'three/' + rel, content_type='text/javascript')
            else: await route.abort()
        await ctx.route('https://**/*', cdn)
        pg = await ctx.new_page(); logs = []
        pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}')); pg.on('pageerror', lambda e: logs.append('PAGEERROR ' + str(e)))
        await pg.add_init_script("window.PG_MANUAL = 1;")
        t0 = time.time(); await pg.goto('http://127.0.0.1:8773/index.html'); ok = False
        for i in range(900):
            if await pg.evaluate('!!(window.PG && document.querySelector("#grow") && !document.querySelector("#grow").hidden)'): ok = True; break
            if any('PAGEERROR' in l for l in logs): break
            await pg.wait_for_timeout(200)
        print(f'{time.time()-t0:5.1f}s ready={ok}', flush=True)
        ims = []
        if ok:
            await pg.evaluate('PG.enter()'); await pg.wait_for_timeout(400)
            if not ui: await pg.add_style_tag(content='.ui,.keys,.gate{display:none!important}')
            for it in items:
                if it.startswith('step:'):
                    r = await pg.evaluate(f'PG.step({float(it[5:])})'); await pg.wait_for_timeout(int(wait * 1000))
                    f = f'/tmp/pg/t/_clip{len(ims)}.jpg'; await pg.screenshot(path=f, type='jpeg', quality=88, timeout=180000)
                    im = Image.open(f).convert('RGB'); ch = round(cw * H / W); im = im.resize((cw, ch), Image.LANCZOS); d = ImageDraw.Draw(im); lab = f'+{it[5:]} -> {r}'; d.rectangle([0, ch - 13, 7 * len(lab) + 6, ch], fill=(0, 0, 0)); d.text((3, ch - 12), lab, fill=(255, 255, 0)); ims.append(im); continue
                spec, _, free = it.partition('@'); ci, _, ts = spec.partition(':'); fr = 'null'
                if free:
                    parts = free.split(';'); d = {}
                    if parts[0]: d['p'] = [float(x) for x in parts[0].split(',')]
                    if len(parts) > 1 and parts[1]: d['l'] = [float(x) for x in parts[1].split(',')]
                    if len(parts) > 2 and parts[2]: d['fov'] = float(parts[2])
                    fr = json.dumps(d)
                r = await pg.evaluate(f'PG.seek({int(ci)}, {float(ts)}, {fr})'); await pg.wait_for_timeout(int(wait * 1000))
                if os.environ.get('EVAL'): print(it, '->', await pg.evaluate(os.environ['EVAL']))
                f = f'/tmp/pg/t/_clip{len(ims)}.jpg'; await pg.screenshot(path=f, type='jpeg', quality=88, timeout=180000)
                im = Image.open(f).convert('RGB'); ch = round(cw * H / W); im = im.resize((cw, ch), Image.LANCZOS); d = ImageDraw.Draw(im); lab = f'{ci}:{ts}' + (' *' if free else ''); d.rectangle([0, ch - 13, 7 * len(lab) + 6, ch], fill=(0, 0, 0)); d.text((3, ch - 12), lab, fill=(255, 255, 0)); ims.append(im)
            info = await pg.evaluate('JSON.stringify({calls: PG.renderer.info.render.calls, tris: PG.renderer.info.render.triangles, low: [PG.post.lw, PG.post.lh]})'); print(f'{time.time()-t0:5.1f}s done', info)
        txt = '\n'.join(l for l in logs if 'GPU stall' not in l and 'GL Driver' not in l and 'favicon' not in l and 'ERR_FAILED' not in l)
        if txt: print(txt[-3000:])
        await b.close()
    if ims:
        rows = (len(ims) + cols - 1) // cols; w, h = ims[0].size; s = Image.new('RGB', (w * cols, h * rows), 'black')
        for i, im in enumerate(ims): s.paste(im, ((i % cols) * w, (i // cols) * h))
        s.save(out, quality=88); print('sheet', s.size, out)
asyncio.run(main())
