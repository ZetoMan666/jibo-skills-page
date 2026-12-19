// JiboWork theme for the robot's Skills page: full-page star field behind the skill list. Stars drift toward the
// viewer and twinkle, a few bright ones have a cross glare, with slow nebula clouds behind them. Always animates.
// Draws on a fixed canvas behind the page, so it never blocks clicks.
(function () {
  function start() {
    var c = document.createElement('canvas');
    c.id = 'jw-stars';
    document.body.insertBefore(c, document.body.firstChild);
    var ctx = c.getContext('2d'), W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 2), TAU = Math.PI * 2;

    function size() {
      W = window.innerWidth; H = window.innerHeight;
      c.width = W * dpr; c.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    size();
    window.addEventListener('resize', size);

    function rgba(col, a) { return 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + a + ')'; }
    function newStar(anyDepth) {
      var r = Math.random();
      return { x: (Math.random() * 2 - 1) * 1.3, y: (Math.random() * 2 - 1) * 1.3,
               z: anyDepth ? 0.05 + Math.random() * 0.95 : 1,
               tw: Math.random() * TAU, tws: 0.6 + Math.random() * 2.2,
               tint: r < 0.12 ? [170, 200, 255] : r < 0.2 ? [255, 225, 180] : [225, 238, 255],
               hero: Math.random() < 0.04 };
    }
    var stars = [];
    for (var i = 0; i < 380; i++) stars.push(newStar(true));
    // [colour, x, y, radius factor, drift phase]
    var NEBULA = [[[40, 70, 170], 0.18, 0.30, 0.55, 0.0], [[0, 120, 150], 0.82, 0.65, 0.50, 2.1], [[100, 40, 150], 0.50, 0.10, 0.40, 4.2]];

    var last = 0;
    function frame(t) {
      var dt = last ? Math.min(t - last, 50) : 16; last = t;
      ctx.clearRect(0, 0, W, H);
      var mx = W / 2, my = H / 2, half = Math.max(W, H) / 2;

      ctx.globalCompositeOperation = 'lighter';
      NEBULA.forEach(function (n) {
        var px = n[1] * W + Math.sin(t / 9000 + n[4]) * W * 0.04, py = n[2] * H + Math.cos(t / 11000 + n[4]) * H * 0.08;
        var g = ctx.createRadialGradient(px, py, 0, px, py, n[3] * W * 0.6);
        g.addColorStop(0, rgba(n[0], 0.18)); g.addColorStop(0.5, rgba(n[0], 0.06)); g.addColorStop(1, rgba(n[0], 0));
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      });
      ctx.globalCompositeOperation = 'source-over';

      var speed = 0.0006 * dt / 16;
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        s.z -= speed;
        var sx = mx + s.x / s.z * half * 0.35, sy = my + s.y / s.z * half * 0.35;
        if (s.z <= 0.03 || sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) { stars[i] = newStar(false); continue; }
        var depth = 1 - s.z, tw = 0.65 + 0.35 * Math.sin(t / 1000 * s.tws + s.tw);
        var alpha = Math.min(1, (0.35 + 0.7 * depth) * tw), rad = 0.5 + depth * 1.7;
        ctx.fillStyle = rgba(s.tint, alpha);
        ctx.beginPath(); ctx.arc(sx, sy, rad, 0, TAU); ctx.fill();
        if (s.hero) {
          var hg = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad * 5);
          hg.addColorStop(0, rgba(s.tint, 0.5 * alpha)); hg.addColorStop(1, rgba(s.tint, 0));
          ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(sx, sy, rad * 5, 0, TAU); ctx.fill();
          ctx.strokeStyle = rgba(s.tint, 0.45 * alpha); ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.moveTo(sx - rad * 7, sy); ctx.lineTo(sx + rad * 7, sy);
          ctx.moveTo(sx, sy - rad * 7); ctx.lineTo(sx, sy + rad * 7); ctx.stroke();
        }
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
