# Changelog

## Workspace UI overhaul, document inbox and persistent sessions — 2026-12-02

- Removed the extra shop/admin workspace header bar and integrated the shop Uploads open/paused toggle cleanly into the top bar.
- Made the desktop left sidebar full-height (`100dvh` flex layout) with fixed navigation, independently scrolling content, and a non-overlapping 5-tab mobile bottom bar with More menu for both shop and admin views.
- Reorganized the shopkeeper customer documents inbox with newest-first ordering, search across name/code/phone/filename, sort toggle, Auto-delete timer dropdown (3 min, 5 min, 10 min, 15 min, 30 min, 1 hour, or shop default), category color badges, clickable phone links, and aligned Print / Delete / Download actions (removing redundant Preview and Clear files buttons).
- Extended shopkeeper session persistence to 90 days with automatic sliding refresh so active shopkeepers do not need to sign in daily, while preserving immediate session invalidation on status/password changes.
- Fixed login field spacing, `.narrow` utility/onboarding widths, mobile customer upload dock overlap, inline form baseline alignment, and Hindi localization across History and Help pages.

## In-page previews and full-height navigation — 2026-12-01

- Print and Preview now open a dismissible modal in the current dashboard, with focus restoration, Escape handling and download fallback.
- Desktop shop and administrator sidebars fill the available screen height, with separate content scrolling.
- Added `deploy/update.sh --force` to rebuild a release when code was already pulled separately.

## Supplied Print Hub logo — 2026-12-01

- Used the supplied logo artwork in the shared header, footer and social preview, with responsive sizing and cached image optimization.

## Professional interface refresh — 2026-11-30

- Added a cohesive purple visual system, richer empty states and real inbox summaries calculated from already loaded files.
- Refined customer upload surfaces, file icons, platform overview and landing page; added a desktop sign-in introduction.
- Preserved the simple mobile upload flow, fixed Send action and responsive footer without adding dependencies or database queries.

## Print Hub branding and workspace polish — 2026-11-30

- Renamed platform branding to Print Hub, including browser titles, installed app name and deployment screens.
- Reworked the mobile footer so its links remain aligned and accessible above the upload action bar.
- Simplified the shop workspace with consistent sharing actions, file controls, spacing and five mobile navigation items with a More menu.

## Responsive layouts and direct printing — 2026-11-30

- Kept customer Send files controls visible at the bottom of the screen and bounded the selected file list on phones.
- Improved desktop space usage, mobile sizing and administrator overview layout; health warnings now check the active scheduler.
- Added protected Print and Preview views for images and PDFs, automatic print requests and a manual browser fallback.

## Unreleased

- Replaced payment and print-status workflows with a full-width light file inbox for customers, shopkeepers and administrators.
- Customers upload original files with optional name/phone; shops open, download and clear files. Removed print options, pricing, earnings, paid status and customer tracking streams.
- Removed server document conversion, thumbnails, merged PDFs, LibreOffice, PDF.js, canvas, charts, animations and UI font downloads. Office files download for local printing.
- Replaced frequent live-query polling with PostgreSQL notifications, bounded database pools and visibility-aware streams.
- Added an inbox index, minute-by-minute bounded retention cleanup, leaner production resource caps and a non-destructive upgrade from the former conversion worker.
- Updated integration/browser tests and operational instructions for the simplified flow.

## 1.0.0

- Added email credentials, optional Google onboarding, one-shop ownership, status gates and the administration console.
- Added staged document upload, private file delivery, Postgres-backed processing, live order tracking, print layouts, QR posters and customer-document retention.
- Added English and Hindi public pages, shop workspaces, history, CSV export and cash/UPI recording.
- Added single-EC2 deployment, scheduler, backup and restore tooling, and browser and command-line test suites.
- Orders use integer paise. Prices apply to printed sides. Routine snapshots omit ephemeral document records and preserve order metadata.
