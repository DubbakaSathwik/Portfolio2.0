import { expect, test } from '@playwright/test';
import { skipLoader } from './helpers';

test.beforeEach(async ({ page }) => {
  await skipLoader(page);
});

test('card sections turn pages like a cube instead of growing', async ({ page }) => {
  await page.goto('/#projects');
  const sec = page.locator('#projects');
  await expect(sec.locator('.cube-status')).toHaveText('1–6 of 8 projects');
  await expect(sec.locator('.cube-face:not([aria-hidden]) .cube-cell')).toHaveCount(6);
  await sec.getByRole('button', { name: 'Next projects' }).click();
  await expect(sec.locator('.cube-status')).toHaveText('7–8 of 8 projects');
  await expect(sec.locator('.cube-face:not([aria-hidden]) .cube-cell')).toHaveCount(2);
  // a filter goes back to the first page
  await sec.getByRole('button', { name: /^Tools/ }).click();
  await expect(sec.locator('.cube-nav')).toHaveCount(0);
  // events: at most 3 big cards per page
  await page.locator('#events').scrollIntoViewIfNeeded();
  await expect(page.locator('#events .cube-status').first()).toHaveText(/^1–3 of \d+ events$/);
});

test('GitHub card: rows open their repository, "Recent commits" opens the profile', async ({ page }) => {
  await page.goto('/#projects');
  const row = page.locator('.gh-row').first();
  await expect(row).toHaveAttribute('href', /^https:\/\/github\.com\/[^/]+\/[^/]+/);
  await expect(row).toHaveAttribute('target', '_blank');
  await expect(page.getByRole('link', { name: 'Recent commits ↗' })).toHaveAttribute(
    'href',
    /^https:\/\/github\.com\/[^/]+\/?$/,
  );
});

test('journey cards stay blurred until the reading line reaches them', async ({ page }) => {
  await page.goto('/');
  await page.locator('#journey').scrollIntoViewIfNeeded();
  await expect(page.locator('.timeline[data-tl]')).toHaveCount(1);
  const last = page.locator('.timeline .t-item').last();
  await expect(last).not.toHaveAttribute('data-read', /.+/);
  expect(await last.locator('.t-card > h3').evaluate((e) => getComputedStyle(e).filter)).toContain('blur');
  await last.scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 300);
  await expect(last).toHaveAttribute('data-read', /.+/);
});

test('light/dark switches behind 10 vertical blinds, without layout shift', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(2800); // entrance finished
  const r = await page.evaluate(async () => {
    const before = document.querySelector('.hero2 h1')!.getBoundingClientRect().top;
    (document.querySelector('[aria-label="Dark mode"]') as HTMLElement).click();
    await new Promise((res) => setTimeout(res, 150));
    const anims = document.documentElement
      .getAnimations({ subtree: true })
      .filter((a) => (a.effect as KeyframeEffect | null)?.pseudoElement === '::view-transition-new(root)');
    const kf = (anims[0]?.effect as KeyframeEffect | undefined)?.getKeyframes() ?? [];
    const timing = anims[0]?.effect?.getTiming();
    await new Promise((res) => setTimeout(res, 1100));
    return {
      n: anims.length,
      duration: timing?.duration,
      // 11 points per strip (2 top corners + a 9-point rounded edge), 2 numbers each
      strips: (String(kf.at(-1)?.clipPath ?? '').match(/%/g)?.length ?? 0) / 22,
      dark: document.querySelector('.pg')!.classList.contains('dark'),
      shift: Math.abs(document.querySelector('.hero2 h1')!.getBoundingClientRect().top - before),
      left: document.documentElement.getAnimations({ subtree: true }).length,
    };
  });
  expect(r.n).toBe(1);
  expect(r.duration).toBe(950);
  expect(r.strips).toBe(10);
  expect(r.dark).toBe(true);
  expect(r.shift).toBe(0);
});

