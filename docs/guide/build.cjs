// Builds the Keyline guide: docs/guide/guide.html → docs/Keyline-Guide.pdf
// Usage: node docs/guide/build.cjs   (run capture.cjs first)
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')

const DIR = __dirname
const ROOT = path.join(DIR, '..', '..')
const boxes = JSON.parse(fs.readFileSync(path.join(DIR, 'boxes.json'), 'utf8'))
const FONT = (p) => 'file://' + path.join(ROOT, 'node_modules', p)

const TOTAL = 26
let pageNo = 0

/* ── helpers ─────────────────────────────────────────── */
const co = (shot, i, n, dx = 0.8, dy = 1.4) => {
  const b = boxes[shot]?.[i]
  if (!b) return ''
  return `<span class="co" style="left:${(b.x + dx).toFixed(2)}%;top:${(b.y + dy).toFixed(2)}%">${n}</span>`
}
const img = (name, cls = '') => `<img class="${cls}" src="shots/${name}.jpg" alt="">`
const shot = (name, callouts = '', cls = '') => `<div class="frame ${cls}">${img(name)}${callouts}</div>`
const legend = (items) =>
  `<ol class="legend">${items.map((t, i) => `<li><span class="ln">${i + 1}</span><span>${t}</span></li>`).join('')}</ol>`
const reg = (s = 22, c = 'currentColor') =>
  `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="6.2" stroke="${c}" stroke-width="1.6"/><path d="M12 1.5v21M1.5 12h21" stroke="${c}" stroke-width="1.6"/><circle cx="12" cy="12" r="2.1" fill="#ff4f9c"/></svg>`
const avatar = (t, c) => `<span class="av" style="background:${c}">${t}</span>`

function page(section, title, body, opts = {}) {
  pageNo++
  const dark = opts.dark ? ' page--dark' : ''
  return `<section class="page${dark}">
  <header class="ph"><span class="ph__sec">${section}</span><span class="ph__brand">${reg(16)} Keyline</span></header>
  ${title ? `<h1 class="pt">${title}</h1>` : ''}
  ${opts.lede ? `<p class="lede">${opts.lede}</p>` : ''}
  <div class="pb${opts.center ? ' pb--center' : ''}"${opts.zoom ? ` style="zoom:${opts.zoom}"` : ''}>${body}</div>
  <footer class="pf"><span>Keyline · Packaging request desk · prototype guide</span><span>${String(pageNo).padStart(2, '0')} / ${TOTAL}</span></footer>
</section>`
}

const BU = { AF: '#8a5428', BM: '#5d4396', AA: '#1f6fae', GM: '#9a7a1c', CL: '#131719', MG: '#0b6a87' }

function persona({ av, color, name, role, unit, tags, quote, before, after, screens, shotHtml, caption }) {
  return `<div class="persona">
    <div class="persona__text">
      <div class="persona__id">${avatar(av, color)}<div><div class="persona__name">${name}</div><div class="persona__role">${role}</div></div></div>
      <div class="tags">${tags.map((t) => `<span class="tag tag--${t[1]}">${t[0]}</span>`).join('')}</div>
      <p class="persona__unit">${unit}</p>
      <blockquote>“${quote}”</blockquote>
      <div class="ba">
        <div class="ba__col ba__col--before"><div class="ba__h">Before Keyline</div><ul>${before.map((b) => `<li>${b}</li>`).join('')}</ul></div>
        <div class="ba__col ba__col--after"><div class="ba__h">With Keyline</div><ul>${after.map((b) => `<li>${b}</li>`).join('')}</ul></div>
      </div>
      <div class="uses"><span>Uses</span>${screens.map((s) => `<b>${s}</b>`).join('')}</div>
    </div>
    <figure class="persona__shot">${shotHtml}<figcaption>${caption}</figcaption></figure>
  </div>`
}

/* ── pages ───────────────────────────────────────────── */
const pages = []

// 1 · cover
pageNo++
pages.push(`<section class="page cover">
  <div class="cover__marks">${reg(28, '#33c286')}${reg(28, '#33c286')}${reg(28, '#33c286')}${reg(28, '#33c286')}</div>
  <div class="cover__text">
    <div class="cover__brand">${reg(40, '#e8efeb')}<span>Keyline</span></div>
    <div class="cover__kicker">Packaging request desk</div>
    <h1 class="cover__title">How it works,<br>A to Z</h1>
    <p class="cover__sub">A guide to the prototype: one front door for packaging requests from Al Foah, BMB, AAFB and Grand Mills. Standard packs are priced instantly. Only the exceptions reach procurement.</p>
    <div class="cover__meta"><span>Prototype</span><span>November 2026</span><span>Sample data</span></div>
  </div>
  <div class="cover__visual">${img('mat_exact', 'cover__img')}</div>
  <div class="cover__bar"><i style="background:#00a0d8"></i><i style="background:#e2187f"></i><i style="background:#f5d300"></i><i style="background:#1b1b1b"></i><span>All prices, suppliers, lead times and request history in this guide are sample figures for illustration.</span></div>
</section>`)

// 2 · contents
pages.push(
  page(
    'Contents',
    'What’s inside',
    `<div class="toc">
      ${[
        ['A', 'The problem today', 3],
        ['B', 'The idea: a menu with fixed prices', 4],
        ['C', 'Meet the people', 5],
        ['D', 'Rania · BMB planner', 6],
        ['E', 'Mariam · Al Foah planner', 7],
        ['F', 'Sara · AAFB planner', 8],
        ['G', 'The Category Lead (you)', 9],
        ['H', 'Management', 10],
        ['I', 'Demo 1 · A standard pack, priced in seconds', 11],
        ['J', 'Demo 1 · The ticket and the PO', 12],
        ['K', 'Demo 2 · Close to standard: the nudge', 13],
        ['L', 'Demo 3 · Something new goes to procurement', 14],
        ['M', 'Demo 4 · Ramadan gift boxes and honest urgency', 15],
        ['N', 'Tracking every request', 16],
        ['O', 'The quote queue', 17],
        ['P', 'The spec menu', 18],
        ['Q', 'The dashboard', 19],
        ['R', 'Dashboard detail and menu gaps', 20],
        ['S', 'Setup: from sample to real', 21],
        ['T', 'Help, guided tour and phone', 22],
        ['U', 'How Keyline decides', 23],
        ['V', 'Sample vs real, and prototype scope', 24],
        ['W', 'Glossary', 25],
        ['X', 'Next steps', 26],
      ]
        .map(([l, t, p]) => `<div class="toc__row"><span class="toc__l">${l}</span><span class="toc__t">${t}</span><span class="toc__dots"></span><span class="toc__p">${String(p).padStart(2, '0')}</span></div>`)
        .join('')}
    </div>`,
  ),
)

