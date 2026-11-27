// Captures screenshots for the Keyline guide PDF.
// Usage: node docs/guide/capture.cjs [baseUrl]   (default http://localhost:5173)
const { chromium, devices } = require('playwright')
const fs = require('fs')
const path = require('path')

const BASE = process.argv[2] || 'http://localhost:5173'
const OUT = path.join(__dirname, 'shots')
fs.mkdirSync(OUT, { recursive: true })
const boxes = {}
const VW = 1440
const VH = 900

const init = () => {
  try {
    if (!localStorage.getItem('keyline-demo-v4')) localStorage.setItem('keyline-demo-v4', JSON.stringify({ state: { tourSeen: true, helpSeen: true }, version: 0 }))
  } catch {}
}

async function ctx(browser, opts = {}) {
  const c = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2, ...opts })
  await c.addInitScript(init)
  const p = await c.newPage()
  p.on('pageerror', (e) => console.log('pageerror', e.message))
  return p
}
const wait = (p, ms) => p.waitForTimeout(ms)
async function shot(p, name) {
  await p.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 88 })
}
async function el(p, sel, name) {
  const h = await p.$(sel)
  if (!h) return console.log('missing', sel)
  await h.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 90 })
}
/** record element boxes as % of the viewport, for callout markers */
async function mark(p, name, sels) {
  boxes[name] = await p.evaluate(
    ([sels, vw, vh]) =>
      sels.map((s) => {
        const e = document.querySelector(s)
        if (!e) return null
        const r = e.getBoundingClientRect()
        return { x: (r.left / vw) * 100, y: (r.top / vh) * 100, w: (r.width / vw) * 100, h: (r.height / vh) * 100 }
      }),
    [sels, VW, VH],
  )
}
async function role(p, label) {
  await p.click('.role__btn')
  await wait(p, 250)
  await p.click(`.role__opt:has-text("${label}")`)
  await wait(p, 700)
}

