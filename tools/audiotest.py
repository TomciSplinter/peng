import asyncio, base64, sys, wave, numpy as np
from playwright.async_api import async_playwright
# Renders the site's own audio graph offline and measures it: levels, clipping, balance across the spectrum.
JS = """async ([scene, secs, fx]) => {
  const { Sound } = await import('/js/audio.js?' + Math.random());
  const SR = 44100, LEN = Math.round(SR * secs);
  window.AudioContext = function () { return new OfflineAudioContext(2, LEN, SR); };
  const s = new Sound(); s.muted = false; s.init(); const c = s.ctx; s.scene = scene;
  const realSetTimeout = window.setTimeout; window.setTimeout = () => 0;   // the offline clock drives tick() instead
  s.start();
  for (let t = .25; t < secs - .1; t += .125) c.suspend(Math.round(t * SR / 128) * 128 / SR).then(() => { s.tick(); c.resume(); });
  if (fx) { const list = [[6, 'rec'], [7, 'key'], [8, 'pop'], [9, 'squeak'], [10, 'slurp'], [12, 'buzz'], [12.63, 'buzz'], [13.29, 'buzz'], [15, 'crunch'], [15.4, 'crunch'], [15.8, 'crunch'], [16.2, 'crunch'], [17, 'pat'], [17.5, 'pat'], [18, 'pat'], [19, 'slip'], [20, 'whoosh'], [26, 'blip'], [27, 'plop'], [28, 'splash'], [29.5, 'thud'], [31, 'gust'], [34, 'creak'], [37, 'legend']];
    for (const [t, f] of list) c.suspend(Math.round((t + .01) * SR / 128) * 128 / SR).then(() => { try { s[f](); } catch (e) { console.log('fx err', f, String(e)); } c.resume(); }); }
  const buf = await c.startRendering(); window.setTimeout = realSetTimeout;
  const L = buf.getChannelData(0), R = buf.getChannelData(1), out = new Float32Array(L.length * 2);
  for (let i = 0; i < L.length; i++) { out[2 * i] = L[i]; out[2 * i + 1] = R[i]; }
  const u8 = new Uint8Array(out.buffer); let bin = ''; for (let i = 0; i < u8.length; i += 32768) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
  return btoa(bin);
}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required'])
        pg = await b.new_page(); logs = []
        pg.on('console', lambda m: logs.append(m.text)); pg.on('pageerror', lambda e: logs.append('PAGEERROR ' + str(e)))
        await pg.goto('http://127.0.0.1:8773/js/boot.js')
        lv = lambda a: 20 * np.log10(np.sqrt((a ** 2).mean()) + 1e-9)
        sr = 44100
        for scene, secs, fx in [('gate', 24, False), ('bench', 24, False), ('lake', 24, False), ('stall', 24, False), ('peak', 24, False), ('lake', 49, True)]:
            b64 = await pg.evaluate(JS, [scene, secs, fx])
            a = np.frombuffer(base64.b64decode(b64), dtype=np.float32).reshape(-1, 2)
            pk = np.abs(a).max(); body = a[sr * 5:]
            print(f'{scene:6s} fx={fx!s:5s} peak {20*np.log10(pk+1e-9):6.2f} dBFS  rms(after 5s) {lv(body):6.2f} dBFS  clipped: {(np.abs(a)>=0.99).sum()}')
            m = body[:, 0]; f = np.abs(np.fft.rfft(m)); fr = np.fft.rfftfreq(len(m), 1 / sr)
            print('   bands dB: ' + '  '.join(f'{lo}-{hi}: {10*np.log10((f[(fr>=lo)&(fr<hi)]**2).sum()+1e-9)-10*np.log10((f**2).sum()+1e-9):5.1f}' for lo, hi in [(20, 120), (120, 400), (400, 1200), (1200, 4000), (4000, 16000)]))
            if fx:
                x = a[:, 0]
                for t, n, d in [(6, 'rec', .3), (7, 'key', .2), (8, 'pop', .2), (9, 'squeak', .35), (10, 'slurp', 1.5), (12, 'buzz x3', 1.8), (15, 'crunch x4', 1.5), (17, 'pat x3', 1.3), (19, 'slip', .5), (20, 'whoosh', 5.2), (26, 'blip', .2), (27, 'plop', .3), (28, 'splash', .5), (29.5, 'thud', .4), (31, 'gust', 2), (34, 'creak', 1.3), (37, 'legend', 10)]:
                    seg = x[int(t * sr):int((t + d) * sr)]; print(f'   {n:10s} peak {20*np.log10(np.abs(seg).max()+1e-9):6.1f} dB  rms {lv(seg):6.1f} dB')
            w = wave.open(f'/tmp/pg/a/audio_{scene}{"_fx" if fx else ""}.wav', 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes((np.clip(a, -1, 1) * 32767).astype(np.int16).tobytes()); w.close()
        if logs: print('\n'.join(logs[-10:]))
        await b.close()
asyncio.run(main())
