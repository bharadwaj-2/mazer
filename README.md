# Selvedge · Garment booking desk

A customized Mazer dashboard for a fictional laundry counter in Bhanugudi, Kakinada. Staff can receive garments, see what is in care, and confirm collection from one booking ticket.

![Selvedge overview with daily intake, booked value, a seven-day chart and the pickup queue](docs/overview.webp)

## Run the desk

Use Node.js 18 or newer with npm. The assessment includes its runtime assets, so it can run offline after cloning. From a terminal:

```sh
git clone https://github.com/bharadwaj-2/mazer.git
cd mazer
npm start
```

Open **http://127.0.0.1:8000/**. The start command builds the desk and serves it on your machine. If you have Node without npm, run `node scripts/serve-desk.mjs`. To serve the static dashboard from another host, run `npm run build:desk` and copy the contents of `dist/desk/` to the desired directory. Serve it over HTTP so the browser can load the JavaScript modules and JSON.

## Try one booking

1. Open **New booking**. Select **Dry cleaning**, enter three garments, a customer name and a pickup date. The quote is **₹540**.
2. Create the booking. It opens the register, where you can find the new ticket by number or customer name.
3. Open the ticket and choose **Start care**, then reopen it and choose **Mark ready**. It now appears in the pickup list.
4. Use **Mark collected** on the pickup ticket. It leaves the pickup list and stays in the register as **Collected**. Reload the page to confirm the change persists.

## How Mazer was adapted

| Upstream component | Change in this fork |
| --- | --- |
| Sidebar and main content layout | The assessment entry point adapts Mazer’s `#app`, `#sidebar`, `.sidebar-wrapper`, menu and `#main` layout. Four purpose-specific views replace the template navigation. A Bootstrap offcanvas drawer provides mobile navigation. |
| Profile statistics and example chart | Bootstrap grid cards now calculate the desk’s intake, in-care orders, ready orders and booked value. The seven-day chart supports two periods and exposes daily counts to screen readers. |
| Generic tables and forms | A searchable, status-filtered register and an earliest-pickup-first queue share the same booking tickets. Bootstrap modals handle intake and status changes. On phones the table prioritizes ticket, customer and status. All fields remain available in the ticket. |
| Visual theme | A burgundy-and-cream palette, a woven mark and serif display type distinguish the counter. The page uses Mazer’s compiled Bootstrap 5.3.3 CSS, Bootstrap Icons, and Bootstrap’s JavaScript for dialogs and the navigation drawer. |

The domain draws on KeshavSoft’s garment booking and laundry-management projects. Its npm packages also show an emphasis on reusable UI and CRUD scaffolding. The booking data, branding and interface in this fork are original sample material. [LaundryPOS](https://github.com/keshavsoft/LaundryPOS) · [LaundryRun](https://github.com/keshavsoft/LaundryRun) · [npm packages](https://www.npmjs.com/~keshavsoft)

## Data and logic

- **Source.** `src/assets/desk/data.json` holds 77 fictional bookings, the counter, three service rates and a fixed desk date of 11 December 2026. The fixed date makes the charts reproducible whenever a reviewer opens the project.
- **Loading.** `app.js` fetches the JSON once per load. `model.js` validates identifiers, dates, quantities, statuses and service references before the UI renders. A failed feed offers a retry. Empty queues and unmatched searches have explicit empty states.
- **Totals.** New bookings and booked value use the desk date. Booked value sums garment count × service rate. In-care and ready counts include all outstanding tickets in those states. The chart groups intake by calendar day, including zero-volume days.
- **Persistence.** New and updated tickets are stored in this browser’s `localStorage`, scoped to the counter and sample date. Other tabs at the same origin receive updates. If storage is unavailable, a notice identifies session-only changes. To see the original fixture again, use a fresh browser profile or clear this demo’s site data.
- **Files.** `src/index.html` is the page shell. `src/assets/desk/desk.css` holds the theme and responsive rules. `model.js` contains the data rules, while `app.js` handles navigation, rendering, forms and storage. The original Mazer demo pages and Vite tooling are also included.

## Verification

Run `npm run test:desk` for the five model tests. They cover the initial dashboard totals, zero-volume days, filtering, invalid data, date boundaries, sorting and lifecycle transitions. On a fresh load the overview shows **7** new bookings, **7** in care, **12** ready for pickup and **₹1,835** in booked value. The last seven days contain **47** bookings.

The assessment was also exercised in Chromium at desktop and phone widths. Checks covered mobile navigation, creating and pricing a ticket, persistence after reload, all three status transitions, search, filtering, pagination and recovery from an invalid JSON response.

## Upstream and licenses

Based on [Mazer at commit 6ea47ab](https://github.com/zuramai/mazer/tree/6ea47abbd5bd60e28b98164e52ada52776e36aca), by Saugi and contributors. Mazer’s [MIT license](LICENSE) is included. The compiled Mazer stylesheet and icon font come from its [official demo build](https://github.com/zuramai/mazer/tree/82f55fb2510d534d03136d92c9a17711a111267a/demo/assets/compiled). Bootstrap 5.3.3, Bootstrap Icons and Nunito notices are in [the vendor notices directory](src/assets/desk/vendor/).

