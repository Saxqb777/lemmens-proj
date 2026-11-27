# Keyline — packaging request desk (prototype)

Structured packaging intake with spec-based instant pricing, built as a clickable prototype.

- **New request** — mandatory fields, live technical drawing, instant price when it matches the spec menu
- **Close to standard** — shows the difference and offers a one-click switch
- **Quote queue** — only non-standard requests reach procurement
- **Dashboard** — volume, urgency, cycle time, self-service rate, quoting hours vs target
- **Configuration** — the system's settings: business units, suppliers, materials, packs, prices, rules and targets. Edit in the app or via an Excel workbook (download → fill → upload, checked row by row)

All data is sample data, stored in the browser. Use **Configuration → Reset whole demo** to start fresh.

## Run locally

```bash
npm install
```

```bash
npm run dev
```

## Docs

- `DEMO_SCRIPT.md` — 5-minute screen-share walkthrough
- `PROJECT_NOTES.md` — brief, decisions and context
