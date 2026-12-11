import sys, asyncio, os
from playwright.async_api import async_playwright
# checks the loader's endings: while loading, normal, engine blocked, no WebGL
NM = '/home/claude/der/tools/node_modules/'
OUT = '/tmp/pg/t/'
async def run(p, name, block_cdn=False, no_gl=False, slow=0, w=390, h=844):
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, has_touch=w < 700, is_mobile=w < 700)
    async def cdn(route):
        u = route.request.url
        if 'cdn.jsdelivr.net/npm/three@0.170.0/' in u and not block_cdn:
            if slow: await asyncio.sleep(slow)
            rel = u.split('three@0.170.0/')[1]; await route.fulfill(path=NM + 'three/' + rel, content_type='text/javascript')
        else: await route.abort()
    await ctx.route('https://**/*', cdn)
    pg = await ctx.new_page(); logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text[:160]}')); pg.on('pageerror', lambda e: logs.append('PAGEERROR ' + str(e)[:200]))
    await pg.add_init_script("window.PG_DTMAX = .2; window.PG_FIXED = 1;" + ("const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a); };" if no_gl else ''))
    if slow:
        asyncio.ensure_future(pg.goto('http://127.0.0.1:8773/index.html', wait_until='commit')); await pg.wait_for_timeout(int(slow * 1000 * .7)); await pg.screenshot(path=f'{OUT}fail_{name}.png'); print(name, 'shot while loading'); await b.close(); return
    await pg.goto('http://127.0.0.1:8773/index.html', wait_until='load')
    for i in range(200):
        st = await pg.evaluate('''() => ({ up: !!window.PG_UP, msg: document.querySelector("#gmsg").textContent, err: getComputedStyle(document.querySelector("#err")).display !== "none" ? document.querySelector("#err").textContent : "", retry: !document.querySelector("#gretry").hidden, start: !document.querySelector("#grow").hidden, bar: getComputedStyle(document.querySelector(".pbar")).display })''')
        if st['retry'] or st['start'] or st['err']: break
        await pg.wait_for_timeout(200)
    await pg.screenshot(path=f'{OUT}fail_{name}.png')
    print(name, st)
    print('   logs:', [l for l in logs if 'GPU stall' not in l and 'GL Driver' not in l and 'favicon' not in l][:6])
    await b.close()
async def main():
    async with async_playwright() as p:
        await run(p, 'loading', slow=2.5)
        await run(p, 'ok')
        await run(p, 'nocdn', block_cdn=True)
        await run(p, 'nogl', no_gl=True)
        await run(p, 'loadingw', slow=2.5, w=1280, h=720)
asyncio.run(main())