test('popup photos fill a frame shaped like the photo, and enlarge on tap', async ({ page }) => {
  await page.goto('/#projects');
  await page.locator('#projects .card-open', { hasText: 'INTELLI-Query' }).click();
  const dlg = page.getByRole('dialog').first();
  const img = dlg.locator('.md-imgel').first();
  await expect(img).toBeVisible();
  expect(await img.evaluate((e) => getComputedStyle(e).objectFit)).toBe('contain');
  // the frame takes the photo's own shape (no empty bands, no blurred fill)
  await expect
    .poll(async () =>
      img.evaluate((e) => {
        const im = e as HTMLImageElement;
        const f = im.closest('.md-frame')!.getBoundingClientRect();
        return Math.abs(f.width / f.height - im.naturalWidth / im.naturalHeight) < 0.03;
      }),
    )
    .toBe(true);
  await dlg.getByRole('button', { name: /^Enlarge INTELLI-Query, image 1/ }).click();
  const zoom = page.locator('.md-zoom');
  await expect(zoom).toBeVisible();
  await expect(zoom.locator('.md-shotpos')).toHaveText(/^1 \/ \d+$/);
  await zoom.getByRole('button', { name: 'Next image' }).click();
  await expect(zoom.locator('.md-shotpos')).toHaveText(/^2 \/ \d+$/);
  await page.keyboard.press('Escape'); // closes the enlarged photo, not the popup
  await expect(zoom).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(1);
});

test('Wilder follows the tour from section to section (he was left on Home)', async ({ page }) => {
  await page.goto('/');
  const stage = page.locator('#wb-stage');
  await stage.getByRole('button', { name: 'Yes, show me' }).click({ timeout: 20_000 });
  // the stage lives in the slot after the section he stands on
  const section = () =>
    page.evaluate(
      () => document.getElementById('wb-stage')?.closest('.wbhold')?.previousElementSibling?.id ?? '',
    );
  const seen = new Set<string>();
  for (let i = 0; i < 3; i++) {
    await page
      .locator('#wb-stage')
      .getByRole('button', { name: 'Next', exact: true })
      .click({ timeout: 15_000 });
    await page.waitForTimeout(2500);
    seen.add(await section());
  }
  seen.delete('home');
  expect([...seen].length).toBeGreaterThan(0); // he moved on with the tour
});

test('About cards appear blank, then type their text in', async ({ page }) => {
  await page.goto('/');
  const q = page.locator('.ab-quote');
  await q.scrollIntoViewIfNeeded();
  await expect(q).toHaveClass(/ti-wait/);
  await expect(q).not.toHaveClass(/ti-wait/, { timeout: 5_000 });
  await expect(q.locator('blockquote')).not.toHaveText('');
});

test('the header shows the new D·S logo as a vector badge, not a text box', async ({ page }) => {
  await page.goto('/');
  const logo = page.locator('header.hdr a.brand svg').first();
  await expect(logo).toBeVisible();
  expect(await logo.locator('path').count()).toBeGreaterThanOrEqual(2); // the D and the S outlines
  await expect(page.locator('header.hdr .brand-mark')).toHaveCount(0);
  // the tab icons the page advertises are real files
  for (const href of ['/favicon.ico', '/favicon-48x48.png', '/apple-touch-icon.png', '/favicon.svg']) {
    const r = await page.request.get(href);
    expect(r.status(), href).toBe(200);
  }
});

test('the Share button next to Hire me opens WhatsApp with the message and the link', async ({ page }) => {
  // capture the window the button opens (the real wa.me page is not needed to check the link)
  await page.addInitScript(() => {
    (window as unknown as { __opened: string[] }).__opened = [];
    window.open = ((u?: string | URL) => {
      (window as unknown as { __opened: string[] }).__opened.push(String(u));
      return null;
    }) as typeof window.open;
  });
  await page.goto('/');
  const btn = page.getByRole('button', { name: 'Share on WhatsApp' });
  await expect(btn).toBeVisible();
  await btn.click();
  const opened = await page.evaluate(() => (window as unknown as { __opened: string[] }).__opened);
  expect(opened).toHaveLength(1);
  expect(opened[0]).toMatch(/^https:\/\/wa\.me\/\?text=/);
  const text = decodeURIComponent(opened[0]!.split('text=')[1]!);
  expect(text).toContain('Dubbaka Sathwik');
  expect(text).toContain('https://dubbakasathwik.in'); // the link, filled in for {url}
  expect(text).not.toContain('{url}');
});

