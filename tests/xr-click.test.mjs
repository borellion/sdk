import { test, expect } from '@playwright/test';

const AD_URL = 'http://localhost:8080/tests/images/custom-default-300x250.png';
const PROMPT = '#borellion-continue-prompt';

test.beforeEach(async ({ page }) => {
  // Count click beacons without sending them
  page.clicks = 0;
  await page.route('https://beacon2.zesty.market/**', route => {
    if (route.request().postData()?.includes('eventType: clicks')) page.clicks++;
    return route.fulfill({ json: {} });
  });
  await page.goto('http://localhost:8080/tests/threejs/');
  await page.waitForFunction(() => window.scene?.children[1]?.banner?.url);

  // Put the first banner in a stand-in for an XR session
  await page.evaluate(url => {
    const session = new EventTarget();
    session.ended = 0;
    session.end = async () => { session.ended++; };
    // The order in which browsers report a trigger being released
    session.release = () => ['select', 'selectend'].forEach(type => session.dispatchEvent(new Event(type)));
    const ad = window.scene.children[1];
    ad.renderer = { xr: { getSession: () => session, isPresenting: false } };
    ad.beacon = true;
    ad.banner.url = url;
    Object.assign(window, { ad, session });

    // Headless Chromium has no popup blocker, so apply its rule here: no tab
    // without a recent action by the user
    const open = window.open.bind(window);
    window.open = (...args) => navigator.userActivation.isActive ? open(...args) : null;
  }, AD_URL);
});

const stubOpen = page => page.evaluate(() => {
  window.opened = [];
  window.open = url => { window.opened.push(url); return {}; };
});
const state = page => page.evaluate(() => ({ opened: window.opened.length, ended: window.session.ended }));

test.describe('Clicking an ad in XR', () => {
  test('A press long after entering XR opens a tab once the trigger is released', async ({ page, context }) => {
    // Outlast the 5 seconds in which the browser would still allow a tab
    await page.evaluate(() => {
      setTimeout(() => {
        window.activeAtPress = navigator.userActivation.isActive;
        window.ad.onClick();
        window.pressed = true;
      }, 6000);
      // A mouse press gives the page the permission a trigger release does
      window.addEventListener('mousedown', () => window.session.release(), { once: true });
    });
    await page.waitForFunction(() => window.pressed);
    const newPage = context.waitForEvent('page');
    await page.mouse.down();
    expect((await newPage).url()).toBeDefined();
    expect(await page.evaluate(() => window.activeAtPress)).toBe(false);
    await expect(page.locator(PROMPT)).toHaveCount(0);
  });

  test('A blocked tab is offered as a link', async ({ page, context }) => {
    // Never released, and too long after the last action to open a tab
    await page.evaluate(() => { setTimeout(() => window.ad.onClick(), 6000); });
    // One waiting call: each new one counts as an action by the user, which
    // would let the tab open
    await page.waitForFunction(id => document.querySelector(id), PROMPT);
    const link = page.locator(PROMPT).getByText('Continue to ad');
    await expect(link).toBeVisible();
    expect(context.pages()).toHaveLength(1);

    const newPage = context.waitForEvent('page');
    await link.click();
    await newPage;
    await expect(page.locator(PROMPT)).toHaveCount(0);
  });

  test('The session is kept until the trigger is released', async ({ page }) => {
    await stubOpen(page);
    const before = await page.evaluate(() => {
      window.ad.onClick();
      return { opened: window.opened.length, ended: window.session.ended };
    });
    expect(before).toEqual({ opened: 0, ended: 0 });
    await page.evaluate(() => window.session.release());
    expect(await state(page)).toEqual({ opened: 1, ended: 1 });
  });

  test('A click reported on release opens at once', async ({ page }) => {
    await stubOpen(page);
    const after = await page.evaluate(async () => {
      window.session.addEventListener('select', () => window.ad.onClick());
      window.session.release();
      await new Promise(resolve => setTimeout(resolve, 50));
      return { opened: window.opened.length, ended: window.session.ended };
    });
    expect(after).toEqual({ opened: 1, ended: 1 });
  });

  test('A trigger held down for a while is waited for', async ({ page }) => {
    await stubOpen(page);
    await page.evaluate(() => {
      // Playwright's own calls count as actions by the user
      Object.defineProperty(navigator, 'userActivation', { value: { isActive: false } });
      window.trigger = { pressed: true };
      window.session.inputSources = [{ gamepad: { buttons: [window.trigger] } }, {}];
      window.ad.onClick();
    });
    await page.waitForTimeout(3000);
    expect(await state(page)).toEqual({ opened: 0, ended: 0 });
    await page.evaluate(() => {
      window.trigger.pressed = false;
      ['select', 'selectend'].forEach(type => window.session.dispatchEvent(new Event(type)));
    });
    await expect.poll(() => state(page)).toEqual({ opened: 1, ended: 1 });
  });

  test('A click without a trigger release still opens', async ({ page }) => {
    await stubOpen(page);
    await page.evaluate(() => window.ad.onClick());
    await expect.poll(() => state(page)).toEqual({ opened: 1, ended: 1 });
  });

  test('A press reported on every frame opens and counts once', async ({ page }) => {
    await stubOpen(page);
    await page.evaluate(() => {
      for (let i = 0; i < 20; i++) window.ad.onClick();
      window.session.release();
    });
    await expect.poll(() => state(page)).toEqual({ opened: 1, ended: 1 });
    await expect.poll(() => page.clicks).toBe(1);
  });

  test('A session that has already ended still opens the ad', async ({ page }) => {
    await stubOpen(page);
    await page.evaluate(() => {
      window.session.end = () => Promise.reject(new Error('ended'));
      window.ad.onClick();
      window.session.dispatchEvent(new Event('end'));
    });
    await expect.poll(async () => (await state(page)).opened).toBe(1);
  });
});

