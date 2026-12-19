// JiboWork page for older robots: the skill list with Launch, Stop and Refresh, in plain JavaScript.
// The older Skills page loads parts from outside web sites, some of them gone. This one needs nothing but the robot.
// It uses the same requests the older page used: GET /version, GET /skill/list, POST /launch-dev, POST /terminate.
(function () {
  var shown = null, busy = false;

  function request(method, path, body, done) {
    var x = new XMLHttpRequest();
    x.open(method, path);
    x.timeout = body ? 60000 : 8000;                    // starting a skill can take a while
    x.onload = function () {
      var d = null;
      try { d = JSON.parse(x.responseText); } catch (e) { /* some answers have no body */ }
      done(x.status >= 200 && x.status < 300 ? null : 'Jibo answered with error ' + x.status + '.', d);
    };
    x.onerror = x.ontimeout = function () { done('Jibo did not answer.'); };
    x.send(body ? JSON.stringify(body) : null);
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function button(cls, icon, label, fn) {
    var b = el('button', 'btn ' + cls);
    b.type = 'button';
    b.appendChild(el('span', 'jw-icon', icon)).setAttribute('aria-hidden', 'true');
    if (label) b.appendChild(el('span', '', label));
    b.onclick = fn;
    return b;
  }

  var version = el('span', 'version'), message = el('div', 'jw-alert jw-message'), list = el('div', 'list-group');
  function say(text) { message.textContent = text || ''; message.style.display = text ? '' : 'none'; }

  function act(path, name) {
    if (busy) return;
    busy = true; say(''); draw();
    request('POST', path, { command: name }, function (err, d) {
      busy = false;
      if (err) say(err); else if (d && d.Status === 'ERROR') say(d.Message);
      draw(); refresh();
    });
  }
  function rowFor(s) {
    var item = el('div', 'list-group-item'), row = el('div', 'jw-skill'), h = el('h4', '', s.name + ' '), right = el('div'), b;
    h.appendChild(el('small', '', 'v' + s.version));
    row.appendChild(el('div')).appendChild(h);
    if (s.running) {                                    // the theme writes the word "Stop" on this button
      b = button('btn-danger', '\u25A0', '', function () { act('/terminate', s.name); });
      b.setAttribute('aria-label', 'Stop ' + s.name);
      right.appendChild(el('div', 'btn-group running')).appendChild(b);
    } else {
      b = button('btn-success btn-block', '\u25B6\uFE0E', 'Launch', function () { act('/launch-dev', s.name); });
      right.appendChild(b);
    }
    b.disabled = busy;
    row.appendChild(right); item.appendChild(row);
    return item;
  }
  var skills = [];
  function draw() {
    var key = JSON.stringify([busy, skills.map(function (s) { return [s.name, s.version, !!s.running]; })]);
    if (key === shown) return;                          // nothing new: leave the buttons alone
    shown = key;
    list.textContent = '';
    skills.forEach(function (s) { list.appendChild(rowFor(s)); });
  }
  var lost = false;
  function refresh() {
    request('GET', '/skill/list', null, function (err, d) {
      if (err || !d || !Array.isArray(d.skills)) { lost = true; say(err || 'Jibo did not send his skill list.'); return; }
      if (lost) { lost = false; say(''); }
      skills = d.skills; draw();
    });
  }

  function start() {
    var head = el('h1', 'pull-left', 'Skills Manager '), right = el('div', 'pull-right'), grid = document.getElementById('grid');
    head.appendChild(version);
    right.appendChild(button('btn-default', '\u21BB', 'Refresh', refresh));
    [head, right, el('div', 'clearfix'), message, list].forEach(function (e) { grid.appendChild(e); });
    say('');
    request('GET', '/version', null, function (err, d) { if (d && d.version) version.textContent = 'v' + d.version; });
    refresh();
  }
  start();
})();
