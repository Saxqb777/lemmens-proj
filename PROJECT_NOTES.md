# Project notes — Keyline (packaging intake prototype)

Shared memory for future chats. Read this first.

## The client brief (summary)

- Client: packaging category lead, procurement, at Agthia (UAE).
- Supports **4 UAE business units**:
  - **Al Foah** — dates — snacking — ERP **Infor**
  - **BMB** — nuts, confectionery, premium sweets — snacking — ERP **Epicor** (item master brands seen: Al Rifai, Kottouf, Arabic sweets, crêpe dentelle, chocolate pretzel box)
  - **AAFB** (Al Ain Food & Beverages) — water, juice, dairy, food — organised — ERP **SAP**
  - **Grand Mills** — flour & animal feed — organised — ERP **SAP**
- Problem: snacking BUs request via informal channels, missing specs, no lead time, mostly "urgent". No shared spec reference → rate cards can't be used → every request quoted manually.
- Impact: ~15 h/week of category-lead time on transactional quoting; urgent buys weaken leverage; no visibility of demand, cycle time or spend.
- Objective: structured intake + spec-based pricing. Users get indicative price for standard specs without procurement. Procurement time per request drops by **[X]% by [date]** (blanks: editable in Configuration → Targets).
- Required tool features: single intake with mandatory fields + ticket tracking; match to standard spec menu; auto indicative price + lead time; route only non-standard to procurement; report volume, urgency, cycle time, self-service rate.
- Freight context: some inputs are EU-sourced by sea (e.g. Le Havre → Khalifa Port).

## Decisions made

- Build a **web-app demo/prototype** with **sample data** (no real specs/prices available).
- Purpose: show her visually, get her feedback, then iterate.
- Neutral branding (product name **Keyline**), not Agthia branding.
- Real data is entered by her on the **Configuration** page, typed in or via the Excel workbook. Configuration is the single source of truth and the package that migrates to production.
- Delivery: hosted link (Vercel) + screen share using `DEMO_SCRIPT.md`.
- User preferences: keep answers simple and in bullets; **never implement without full final confirmation**.

## What's built

- Stack: Vite + React + TypeScript, Zustand (localStorage), Motion, cmdk. No backend.
- Screens: New request · Ticket · My/All requests · Quote queue · Spec menu · Dashboard · Configuration. ⌘K command palette. Role switcher (4 BU requesters + Category Lead).
- Signature: live "dieline" drawing on a cutting mat; registration marks lock green when "in register" with a standard spec; draggable handles snap to standard sizes.
- Match engine (`src/lib/engine.ts`): standard (within ±tol mm, same options) / near (within %, ≤2 option changes → offer switch) / custom (→ procurement).
- Urgency is computed, never chosen: need-by vs earliest delivery (production + freight + artwork).
- Sample data: 24 specs, 5 generic suppliers (A–E), ~280 seeded tickets over 10 weeks (`src/data/`).
- ERP export: CSV PO line per BU's ERP format (`src/lib/erp.ts`).
- Help: "?" circle next to every page title (and `?` key) opens a page explainer (`src/components/guide/content.ts`).
- Guided tour: 19-step floating spotlight tour that drives the app (`src/components/guide/steps.ts`), launched from the sidebar, ⌘K, help modal, or the first-visit invite.
- **Configuration (src/pages/Config.tsx)**: 9 areas (business units & requesters, suppliers, materials & options, spec menu, rate cards, matching rules, lead time & urgency, procurement service, targets). Each: edit in app (save/discard), per-area Excel template, per-area upload. Full workbook download/upload. Uploads are validated row by row (src/lib/configExcel.ts), previewed as a diff, merged or replaced, logged, undoable. All pages read config from the store (useBUs/useBUMap/usePackType).
- Live link: https://keyline-packaging.vercel.app (Vercel project `keyline-packaging`, deployed from branch `claude/happy-albattani-fyc600`).

## Open questions for her

- Real spec list + rate cards, tolerances, SLA, target % and date, ERP field mapping, who can request.

## Possible next steps (after her feedback)

- Real data import (Excel rate cards), logins, email/Teams notifications, supplier portal, Microsoft 365 version if IT prefers.