// Each engine has its own way of finding and ending the session
const engines = {
  babylonjs: {
    ready: () => window.scene?.getMeshByName('borellionbanner')?.url,
    click: () => window.scene.getMeshByName('borellionbanner').actionManager.actions[0].func()
  },
  aframe: {
    ready: () => document.querySelector('#banner3')?.url && document.querySelector('#banner3 > a-plane')?.onclick,
    enter: () => {
      const scene = document.querySelector('a-scene');
      scene.xrSession = window.session;
      scene.exitVR = async () => { window.session.ended++; scene.xrSession = undefined; };
    },
    click: () => { document.querySelector('#banner3 > a-plane').onclick(); }
  },
  playcanvas: {
    ready: () => window.banner1?.script?.['borellion']?.ctaUrl,
    enter: () => {
      const xr = window.banner1._app.xr;
      Object.defineProperty(xr, 'session', { get: () => window.session });
      xr.end = callback => { window.session.ended++; callback(null); };
      const { rigidbody } = window.banner1._app.systems;
      const script = window.banner1.script['borellion'];
      rigidbody.raycastFirst = () => ({ entity: script.bannerEntity });
    },
    click: () => window.banner1.script['borellion'].onSelect({ x: 1, y: 1 })
  }
};

for (const [name, { ready, enter, click }] of Object.entries(engines)) {
  test(`${name} leaves XR and opens the ad once the trigger is released`, async ({ page }) => {
    await page.addInitScript(() => {
      window.session = new EventTarget();
      window.session.ended = 0;

      // Babylon's session has to be there when the ad is created, so add it
      // as the SDK loads: after Babylon, and before the page's own script
      let sdk;
      Object.defineProperty(window, 'Borellion', {
        configurable: true,
        get: () => sdk,
        set: value => {
          sdk = value;
          if (!window.BABYLON) return;
          const sessionManager = {
            inXRSession: true,
            session: window.session,
            exitXRAsync: async () => { window.session.ended++; }
          };
          window.BABYLON.Scene.prototype.createDefaultXRExperienceAsync = async () => ({ baseExperience: { sessionManager } });
        }
      });
    });
    await page.goto(`http://localhost:8080/tests/${name}/`);
    await page.waitForFunction(ready);
    await stubOpen(page);
    if (enter) await page.evaluate(enter);

    await page.evaluate(click);
    expect(await state(page)).toEqual({ opened: 0, ended: 0 });
    await page.evaluate(() => ['select', 'selectend'].forEach(type => window.session.dispatchEvent(new Event(type))));
    await expect.poll(() => state(page)).toEqual({ opened: 1, ended: 1 });
  });
}