// 3 · problem
pages.push(
  page(
    'A · The problem today',
    'Four business units, two very different ways of asking',
    `<div class="g2">
      <div>
        <div class="bus">
          ${[
            ['AF', 'Al Foah', 'Dates', 'Infor', 'Informal requests', 'bad'],
            ['BM', 'BMB', 'Nuts, confectionery, premium sweets', 'Epicor', 'Informal requests', 'bad'],
            ['AA', 'AAFB', 'Water, juice, dairy, food', 'SAP', 'Structured', 'good'],
            ['GM', 'Grand Mills', 'Flour and animal feed', 'SAP', 'Structured', 'good'],
          ]
            .map(
              ([a, n, w, e, s, t]) =>
                `<div class="bu">${avatar(a, BU[a])}<div class="bu__t"><b>${n}</b><span>${w}</span></div><span class="erp">${e}</span><span class="tag tag--${t}">${s}</span></div>`,
            )
            .join('')}
        </div>
        <div class="callbox">
          <div class="callbox__h">The objective</div>
          <p>Set up a structured intake and spec-based pricing. End users get indicative prices for standard specs <b>without procurement involvement</b>, and procurement time per request drops by <b>[X]% by [date]</b>.</p>
        </div>
      </div>
      <div>
        <div class="probs">
          ${[
            ['Informal channels', 'Snacking BUs ask by WhatsApp, email and calls. There is no ticket and nothing to track.'],
            ['Missing specs', 'Sizes, materials and print are often left out, so every request starts with questions.'],
            ['Everything is urgent', 'Little or no lead time. Urgent buys weaken negotiating leverage and raise price risk.'],
            ['No shared spec reference', 'Without a common list of standard packs, rate cards can’t be applied, so every request is quoted by hand.'],
          ]
            .map(([h, t], i) => `<div class="prob"><span class="prob__n">${i + 1}</span><div><b>${h}</b><p>${t}</p></div></div>`)
            .join('')}
        </div>
        <div class="impact">
          <div><b>~15 h</b><span>a week of category-lead time on transactional quoting</span></div>
          <div><b>0</b><span>visibility of demand, cycle time or spend for snacking BUs</span></div>
        </div>
      </div>
    </div>`,
    { zoom: 1.16 },
  ),
)

// 4 · idea
pages.push(
  page(
    'B · The idea',
    'A menu with fixed prices',
    `<div class="idea">
      <div class="analogy">
        <p><b>Today it works like a restaurant with no menu.</b> Every customer describes a dish in their own words, and the chef works out a price from scratch every time.</p>
        <p><b>Keyline adds the menu.</b> Standard packs are agreed with suppliers in advance, with fixed price bands. Order from the menu and the price is instant. Ask for something special and it goes to the chef, who is you.</p>
        <div class="analogy__map"><span><b>Menu</b> = spec menu</span><span><b>Prices</b> = supplier rate cards</span><span><b>Chef</b> = Category Lead</span></div>
      </div>
      <div class="flow">
        <div class="flow__start"><b>One request form</b><span>Required fields, a ticket number, a live drawing</span></div>
        <div class="flow__arrow">checked against the spec menu</div>
        <div class="flow__paths">
          <div class="path path--ok"><span class="dot"></span><b>Matches a standard</b><p>Price and lead time appear instantly. No email to procurement.</p></div>
          <div class="path path--near"><span class="dot"></span><b>Close to a standard</b><p>The difference is shown and a one-click switch is offered. The standard is always the fastest option.</p></div>
          <div class="path path--cyan"><span class="dot"></span><b>Something new</b><p>Goes to the quote queue, complete, with a drawing and the closest standard attached.</p></div>
        </div>
        <div class="flow__erp"><b>Sits in front of your ERPs.</b> Approved requests export as a ready PO line for Infor (Al Foah), Epicor (BMB) and SAP (AAFB, Grand Mills). No ERP changes needed.</div>
      </div>
    </div>`,
    { zoom: 1.3, center: true },
  ),
)

// 5 · people
pages.push(
  page(
    'C · Meet the people',
    'Five people, one system',
    `<div class="people">
      ${[
        ['BM', BU.BM, 'Rania S.', 'Planner · BMB', 'Snacking', 'I just need the price and when it arrives.'],
        ['AF', BU.AF, 'Mariam K.', 'Planner · Al Foah', 'Snacking', 'Ramadan comes every year, but the boxes always end up urgent.'],
        ['AA', BU.AA, 'Sara D.', 'Planner · AAFB', 'Organised', 'Our process works. Don’t make it slower.'],
        ['CL', BU.CL, 'Category Lead', 'Packaging procurement · you', 'All four BUs', 'I want my week back for real sourcing.'],
        ['MG', BU.MG, 'Management', 'Head of procurement · leadership', 'Oversight', 'Show me it’s working, in numbers.'],
      ]
        .map(
          ([a, c, n, r, s, q]) => `<div class="pc">${avatar(a, c)}<div class="pc__name">${n}</div><div class="pc__role">${r}</div><span class="tag">${s}</span><p>“${q}”</p></div>`,
        )
        .join('')}
    </div>
    <p class="note">Personas are illustrative. Names are placeholders, not real employees.</p>`,
    { lede: 'Each person meets Keyline from a different side. The next five pages show each of them before and after.', zoom: 1.22 },
  ),
)

