const assert = require('assert').strict;
const path = require('path');
const puppeteer = require('puppeteer');

async function run() {
  const browser = await puppeteer.launch({ headless: 'new' });
  try {
    const page = await browser.newPage();
    await page.setContent('<div id="animation" style="width:300px;height:100px"></div>');
    await page.addScriptTag({ path: path.resolve(__dirname, '../build/player/lottie.js') });

    const cycles = await page.evaluate(async () => {
      const fixture = {
        v: '5.13.0', fr: 30, ip: 0, op: 30, w: 300, h: 100, ddd: 0, assets: [],
        fonts: { list: [{ fName: 'Arial', fFamily: 'Arial', fStyle: 'Regular', fOrigin: 'n', ascent: 75 }] },
        layers: [{
          ddd: 0, ind: 1, ty: 5, sr: 1, ao: 0, ip: 0, op: 30, st: 0, bm: 0,
          ks: {
            o: { a: 0, k: 100 }, r: { a: 0, k: 0 }, p: { a: 0, k: [10, 60, 0] },
            a: { a: 0, k: [0, 0, 0] }, s: { a: 0, k: [100, 100, 100] },
          },
          t: {
            d: { k: [{ s: { s: 32, f: 'Arial', t: 'Hello', j: 0, tr: 0, lh: 38, ls: 0, fc: [0, 0, 0] }, t: 0 }] },
            p: {}, m: { g: 1, a: { a: 0, k: [0, 0] } }, a: [],
          },
        }],
      };
      const container = document.getElementById('animation');
      const countProbes = () => document.querySelectorAll('body > span[aria-hidden="true"]').length;
      const results = [];
      for (let i = 0; i < 3; i += 1) {
        const animationData = JSON.parse(JSON.stringify(fixture));
        if (i === 1) animationData.fonts.list[0].fPath = '';
        const animation = lottie.loadAnimation({
          container, renderer: 'svg', autoplay: false, animationData,
        });
        await new Promise((resolve) => animation.addEventListener('DOMLoaded', resolve));
        animation.goToAndStop(0, true);
        const rendered = Array.from(container.querySelectorAll('svg text'))
          .filter((node) => node.getBBox().width > 0)
          .map((node) => node.textContent).join('').includes('Hello');
        const whileLoaded = countProbes();
        animation.destroy();
        results.push({ rendered, whileLoaded, afterDestroy: countProbes() });
      }
      return results;
    });
    assert.deepEqual(cycles, Array.from({ length: 3 }, () => ({
      rendered: true, whileLoaded: 0, afterDestroy: 0,
    })));
  } finally {
    await browser.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
