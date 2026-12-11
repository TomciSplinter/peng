// peng — a plain script that runs before (and without) the 3D engine.
// It draws the loader on the phone's little screen: peng asleep, one pixel at a time.
// And if the engine or the page's modules never arrive, it says so and offers a retry.
(function () {
  var $ = function (s) { return document.querySelector(s); };
  $('#retry').addEventListener('click', function () { location.reload(); });
  var gate = $('#gate'), cv = $('#loop');
  if (cv && cv.getContext) {
    var c = cv.getContext('2d'), calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, last = 0;
    var HEAD = ['..........####..........', '........########........', '......############......', '....################....', '..####################..', '########################',
      '......############......', '.....##############.....', '.....###..####..###.....', '.....##....##....##.....', '.....#.##..##..##.#.....', '.....##....##....##.....', '......##...##...##......', '.......###....###.......'];
    var Z = ['###', '..#', '.#.', '#..', '###'];
    var draw = function (now) {
      if (gate.hidden || gate.classList.contains('live')) return;       // he sleeps through a failed start too
      requestAnimationFrame(draw);
      if (now - last < (calm ? 600 : 120)) return; last = now;
      var t = now / 1000, br = calm ? 0 : Math.floor(t / 1.2) % 2, ox = 8, oy = 3 + br, x, y;
      c.clearRect(0, 0, 44, 33); c.fillStyle = '#20281d';
      for (y = 0; y < HEAD.length; y++) for (x = 0; x < 24; x++) if (HEAD[y].charAt(x) === '#') c.fillRect(ox + x, oy + y, 1, 1);
      // the body: an egg, shaded at the sides with every other pixel
      for (y = 0; y < 13 - br; y++) { var u = (y + .5) / 13, hw = Math.round(6 + 5.4 * Math.sin(Math.PI * Math.min(1, u * .7 + .18)));
        for (x = -hw; x <= hw; x++) { var edge = x === -hw || x === hw || y === 12 - br; if (edge || (Math.abs(x) > hw - 4 && ((x + y) & 1) === 0)) c.fillRect(ox + 12 + x, oy + 14 + y, 1, 1); } }
      c.fillRect(ox + 6, 30, 4, 1); c.fillRect(ox + 14, 30, 4, 1);                              // feet
      c.fillRect(0, 31, 44, 1);                                                                   // the ground
      for (var k = 0; k < 3; k++) { var ph = ((t * .5 + k / 3) % 1); if (calm) ph = k / 3 + .1; var zx = 34 + Math.round(ph * 5), zy = 16 - Math.round(ph * 13), s = ph > .5 ? 1 : 0;
        if (s) for (y = 0; y < 5; y++) for (x = 0; x < 3; x++) { if (Z[y].charAt(x) === '#') c.fillRect(zx + x, zy + y, 1, 1); } else { c.fillRect(zx, zy, 2, 1); c.fillRect(zx + 1, zy + 1, 1, 1); c.fillRect(zx, zy + 2, 2, 1); } }
    };
    requestAnimationFrame(draw);
  }
  addEventListener('load', function () {
    if (window.PG_UP) return;
    var msg = "The 3D engine didn't load. Check your connection and try again, or open this in a recent Chrome, Safari or Firefox.";
    $('#gmsg').textContent = 'The camera would not start.'; $('#psub').hidden = true; $('.pbar').hidden = true;
    var e = $('#err'); e.textContent = msg; e.hidden = false; gate.classList.add('failed');
    $('#gretry').hidden = false; $('#prog').textContent = 'The camera would not start. ' + msg;
  });
})();