;(async () => {
  const b = await chromium.launch()

  // ── Rania · BMB ─────────────────────────────────────
  {
    const p = await ctx(b)
    await p.goto(BASE + '/request', { waitUntil: 'networkidle' })
    await wait(p, 900)
    await p.click('[data-tour="ex-exact"]')
    await wait(p, 1100)
    await mark(p, 'req_exact', ['.ex', '[data-tour="sec-1"]', '[data-tour="tiles"]', '.mat__stage', '.ro__status', '.ro__price'])
    await shot(p, 'req_exact')
    await el(p, '.nr__side', 'mat_exact')

    await p.click('[data-tour="ex-near"]')
    await wait(p, 1100)
    await mark(p, 'req_near', ['.mat__dim.is-diff', '.ro__diffs', '.ro__compare', '.ro__switch'])
    await shot(p, 'req_near')
    await el(p, '.nr__side', 'mat_near')

    const h = await p.$('.mat__handle[aria-label^="Width"]')
    const bb = await h.boundingBox()
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2)
    await p.mouse.down()
    await p.mouse.move(bb.x + bb.width / 2 + 7, bb.y + bb.height / 2, { steps: 6 })
    await wait(p, 700)
    await el(p, '.nr__side', 'mat_drag')
    await p.mouse.up()
    await wait(p, 600)

    await p.click('[data-tour="ex-new"]')
    await wait(p, 1100)
    await mark(p, 'req_new', ['.ro__status', '.ro__lead', '.ro__diffs', '[data-tour="submitbar"]'])
    await shot(p, 'req_new')

    await p.click('[data-tour="ex-exact"]')
    await wait(p, 900)
    await p.$eval('[data-tour="tiles"]', (e) => e.scrollIntoView({ block: 'start' }))
    await wait(p, 500)
    await el(p, '[data-tour="tiles"]', 'tiles')
    await p.$eval('[data-tour="sec-1"]', (e) => e.parentElement.querySelectorAll('.sec')[2].scrollIntoView({ block: 'start' }))
    await wait(p, 500)
    await el(p, '.nr__form .sec:nth-of-type(3)', 'spec_section')
    await p.$eval('[data-tour="timing"]', (e) => e.scrollIntoView({ block: 'center' }))
    await wait(p, 600)
    await el(p, '[data-tour="timing"]', 'timing_bmb')

    await p.evaluate(() => window.scrollTo(0, 0))
    await wait(p, 300)
    await p.click('.helpq')
    await wait(p, 700)
    await mark(p, 'help', ['.hm__flow', '.hm__list', '.hm__foot .btn--primary'])
    await shot(p, 'help')
    await p.keyboard.press('Escape')
    await wait(p, 400)

    await p.click('[data-tour="submit"]')
    await wait(p, 1600)
    await mark(p, 'ticket_priced', ['.stamp', '.tk__chips', '.tk__price', '.tk__actions .btn--ok', '.tk__side .card:nth-child(2)'])
    await shot(p, 'ticket_priced')

    await p.goto(BASE + '/tickets', { waitUntil: 'networkidle' })
    await wait(p, 900)
    await mark(p, 'tickets', ['.kpis', '.filters', '.row'])
    await shot(p, 'tickets')

    await p.click('.role__btn')
    await wait(p, 500)
    await p.screenshot({ path: path.join(OUT, 'role.jpg'), type: 'jpeg', quality: 90, clip: { x: 0, y: 380, width: 340, height: 520 } })
    await p.keyboard.press('Escape')

    await p.goto(BASE + '/request', { waitUntil: 'networkidle' })
    await wait(p, 600)
    await p.click('.launch__btn')
    for (let i = 0; i < 3; i++) {
      await wait(p, 1500)
      await p.click('.tour__next')
    }
    await wait(p, 1800)
    await shot(p, 'tour')
    await p.context().close()
  }

  // ── Mariam · Al Foah ────────────────────────────────
  {
    const p = await ctx(b)
    await p.goto(BASE + '/request', { waitUntil: 'networkidle' })
    await wait(p, 700)
    await role(p, 'Al Foah')
    await p.click('[data-tour="ex-new"]')
    await wait(p, 1100)
    await shot(p, 'req_alfoah_new')
    await el(p, '.nr__side', 'mat_alfoah')
    await p.$eval('[data-tour="timing"]', (e) => e.scrollIntoView({ block: 'center' }))
    await wait(p, 600)
    await el(p, '[data-tour="timing"]', 'timing_alfoah')
    await p.click('[data-tour="submit"]')
    await wait(p, 1600)
    await mark(p, 'ticket_review', ['.stamp', '.tk__waiting', '.tk__matwrap'])
    await shot(p, 'ticket_review')
    await p.context().close()
  }

  // ── Sara · AAFB ─────────────────────────────────────
  {
    const p = await ctx(b)
    await p.goto(BASE + '/request', { waitUntil: 'networkidle' })
    await wait(p, 700)
    await role(p, 'AAFB')
    await p.click('[data-tour="ex-exact"]')
    await wait(p, 1100)
    await shot(p, 'req_aafb')
    await p.context().close()
  }

  // ── Category Lead · procurement ─────────────────────
  {
    const p = await ctx(b)
    await p.goto(BASE + '/request', { waitUntil: 'networkidle' })
    await wait(p, 700)
    await role(p, 'Category Lead')
    await p.goto(BASE + '/queue', { waitUntil: 'networkidle' })
    await wait(p, 1000)
    await mark(p, 'queue', ['.qhead', '.q__list', '.qd__mat', '.qd__facts'])
    await shot(p, 'queue')
    await p.click('.qform__menu')
    await wait(p, 600)
    await p.$eval('.qform', (e) => e.scrollIntoView({ block: 'center' }))
    await wait(p, 500)
    await el(p, '.qform', 'queue_form')

    await p.goto(BASE + '/specs', { waitUntil: 'networkidle' })
    await wait(p, 1000)
    await mark(p, 'specs', ['.typechips', '.sc', '.sc .sample'])
    await shot(p, 'specs')
    await p.goto(BASE + '/specs?spec=SUP-02', { waitUntil: 'networkidle' })
    await wait(p, 1100)
    await shot(p, 'spec_drawer')

    await p.goto(BASE + '/dashboard', { waitUntil: 'networkidle' })
    await wait(p, 1300)
    await mark(p, 'dash', ['.hero__fig', '.hero__chart', '.hero__target', '.kstrip'])
    await shot(p, 'dash')
    await el(p, '.dgrid', 'dash_grid')
    await el(p, '.gaps', 'gaps')

    await p.goto(BASE + '/setup', { waitUntil: 'networkidle' })
    await wait(p, 1000)
    await shot(p, 'setup')
    await el(p, '#s-rules', 'setup_rules')
    await el(p, '#s-targets', 'setup_targets')
    await el(p, '#s-erp', 'setup_erp')
    await p.context().close()
  }

  // ── phone ───────────────────────────────────────────
  {
    const c = await b.newContext({ ...devices['iPhone 13'] })
    await c.addInitScript(init)
    const p = await c.newPage()
    await p.goto(BASE + '/request', { waitUntil: 'networkidle' })
    await wait(p, 900)
    await p.click('[data-tour="ex-exact"]')
    await wait(p, 900)
    await p.$eval('[data-tour="mat"]', (e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 60))
    await wait(p, 700)
    await p.screenshot({ path: path.join(OUT, 'phone_req.jpg'), type: 'jpeg', quality: 88 })
    await p.goto(BASE + '/dashboard', { waitUntil: 'networkidle' })
    await wait(p, 1100)
    await p.screenshot({ path: path.join(OUT, 'phone_dash.jpg'), type: 'jpeg', quality: 88 })
    await c.close()
  }

  fs.writeFileSync(path.join(__dirname, 'boxes.json'), JSON.stringify(boxes, null, 1))
  await b.close()
  console.log('done', Object.keys(boxes))
})()
