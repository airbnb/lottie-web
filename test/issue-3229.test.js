/**
 * Regression test for issue #3229:
 * shape group transforms with separate x and y positions must not throw
 * in the full player, and must render and expose position to expressions.
 *
 * Usage: node test/issue-3229.test.js [path/to/lottie.js]
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');

function findBrowser() {
  const candidates = [];
  if (process.env.CHROME_PATH) candidates.push(process.env.CHROME_PATH);
  if (process.env.PUPPETEER_EXECUTABLE_PATH) candidates.push(process.env.PUPPETEER_EXECUTABLE_PATH);
  try {
    // Use puppeteer's browser when the test dependencies are installed.
    // eslint-disable-next-line global-require, import/no-unresolved
    const puppeteer = require('puppeteer');
    const executablePath = puppeteer.executablePath();
    if (executablePath) candidates.push(executablePath);
  } catch (err) {
    // Puppeteer is optional for this dependency-free test.
  }
  if (process.platform === 'win32') {
    candidates.push(
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium'
    );
  } else {
    candidates.push(
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser'
    );
  }
  return candidates.find((candidate) => fs.existsSync(candidate));
}

function createTestPage(playerUrl) {
  return `<!doctype html>
<html>
<body>
<div id="full"></div>
<pre id="result">RESULT:FAIL animation did not load</pre>
<script src="${playerUrl}"></script>
<script>
(function () {
  var result = document.getElementById('result');
  function fail(message) {
    result.textContent = 'RESULT:FAIL ' + message;
  }
  try {
    var value = function (k) { return { a: 0, k: k }; };
    var animation = {
      v: '5.12.0', fr: 30, ip: 0, op: 30, w: 100, h: 100, assets: [],
      layers: [{
        ty: 4, ind: 1, nm: 'Square', ip: 0, op: 30, st: 0, sr: 1,
        ks: { o: value(100), r: value(0), p: value([0, 0, 0]), a: value([0, 0, 0]), s: value([100, 100, 100]) },
        shapes: [{
          ty: 'gr', nm: 'Group',
          it: [
            { ty: 'rc', nm: 'Rect', p: value([0, 0]), s: value([40, 40]), r: value(0) },
            { ty: 'fl', nm: 'Fill', c: value([1, 0, 0, 1]), o: value(100), r: 1 },
            {
              ty: 'tr', nm: 'Transform',
              p: { s: true, x: value(50), y: value(50) },
              a: value([0, 0]), s: value([100, 100]), r: value(0), o: value(100)
            }
          ]
        }]
      }]
    };
    var anim = window.lottie.loadAnimation({
      container: document.getElementById('full'),
      renderer: 'svg',
      loop: false,
      autoplay: false,
      animationData: animation
    });
    anim.addEventListener('error', function (event) {
      fail('error event: ' + (event.nativeError && event.nativeError.message));
    });
    anim.addEventListener('DOMLoaded', function () {
      try {
        var svg = document.querySelector('#full svg');
        if (!svg) {
          fail('no svg rendered');
          return;
        }
        var shapes = svg.querySelectorAll('path, rect, circle, ellipse, line, polyline, polygon');
        if (!shapes.length) {
          fail('no shapes rendered');
          return;
        }
        var element = anim.renderer && anim.renderer.elements && anim.renderer.elements[0];
        var content = element && element.layerInterface && element.layerInterface.content;
        var group = content && content('Group');
        var pos = group && group.transform && group.transform.position;
        if (!pos || Math.abs(pos[0] - 50) > 0.01 || Math.abs(pos[1] - 50) > 0.01) {
          fail('unexpected transform.position ' + JSON.stringify(pos));
          return;
        }
        result.textContent = 'RESULT:PASS position=' + pos[0] + ',' + pos[1] + ',' + (pos[2] || 0) + ' shapes=' + shapes.length;
      } catch (err) {
        fail((err && err.message) || String(err));
      }
    });
  } catch (err) {
    fail((err && err.message) || String(err));
  }
})();
</script>
</body>
</html>
`;
}

const playerPath = path.resolve(process.argv[2] || path.join(__dirname, '..', 'build', 'player', 'lottie.js'));
if (!fs.existsSync(playerPath)) {
  console.error('Player build not found: ' + playerPath);
  process.exit(2);
}
const browser = findBrowser();
if (!browser) {
  console.error('No Chromium-based browser found. Set CHROME_PATH.');
  process.exit(2);
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lottie-3229-'));
const pagePath = path.join(tmpDir, 'index.html');
fs.writeFileSync(pagePath, createTestPage(pathToFileURL(playerPath).href));

const run = spawnSync(browser, [
  '--headless=new',
  '--disable-gpu',
  '--no-sandbox',
  '--disable-extensions',
  '--allow-file-access-from-files',
  '--user-data-dir=' + path.join(tmpDir, 'profile'),
  '--virtual-time-budget=3000',
  '--dump-dom',
  pathToFileURL(pagePath).href,
], { encoding: 'utf8', timeout: 60000 });

fs.rmSync(tmpDir, { recursive: true, force: true });

const stdout = run.stdout || '';
const resultMatch = stdout.match(/<pre id="result">([^<]*)<\/pre>/);
const resultText = resultMatch ? resultMatch[1] : '';
const passMatch = resultText.indexOf('RESULT:PASS') === 0 ? [resultText] : null;
const failMatch = resultText.indexOf('RESULT:FAIL') === 0 ? [resultText] : null;
if (run.error) {
  console.error('Browser launch failed: ' + run.error.message);
  process.exit(2);
}
if (passMatch) {
  console.log('PASS ' + path.relative(process.cwd(), playerPath) + ': ' + passMatch[0]);
  process.exit(0);
}
console.error('FAIL ' + path.relative(process.cwd(), playerPath) + ': ' + (failMatch ? failMatch[0] : 'no result marker'));
if (run.stderr) console.error(run.stderr.slice(-1500));
process.exit(1);