// 6–10 · personas
pages.push(
  page(
    'D · Persona',
    '',
    persona({
      av: 'BM',
      color: BU.BM,
      name: 'Rania S.',
      role: 'Packaging planner · BMB',
      unit: 'Nuts, confectionery and premium sweets: Al Rifai, Kottouf, pretzel boxes, Arabic sweets. ERP: Epicor.',
      tags: [
        ['Snacking BU', 'bad'],
        ['Requester', 'near'],
      ],
      quote: 'I just need the price and when it arrives.',
      before: ['Sends “need 20k pouches asap” on WhatsApp', 'Gets asked for sizes, material and print, then waits days for a quote', 'No idea where her request stands'],
      after: ['Fills one form with every field required', 'A standard pouch is priced in seconds, from the rate card', 'Tracks her ticket and raises the PO line for Epicor'],
      screens: ['New request', 'My requests', 'Ticket'],
      shotHtml: shot('mat_exact', '', 'frame--fit'),
      caption: 'Her 250 g cashew pouch matches standard SUP-02: In register, AED 0.67 each, 4.5 weeks.',
    }),
  ),
)
pages.push(
  page(
    'E · Persona',
    '',
    persona({
      av: 'AF',
      color: BU.AF,
      name: 'Mariam K.',
      role: 'Packaging planner · Al Foah',
      unit: 'Dates: trays, clamshells, folding cartons and premium gift boxes, some of them made in Europe. ERP: Infor.',
      tags: [
        ['Snacking BU', 'bad'],
        ['Requester', 'near'],
      ],
      quote: 'Ramadan comes every year, but the boxes always end up urgent.',
      before: ['Orders gift boxes a few weeks before the season', 'Sea freight from Europe isn’t counted, so everything becomes a rush', 'New box designs are explained over several emails'],
      after: ['Sees the full lead time: artwork, production, sea freight to Khalifa Port', 'Urgency is calculated, so she can plan earlier', 'New designs go to procurement complete, with a drawing'],
      screens: ['New request', 'Ticket'],
      shotHtml: shot('timing_alfoah', '', 'frame--fit'),
      caption: 'A new 750 g gift box: needed 49 days before the earliest possible delivery, so Keyline marks it Urgent.',
    }),
  ),
)
pages.push(
  page(
    'F · Persona',
    '',
    persona({
      av: 'AA',
      color: BU.AA,
      name: 'Sara D.',
      role: 'Packaging planner · AAFB',
      unit: 'Water, juice, dairy and food: labels, shrink and shipper cartons. ERP: SAP. Already works in a structured way.',
      tags: [
        ['Organised BU', 'good'],
        ['Requester', 'near'],
      ],
      quote: 'Our process works. Don’t make it slower.',
      before: ['Requests are already complete and planned', 'But they still wait for a manual quote', 'Her data sits apart from the snacking BUs'],
      after: ['Same front door, and standard labels are priced instantly', 'PO lines come out in SAP format', 'Her BU becomes the benchmark on the dashboard'],
      screens: ['New request', 'My requests'],
      shotHtml: shot('req_aafb'),
      caption: 'A 1 L juice label matching LBL-03, priced per label from the rate card.',
    }),
  ),
)
pages.push(
  page(
    'G · Persona',
    '',
    persona({
      av: 'CL',
      color: BU.CL,
      name: 'The Category Lead',
      role: 'Packaging procurement · you',
      unit: 'Buys packaging for all four UAE business units and owns supplier rate cards.',
      tags: [
        ['Procurement', 'cyan'],
        ['All BUs', 'near'],
      ],
      quote: 'I want my week back for real sourcing.',
      before: ['About 15 hours a week of copy-paste quoting', 'Every request arrives incomplete and “urgent”', 'No data on demand, cycle time or spend'],
      after: ['Only off-menu requests reach you, complete', 'One tick adds a repeat pack to the menu for good', 'Live numbers on time saved, urgency and spend'],
      screens: ['Quote queue', 'Spec menu', 'Dashboard', 'Setup'],
      shotHtml: shot('queue'),
      caption: 'The quote queue: the request on the left, the drawing against the closest standard on the right.',
    }),
  ),
)
pages.push(
  page(
    'H · Persona',
    '',
    persona({
      av: 'MG',
      color: BU.MG,
      name: 'Management',
      role: 'Head of procurement · leadership',
      unit: 'Wants evidence that the new process saves time, reduces urgent buying and gives visibility of spend.',
      tags: [
        ['Oversight', 'cyan'],
        ['Read-only', 'near'],
      ],
      quote: 'Show me it’s working, in numbers.',
      before: ['No figures for the snacking BUs', 'Savings are anecdotal', 'Urgency can’t be measured'],
      after: ['Quoting hours against the baseline and the target', 'Self-service rate, quote wait and urgency by BU', 'Indicative spend by pack type'],
      screens: ['Dashboard'],
      shotHtml: shot('dash'),
      caption: 'The dashboard leads with the objective from the brief: procurement time spent quoting.',
    }),
  ),
)

// 11 · demo 1
pages.push(
  page(
    'I · Demo 1 · Green path',
    'A standard pack, priced in seconds',
    `<div class="demo">
      ${shot('req_exact', co('req_exact', 0, 1) + co('req_exact', 1, 2) + co('req_exact', 2, 3) + co('req_exact', 3, 4) + co('req_exact', 4, 5) + co('req_exact', 5, 6), 'frame--main')}
      <div class="demo__side">
        <p class="demo__who">${avatar('BM', BU.BM)} Rania needs 25,000 pouches of roasted cashews.</p>
        ${legend([
          '<b>Try buttons</b> load ready-made examples: exact, close, new.',
          '<b>Required fields</b>: the form can’t be sent half-filled.',
          '<b>Pack type</b>: the form adapts to pouches, cartons, trays and more.',
          '<b>Live drawing</b>: the pack draws itself like a printer’s dieline.',
          '<b>In register</b>: it matches standard SUP-02, and the corner marks lock green.',
          '<b>Instant price</b>: AED per pouch, total, lead time, urgency and supplier.',
        ])}
      </div>
    </div>`,
    { lede: 'Every field is filled, the pack matches a standard on the menu, and the price comes straight from the supplier rate card.' },
  ),
)

// 12 · ticket
pages.push(
  page(
    'J · Demo 1 · Ticket',
    'The ticket, and a PO line for the right ERP',
    `<div class="demo">
      ${shot('ticket_priced', co('ticket_priced', 0, 1) + co('ticket_priced', 1, 2) + co('ticket_priced', 2, 3) + co('ticket_priced', 3, 4) + co('ticket_priced', 4, 5), 'frame--main')}
      <div class="demo__side">
        ${legend([
          '<b>Priced in seconds</b>: no email and no waiting.',
          '<b>Ticket number and status</b>: priced, planned, self-served.',
          '<b>Indicative price</b> from the rate card, valid until a set date.',
          '<b>Raise PO</b> downloads a ready PO line in this BU’s ERP format: Epicor for BMB, Infor for Al Foah, SAP for AAFB and Grand Mills.',
          '<b>Lead-time bar</b>: production and delivery, with the date needed pinned on it.',
        ])}
        <div class="mini"><b>Nothing changes in your ERPs.</b> Keyline sits in front of them and hands over a clean line.</div>
      </div>
    </div>`,
  ),
)

// 13 · demo 2
pages.push(
  page(
    'K · Demo 2 · Amber path',
    'Close to standard: the nudge',
    `<div class="demo">
      ${shot('req_near', co('req_near', 0, 1, 0.4, 0.4) + co('req_near', 1, 2) + co('req_near', 2, 3) + co('req_near', 3, 4), 'frame--main')}
      <div class="demo__side">
        <p class="demo__who">${avatar('BM', BU.BM)} Now the pouch is 145 mm wide instead of the standard 150 mm.</p>
        ${legend([
          '<b>You can see it.</b> The two outlines don’t line up, and the size is flagged in amber.',
          '<b>The exact difference</b>, with a “Use” button to fix it.',
          '<b>Switch vs keep</b>: an instant price, or a manual quote that takes about 2 working days.',
          '<b>One click</b> switches to the standard and prices it instantly.',
        ])}
        <figure class="inset">${img('mat_drag')}<figcaption>Or drag the pink handle. It snaps to the standard size.</figcaption></figure>
      </div>
    </div>`,
    { lede: 'Small differences turn into manual quotes. Keyline makes the standard option the fastest one, so people choose it themselves.' },
  ),
)

