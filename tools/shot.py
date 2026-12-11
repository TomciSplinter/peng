import sys, asyncio, time, json, os
from playwright.async_api import async_playwright
# usage: python3 shot.py W H tag "step | step | ..."
# steps: w:<sec> wait (real seconds), sim:<sec> wait until that much feed time has passed, s:<name> screenshot, enter, go:<i>, next, prev, tap, beat:<i>, eval:<js>, wheel, st
OUT = '/tmp/pg/t/'
os.makedirs(OUT, exist_ok=True)
NM = '/home/claude/der/tools/node_modules/'
async def main():
    W = int(sys.argv[1]); H = int(sys.argv[2]); tag = sys.argv[3]; plan = sys.argv[4].split(' | ') if len(sys.argv) > 4 else []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
        ctx = await b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=float(os.environ.get('DPR', '1')), has_touch=(W < 700), is_mobile=(W < 700), reduced_motion=('reduce' if os.environ.get('REDUCE') else 'no-preference'))
        async def cdn(route):
            u = route.request.url
            if 'cdn.jsdelivr.net/npm/three@0.170.0/' in u:
                rel = u.split('three@0.170.0/')[1]; await route.fulfill(path=NM + 'three/' + rel, content_type='text/javascript')
            else: await route.abort()
        await ctx.route('https://**/*', cdn)
        pg = await ctx.new_page(); logs = []
        pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}')); pg.on('pageerror', lambda e: logs.append('PAGEERROR ' + str(e)))
        await pg.add_init_script(f"window.PG_DTMAX = {os.environ.get('DTMAX', '0.2')}; window.PG_FIXED = 1;")
        t0 = time.time()
        await pg.goto('http://127.0.0.1:8773/index.html')
        for i in range(900):
            r = await pg.evaluate('!!(window.PG && document.querySelector("#grow") && !document.querySelector("#grow").hidden)')
            if r: break
            if any('PAGEERROR' in l for l in logs): break
            await pg.wait_for_timeout(200)
        print(f'{time.time()-t0:6.1f}s ready', r, flush=True)
        info = 'JSON.stringify([PG.state, +PG.t.toFixed(1), PG.station, PG.beat, PG.director && PG.director.ci, PG.director && +PG.director.trT.toFixed(2), PG.director && +PG.director.cutT.toFixed(2)])'
        for st in plan:
            if not st: continue
            k, _, a = st.partition(':')
            if k == 'w': await pg.wait_for_timeout(int(float(a) * 1000))
            elif k == 'sim':
                t1 = await pg.evaluate('PG.director.t'); 
                for _ in range(2000):
                    if await pg.evaluate('PG.director.t') - t1 >= float(a): break
                    await pg.wait_for_timeout(150)
            elif k == 'bt':      # wait until the current beat has run this long
                for _ in range(3000):
                    if await pg.evaluate('PG.director.bt') >= float(a): break
                    await pg.wait_for_timeout(100)
            elif k == 'tr':      # wait until the picture change has run this long
                for _ in range(3000):
                    if await pg.evaluate('PG.director.trT') >= float(a): break
                    await pg.wait_for_timeout(15)
            elif k == 'until':   # wait until this expression is true
                for _ in range(4000):
                    if await pg.evaluate(a): break
                    await pg.wait_for_timeout(12)
            elif k == 'live':
                for _ in range(2000):
                    if await pg.evaluate('PG.state') == 'live': break
                    await pg.wait_for_timeout(150)
            elif k == 's':
                await pg.screenshot(path=f'{OUT}{tag}_{a}.png', timeout=180000)
                print(f'{time.time()-t0:6.1f}s shot {a}', await pg.evaluate(info), 'bt', round(await pg.evaluate('PG.director.bt'), 1), flush=True)
            elif k == 'wheel':
                await pg.mouse.move(W / 2, H / 2)
                for _ in range(6): await pg.mouse.wheel(0, float(a or 120)); await pg.wait_for_timeout(30)
            elif k == 'st': print(f'{time.time()-t0:6.1f}s state', await pg.evaluate(info), flush=True)
            elif k == 'enter': await pg.evaluate('PG.enter()')
            elif k == 'go': await pg.evaluate(f'PG.go({a})')
            elif k == 'next': await pg.evaluate('PG.next()')
            elif k == 'prev': await pg.evaluate('PG.prev()')
            elif k == 'beat': await pg.evaluate(f'PG.beatTo({a})')
            elif k == 'tap': await pg.evaluate('PG.tap()')
            elif k == 'click': await pg.click(a)
            elif k == 'eval': r = await pg.evaluate(a); print('eval', a[:60] + ('…' if len(a) > 60 else ''), '->', r)
        print('\n'.join(l for l in logs if 'GPU stall' not in l and 'GL Driver' not in l and 'favicon' not in l)[-4000:])
        await b.close()
asyncio.run(main())
