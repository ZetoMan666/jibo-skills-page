// JiboWork: keep the Skills list (SSM :8779) in step with the robot.
// The stock page re-reads /skill/list only right after its own Launch/Stop request. "Stop" returns before the
// skill has finished exiting, and a skill that exits by itself (e.g. after its package.json changed) is never
// noticed, so its red Stop button stayed. This presses the page's own Refresh button: every few
// seconds while the page is visible, and a few times soon after any Launch/Stop click. The stock code is untouched.
(function () {
    var EVERY_MS = 3000, AFTER_CLICK_MS = [600, 1500, 3000, 6000];

    function refreshButton() {
        var buttons = document.querySelectorAll('#grid button');
        for (var i = 0; i < buttons.length; i++) {
            if (/\bRefresh\b/.test(buttons[i].textContent)) return buttons[i];
        }
        return null;
    }
    function refresh() {
        if (document.hidden) return;              // background tab: no polling
        var b = refreshButton();
        if (b) b.click();
    }

    setInterval(refresh, EVERY_MS);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
    document.addEventListener('click', function (e) {
        var t = e.target;
        while (t && t.tagName !== 'BUTTON') t = t.parentNode;
        if (!t || !document.getElementById('grid').contains(t) || /\bRefresh\b/.test(t.textContent)) return;
        AFTER_CLICK_MS.forEach(function (ms) { setTimeout(refresh, ms); });
    }, true);
})();