// 14 · demo 3
pages.push(
  page(
    'L · Demo 3 · Blue path',
    'Something new goes to procurement, complete',
    `<div class="demo">
      ${shot('req_new', co('req_new', 0, 1) + co('req_new', 1, 2) + co('req_new', 2, 3) + co('req_new', 3, 4), 'frame--main')}
      <div class="demo__side">
        <p class="demo__who">${avatar('BM', BU.BM)} A new 300 g pouch for the Eid range: between two standards.</p>
        ${legend([
          '<b>Not on the menu</b>: Keyline says so clearly.',
          '<b>An indicative range</b> based on similar packs, so the requester isn’t left guessing.',
          '<b>The closest standard</b> and how it differs, attached for procurement.',
          '<b>Submit to procurement</b>: it joins the quote queue with a ticket number.',
        ])}
        <figure class="inset">${img('queue_form')}<figcaption>You quote it. Tick “Add to the spec menu” and the next request like it is priced instantly.</figcaption></figure>
      </div>
    </div>`,
  ),
)

// 15 · demo 4
pages.push(
  page(
    'M · Demo 4 · Lead time',
    'Ramadan gift boxes and honest urgency',
    `<div class="g2 g2--wide">
      <figure>${shot('timing_alfoah')}<figcaption>Quantity price breaks, then the lead-time bar: artwork, production, sea freight from Le Havre to Khalifa Port, and the need-by pin.</figcaption></figure>
      <div>
        <p class="demo__who">${avatar('AF', BU.AF)} Mariam asks for a new 750 g gift box, made in Europe, needed in 6 weeks.</p>
        <div class="steps">
          <div><b>Lead time is added up</b><span>1 wk artwork + 7 wks production + 5 wks sea freight and clearance = about 13 weeks.</span></div>
          <div><b>The date needed is pinned on it</b><span>It falls well before the earliest possible delivery.</span></div>
          <div><b>Keyline marks it Urgent</b><span>Nobody ticks an urgent box. Urgent means genuinely urgent, so the data is honest.</span></div>
          <div><b>And offers a better date</b><span>“Plan for 12 Mar” moves the date to a safe point in one click.</span></div>
        </div>
        <figure class="inset">${img('ticket_review')}<figcaption>Submitted: it goes to the quote queue, and the ticket shows when the quote is due.</figcaption></figure>
      </div>
    </div>`,
  ),
)

// 16 · tracking
pages.push(
  page(
    'N · Tracking',
    'Every request tracked, never chased',
    `<div class="demo">
      ${shot('tickets', co('tickets', 0, 1) + co('tickets', 1, 2) + co('tickets', 2, 3), 'frame--main')}
      <div class="demo__side">
        ${legend([
          '<b>At a glance</b>: open requests, % priced instantly, average wait for a quote, urgent count.',
          '<b>Filter and search</b> by status, ticket, product or pack.',
          '<b>Every request</b> with its drawing, status, urgency and price.',
        ])}
        <figure class="inset inset--narrow">${img('role')}<figcaption>The role switcher shows the same system as any BU, or as procurement.</figcaption></figure>
      </div>
    </div>`,
  ),
)

// 17 · queue
pages.push(
  page(
    'O · Procurement',
    'The quote queue: only the exceptions',
    `<div class="demo">
      ${shot('queue', co('queue', 0, 1) + co('queue', 1, 2) + co('queue', 2, 3) + co('queue', 3, 4), 'frame--main')}
      <div class="demo__side">
        ${legend([
          '<b>This week</b>: requests in, priced without you, still needing a quote.',
          '<b>Sorted by due date</b> against your response promise. Overdue items stand out.',
          '<b>Request vs closest standard</b>, drawn to scale, with the differences in amber.',
          '<b>The facts</b>: quantity, need-by date, calculated urgency, artwork.',
        ])}
        <div class="mini">Below this: the quote form (supplier, unit price, tooling, lead time), a note to the requester, and <b>Add to the spec menu</b>.</div>
      </div>
    </div>`,
  ),
)

// 18 · spec menu
pages.push(
  page(
    'P · Spec menu',
    'The spec menu: what makes instant pricing possible',
    `<div class="demo">
      ${shot('specs', co('specs', 0, 1) + co('specs', 1, 2) + co('specs', 2, 3, 0.2, 0.6), 'frame--main')}
      <div class="demo__side">
        ${legend([
          '<b>Seven pack types</b>: pouches, flow-wrap film, folding cartons, rigid gift boxes, trays, labels, shippers.',
          '<b>Each standard</b> with its drawing, starting price, lead time and the BUs that use it.',
          '<b>Sample tag</b>: placeholder figures until the real rate cards are loaded.',
        ])}
        <figure class="inset">${img('spec_drawer')}<figcaption>Open a spec: price bands, supplier, lead time and usage. The Category Lead can edit the rate card.</figcaption></figure>
      </div>
    </div>`,
  ),
)

// 19 · dashboard
pages.push(
  page(
    'Q · Dashboard',
    'The objective, measured',
    `<div class="demo">
      ${shot('dash', co('dash', 0, 1) + co('dash', 1, 2) + co('dash', 2, 3) + co('dash', 3, 4), 'frame--main')}
      <div class="demo__side">
        ${legend([
          '<b>The headline</b>: change in procurement time spent quoting, over the last fortnight.',
          '<b>Hours per week</b> against the 15 h baseline and the target line.',
          '<b>Target tracker</b> for the “[X]% by [date]” in the brief, set in Setup.',
          '<b>Key figures</b>: requests, self-service rate, quote wait, urgent share, indicative spend.',
        ])}
        <div class="mini">Each request that needs a manual quote counts as about 45 minutes of procurement time. You can change this in Setup.</div>
      </div>
    </div>`,
  ),
)

// 20 · dashboard detail
pages.push(
  page(
    'R · Dashboard',
    'Volume, urgency, cycle time and what to standardise next',
    `<div class="g2 g2--even">
      <figure>${shot('dash_grid')}<figcaption>How requests were priced each week · self-service by BU, with quote wait before and after · urgency by BU · indicative spend by pack type.</figcaption></figure>
      <div>
        <figure>${shot('gaps')}<figcaption>Gaps in the spec menu: off-menu packs people keep asking for, ranked by how much quoting time they cost. One click adds one to the menu.</figcaption></figure>
        <div class="mini">Switch the whole dashboard between <b>snacking BUs</b>, <b>organised BUs</b> or <b>all four</b>. AAFB and Grand Mills act as the benchmark.</div>
      </div>
    </div>`,
  ),
)

// 21 · setup
pages.push(
  page(
    'S · Setup',
    'From sample data to real data',
    `<div class="g2 g2--even">
      <div>
        <figure>${shot('setup_targets')}<figcaption>Fill in the blanks from the brief. The dashboard tracks against them.</figcaption></figure>
        <figure>${shot('setup_erp')}<figcaption>PO line columns per ERP.</figcaption></figure>
      </div>
      <div>
        <figure>${shot('setup_rules')}<figcaption>Matching rules: how close counts as standard. The “Try it” slider shows the result live.</figcaption></figure>
        <div class="checklist">
          <b>The checklist, nine areas</b>
          <ol>
            <li>Business units and ERPs</li><li>Spec menu</li><li>Rate cards</li><li>Suppliers and lead times</li><li>Matching rules</li><li>Urgency rule</li><li>Procurement response time</li><li>Targets</li><li>ERP export</li>
          </ol>
        </div>
      </div>
    </div>`,
    { lede: 'Every section shows what’s there now, what’s needed to make it real, and a “Mark as confirmed” button.' },
  ),
)

