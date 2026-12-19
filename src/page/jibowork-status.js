// JiboWork: live Robot Status panel on the Skills page (above the skill list).
// Read-only: listens to the body service on this robot (port 8282), the same source jibo-diagnostics uses
// (jibo.system.getCPUTemperature etc. read its /misc feed). Never sends a command.
//   ws /misc        temperatures, fan current, hatch          (~1.5/s)
//   ws /power       power source, system voltage, battery     (~1/s)
//   ws /axis_state  per-motor position, current, ticks, lockout (~30/s, drawn at 2/s)
//   GET /faults     fault counters per board (every 5 s);  GET /axis_info  firmware (once)
// A motor board's tick counter going backwards = that board rebooted; counted while the page is open.
(function () {
  var BODY = location.hostname + ':8282';
  var AXES = ['neck', 'torso', 'pelvis'];
  var S = { misc: null, power: null, axes: null, faults: null, info: null, seen: {} };
  var resets = { neck: 0, torso: 0, pelvis: 0 }, lastTicks = {}, resetLog = [];

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v.toFixed(d) : '–'; }
  function level(v, warn, bad) { return typeof v !== 'number' ? '' : v >= bad ? ' bad' : v >= warn ? ' warn' : ''; }

  function feed(name, onData) {
    var ws, timer;
    function open() {
      try { ws = new WebSocket('ws://' + BODY + '/' + name); } catch (e) { return retry(); }
      ws.onmessage = function (e) { try { onData(JSON.parse(e.data)); S.seen[name] = Date.now(); } catch (x) {} };
      ws.onclose = retry;
    }
    function retry() { clearTimeout(timer); timer = setTimeout(open, 3000); }
    open();
  }
  function getJSON(path, cb) {
    var x = new XMLHttpRequest();
    x.open('GET', 'http://' + BODY + path); x.timeout = 4000;
    x.onload = function () { try { cb(JSON.parse(x.responseText)); } catch (e) {} };
    x.send();
  }

  feed('misc', function (d) { S.misc = d; });
  feed('power', function (d) { S.power = d; });
  feed('axis_state', function (d) {
    S.axes = d;
    AXES.forEach(function (a) {
      var t = d[a] && d[a].ticks;
      if (typeof t !== 'number') return;
      if (lastTicks[a] != null && t + 1000 < lastTicks[a]) {
        resets[a]++;
        resetLog.unshift(new Date().toLocaleTimeString() + '  ' + a + ' board reset');
        resetLog.length = Math.min(resetLog.length, 5);
      }
      lastTicks[a] = t;
    });
  });
  function pollFaults() { getJSON('/faults', function (d) { S.faults = d; }); }
  pollFaults(); setInterval(pollFaults, 5000);
  getJSON('/axis_info', function (d) { S.info = d; });

  // ── layout ──
  var root = el('div', 'container jw-status');
  root.innerHTML =
    '<div class="jw-status-head"><span class="jw-status-title">Robot Status</span>' +
    '<span class="jw-live" id="jw-live">Connecting…</span>' +
    '<span class="jw-botname" id="jw-botname"></span>' +   // the robot's name
    '<button type="button" class="btn btn-default btn-xs jw-toggle" id="jw-toggle">Hide</button>' +
    '<button type="button" class="btn btn-default btn-xs jw-refresh" id="jw-refresh"><span class="glyphicon glyphicon-refresh" aria-hidden="true"></span>&nbsp;Refresh</button></div>' +
    '<div id="jw-alerts"></div>' +
    '<div class="row" id="jw-cards">' +
    '<div class="col-sm-4"><div class="jw-card"><div class="jw-card-h">System</div><div class="jw-card-b" id="jw-sys"></div></div></div>' +
    '<div class="col-sm-4"><div class="jw-card"><div class="jw-card-h">Power</div><div class="jw-card-b" id="jw-pow"></div></div></div>' +
    '<div class="col-sm-4"><div class="jw-card"><div class="jw-card-h">Motors</div><div class="jw-card-b" id="jw-mot"></div></div></div>' +
    '</div>';

  // The robot's own name, from his system manager (GET :8585/identity); his address until that answers.
  // Only the name is shown: the same answer also holds his serial number, which should not end up in screenshots.
  (function () {
    var n = root.querySelector('#jw-botname'), x = new XMLHttpRequest();
    n.textContent = location.hostname;
    x.open('GET', 'http://' + location.hostname + ':8585/identity'); x.timeout = 5000;
    x.onload = function () {
      try { var name = JSON.parse(x.responseText).name; if (name) { n.textContent = String(name).replace(/-/g, ' '); n.title = location.hostname; } } catch (e) { /* keep the address */ }
    };
    x.send();
  })();

  // Refresh sits to the right of Hide. It presses the page's own Refresh button, which the theme then hides (jw-refresh-top).
  function refreshSkills() {
    var b = document.querySelectorAll('#grid button');
    for (var i = 0; i < b.length; i++) if (/\bRefresh\b/.test(b[i].textContent)) return b[i].click();
  }

  function bar(label, value, text, pct, cls) {
    return '<div class="jw-row"><span class="jw-l">' + label + '</span><span class="jw-v' + (cls || '') + '">' + text + '</span></div>' +
           (pct == null ? '' : '<div class="jw-bar"><div class="jw-fill' + (cls || '') + '" style="width:' + Math.max(0, Math.min(100, pct)) + '%"></div></div>');
  }
  function row(label, text, cls) { return '<div class="jw-row"><span class="jw-l">' + label + '</span><span class="jw-v' + (cls || '') + '">' + text + '</span></div>'; }
  function temp(label, v, warn, bad) {
    return bar(label, v, num(v, 1) + ' °C', typeof v === "number" ? v : null, level(v, warn, bad));
  }

  function render() {
    var now = Date.now(), live = ['misc', 'power', 'axis_state'].filter(function (n) { return now - (S.seen[n] || 0) < 5000; }).length;
    var liveEl = document.getElementById('jw-live');
    liveEl.textContent = live === 3 ? '● Live' : live ? '● Partial' : '○ No data';
    liveEl.className = 'jw-live' + (live === 3 ? ' ok' : live ? ' warn' : ' bad');

    var m = S.misc || {};
    document.getElementById('jw-sys').innerHTML =
      temp('CPU', m.cpu_temp, 70, 85) +
      temp('Main board', m.main_board_temp, 70, 85) +
      temp('Power chip', m.pmic_temp, 75, 90) +
      row('Air in / out', num(m.intake_temp, 0) + ' / ' + num(m.exhaust_temp, 0) + ' °C') +
      row('Fan current', num(m.fan_current, 2) + ' A', m.fan_current === 0 ? ' warn' : '') +
      row('Hatch', m.hatch_open == null ? '–' : m.hatch_open ? 'open' : 'closed', m.hatch_open ? ' warn' : '');

    var p = S.power || {}, b = p.battery || {};
    var pct = b.max_capacity ? b.capacity / b.max_capacity * 100 : null;
    var rate = typeof b.charge_rate === 'number' ? (b.charge_rate > 0 ? 'charging ' : b.charge_rate < 0 ? 'draining ' : 'idle ') + (b.charge_rate ? num(Math.abs(b.charge_rate), 2) + ' A' : '') : '–';
    document.getElementById('jw-pow').innerHTML =
      row('Source', p.source ? esc(p.source.toLowerCase()) : '–') +
      row('System voltage', num(p.vsys, 2) + ' V', typeof p.vsys === 'number' && p.vsys < 14 ? ' warn' : '') +
      bar('Battery', pct, pct == null ? '–' : num(pct, 0) + '% · ' + num(b.capacity, 2) + ' Ah', pct, pct != null && pct < 20 ? ' warn' : '') +
      row('Battery state', rate) +
      row('Battery temp', num(b.temp, 0) + ' °C', level(b.temp, 45, 55)) +
      row('Charge cycles', b.cycles == null ? '–' : b.cycles);

    var ax = S.axes || {}, f = S.faults || {}, info = S.info || {};
    var html = '<table class="jw-motors"><tr><th></th><th>Angle</th><th>Current</th><th>Temp</th><th>Faults</th><th>Resets</th></tr>';
    AXES.forEach(function (a) {
      var s = ax[a] || {}, fa = f[a] || {}, faults = 0, active = [];
      Object.keys(fa).forEach(function (k) { if (fa[k] && typeof fa[k].count === 'number') { faults += fa[k].count; if (fa[k].state) active.push(k); } });
      var mt = m[a + '_motor_temp'];
      var fw = info[a] && info[a].firmware_version ? info[a].firmware_version.replace('master.release.', '') : '';
      html += '<tr title="' + esc(a + (fw ? ' board firmware ' + fw : '') + (active.length ? ' · active fault: ' + active.join(', ') : '')) + '">' +
        '<td class="jw-ax">' + a + '</td>' +
        '<td>' + (typeof s.pos === 'number' ? num(s.pos * 180 / Math.PI, 0) + '°' : '–') + '</td>' +
        '<td>' + num(s.cur, 2) + ' A</td>' +
        '<td class="' + level(mt, 60, 75).trim() + '">' + num(mt, 0) + '°</td>' +
        '<td class="' + (active.length ? 'bad' : faults ? 'warn' : '') + '">' + (S.faults ? faults : '–') + '</td>' +
        '<td class="' + (resets[a] ? 'bad' : '') + '">' + resets[a] + '</td></tr>';
    });
    html += '</table>' + row('Torso board', num(m.torso_board_temp, 0) + ' °C') +
      row('Lockout', ax.lockout == null ? '–' : ax.lockout ? 'ON (' + ax.lockout + ')' : 'none', ax.lockout ? ' bad' : '');
    document.getElementById('jw-mot').innerHTML = html;

    var alerts = [];
    if (ax.lockout) alerts.push('Motion lockout ' + ax.lockout + ': the body service is ignoring motion commands.');
    if (resetLog.length) alerts.push('Motor board resets since this page opened: ' + resetLog.map(esc).join(' · '));
    document.getElementById('jw-alerts').innerHTML = alerts.map(function (a) { return '<div class="jw-alert">' + a + '</div>'; }).join('');
  }

  function start() {
    var grid = document.getElementById('grid');
    grid.parentNode.insertBefore(root, grid);
    var cards = document.getElementById('jw-cards'), tog = document.getElementById('jw-toggle');
    document.getElementById('jw-refresh').onclick = refreshSkills;
    document.body.classList.add('jw-refresh-top');
    var hidden = localStorage.getItem('jwStatusHidden') === '1';
    function apply() { cards.style.display = hidden ? 'none' : ''; tog.textContent = hidden ? 'Show' : 'Hide'; }
    tog.onclick = function () { hidden = !hidden; localStorage.setItem('jwStatusHidden', hidden ? '1' : '0'); apply(); };
    apply();
    render(); setInterval(render, 500);
  }
  if (document.getElementById('grid')) start(); else document.addEventListener('DOMContentLoaded', start);
})();
