# Saha Planı

**A browser-based football tactics board for recreational and amateur teams.** Build a lineup, show where players should move, and share a match plan for any format from 5v5 to 11v11.

[**Open the tactics board →**](https://sahaplanionline.vercel.app/) · [Plan a match](#plan-a-match) · [Run locally](#run-locally)

[![Desktop tactics board showing a 7v7 lineup in a 2-3-1 formation, three attacking arrows, two defensive zones, and a marking assignment](docs/images/tactics-board-desktop.webp)](https://sahaplanionline.vercel.app/)

*Example 7v7 match plan with a 2-3-1 formation, runs down both wings, two defensive zones, and a central marking assignment.*

## Plan a match

1. **Set the lineup.** Choose any format from 5v5 to 11v11 and pick a formation for each team, or save your own with **＋**. Edit names, shirt numbers, and positions under **Bizim takım** (Your team) or **Rakip** (Opponent), then drag players into place. Goalkeepers stay fixed in goal; tap one to substitute.
2. **Show the tactics.** Use **Ok** (Arrow) for runs, passes, and shots, **Alan** (Zone) for zonal defending, **Eşleştir** (Mark) for player-to-player assignments, or **Serbest** (Freehand) to sketch directly on the pitch. **Düzenle** (Edit) moves, resizes, recolors, and labels drawings.
3. **Animate it.** Add frames with **＋ Kare** below the pitch, move players in each one, and select **Oynat** (Play).
4. **Share the plan.** Add match details and notes, then select **Paylaş** (Share) to send a PNG or an editable link. The link contains the whole plan, including player names and notes; nothing is uploaded to a server.

**Taktiklerim** (My tactics, the ☰ button) holds multiple plans and ready-made templates for corners, free kicks, pressing, build-up, and counterattacks.

### Mobile view

<img src="docs/images/tactics-board-mobile.webp" alt="The same 7v7 match plan in the mobile layout, with the drawing toolbar above the pitch" width="320">

The mobile layout puts the pitch and drawing tools first, with the roster and tactical notes below. Tap a player marker to bring on a substitute. The incoming player keeps the outgoing player's position and marking assignment.

The interface is in Turkish. Select **Yardım** (Help) to reopen the guided tour.

## Save and transfer plans

Changes are saved automatically in the current browser using `localStorage`. No account is required. In **Ayarlar** (Settings), export one plan or all of them as JSON. Restored plans are added to the list without replacing existing ones, and backups from earlier versions still work.

After the first visit, the board also opens offline and can be installed to the home screen.

## Run locally

Saha Planı is built with HTML, CSS, and vanilla JavaScript. It runs on any static file server without a build step or backend. To start it using Node.js and npm:

```bash
git clone https://github.com/berksemerci/sahaplani.online.git
cd sahaplani.online
npx serve .
```

Open the local URL printed in the terminal. The app uses JavaScript modules, so opening `index.html` directly from disk does not work.

Run the tests with `npm test` (Node.js 22 or later, no dependencies to install).

| File | Purpose |
| --- | --- |
| [`index.html`](index.html) | Board layout and interface |
| [`app.js`](app.js) | Interface and pitch interactions |
| [`js/core.js`](js/core.js) | Tactics logic: formations, frames, validation, share links |
| [`js/store.js`](js/store.js), [`js/export.js`](js/export.js), [`js/templates.js`](js/templates.js), [`js/tour.js`](js/tour.js) | Storage, PNG export, templates, guided tour |
| [`sw.js`](sw.js) | Offline support; add new files to its `SHELL` list |
| [`styles.css`](styles.css), [`features.css`](features.css), and [`responsive.css`](responsive.css) | Styling and responsive layouts |
| [`vercel.json`](vercel.json) | Deployment routing and response headers |

### Deploy to Vercel

Import the repository into Vercel, select **Other** as the framework preset, and serve the repository root with no build command. Set the production branch to `main`.

## License

This project was developed for private use. Copying, redistribution, and commercial use require permission.