// 22 · help & tour
pages.push(
  page(
    'T · Help',
    'Help on every page, a guided tour and a phone view',
    `<div class="g3">
      <figure>${shot('help', co('help', 0, 1) + co('help', 1, 2) + co('help', 2, 3))}<figcaption><b>The ? circle</b> next to every page title (or the ? key) explains the page: what it’s for, who uses it, where it sits in the flow (1), what you can do (2), and a tour from here (3).</figcaption></figure>
      <figure>${shot('tour')}<figcaption><b>The guided tour</b>: 19 steps that highlight each feature and click through the app for you, from the first request to Setup. Start it from the sidebar.</figcaption></figure>
      <figure class="phones"><div class="phone">${img('phone_req')}</div><div class="phone">${img('phone_dash')}</div><figcaption><b>Works on a phone</b>: requesters can raise a request from the warehouse floor.</figcaption></figure>
    </div>`,
  ),
)

// 23 · logic
pages.push(
  page(
    'U · How Keyline decides',
    'The rules behind the screen',
    `<div class="rules">
      ${[
        ['Matching', [['In register (standard)', 'Every size within ±2 mm of a standard spec, same material and options, print colours within the standard'], ['Close to standard', 'Sizes within 12%, at most two options different: a switch is offered'], ['Not on the menu', 'Anything further away: it goes to the quote queue with the closest standard attached']]],
        ['Price', [['Unit price', 'From the rate card band for the quantity ordered. Bigger orders fall into cheaper bands'], ['Total', 'Unit price × quantity, plus one-off tooling when the artwork is new'], ['Film', 'Flow-wrap is priced per kg and converted to a price per 1,000 packs']]],
        ['Lead time', [['Adds up', 'Artwork and proof (1 week if new) + production + freight'], ['Freight', 'About half a week from UAE suppliers, about 5 weeks by sea from Europe to Khalifa Port, including clearance']]],
        ['Urgency', [['Urgent', 'Needed before the earliest possible delivery'], ['Tight', 'Less than 7 days of buffer'], ['Planned', 'Everything else. Nobody picks urgency by hand']]],
        ['Time saved', [['Per manual quote', 'About 45 minutes of procurement time'], ['Baseline', '15 hours a week before Keyline, from the brief'], ['Headline', 'Average of the last two weeks against the baseline']]],
      ]
        .map(([h, rows]) => `<div class="rule"><div class="rule__h">${h}</div>${rows.map(([k, v]) => `<div class="rule__r"><b>${k}</b><span>${v}</span></div>`).join('')}</div>`)
        .join('')}
    </div>
    <p class="note">Every number on this page can be changed in Setup, and the whole app follows.</p>`,
    { zoom: 1.28 },
  ),
)

// 24 · sample vs real
pages.push(
  page(
    'V · About this prototype',
    'What’s real, what’s sample, and what comes later',
    `<div class="g3 g3--cards">
      <div class="card card--ok"><div class="card__h">Built on what you told us</div><ul><li>The four business units and which ones are snacking</li><li>The ERP each one uses: Infor, Epicor, SAP</li><li>Product ranges and brands</li><li>Imports from Europe by sea into Khalifa Port</li><li>The objective and the 15 h a week baseline from the brief</li></ul></div>
      <div class="card card--sample"><div class="card__h">Sample figures</div><ul><li>All 24 standard specs and their sizes</li><li>All prices, price bands and tooling costs</li><li>Suppliers A to E and their lead times</li><li>The ten weeks of request history behind the dashboard</li><li>Requester names</li></ul><p>Marked with a pink <span class="sample">Sample</span> tag in the app.</p></div>
      <div class="card card--later"><div class="card__h">Not in the prototype yet</div><ul><li>Company logins (e.g. Microsoft sign-in)</li><li>Email or Teams notifications</li><li>A shared database: today each viewer’s data stays in their own browser</li><li>Direct ERP integration: today it’s a PO-line file</li><li>A supplier portal</li></ul></div>
    </div>`,
    { lede: 'The point of the prototype is the mechanism. With your real specs and rate cards, the same screens run on your real data.', zoom: 1.3 },
  ),
)

// 25 · glossary
pages.push(
  page(
    'W · Glossary',
    'Words used in Keyline',
    `<div class="gloss">
      ${[
        ['Spec', 'The exact description of a pack: sizes, material, print, finish'],
        ['Spec menu', 'The list of standard packs agreed with suppliers'],
        ['Rate card', 'A supplier’s agreed price list for the standard packs'],
        ['Price band', 'A quantity range with its own unit price. Bigger orders are cheaper per unit'],
        ['MOQ', 'Minimum order quantity: the smallest order a supplier accepts'],
        ['Lead time', 'Time from order to delivery: artwork, production and freight'],
        ['Dieline', 'A printer’s flat technical drawing of a pack. Cuts are solid lines, folds are dashed'],
        ['In register', 'Printing term for layers lining up perfectly. In Keyline: matches a standard'],
        ['Tooling', 'One-off cost for new artwork: plates, cylinders, cutting dies'],
        ['Indicative price', 'Price from the rate card or a quote. The PO confirms it'],
        ['Self-service rate', 'Share of requests priced without procurement'],
        ['Cycle time', 'Time from request to price'],
        ['Response time (SLA)', 'How fast procurement promises to quote off-menu requests'],
        ['PO line', 'One line of a purchase order, in the format each ERP expects'],
      ]
        .map(([k, v]) => `<div class="gloss__r"><b>${k}</b><span>${v}</span></div>`)
        .join('')}
    </div>`,
    { zoom: 1.32 },
  ),
)

// 26 · next steps
pageNo++
pages.push(`<section class="page page--dark closing">
  <header class="ph"><span class="ph__sec">X · Next steps</span><span class="ph__brand">${reg(16, '#e8efeb')} Keyline</span></header>
  <h1 class="pt">From prototype to pilot</h1>
  <div class="next">
    ${[
      ['Share real data', 'A first set of standard specs and supplier rate cards, even 5 to 10 packs for Al Foah and BMB.'],
      ['Agree the rules', 'Size tolerance, the response time for off-menu requests, and the target % and date.'],
      ['Pilot with two BUs', 'Al Foah and BMB raise every packaging request through Keyline for a few weeks.'],
      ['Measure and decide', 'Compare quoting hours, self-service and urgency against the baseline, then decide on rollout.'],
    ]
      .map(([h, t], i) => `<div class="next__s"><span class="next__n">0${i + 1}</span><b>${h}</b><p>${t}</p></div>`)
      .join('')}
  </div>
  <div class="closing__link"><span>Try it yourself</span><b>keyline-packaging.vercel.app</b><span>Start with “Take the guided tour” in the sidebar.</span></div>
  <footer class="pf"><span>Keyline · Packaging request desk · prototype guide</span><span>${String(pageNo).padStart(2, '0')} / ${TOTAL}</span></footer>
</section>`)