test('project cards keep one size: 3-line summary, one row of tags, the popup has it all', async ({
  page,
}) => {
  await page.goto('/#projects');
  const cards = page.locator('#projects .cube-face:not([aria-hidden]) .p-card');
  await expect(cards).toHaveCount(6);
  await page.locator('#projects').scrollIntoViewIfNeeded();
  // layout heights (not transformed by the reveal animation): every card is exactly as tall as the others
  const heights = await cards.evaluateAll((els) => els.map((e) => (e as HTMLElement).offsetHeight));
  expect(new Set(heights).size).toBe(1);
  // the summary shows 3 lines at most and the tags one row; nothing pushes the card taller
  const limits = await cards.evaluateAll((els) =>
    els.map((e) => {
      const p = e.querySelector('.p-body > p') as HTMLElement;
      const tags = e.querySelector('.tags') as HTMLElement;
      return {
        clamp: getComputedStyle(p).getPropertyValue('-webkit-line-clamp'),
        summary: p.offsetHeight,
        lineHeight: parseFloat(getComputedStyle(p).lineHeight),
        tags: tags.offsetHeight,
      };
    }),
  );
  for (const l of limits) {
    expect(l.clamp).toBe('3');
    expect(l.summary).toBeLessThanOrEqual(Math.ceil(3 * l.lineHeight) + 1);
    expect(l.tags).toBeLessThanOrEqual(24);
  }
  // the popup still shows the whole summary, not the clamped one
  await cards.first().click();
  const dlg = page.getByRole('dialog');
  await expect(dlg).toBeVisible();
  expect(((await dlg.innerText()) || '').length).toBeGreaterThan(100);
});

test('project page: pictures in the thumbnails and cards, the whole picture in the preview window, Visit portfolio', async ({
  page,
}) => {
  await page.goto('/projects/intelli-query');
  // a way back to the main portfolio, next to the other header buttons
  const visit = page.getByRole('link', { name: 'Visit portfolio' });
  await expect(visit).toBeVisible();
  await expect(visit).toHaveAttribute('href', '/');

  // the preview window is constant, fits the screen, and shows the whole picture in it (not cropped)
  const slide = page.locator('.pp-slide').first();
  const img = slide.locator('.pp-img');
  await expect(img).toBeVisible();
  expect(await img.evaluate((e) => getComputedStyle(e).objectFit)).toBe('contain');
  const box = await slide.evaluate((e) => {
    const i = e.querySelector('.pp-img') as HTMLElement;
    return {
      w: e.clientWidth,
      h: e.clientHeight,
      iw: i.offsetWidth,
      ih: i.offsetHeight,
      vh: window.innerHeight,
    };
  });
  expect(box.ih).toBe(box.h); // the picture takes the window's full height
  expect(box.iw).toBe(box.w);
  expect(box.h).toBeLessThanOrEqual(Math.round(box.vh * 0.7) + 1);

  // the thumbnails are the real pictures (they were empty numbered boxes)
  await page.locator('.pp-thumbs').scrollIntoViewIfNeeded();
  const thumbs = page.locator('.pp-th img');
  expect(await thumbs.count()).toBeGreaterThan(1);
  await expect
    .poll(() =>
      thumbs.evaluateAll((els) =>
        els.every((e) => (e as HTMLImageElement).complete && (e as HTMLImageElement).naturalWidth > 0),
      ),
    )
    .toBe(true);

  // the "More projects" cards show the pictures of those projects
  await page.locator('.pp-more').scrollIntoViewIfNeeded();
  const cards = page.locator('.pp-mc-art img');
  expect(await cards.count()).toBeGreaterThan(0);
  await expect
    .poll(() =>
      cards.evaluateAll((els) =>
        els.every((e) => (e as HTMLImageElement).complete && (e as HTMLImageElement).naturalWidth > 0),
      ),
    )
    .toBe(true);
});

test('project page: the preview bar shows only the name, on one line, with its three circles', async ({
  page,
}) => {
  for (const size of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await page.goto('/projects/intelli-query');
    const bar = page.locator('.pp-bar');
    await expect(bar.locator('.pp-bar-t')).toHaveText('INTELLI-Query'); // the name, not the address
    await expect(bar).not.toContainText('dubbakasathwik.in');
    await expect(bar.locator('i')).toHaveCount(3);
    // a very long name stays on one line (ellipsis) and does not make the bar taller
    const m = await bar.evaluate((el) => {
      const t = el.querySelector('.pp-bar-t') as HTMLElement;
      const before = el.getBoundingClientRect().height;
      const label = t.textContent;
      t.textContent =
        'A very long project name that goes on and on, far wider than any screen can show. '.repeat(6);
      const after = el.getBoundingClientRect().height;
      const css = getComputedStyle(t);
      const over = t.scrollWidth > t.clientWidth;
      t.textContent = label;
      return { before, after, nowrap: css.whiteSpace, ellipsis: css.textOverflow, over };
    });
    expect(m.after).toBe(m.before);
    expect(m.nowrap).toBe('nowrap');
    expect(m.ellipsis).toBe('ellipsis');
    expect(m.over).toBe(true);
  }
});
