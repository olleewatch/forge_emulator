// Screenshot of the watch display: a 1024 x 1024 PNG (the artwork's native
// size) of exactly what the face shows, the emulator's TILT/TAP/HOLD and
// button indicators included. The options menu works like the macOS
// Screenshot app's: Save to (File or Clipboard) and Timer (None, 5 or 10
// seconds), one checked item each, remembered between visits.
//
// Uses from app.js: watchface, getFileName(), downloadBlob(), isEditableTarget(),
// log(), logError().

(function initScreenshot() {
  const PREFS_KEY = 'forgeScreenshotPrefs';
  const DEFAULT_PREFS = { dest: 'file', delay: '0' };
  const FEEDBACK_MS = 1500;
  const FILE_PAGE_MSG = 'Screenshot needs the emulator served over HTTP, not opened as a file. '
    + 'In this folder run "python -m http.server 8000", then open http://localhost:8000/';

  const shotBtn = document.getElementById('shot-btn');
  const optionsBtn = document.getElementById('shot-options-btn');
  const menu = document.getElementById('shot-menu');
  const items = Array.from(menu.querySelectorAll('[role="menuitemradio"]'));
  const idleText = shotBtn.textContent;

  let prefs = loadPrefs();
  let countdown = null;  // { cancel } while a timer runs
  let feedbackTimer = null;

  // --- Options ---

  function loadPrefs() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; } catch (e) { /* defaults */ }
    const result = { ...DEFAULT_PREFS };
    for (const key of Object.keys(result)) {
      if (items.some((it) => it.dataset.pref === key && it.dataset.value === saved[key])) result[key] = saved[key];
    }
    return result;
  }

  function savePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) { /* not remembered */ }
  }

  function showPrefs() {
    for (const it of items) {
      it.setAttribute('aria-checked', String(prefs[it.dataset.pref] === it.dataset.value));
    }
    const seconds = Number(prefs.delay);
    shotBtn.title = (prefs.dest === 'clipboard'
      ? 'Copy the display to the clipboard as a PNG'
      : 'Save the display as a PNG file')
      + (seconds ? ` after ${seconds} seconds` : '')
      + ' (S)';
  }

  function openMenu() {
    menu.hidden = false;
    optionsBtn.setAttribute('aria-expanded', 'true');
    (items.find((it) => it.getAttribute('aria-checked') === 'true') || items[0]).focus();
  }

  function closeMenu(focusButton) {
    if (menu.hidden) return;
    menu.hidden = true;
    optionsBtn.setAttribute('aria-expanded', 'false');
    if (focusButton) optionsBtn.focus();
  }

  optionsBtn.addEventListener('click', () => (menu.hidden ? openMenu() : closeMenu(false)));

  for (const it of items) {
    it.addEventListener('click', () => {
      prefs[it.dataset.pref] = it.dataset.value;
      savePrefs();
      showPrefs();
      closeMenu(true);
    });
  }

  menu.addEventListener('keydown', (e) => {
    const i = items.indexOf(document.activeElement);
    let next = null;
    if (e.key === 'ArrowDown') next = items[(i + 1) % items.length];
    else if (e.key === 'ArrowUp') next = items[(i - 1 + items.length) % items.length];
    else if (e.key === 'Home') next = items[0];
    else if (e.key === 'End') next = items[items.length - 1];
    else if (e.key === 'Escape') { e.preventDefault(); closeMenu(true); return; }
    // Tab leaves from the options button, as if the menu weren't there.
    else if (e.key === 'Tab') { closeMenu(true); return; }
    if (next) { e.preventDefault(); next.focus(); }
  });

  document.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && !menu.contains(e.target) && !optionsBtn.contains(e.target)) closeMenu(false);
  });

  // --- Taking the screenshot ---

  function feedback(text) {
    shotBtn.textContent = text;
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => { if (!countdown) shotBtn.textContent = idleText; }, FEEDBACK_MS);
  }

  // Browsers taint the canvas of a page opened from disk (file://): every
  // image counts as another site's. A 1 px draw finds out before a timer runs.
  function canCapture() {
    try {
      watchface.toCanvas(1).getContext('2d').getImageData(0, 0, 1, 1);
      return true;
    } catch (e) {
      logError(e.name === 'SecurityError' ? FILE_PAGE_MSG : `Screenshot failed: ${e.message}`);
      feedback('Failed');
      return false;
    }
  }

  // Resolves once `seconds` have passed, counting down on the button, or
  // rejects with an AbortError if the button is clicked again to cancel.
  function wait(seconds) {
    if (seconds <= 0) return Promise.resolve();
    return new Promise((resolve, reject) => {
      let left = seconds;
      clearTimeout(feedbackTimer);
      shotBtn.classList.add('active');
      shotBtn.textContent = `Cancel (${left})`;
      const timer = setInterval(() => {
        left--;
        if (left > 0) { shotBtn.textContent = `Cancel (${left})`; return; }
        stop();
        resolve();
      }, 1000);
      function stop() {
        clearInterval(timer);
        countdown = null;
        shotBtn.classList.remove('active');
        shotBtn.textContent = idleText;
      }
      countdown = {
        cancel() {
          stop();
          reject(new DOMException('Screenshot cancelled', 'AbortError'));
        },
      };
    });
  }

  function capturePng() {
    return new Promise((resolve, reject) => {
      watchface.toCanvas().toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('the browser couldn\'t make the PNG'));
      }, 'image/png');
    });
  }

  // The face's file name without .js, then the date and time:
  // countdown-2027-01-01_20-43-12.png (no colons: Windows doesn't allow them)
  function pngFileName() {
    const base = getFileName().replace(/\.js$/i, '').replace(/[\\/:*?"<>|]+/g, '-') || 'untitled';
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${base}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_`
      + `${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}.png`;
  }

  async function takeScreenshot() {
    const toClipboard = prefs.dest === 'clipboard';
    if (toClipboard && !(navigator.clipboard && navigator.clipboard.write && window.ClipboardItem)) {
      logError('Screenshot: this browser can\'t copy images to the clipboard here. Choose Save to File in the screenshot options.');
      feedback('Failed');
      return;
    }
    if (!canCapture()) return;

    const png = wait(Number(prefs.delay)).then(capturePng);
    png.catch(() => {});  // handled below; stops an "unhandled rejection" if the clipboard call throws first
    try {
      if (toClipboard) {
        // The clipboard write has to start during the click (Safari and
        // Firefox only allow it in a user action), so with a timer it gets a
        // promise of the PNG and finishes when the timer runs out.
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
        log('Screenshot copied to the clipboard');
        feedback('Copied!');
      } else {
        const blob = await png;
        const name = pngFileName();
        downloadBlob(blob, name);
        log(`Screenshot saved as ${name}`);
        feedback('Saved!');
      }
    } catch (e) {
      // A cancelled timer rejects png, and with it the clipboard write.
      if (await png.then(() => false, (err) => err.name === 'AbortError')) return;
      logError(`Screenshot failed: ${e.message}`);
      feedback('Failed');
    }
  }

  function onShoot() {
    closeMenu(false);
    if (countdown) countdown.cancel();
    else takeScreenshot();
  }

  shotBtn.addEventListener('click', onShoot);

  // The S key does the same, with the same rules as the watch's L/M/A/T/P
  // keys (app.js): ignored while typing. It works while those are held, so a
  // held button's state can be captured without the timer.
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 's' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (isEditableTarget(document.activeElement)) return;
    e.preventDefault();
    onShoot();
  });

  showPrefs();
})();
