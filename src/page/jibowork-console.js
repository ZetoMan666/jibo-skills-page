// JiboWork: live DEBUG LOG of the running skill, right on the Skills page (SSM :8779).
// While a skill runs, the list shows only that skill (with its Stop button) and the freed space holds its log:
// console messages (history first, then live), uncaught errors with file:line, and a line to evaluate JavaScript
// in the skill. "Hide" folds the panel to its title bar (and frees the debugger); the stock cog is hidden (CSS).
// How: like the stock cog, POST /reset-proxy/9191 + GET /devtools point robot port 9191 at the skill's page, then
// this page opens the DevTools WebSocket itself. The robot is Electron 1.4.3 (Chrome 53): old protocol (Console
// domain, no Log domain) and ONE debugger per page at a time, so the log disconnects when hidden, and "Use DevTools"
// releases it before handing out a devtools:// address (today's Chrome DevTools page then connects instead).
(function () {
    var POLL_MS = 3000, MAX_LINES = 3000;
    var state = { skill: null, ws: null, wsUrl: '', connecting: false, paused: false, retry: null, msgId: 0,
                  pending: {}, shown: localStorage.getItem('jw-log-hidden') !== '1', released: false, errorsOnly: false };

    // ---------------------------------------------------------------- page helpers
    function xhr(method, path, timeout, cb) {
        var r = new XMLHttpRequest();
        r.open(method, 'http://' + location.host + path);
        r.timeout = timeout;
        r.onload = function () { cb(r.status >= 200 && r.status < 300 ? null : new Error('HTTP ' + r.status), r.responseText); };
        r.onerror = r.ontimeout = function () { cb(new Error('no answer')); };
        r.send();
    }
    function el(tag, css, text) {
        var e = document.createElement(tag);
        if (css) e.style.cssText = css;
        if (text !== undefined) e.textContent = text;
        return e;
    }
    function copyText(text) {
        var t = el('textarea', 'position:fixed;opacity:0'); t.value = text;
        document.body.appendChild(t); t.select();
        var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(t); return ok;
    }

    // ---------------------------------------------------------------- panel
    var panel, title, dot, lines, foot, input, pauseBtn, showBtn, errBtn;
    function button(label, fn) {
        var b = el('button', 'margin-left:6px;padding:3px 10px'); b.className = 'btn btn-default btn-xs'; b.textContent = label;
        b.onclick = function (e) { e.preventDefault(); fn(); };
        return b;
    }
    function buildPanel() {
        panel = el('div', 'display:none;margin:6px 0 0;border:1px solid #0a6e7d;border-radius:6px;background:rgba(3,8,16,0.88);' +
            'box-shadow:0 0 18px rgba(0,240,255,0.12)');
        panel.id = 'jw-log';
        var head = el('div', 'display:flex;align-items:center;padding:8px 12px;border-bottom:1px solid #0a6e7d');
        dot = el('span', 'display:inline-block;width:9px;height:9px;border-radius:50%;background:#5a8fa8;margin-right:9px');
        title = el('span', 'flex:1;color:#00f0ff;font-weight:700;letter-spacing:1px;font-size:13px', 'DEBUG LOG');
        pauseBtn = button('Pause', function () { state.paused = !state.paused; pauseBtn.textContent = state.paused ? 'Resume' : 'Pause'; if (!state.paused) scrollEnd(); });
        errBtn = button('Errors only', function () { state.errorsOnly = !state.errorsOnly; errBtn.textContent = state.errorsOnly ? 'All messages' : 'Errors only'; filter(); });
        head.appendChild(dot); head.appendChild(title); head.appendChild(errBtn); head.appendChild(pauseBtn);
        head.appendChild(button('Clear', function () { lines.innerHTML = ''; }));
        head.appendChild(button('Use DevTools', useDevTools));
        head.appendChild(showBtn = button(state.shown ? 'Hide' : 'Show', function () { setShown(!state.shown); }));
        lines = el('div', 'height:200px;overflow:auto;padding:6px 12px;' +
            'font:12px/1.45 ui-monospace,Consolas,monospace;color:#c0e8ff;white-space:pre-wrap;word-break:break-word');
        foot = el('div', 'display:flex;border-top:1px solid #0a6e7d;padding:6px 12px');
        foot.appendChild(el('span', 'color:#00f0ff;font:12px ui-monospace,monospace;padding:4px 8px 0 0', '>'));
        input = el('input', 'flex:1;background:transparent;border:0;outline:0;color:#fff;font:12px ui-monospace,Consolas,monospace');
        input.placeholder = 'JavaScript to run in the skill (Enter)';
        input.onkeydown = function (e) { if (e.keyCode === 13 && input.value.trim()) { evaluate(input.value); input.value = ''; } };
        foot.appendChild(input);
        panel.appendChild(head); panel.appendChild(lines); panel.appendChild(foot);
        // same column as the skill list: its own Bootstrap .container next to #grid (React owns #grid itself)
        var grid = document.getElementById('grid'), host = el('div', 'padding-bottom:48px');
        host.className = 'container';
        host.appendChild(panel);
        grid.parentNode.insertBefore(host, grid.nextSibling);
    }
    // The log fills exactly the window height left below it: the page itself never grows or scrolls, at any
    // screen size. Re-measured on resize, show/hide, and every second (the status panel above can change size).
    var BOTTOM_GAP = 48, MIN_LOG = 90;
    function fit() {
        if (!panel || panel.style.display === 'none' || lines.style.display === 'none') return;
        var top = lines.getBoundingClientRect().top + window.pageYOffset;
        var h = Math.max(MIN_LOG, Math.floor(window.innerHeight - top - foot.offsetHeight - BOTTOM_GAP - 2));
        var atEnd = lines.scrollHeight - lines.scrollTop - lines.clientHeight < 40;
        if (Math.abs(lines.offsetHeight - h) > 1) lines.style.height = h + 'px';
        // whatever else adds height below (margins, theme spacers): take the page's real overflow off the log
        var over = document.documentElement.scrollHeight - window.innerHeight;
        if (over > 0) lines.style.height = Math.max(MIN_LOG, lines.offsetHeight - over - 1) + 'px';
        if (atEnd) scrollEnd();
    }
    function scrollEnd() { lines.scrollTop = lines.scrollHeight; }
    var COLORS = { error: '#ff3c5f', warning: '#ffb800', debug: '#5a8fa8', verbose: '#5a8fa8', note: '#00e676' };
    function add(level, text, where) {
        var atEnd = lines.scrollHeight - lines.scrollTop - lines.clientHeight < 40;
        var row = el('div', 'border-bottom:1px solid rgba(10,110,125,0.18);padding:1px 0;color:' + (COLORS[level] || '#c0e8ff'));
        row.setAttribute('data-level', level);
        var d = new Date();
        row.appendChild(el('span', 'color:#3d6274;margin-right:8px', ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ':' + ('0' + d.getSeconds()).slice(-2)));
        row.appendChild(document.createTextNode(text));
        if (where) row.appendChild(el('span', 'color:#3d6274;margin-left:8px', where));
        if (state.errorsOnly && level !== 'error' && level !== 'note') row.style.display = 'none';
        lines.appendChild(row);
        while (lines.childNodes.length > MAX_LINES) lines.removeChild(lines.firstChild);
        if (!state.paused && atEnd) scrollEnd();
    }
    function filter() {
        for (var i = 0; i < lines.childNodes.length; i++) {
            var lv = lines.childNodes[i].getAttribute('data-level');
            lines.childNodes[i].style.display = state.errorsOnly && lv !== 'error' && lv !== 'note' ? 'none' : '';
        }
    }
    function setDot(color, tip) { dot.style.background = color; dot.title = tip; }

    // ---------------------------------------------------------------- formatting CDP values
    function fmt(o) {
        if (!o) return '';
        if (o.type === 'string') return o.value;
        if (o.type === 'undefined') return 'undefined';
        if ('value' in o && o.type !== 'object') return String(o.value);
        if (o.subtype === 'null') return 'null';
        if (o.preview && o.preview.properties) {
            var p = o.preview.properties.map(function (x) { return (o.subtype === 'array' ? '' : x.name + ': ') + (x.type === 'string' ? JSON.stringify(x.value) : x.value); });
            return (o.subtype === 'array' ? '[' : '{') + p.join(', ') + (o.preview.overflow ? ', …' : '') + (o.subtype === 'array' ? ']' : '}');
        }
        return o.description || o.className || o.type;
    }
    function shortUrl(u) { return u ? u.replace(/^file:\/\/\/opt\/jibo\/Jibo\/Skills\/[^/]+\//, '').replace(/^.*node_modules\//, '…/') : ''; }

    // ---------------------------------------------------------------- DevTools connection
    function send(method, params, cb) {
        if (!state.ws || state.ws.readyState !== 1) return;
        var id = ++state.msgId;
        if (cb) state.pending[id] = cb;
        state.ws.send(JSON.stringify({ id: id, method: method, params: params || {} }));
    }
    function evaluate(code) {
        add('note', '> ' + code);
        send('Runtime.evaluate', { expression: code, generatePreview: true }, function (r) {
            if (!r) return add('error', 'not connected');
            if (r.wasThrown || r.exceptionDetails) add('error', '✖ ' + fmt(r.result));
            else add('note', '← ' + fmt(r.result));
        });
    }
    function connect() {
        if (state.ws || state.connecting || !state.skill || !state.shown || state.released) return;
        state.connecting = true;
        setDot('#ffb800', 'connecting');
        xhr('POST', '/reset-proxy/9191', 6000, function (err) {
            if (err) return retryLater('the robot did not set up its debug port');
            xhr('GET', '/devtools', 8000, function (err2, body) {
                var m = null;
                try { m = /[?&]ws=([^&]+)/.exec(JSON.parse(body)[0].devtoolsFrontendUrl); } catch (e) {}
                if (err2 || !m) return retryLater('the skill page did not answer');
                state.wsUrl = decodeURIComponent(m[1]).replace('127.0.0.1', location.hostname).replace(/:\d+\//, ':9191/');
                var ws;
                try { ws = new WebSocket('ws://' + state.wsUrl); } catch (e) { return retryLater(e.message); }
                ws.onopen = function () {
                    state.ws = ws; state.connecting = false;
                    setDot('#00e676', 'connected to ' + state.wsUrl);
                    add('note', '— connected to ' + state.skill + ' —');
                    send('Console.enable');           // replays the history, then live messages and uncaught errors
                };
                ws.onmessage = function (ev) {
                    var m2; try { m2 = JSON.parse(ev.data); } catch (e) { return; }
                    if (m2.id && state.pending[m2.id]) { var cb = state.pending[m2.id]; delete state.pending[m2.id]; cb(m2.result); return; }
                    if (m2.method === 'Console.messageAdded') {
                        var msg = m2.params.message, text = msg.parameters && msg.parameters.length && msg.source === 'console-api'
                            ? msg.parameters.map(fmt).join(' ') : msg.text;
                        var lv = msg.level === 'log' ? 'info' : msg.level;
                        add(lv, text, msg.url ? shortUrl(msg.url) + (msg.line ? ':' + msg.line : '') : '');
                    } else if (m2.method === 'Console.messagesCleared') {
                        add('note', '— the skill page reloaded or cleared its console —');
                    }
                };
                ws.onclose = function () {
                    var was = state.ws === ws;
                    state.ws = null; state.connecting = false;
                    if (state.released) return;
                    // the old robot browser allows one debugger per page: busy -> fails at once
                    retryLater(was ? 'disconnected' : 'the skill is busy with another debugger (DevTools open?)');
                };
            });
        });
    }
    function retryLater(why) {
        state.connecting = false;
        setDot('#ff3c5f', why);
        clearTimeout(state.retry);
        if (state.skill && state.shown && !state.released) {
            add('note', '— ' + why + ': trying again in 4 s —');
            state.retry = setTimeout(connect, 4000);
        }
    }
    function disconnect() {
        clearTimeout(state.retry);
        if (state.ws) { var w = state.ws; state.ws = null; try { w.close(); } catch (e) {} }
        state.connecting = false;
        setDot('#5a8fa8', 'not connected');
    }
    function useDevTools() {
        state.released = true;
        disconnect();
        add('note', '— log released so DevTools can connect (one debugger at a time). Press "Connect log" to come back. —');
        var address = 'devtools://devtools/bundled/inspector.html?ws=' + (state.wsUrl || (location.hostname + ':9191/devtools/page/…'));
        var copied = copyText(address);
        add('note', (copied ? 'Copied: ' : 'Paste into the address bar: ') + address);
        if (!document.getElementById('jw-reconnect')) {
            var b = button('Connect log', function () { state.released = false; b.parentNode.removeChild(b); connect(); });
            b.id = 'jw-reconnect';
            showBtn.parentNode.insertBefore(b, showBtn);
        }
    }
    function setShown(on) {                   // folded = title bar only, debugger released
        state.shown = on;
        localStorage.setItem('jw-log-hidden', on ? '0' : '1');
        lines.style.display = foot.style.display = on ? '' : 'none';
        showBtn.textContent = on ? 'Hide' : 'Show';
        if (on) connect(); else { disconnect(); setDot('#5a8fa8', 'folded: not connected'); }
        fit();
    }

    // ---------------------------------------------------------------- which skill runs
    function poll() {
        xhr('GET', '/skill/list', 5000, function (err, body) {
            if (err) return;
            var running = null;
            try { JSON.parse(body).skills.forEach(function (s) { if (s.running) running = s.name; }); } catch (e) { return; }
            if (running === state.skill) return;
            disconnect();
            state.skill = running; state.released = false;
            var rb = document.getElementById('jw-reconnect'); if (rb) rb.parentNode.removeChild(rb);
            document.body.classList.toggle('jw-running', !!running);
            if (running) {
                lines.innerHTML = '';
                title.textContent = 'DEBUG LOG · ' + running;
                panel.style.display = '';
                setShown(state.shown);
                setTimeout(fit, 50);
            } else {
                panel.style.display = 'none';
            }
        });
    }

    function start() {
        buildPanel(); poll(); setInterval(poll, POLL_MS);
        window.addEventListener('resize', fit);
        setInterval(fit, 1000);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
