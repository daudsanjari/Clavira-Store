# Clavira Stockbook
A small, local-first inventory and profit ledger for independent retailers, print shops and other microbusinesses. The goal is to make stock, sales and outstanding payments understandable without requiring a server, account or paid subscription.

## Run
Download or clone this repository, then **open `index.html` in a modern browser**. The release file contains all CSS and JavaScript, so it works offline without installing dependencies. Start with an empty ledger. Select a currency under Backup before entering products. Keep using the same browser profile and location for the app.

### Typical workflow
1. Add each product variant (size/colour) with a unique SKU and reorder threshold.
2. Record received quantities and their actual unit purchase cost.
3. Record a sale, including quantity, selling price and any payment already received.
4. Record later receipts under Sales & payments. They reduce the order balance without counting as new revenue.
5. Record paid operating expenses separately. Use a write-off for damaged inventory.
6. Download JSON backups frequently; use CSV for reviewing stock and sales in a spreadsheet.

### Accounting conventions
- Amounts are stored as integer minor units to avoid floating-point currency errors.
- Inventory costs use moving weighted average. A sale allocates the available inventory value proportionally; the final unit consumes the exact rounding remainder.
- Gross profit is revenue less the cost of sold inventory. Net profit subtracts operating expenses and inventory write-offs. Receipts are tracked separately; collecting a debt does not increase profit.
- Cash movement is receipts minus stock purchases and paid expenses. It is **not** a bank balance, and excludes other capital movements.
- Events are processed in entry order. Dates identify transactions, but backdating does not recompute historical inventory cost in date order.
- Stock cannot go negative; payments cannot exceed a sale balance. Backups are validated by replaying the full ledger before replacing saved data.
- All totals currently cover the entire ledger, not individual reporting periods. This is a basic operational tool, not certified accounting, tax, payroll, invoicing, or multi-user software.

## Privacy and backup limitations
The browser stores the ledger in local storage. There are no external requests, analytics, hosted database, or login. Local storage is not encrypted by this app and can be cleared or evicted by the browser; keep backups in a secure location. JSON and CSV exports contain what you enter, so do not publicly share them if they contain business information. The repository has no real customer records, payment credentials or production data. Browser file-origin storage behaviour may vary; if storage is unavailable, use a local static server. Cooperating tabs on the same origin use Web Locks when supported to serialize saves and reject stale snapshots. Storage events refresh the displayed ledger; a rejected save keeps your input for review. If writes fail (for example, storage is full), fix the storage problem and retry the same form. If storage becomes unreadable, use **Retry browser storage** to refresh without resetting your form. Browsers without Web Locks only have best-effort freshness checks, which cannot prevent every simultaneous-write race. Use one editing tab, especially on file origins or older browsers. Do not mix this version with older tabs that do not use the same lock.

## Develop and contribute
The source is intentionally dependency-free. Node.js 20 or newer is enough to rebuild and run the ledger tests.

```sh
node build.cjs
node --test *.test.cjs
```

- `ledger.js`: deterministic validation, inventory and financial calculations.
- `persistence.js`: validated snapshot freshness checks and coordinated storage writes.
- `app.js`: browser UI, local persistence and backup/export.
- `page.html`: responsive accessible layout.
- `index.html`: generated standalone release file; edit the source files before rebuilding.

### Optional real-browser smoke test
Serve this directory on a **fresh, dedicated** localhost port (for example, `python -m http.server 8765 --bind 127.0.0.1`), then open `http://127.0.0.1:8765/browser-smoke.html`. Use the three buttons to open two tabs and run synthetic tests. The harness refuses to run if a ledger already exists, and clears its own test ledger when finished. It covers live storage-event refresh, queued concurrent writes, stale backup restore, and simulated storage failures. It requires a browser with native Web Locks.

Please report a reproducible issue or open a pull request. Use synthetic data in bug reports. Useful next contributions: monthly period summaries, multi-currency support without mixing values, returns, audit-safe corrections, and accessible translations.

## License
MIT. See [LICENSE](LICENSE).
