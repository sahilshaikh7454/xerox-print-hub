# Changelog

## Unreleased

- Switched public pages, customer uploads, shop dashboards and admin screens to a consistent light theme with white cards and blue actions. Saved dark preferences no longer override the light design.
- Simplified sign-in and shop creation into a single centred form, with Google sign-in shown only when configured.
- Added visible shared print settings, readable per-file settings and Edit buttons, with advanced settings under More options. Shared changes apply to current files and become defaults for subsequent uploads.
- Simplified the shop queue into New orders, Printing and Ready tabs on all screen sizes; retained live updates, order actions and English/Hindi support.

## 1.0.0

- Added email credentials, optional Google onboarding, one-shop ownership, status gates and the administration console.
- Added staged document upload, private file delivery, Postgres-backed processing, live order tracking, print layouts, QR posters and customer-document retention.
- Added English and Hindi public pages, shop workspaces, history, CSV export and cash/UPI recording.
- Added single-EC2 deployment, scheduler, backup and restore tooling, and browser and command-line test suites.
- Orders use integer paise. Prices apply to printed sides. Routine snapshots omit ephemeral document records and preserve order metadata.
