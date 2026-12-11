# builds site/index.html from index.src.html: puts the seal glyph in
d=open('/tmp/pgfont/peng_glyph.txt').read() if __import__('os').path.exists('/tmp/pgfont/peng_glyph.txt') else open('/home/claude/peng/tools/glyph.txt').read()
svg=f'<svg viewBox="0 -880 1000 1000"><path transform="scale(1,-1)" d="{d}"/></svg>'
s=open('/home/claude/peng/site/index.src.html').read()
open('/home/claude/peng/site/index.html','w').write(s.replace('__SEAL__',svg).replace('<p class="fine">peng is a meme coin.','<p class="fine">Peng is a meme coin.'))
print('built', len(s))
