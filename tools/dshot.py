import sys, asyncio, time, json, os
from playwright.async_api import async_playwright
# usage: python3 dshot.py W H out.png "query" [frames]
NM = '/home/claude/der/tools/node_modules/'
async def main():
    W = int(sys.argv[1]); H = int(sys.argv[2]); out = sys.argv[3]; q = sys.argv[4] if len(sys.argv) > 4 else ''; frames = int(sys.argv[5]) if len(sys.argv) > 5 else 3
    page = os.environ.get('PAGE', 'dev.html')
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
        t0 = time.time()
        await pg.goto(f'http://127.0.0.1:8773/{page}?{q}')
        ok = False
        for i in range(600):
            n = await pg.evaluate('window.FRAMES || 0')
            if n >= frames: ok = True; break
            if any('PAGEERROR' in l for l in logs): break
            await pg.wait_for_timeout(200)
        await pg.screenshot(path=out, timeout=180000)
        info = await pg.evaluate('window.INFO ? JSON.stringify(window.INFO) : null')
        if os.environ.get('EVAL'): print('eval ->', await pg.evaluate(os.environ['EVAL']))
        print(f'{time.time()-t0:5.1f}s ok={ok} {info}')
        txt = '\n'.join(l for l in logs if 'GPU stall' not in l and 'GL Driver' not in l and 'favicon' not in l)
        if txt: print(txt[-3000:])
        await b.close()
asyncio.run(main())