/* ── stylesheet ──────────────────────────────────────── */
const css = `
@font-face { font-family: 'Archivo'; src: url('${FONT('@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2')}') format('woff2'); font-weight: 100 900; font-stretch: 62% 125%; }
@font-face { font-family: 'Plex Mono'; src: url('${FONT('@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2')}') format('woff2'); font-weight: 400; }
@font-face { font-family: 'Plex Mono'; src: url('${FONT('@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff2')}') format('woff2'); font-weight: 600; }
@page { size: 297mm 210mm; margin: 0; }
:root { --paper:#f2f3f0; --paper2:#e9ebe6; --card:#fff; --ink:#131719; --ink2:#4a5155; --ink3:#82898c; --rule:#dde0da; --mat:#1c362f; --mat2:#152a24; --matink:#e8efeb; --dl:#ff4f9c; --mag:#d6136e; --ok:#0f7a4c; --okw:#e3f4eb; --near:#8f5703; --nearw:#fbf0dc; --cyan:#0a6a87; --cyanw:#e0f2f8; --urg:#cf4426; --urgw:#fae6e1; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { font-family: 'Archivo', sans-serif; color: var(--ink); -webkit-print-color-adjust: exact; print-color-adjust: exact; font-size: 11.5px; line-height: 1.45; }
.mono, .ph__sec, .pf, .lede b.mono { font-family: 'Plex Mono', monospace; }
.page { position: relative; width: 297mm; height: 210mm; padding: 30px 44px 40px; background: var(--paper); overflow: hidden; page-break-after: always; break-after: page; display: flex; flex-direction: column; }
.page:last-child { page-break-after: auto; }
.ph { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; }
.ph__sec { font-size: 9.5px; letter-spacing: .1em; text-transform: uppercase; color: var(--mag); }
.ph__brand { display: inline-flex; align-items: center; gap: 7px; font-weight: 720; font-stretch: 125%; font-size: 12px; }
.pt { margin: 0 0 6px; font-size: 27px; line-height: 1.08; font-weight: 700; font-stretch: 125%; letter-spacing: -.02em; max-width: 30ch; }
.lede { margin: 2px 0 12px; font-size: 13px; color: var(--ink2); max-width: 92ch; }
.pb { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.pf { position: absolute; left: 44px; right: 44px; bottom: 16px; display: flex; justify-content: space-between; font-size: 8.5px; color: var(--ink3); letter-spacing: .04em; }
.note { margin: auto 0 0; font-size: 10px; color: var(--ink3); }
.av { display: inline-grid; place-items: center; width: 30px; height: 30px; border-radius: 8px; color: #fff; font-family: 'Plex Mono', monospace; font-size: 10.5px; font-weight: 600; flex: none; }
.tag { display: inline-flex; align-items: center; height: 19px; padding: 0 8px; border-radius: 99px; font-size: 9.5px; font-weight: 600; background: var(--paper2); color: var(--ink2); white-space: nowrap; }
.tag--bad { background: var(--urgw); color: var(--urg); } .tag--good { background: var(--okw); color: var(--ok); } .tag--near { background: var(--nearw); color: var(--near); } .tag--cyan { background: var(--cyanw); color: var(--cyan); }
.sample { display: inline-block; padding: 0 5px; border: 1px dashed var(--mag); border-radius: 3px; color: var(--mag); font-family: 'Plex Mono', monospace; font-size: 8.5px; text-transform: uppercase; letter-spacing: .06em; }

/* frames & callouts */
.frame { position: relative; border-radius: 10px; overflow: hidden; border: 1px solid var(--rule); background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.05), 0 14px 30px -18px rgba(0,0,0,.3); }
.frame img { display: block; width: 100%; height: auto; }
.co { position: absolute; transform: translate(-50%, -50%); width: 22px; height: 22px; border-radius: 50%; background: var(--dl); color: #2a0517; font-weight: 800; font-size: 11.5px; display: grid; place-items: center; box-shadow: 0 0 0 3px #fff, 0 4px 10px rgba(0,0,0,.35); }
figure { margin: 0; }
figcaption { margin-top: 6px; font-size: 10px; line-height: 1.4; color: var(--ink2); }
figcaption b { color: var(--ink); }
.legend { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.legend li { display: flex; gap: 9px; font-size: 11px; line-height: 1.4; color: var(--ink2); }
.legend b { color: var(--ink); }
.ln { flex: none; width: 19px; height: 19px; border-radius: 50%; background: var(--dl); color: #2a0517; font-size: 10px; font-weight: 800; display: grid; place-items: center; margin-top: -1px; }

.demo { display: grid; grid-template-columns: minmax(0, 1fr) 236px; gap: 20px; align-items: start; flex: 1; min-height: 0; }
.frame--main img { width: 100%; }
.demo__side { display: flex; flex-direction: column; gap: 12px; }
.demo__who { display: flex; align-items: center; gap: 9px; margin: 0; font-size: 11.5px; font-weight: 600; }
.demo__who .av { width: 24px; height: 24px; font-size: 9px; border-radius: 6px; }
.inset { margin-top: 2px; }
.inset img { display: block; width: 100%; border-radius: 8px; border: 1px solid var(--rule); }
.inset--narrow img { width: 70%; }
.mini { padding: 9px 11px; border-radius: 9px; background: var(--card); border: 1px solid var(--rule); font-size: 10.5px; color: var(--ink2); line-height: 1.45; }
.mini b { color: var(--ink); }

.g2 { display: grid; grid-template-columns: 1fr 1fr; gap: 22px; flex: 1; min-height: 0; }
.g2--wide { grid-template-columns: 1.25fr 1fr; }
.g2--even > div, .g2 > div { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.g3 { display: grid; grid-template-columns: 1.15fr 1.15fr .8fr; gap: 18px; }
.g3--cards { grid-template-columns: 1fr 1fr 1fr; }

/* cover */
.cover { background: var(--mat); color: var(--matink); padding: 0; display: block; }
.cover::before { content: ''; position: absolute; inset: 0; background-image: linear-gradient(rgba(232,239,235,.05) 1px, transparent 1px), linear-gradient(90deg, rgba(232,239,235,.05) 1px, transparent 1px), linear-gradient(rgba(232,239,235,.09) 1px, transparent 1px), linear-gradient(90deg, rgba(232,239,235,.09) 1px, transparent 1px); background-size: 12px 12px, 12px 12px, 60px 60px, 60px 60px; }
.cover__marks svg { position: absolute; }
.cover__marks svg:nth-child(1) { left: 26px; top: 26px; } .cover__marks svg:nth-child(2) { right: 26px; top: 26px; } .cover__marks svg:nth-child(3) { left: 26px; bottom: 26px; } .cover__marks svg:nth-child(4) { right: 26px; bottom: 26px; }
.cover__text { position: absolute; left: 70px; top: 80px; width: 460px; }
.cover__brand { display: flex; align-items: center; gap: 14px; font-size: 30px; font-weight: 740; font-stretch: 125%; }
.cover__kicker { margin-top: 8px; font-family: 'Plex Mono', monospace; font-size: 10px; letter-spacing: .14em; text-transform: uppercase; color: rgba(232,239,235,.6); }
.cover__title { margin: 56px 0 18px; font-size: 62px; line-height: .98; font-weight: 760; font-stretch: 125%; letter-spacing: -.035em; color: #fff; }
.cover__sub { font-size: 14px; line-height: 1.5; color: rgba(232,239,235,.78); max-width: 42ch; }
.cover__meta { display: flex; gap: 8px; margin-top: 22px; }
.cover__meta span { padding: 4px 10px; border-radius: 99px; border: 1px solid rgba(232,239,235,.22); font-family: 'Plex Mono', monospace; font-size: 9.5px; letter-spacing: .06em; text-transform: uppercase; }
.cover__visual { position: absolute; right: 60px; top: 52px; width: 400px; }
.cover__img { display: block; width: 100%; border-radius: 14px; box-shadow: 0 40px 80px -30px rgba(0,0,0,.7), 0 0 0 1px rgba(255,255,255,.08); }
.cover__bar { position: absolute; left: 70px; right: 70px; bottom: 34px; display: flex; align-items: center; gap: 4px; font-size: 9.5px; color: rgba(232,239,235,.55); }
.cover__bar i { width: 10px; height: 10px; border-radius: 1px; }
.cover__bar span { margin-left: 12px; }

/* contents */
.toc { columns: 2; column-gap: 46px; margin-top: 8px; }
.toc__row { display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px dashed var(--rule); break-inside: avoid; font-size: 13px; }
.toc__l { width: 18px; font-family: 'Plex Mono', monospace; font-size: 11px; color: var(--mag); font-weight: 600; }
.toc__dots { flex: 1; }
.toc__p { font-family: 'Plex Mono', monospace; font-size: 11px; color: var(--ink3); }

/* problem */
.bus { display: flex; flex-direction: column; gap: 8px; }
.bu { display: flex; align-items: center; gap: 12px; padding: 11px 13px; border-radius: 12px; background: #fff; border: 1px solid var(--rule); }
.bu__t { flex: 1; display: flex; flex-direction: column; } .bu__t b { font-size: 13px; } .bu__t span { font-size: 10.5px; color: var(--ink3); }
.erp { font-family: 'Plex Mono', monospace; font-size: 10.5px; color: var(--ink2); padding: 2px 7px; border-radius: 5px; background: var(--paper2); }
.callbox { margin-top: 4px; padding: 14px 16px; border-radius: 12px; background: var(--mat); color: var(--matink); }
.callbox__h { font-family: 'Plex Mono', monospace; font-size: 9.5px; letter-spacing: .1em; text-transform: uppercase; color: var(--dl); margin-bottom: 6px; }
.callbox p { margin: 0; font-size: 12.5px; line-height: 1.5; } .callbox b { color: #fff; }
.probs { display: flex; flex-direction: column; gap: 9px; }
.prob { display: flex; gap: 12px; padding: 11px 13px; border-radius: 12px; background: #fff; border: 1px solid var(--rule); }
.prob__n { flex: none; width: 24px; height: 24px; border-radius: 50%; background: var(--urgw); color: var(--urg); font-weight: 800; display: grid; place-items: center; font-size: 11px; }
.prob b { font-size: 12.5px; } .prob p { margin: 2px 0 0; font-size: 11px; color: var(--ink2); }
.impact { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; }
.impact > div { padding: 12px 14px; border-radius: 12px; border: 1px dashed var(--urg); background: rgba(207,68,38,.04); }
.impact b { display: block; font-size: 30px; font-weight: 760; font-stretch: 125%; letter-spacing: -.03em; line-height: 1; } .impact span { font-size: 10.5px; color: var(--ink2); }

/* idea */
.idea { display: grid; grid-template-columns: .9fr 1.4fr; gap: 26px; flex: 1; }
.analogy p { font-size: 13px; line-height: 1.55; color: var(--ink2); margin: 0 0 12px; } .analogy b { color: var(--ink); }
.analogy__map { display: flex; flex-direction: column; gap: 6px; margin-top: 6px; }
.analogy__map span { padding: 8px 11px; border-radius: 9px; background: #fff; border: 1px solid var(--rule); font-size: 11.5px; }
.flow { display: flex; flex-direction: column; gap: 10px; }
.flow__start { padding: 12px 15px; border-radius: 12px; background: var(--ink); color: #fff; display: flex; flex-direction: column; } .flow__start b { font-size: 14px; } .flow__start span { font-size: 10.5px; color: rgba(255,255,255,.65); }
.flow__arrow { align-self: center; font-family: 'Plex Mono', monospace; font-size: 9.5px; letter-spacing: .06em; text-transform: uppercase; color: var(--ink3); padding: 2px 0 2px 16px; border-left: 2px solid var(--rule); }
.flow__paths { display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px; }
.path { padding: 12px 13px; border-radius: 12px; background: #fff; border: 1px solid var(--rule); border-top: 4px solid; }
.path--ok { border-top-color: #33c286; } .path--near { border-top-color: #f0aa3c; } .path--cyan { border-top-color: #38bfe2; }
.path .dot { display: none; } .path b { font-size: 12.5px; } .path p { margin: 4px 0 0; font-size: 10.5px; color: var(--ink2); line-height: 1.45; }
.flow__erp { margin-top: 2px; padding: 11px 13px; border-radius: 12px; background: var(--paper2); font-size: 11px; color: var(--ink2); line-height: 1.5; } .flow__erp b { color: var(--ink); }

/* people */
.people { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; margin-top: 6px; }
.pc { padding: 16px 14px; border-radius: 14px; background: #fff; border: 1px solid var(--rule); display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
.pc .av { width: 42px; height: 42px; border-radius: 11px; font-size: 12px; margin-bottom: 6px; }
.pc__name { font-size: 15px; font-weight: 700; font-stretch: 112%; } .pc__role { font-size: 10.5px; color: var(--ink3); }
.pc p { margin: 8px 0 0; font-size: 11.5px; line-height: 1.45; color: var(--ink2); font-style: italic; }

/* persona */
.persona { display: grid; grid-template-columns: 330px minmax(0, 1fr); gap: 26px; flex: 1; min-height: 0; }
.persona__text { display: flex; flex-direction: column; gap: 9px; }
.persona__id { display: flex; align-items: center; gap: 12px; }
.persona__id .av { width: 48px; height: 48px; border-radius: 12px; font-size: 13px; }
.persona__name { font-size: 24px; font-weight: 720; font-stretch: 125%; letter-spacing: -.02em; line-height: 1.05; }
.persona__role { font-size: 11px; color: var(--ink3); margin-top: 3px; }
.tags { display: flex; gap: 6px; }
.persona__unit { margin: 0; font-size: 11.5px; color: var(--ink2); line-height: 1.5; }
blockquote { margin: 2px 0; padding: 10px 13px; border-left: 3px solid var(--dl); background: #fff; border-radius: 0 10px 10px 0; font-size: 13px; font-style: italic; line-height: 1.4; }
.ba { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.ba__col { padding: 10px 11px; border-radius: 11px; background: #fff; border: 1px solid var(--rule); }
.ba__col--before { border-top: 3px solid var(--urg); } .ba__col--after { border-top: 3px solid #33c286; }
.ba__h { font-family: 'Plex Mono', monospace; font-size: 9px; letter-spacing: .08em; text-transform: uppercase; color: var(--ink3); margin-bottom: 5px; }
.ba ul { margin: 0; padding-left: 14px; display: flex; flex-direction: column; gap: 5px; } .ba li { font-size: 10.5px; line-height: 1.4; color: var(--ink2); }
.uses { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; font-size: 10px; color: var(--ink3); }
.uses b { padding: 2px 8px; border-radius: 6px; background: var(--ink); color: #fff; font-size: 10px; font-weight: 600; }
.persona__shot { min-width: 0; display: flex; flex-direction: column; }
.persona__shot .frame { max-height: 430px; }
.persona__shot .frame img { width: 100%; height: 100%; object-fit: cover; object-position: top left; }
.frame--tall { width: 330px; align-self: center; }
.frame--fit { align-self: flex-start; max-height: none !important; }
.persona__shot .frame--fit img { height: 470px; width: auto; max-width: 100%; object-fit: contain; }
.pb--center { justify-content: center; }
.inset img { max-height: 210px; width: auto; max-width: 100%; }

/* steps */
.steps { display: flex; flex-direction: column; gap: 8px; margin: 10px 0 12px; }
.steps > div { padding: 9px 12px; border-radius: 10px; background: #fff; border: 1px solid var(--rule); display: flex; flex-direction: column; }
.steps b { font-size: 12px; } .steps span { font-size: 10.5px; color: var(--ink2); }

/* setup */
.checklist { padding: 12px 14px; border-radius: 12px; background: #fff; border: 1px solid var(--rule); font-size: 12px; }
.checklist ol { margin: 6px 0 0; padding-left: 18px; columns: 2; font-size: 11px; color: var(--ink2); } .checklist li { margin: 2px 0; }

/* help & phones */
.phones { display: flex; flex-wrap: wrap; gap: 10px; align-content: flex-start; }
.phone { width: calc(50% - 5px); padding: 5px; border-radius: 22px; background: #131719; }
.phone img { display: block; width: 100%; border-radius: 17px; }
.phones figcaption { width: 100%; }

/* rules */
.rules { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; margin-bottom: 14px; }
.rule { border-radius: 12px; background: #fff; border: 1px solid var(--rule); overflow: hidden; }
.rule__h { padding: 9px 12px; background: var(--mat); color: var(--matink); font-size: 12.5px; font-weight: 700; font-stretch: 112%; }
.rule__r { padding: 9px 12px; border-top: 1px solid var(--rule); display: flex; flex-direction: column; gap: 2px; }
.rule__r b { font-size: 11px; } .rule__r span { font-size: 10.5px; color: var(--ink2); line-height: 1.4; }

/* cards */
.card { padding: 16px 18px; border-radius: 14px; background: #fff; border: 1px solid var(--rule); }
.card--ok { border-top: 4px solid #33c286; } .card--sample { border-top: 4px solid var(--dl); } .card--later { border-top: 4px solid var(--ink3); }
.card__h { font-size: 14px; font-weight: 700; font-stretch: 112%; margin-bottom: 8px; }
.card ul { margin: 0; padding-left: 16px; display: flex; flex-direction: column; gap: 6px; font-size: 11.5px; color: var(--ink2); line-height: 1.4; }
.card p { font-size: 10.5px; color: var(--ink3); margin: 10px 0 0; }

/* glossary */
.gloss { display: grid; grid-template-columns: 1fr 1fr; column-gap: 34px; }
.gloss__r { display: grid; grid-template-columns: 130px 1fr; gap: 12px; padding: 8px 0; border-bottom: 1px dashed var(--rule); }
.gloss__r b { font-size: 12px; } .gloss__r span { font-size: 11.5px; color: var(--ink2); line-height: 1.4; }

/* closing */
.page--dark { background: var(--mat); color: var(--matink); }
.page--dark .ph__sec { color: var(--dl); } .page--dark .pf { color: rgba(232,239,235,.45); } .page--dark .pt { color: #fff; }
.next { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-top: 18px; }
.next__s { padding: 16px; border-radius: 14px; background: rgba(232,239,235,.06); border: 1px solid rgba(232,239,235,.14); display: flex; flex-direction: column; gap: 8px; }
.next__n { font-family: 'Plex Mono', monospace; font-size: 11px; color: var(--dl); }
.next__s b { font-size: 16px; font-stretch: 112%; color: #fff; } .next__s p { margin: 0; font-size: 11.5px; line-height: 1.5; color: rgba(232,239,235,.72); }
.closing__link { margin-top: auto; margin-bottom: 30px; display: flex; flex-direction: column; gap: 4px; padding: 18px 20px; border-radius: 14px; background: var(--dl); color: #2a0517; width: 420px; }
.closing__link span { font-size: 11px; } .closing__link b { font-size: 22px; font-weight: 760; font-stretch: 112%; letter-spacing: -.01em; }
`

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Keyline · How it works, A to Z</title><style>${css}</style></head><body>${pages.join('\n')}</body></html>`
fs.writeFileSync(path.join(DIR, 'guide.html'), html)

;(async () => {
  const b = await chromium.launch()
  const p = await b.newPage()
  await p.goto('file://' + path.join(DIR, 'guide.html'), { waitUntil: 'load' })
  await p.evaluate(() => document.fonts.ready)
  await p.waitForTimeout(400)
  const out = path.join(ROOT, 'docs', 'Keyline-Guide.pdf')
  await p.pdf({ path: out, width: '297mm', height: '210mm', printBackground: true, preferCSSPageSize: true })
  // page previews for review
  await p.setViewportSize({ width: 1123, height: 794 })
  const n = await p.$$eval('.page', (els) => els.length)
  fs.mkdirSync(path.join(DIR, 'preview'), { recursive: true })
  const els = await p.$$('.page')
  for (let i = 0; i < els.length; i++) await els[i].screenshot({ path: path.join(DIR, 'preview', `p${String(i + 1).padStart(2, '0')}.png`) })
  await b.close()
  console.log('pages', n, '→', out, (fs.statSync(out).size / 1e6).toFixed(1) + ' MB')
})()
