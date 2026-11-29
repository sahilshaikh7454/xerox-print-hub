1. Role and goal
You are a senior full-stack engineer and product designer. Build, end to end, a production-ready multi-tenant web platform called Xerox Print Hub for Indian xerox / photocopy / print shops.
How it works: every shopkeeper signs up (email or Google), gets a unique customer link <configured-domain>/<shop-slug> and an auto-generated printable QR poster. Customers scan the QR at the shop, upload documents from their phone with no login, and the files land in that shop's live queue. The shopkeeper previews and prints them directly from the dashboard. A super admin controls every shop: approve, activate, deactivate, suspend, set expiry.
Priority order: (1) every feature fully working, (2) security and privacy of customer documents, (3) best-in-class modern UI, (4) clean maintainable code. No placeholders, no TODOs, no fake data in real code paths, no lorem ipsum.
2. Reference and originality
Functional reference: https://bgrade.in/login.php?role=shopkeeper (Print Hub for shopkeepers). Match what it does: one sign-in page with Google one-click plus email/password, a Sign In / Create Account switch, signup fields (full name, shop / print hub name, unique shop link with live preview like bgrade.in/parwez, email, password, optional phone), and an automatic personal shop URL plus QR poster after signup. Do NOT copy its visual design, copy text, branding, code or assets. The UI must look completely different and far more polished (see section 8).
3. Tech stack (default; keep unless something is clearly better)
• Next.js (App Router, output: 'standalone') + TypeScript strict, Tailwind CSS, shadcn/ui as a base but fully re-themed (see section 8), Framer Motion, Lucide icons, Recharts. Fonts self-hosted through next/font (no calls to Google Fonts).
• PostgreSQL 16 + Prisma. Migrations are committed to the repo and applied with prisma migrate deploy (never db push, never migrate dev in production).
• Auth.js (NextAuth): Google provider + Credentials (email or username + password, argon2 or bcrypt).
• File storage: a StorageDriver interface with a LOCAL DISK driver as the default (Docker volume /data/uploads on the EC2 EBS disk) and an optional S3 driver switched by env. Files are never served directly by the web server; only through authenticated, signed, expiring app routes.
• Background jobs and queue: Postgres-backed (job table, FOR UPDATE SKIP LOCKED). Live updates: Postgres LISTEN/NOTIFY feeding Server-Sent Events. Rate limiting and lockouts: Postgres or in-process LRU. NO Redis, NO managed services, NO third-party SaaS needed to boot.
• Reverse proxy and TLS: Caddy with automatic Let's Encrypt HTTPS.
• Validation: zod everywhere (client, server and env at boot), typed service layer.
• PDF/image handling: pdf-lib (page ranges, merging, image-to-PDF), pdfjs-dist (thumbnails and page count), sharp, LibreOffice headless in the worker container to convert DOC/DOCX/PPT/PPTX/XLS/XLSX to PDF (with Noto Sans Devanagari and Liberation fonts installed).
• QR + poster: qrcode package plus server-side PDF/PNG generation.
• i18n: English + Hindi (next-intl), language toggle on every public page.
• Logging: pino structured JSON logs.
• Tests: Vitest (unit), Playwright (E2E for key flows).
• Optional integrations (Google login, SMTP, Turnstile, S3 backup sync) must never block startup. When their env vars are empty the related UI is hidden or replaced by a clear admin warning.
4. Roles
• SUPER_ADMIN: platform owner. Seeded from env (ADMIN_EMAIL, ADMIN_PASSWORD). Logs in at /login?role=admin.
• SHOPKEEPER: one account owns exactly one shop.
• CUSTOMER: no account. Identified only by an order.
Every query that touches shop data must be scoped by shopId from the session. Enforce RBAC in middleware and again inside every service function.
5. Features in detail
5.1 Auth and onboarding
• /login with role query (shopkeeper default, admin): tabs Sign In / Create Account, Google button, forgot password (emailed reset link with expiring single-use token), show/hide password, inline errors.
• Create Account fields: full name, shop name, shop link (slug), email, password, phone (optional). Slug rules: lowercase a-z, 0-9, hyphen, 3 to 30 chars, live availability check (debounced) with a preview line <configured-domain>/<slug>, reserved words blocked (admin, api, login, signup, dashboard, track, privacy, terms, _next, static and similar).
• Google signup lands on a one-step onboarding form for shop name, slug and phone.
• New shop status follows the admin setting AUTO_APPROVE. If off, status is PENDING and the shopkeeper sees a clean 'Waiting for approval' screen (they can still log in, edit profile and preview the poster, but customers cannot upload).
• Brute-force protection: 5 failed logins lock that account for 15 minutes; rate limit all auth endpoints.
• Optional email verification (platform setting). Emails via SMTP or Resend, console fallback in development.
5.2 Shop status behaviour (controlled only by admin)
• ACTIVE: everything works.
• PENDING: dashboard in limited mode; customer page shows 'This shop is not live yet'.
• INACTIVE or SUSPENDED: shopkeeper login shows a clear message with the reason and admin contact; active sessions are invalidated immediately; customer page shows 'This shop is temporarily unavailable'; no new orders accepted; existing data is kept.
• validUntil date per shop: a daily job flips expired shops to INACTIVE (reason: expired); the dashboard shows a renewal warning for the last 7 days.
• Separate from status, the shopkeeper has an Open / Closed toggle (shop is live but not taking orders right now) and optional working hours.
5.3 Customer upload flow (/<slug>, mobile-first, no login)
• Header: shop name, logo, open/closed badge, address, phone, optional greeting message.
• Upload: tap or drag-drop multiple files, plus 'Scan with camera' (input capture) that turns photos into pages. Accept PDF, JPG, PNG, WEBP, DOC/DOCX, PPT/PPTX, XLS/XLSX (configurable). Defaults: 25 MB per file, 10 files per order.
• Each file card: thumbnail, name, detected page count, upload progress with retry on failure, remove button.
• Print options per file with 'apply to all': copies, colour or black and white, single or double sided, paper size (A4, A3, Legal, Letter), orientation, page range (all or custom like 1-3,5), pages per sheet (1, 2, 4), note to shopkeeper.
• Live price estimate from the shop's price list. Sticky bottom bar: total pages, estimated amount, 'Send to shop'.
• Customer fields: name (required), phone (optional or required via shop setting), consent checkbox about automatic deletion of files.
• Success screen: big order code (like A-1042, daily counter per shop), tracking link, live status stepper (Received, Printing, Ready, Collected). Tracking page /<slug>/track/<token> uses an unguessable token and updates live.
• Payment in v1: pay at the shop. If the shop saved a UPI ID, show a UPI deep link and QR for the exact amount on the Ready screen. Shopkeeper marks Paid (cash or UPI) manually. No payment gateway in v1, but keep the data model ready for one.
• Abuse protection: optional Cloudflare Turnstile, per-IP rate limit, magic-byte file validation, executables blocked.
5.4 Shopkeeper dashboard (/dashboard)
• Live queue: kanban columns on desktop (Received, Printing, Ready) and a tabbed list on mobile. New orders slide in with a sound, a title badge and a browser notification (permission asked politely, can be muted).
• Order card: order code, customer name and phone, number of files and pages, options summary, amount, payment status, waiting time.
• Order drawer: inline preview of every file (PDF viewer, image viewer), options per file, notes, timeline, and buttons: Print, Download, Mark printing, Mark ready, Mark collected, Mark paid (cash/UPI), Cancel with reason, Call customer (tel: link). Keyboard shortcuts for the common actions.
• History: searchable and filterable (date, status, payment), CSV export.
• Earnings: today, 7 days, 30 days, pages printed, order count, colour vs B/W split, chart.
• Poster: preview and download a print-ready A4 and A5 QR poster (PDF + PNG) in 3 designs, Hindi + English instructions, shop name and logo, plus a small table-tent size. Copy link and share on WhatsApp.
• Settings: shop profile (name, logo, address, phone, timings, greeting); price list (per page rates for B/W and colour, single/double, A4/A3/Legal, optional minimum charge, simple add-ons like spiral binding or lamination); payments (UPI ID); order rules (allowed file types, max size, phone required); privacy (auto-delete hours after completion, default 24, range 1 to 168); notifications (sound, desktop); account (change password, delete account request).
5.5 Direct printing
• 'Print' on an order opens /dashboard/print/<orderId>. The server builds a print-ready PDF per file or per order with pdf-lib (page range applied, images fitted to page, Office files converted, pages per sheet applied), loads it in a hidden iframe and calls print(). A banner shows the settings the shopkeeper must confirm in the print dialog (copies, colour, sides, paper).
• Provide 'Print all files in this order' and per-file print.
• Browsers cannot silently choose a printer, so add a Help page that explains one-click printing on the shop PC: create a Chrome shortcut with --kiosk-printing and set the default printer. Mark the order as Printing automatically when print is triggered and offer 'Mark ready' right after.
• Put printing behind an interface so a future local Print Agent (Windows tray app) can be added without refactoring.
5.6 Super admin (/admin) - total control
• Overview: bento KPIs (total shops, active, pending, inactive, suspended, orders today, pages today, storage used), signup trend, top shops, expiring-soon list.
• Shops: powerful table with search, filters, sort and bulk actions. Row actions: Approve / Reject, Activate, Deactivate, Suspend (with reason shown to the shopkeeper), set validUntil, edit slug, send password reset link, force logout, soft delete / restore, view as shopkeeper (clearly bannered, read-only, audit logged).
• Shop detail page: profile, usage stats, recent orders (metadata only, admin cannot open customer files), internal notes, status history.
• Orders overview across shops (metadata only).
• Announcements: banner messages to all or selected shops.
• Platform settings: AUTO_APPROVE, default auto-delete hours, max file size, allowed types, reserved slugs, signup open/closed, maintenance mode, support contact (phone, WhatsApp, email) shown on inactive screens.
• Admin users: create or disable more admins. Audit log of every admin action (who, what, when, before/after) with filters.
6. Data model (Prisma; adapt as needed)
User (id, name, email unique, passwordHash, googleId, role, phone, emailVerifiedAt, failedLogins, lockedUntil, createdAt). Shop (id, ownerId unique, name, slug unique, logoUrl, address, phone, greeting, status, statusReason, validUntil, isOpen, upiId, timings JSON, settings JSON, deletedAt). PriceRule (shopId, paperSize, colorMode, sides, pricePerPage) and ShopAddon. Order (id, shopId, code, dailySeq, trackingToken unique, customerName, customerPhone, status, paymentStatus, paymentMethod, totalPages, amount, note, cancelReason, createdAt, readyAt, completedAt, filesPurgedAt). OrderFile (id, orderId, originalName, storageKey, mime, size, pages, options JSON, convertedKey, status). PlatformSetting (key, value). Announcement. AuditLog (actorId, action, entity, entityId, before, after, ip, createdAt). PasswordResetToken. Plus Auth.js tables. Add indexes on (shopId, status, createdAt) and a unique (shopId, date, dailySeq).
7. Security and privacy (non-negotiable)
• Documents like Aadhaar, PAN and marksheets are sensitive. Store privately, serve only via short-lived signed URLs after an ownership check, never log file contents or names in analytics.
• Auto-delete file blobs N hours after an order is Collected or Cancelled, and after 72 hours for orders never completed; keep only order metadata. Run through a protected cron endpoint (CRON_SECRET) plus a manual 'Delete files now' button per order.
• Validate type by magic bytes, not extension; sanitize filenames; block executables and archives; optional ClamAV scan hook.
• Security headers and strict CSP, CSRF protection, httpOnly secure cookies, rate limiting, zod on every input, parameterised queries only, and tenant isolation tests (shop A can never read shop B's orders or files).
• Passwords hashed (argon2 or bcrypt); reset tokens hashed and single-use; sessions invalidated on status change or password change.
• Privacy and Terms pages in plain English and Hindi, plus a short privacy notice on the upload page.
8. UI / UX (top priority)
Make it feel like a premium modern product, not a generic template, and definitely not like the reference site.
Concept: 'Paper and Ink with CMYK accents' - a design language taken from printing itself.
• Light theme: warm paper background (#FAF8F3), ink text (#14110F), white surfaces, hairline borders (#E8E3D9). Dark theme: deep ink (#0E0D0C) with paper-colour text. System-aware toggle.
• Accents are the four print colours: Cyan #00AEEF (info), Magenta #EC008C (highlight and focus rings), Yellow #FFD500 (warning, badges), black ink for primary buttons. Status colours: Received = cyan, Printing = yellow, Ready = green, Cancelled = red.
• Typography: Bricolage Grotesque (headings), Manrope (body), JetBrains Mono (order codes and prices), Noto Sans Devanagari for Hindi. Confident type scale, large numerals for KPIs.
• Shapes: 16 to 20px radius cards, layered soft shadows, 1px hairlines, generous spacing. Subtle halftone-dot and registration-mark details as SVG decoration, never heavy images.
• Signature moments: upload progress shown as a sheet of paper feeding through a printer roller; order status stepper where a page moves along the steps; count-up KPIs; smooth drawer and sheet transitions; tasteful micro-interactions with Framer Motion (respect reduced-motion).
• Login page: split layout. Left: animated illustration of a document turning into a printed copy with a floating QR. Right: clean form card with Google button, tabs, live slug preview chip, password strength meter.
• Landing page (/): hero with headline and scan-to-print animated demo, 3-step How it works, features grid, FAQ, CTA to create a shop. Hindi/English toggle.
• Customer page: designed for one thumb on a 360px phone. Large dropzone, bottom sheet for options, sticky action bar, big celebratory success state.
• Shop dashboard: collapsible left rail on desktop, bottom tab bar on mobile; top bar with Open/Closed switch, notifications, theme and language. Skeleton loaders, thoughtful empty states with small custom SVG illustrations, toasts, optimistic updates. Optional command palette (Ctrl+K).
• Admin: denser, data-first layout with bento KPI cards, sticky-header tables, saved filters, slide-over detail panels.
• Quality bar: WCAG AA contrast, 44px touch targets, visible focus, full keyboard navigation, Lighthouse 90+ on mobile for public pages, no layout shift. Do not use stock purple-blue gradients, glassmorphism overload, emoji as icons, or unstyled default shadcn components.
9. Routes
• Public: /, /login, /forgot-password, /reset-password, /<slug>, /<slug>/track/<token>, /privacy, /terms, /unavailable.
• Shop: /dashboard, /dashboard/orders/<id>, /dashboard/print/<id>, /dashboard/history, /dashboard/earnings, /dashboard/poster, /dashboard/settings, /dashboard/help.
• Admin: /admin, /admin/shops, /admin/shops/<id>, /admin/orders, /admin/announcements, /admin/settings, /admin/audit-log, /admin/admins.
• API: /api/upload, /api/shop/stream (SSE), /api/cron/cleanup, /api/poster/<slug>, plus auth routes.
10. How to work (phases)
Work in this order. Do not move on until the current phase builds, passes lint and typecheck, and is verified in a running browser with Playwright:
1.  Project setup, design tokens, base components, env validation (zod, fail fast with a human-readable list of what is wrong), storage and queue abstractions, seed script (super admin always; demo shops and sample orders only when SEED_DEMO=true).
2.  Auth, roles, middleware, shop onboarding, status gates.
3.  Shop settings, price list, poster and QR.
4.  Customer upload flow, local-disk storage, Postgres job queue, LibreOffice worker, price calculation, tracking page.
5.  Shopkeeper dashboard: live queue (LISTEN/NOTIFY + SSE), order drawer, direct print.
6.  Super admin: shop control, settings, audit log, announcements, System Health page.
7.  Earnings, history, i18n (English + Hindi), landing page, legal pages, PWA manifest.
8.  Deployment kit (sections 13 to 16): Dockerfile, compose, Caddyfile, bootstrap, update, rollback, backup, restore, cron, health checks.
9.  Hardening: security review, rate limits, auto-delete job, tenant-isolation tests, E2E tests, performance pass, README runbook (section 21).
10.  Run the whole production stack locally with docker-compose.prod.yml and pass every smoke test in section 20 before declaring done.
Keep commits small and meaningful. If a requirement is ambiguous, make the most sensible decision, record it in the README under Assumptions, and keep going.
11. Definition of done
• A new shopkeeper can sign up with email and with Google, gets a link and QR poster, and (after admin approval if enabled) receives a real order.
• A customer on a phone can scan, upload a PDF, an image and a DOCX with different options, see the price, submit, and track the order live.
• The order appears instantly on the dashboard with a sound; the shopkeeper previews and prints it, then marks it ready, paid and collected.
• Admin can approve, activate, deactivate, suspend and set expiry for any shop, and the effect on that shopkeeper and the customer page is immediate.
• Files are deleted automatically per settings; signed URLs expire; one shop can never access another shop's data (covered by tests).
• Everything works on mobile, tablet and desktop, in light and dark mode, in English and Hindi.
• On a fresh Ubuntu 24.04 EC2 with only the domain pointed at it, sudo ./deploy/bootstrap.sh brings up the full HTTPS site (app, database, worker, scheduler, backups) with no manual steps beyond answering its prompts.
• After sudo reboot everything comes back by itself within 2 minutes with no data lost.
• ./deploy/update.sh updates the live site and rolls back automatically if the health check fails.
• A backup taken on the server can be restored onto a clean server with ./deploy/restore.sh (drill tested).
• ./deploy/smoke-test.sh passes against the live domain; no console errors; no TODOs; all unit and E2E tests pass.
12. Final deliverable
Full source code in the repo, committed Prisma migrations, seed script, the complete deploy/ kit (sections 13 to 16), .env.example, Dockerfile, docker-compose.prod.yml and docker-compose.dev.yml, test suite (Vitest + Playwright), a README runbook (section 21), and a short CHANGELOG of decisions and assumptions.
13. Production target: ONE EC2, zero external dependencies
• Target: a single AWS EC2 instance, Ubuntu 24.04 LTS (x86_64 or arm64; all images must be multi-arch), region ap-south-1 (Mumbai) recommended. Minimum t3.small with 2 GB swap; recommended t3.medium (4 GB RAM); 40 GB gp3 EBS; Elastic IP; security group with 80 and 443 public and 22 restricted.
• Everything runs on that one box in Docker Compose: caddy, app, worker, db, scheduler. No Redis, no managed database, no S3, no Vercel, no external queue.
• One command does the whole setup: sudo ./deploy/bootstrap.sh. It is idempotent, so running it twice is safe.
• Optional integrations must never break boot. Google login: hide the button and show an admin warning if GOOGLE_CLIENT_ID is empty. SMTP: if empty, the admin can generate a one-time password-reset link from the shop page and hand it over manually. Turnstile and S3 backup sync: skipped when unset.
• Timezone Asia/Kolkata for cron jobs and the daily order counter; all timestamps stored in UTC.
• The site must be fully usable the moment bootstrap finishes: admin account exists, AUTO_APPROVE has a sane default, poster and QR work, uploads work, print works.
14. Docker Compose services (docker-compose.prod.yml)
• caddy (pinned caddy:2.x): publishes 80 and 443 only. The Caddyfile is rendered from DOMAIN. Automatic HTTPS, redirect www to apex, zstd/gzip compression, security headers (HSTS, nosniff, frame deny, referrer policy, permissions policy), request_body max_size aligned with MAX_FILE_MB, flush_interval -1 on the SSE paths (/api/shop/stream, /api/track/*), generous read/write timeouts for uploads, JSON access logs with rotation, and a friendly static maintenance page whenever the app returns 502 or 503.
• app: Next.js standalone build, non-root user, port 3000 on the internal network only, HEALTHCHECK on /api/health, restart: unless-stopped, memory limit. An entrypoint waits for the DB with retries, runs prisma migrate deploy, then starts the server.
• worker: same image, different command. LibreOffice headless plus fonts (Noto Sans, Noto Sans Devanagari, Liberation, Carlito, Caladea). Concurrency 1, 90 second timeout per conversion, kills hung soffice processes, 3 retries, and on final failure marks the file conversion_failed with a human-readable message the customer and shopkeeper can see. Writes a heartbeat row every 15 seconds.
• db: postgres:16-alpine (pinned), volume pgdata, never published to a host port, healthcheck with pg_isready, config tuned to the instance RAM (shared_buffers about 25 percent, sensible max_connections, statement timeout).
• scheduler: tiny container (supercronic or ofelia) that runs jobs inside the app image: cleanup of expired files (every 15 min), shop-expiry flip (daily 00:10 IST), backup (daily 02:30 IST), stuck-job recovery (every 5 min), disk check (every 10 min), old log and token prune (daily). Every run is recorded in a JobRun table that the admin System Health page reads.
• Persistent data lives in bind mounts under /opt/[brand]/data/: pgdata, uploads, backups, caddy. A single EBS snapshot therefore captures everything.
• Docker log driver json-file with max-size 10m and max-file 5. depends_on with health conditions. One internal network; only caddy exposes ports.
• Multi-stage Dockerfile, small final image, .dockerignore, exact version pins. The build must succeed on a 2 GB machine (swap enabled, NODE_OPTIONS=--max-old-space-size=1536, Next telemetry disabled).
15. deploy/bootstrap.sh (idempotent, interactive or env-driven)
Run the steps in this order, with coloured output, and on any failure print exactly what to fix:
1.  Check OS (Ubuntu 22.04 or 24.04), root, internet, RAM and free disk. Abort with a clear reason if below minimum.
2.  apt update, then install ca-certificates, curl, git, ufw, fail2ban, unattended-upgrades, jq, dnsutils, chrony. Install Docker Engine and the compose plugin from Docker's official apt repo and enable them on boot.
3.  Create a swap file if none exists (2 GB, or 4 GB when RAM is under 2 GB), set vm.swappiness=10, persist in fstab.
4.  Set timezone Asia/Kolkata and enable time sync.
5.  Firewall: UFW default deny incoming, allow 22, 80, 443. Enable fail2ban sshd jail. Turn off SSH password login only if an authorized key is already present, so the owner is never locked out.
6.  Ask for, or read from env: DOMAIN, ADMIN_EMAIL, ADMIN_NAME, optional GOOGLE_CLIENT_ID and SECRET, optional SMTP settings, optional S3 backup bucket.
7.  Verify that the DOMAIN A record points to this server's public IP (get the IP from the EC2 metadata service using IMDSv2, compare with dig). If it does not match, print the exact DNS record to add and wait and retry, so Let's Encrypt is never hit with a doomed request. Offer an <ip>.sslip.io fallback for testing.
8.  Generate secrets with openssl (AUTH_SECRET, POSTGRES_PASSWORD, CRON_SECRET, SIGNING_SECRET). Write .env with chmod 600. Generate a strong random admin password and show it once at the end; only its hash is stored.
9.  Create data directories with the right ownership.
10.  docker compose build, up -d, wait for db, app, worker and caddy to be healthy, apply migrations, seed the super admin (no demo data).
11.  Install a systemd unit that runs docker compose up -d at boot, plus a logrotate config. Enable both.
12.  Run deploy/smoke-test.sh against https://DOMAIN.
13.  Print a final summary box: site URL, admin login URL, admin email and password, a sample shop link, the exact Google redirect URI to paste into Google Console, where backups live, and the commands for update, logs and status.
14.  Re-running must never regenerate existing secrets or touch data. Provide flags --reset-admin-password and --no-smoke.
16. Operations kit (deploy/)
• update.sh: pull the latest code (or a given tag), take a DB backup first, build, migrate, restart, wait for health. If the health check fails, roll back to the previous image and restore the pre-update backup when a migration ran. Target downtime under 30 seconds.
• rollback.sh, status.sh (containers, disk, RAM, DB size, last backup, certificate expiry), logs.sh [service].
• backup.sh: pg_dump custom format, compressed, timestamped, verified non-empty. Keep 14 daily and 8 weekly. If S3_BACKUP_BUCKET is set, also sync to S3. Uploaded customer files are temporary and are not backed up.
• restore.sh <file>: stop app, restore, migrate, start, smoke test.
• cli.sh: create-admin, reset-admin-password, set-shop-status <slug> <status>, purge-files.
• Admin System Health page: uptime, container states, DB size and connections, disk usage (warn at 80 percent, refuse new uploads at 92 percent), RAM, queue length, recent conversion errors, last backup time and size, last cron runs, certificate expiry, app version, Google and SMTP configured yes/no, plus 'Run backup now' and 'Download latest backup' buttons (admin only, audit logged).
• Health endpoints: /api/health (public, only ok and version) and /api/health/deep (admin or secret header: DB query, disk writable, worker heartbeat).
• A red banner in the admin panel on any failed check. README documents free UptimeRobot and AWS CloudWatch alarm setup (StatusCheckFailed, CPU credit balance, disk).
• Logs: structured JSON, no secrets and no customer file names, rotated. Unattended security upgrades on; README lists a monthly maintenance checklist.
17. Environment variables (.env.example, fully commented)
Validate all of them with zod at boot. On any problem, exit with a readable list of what is missing or wrong, never a stack trace.
Variable
Required
Default or source
Purpose
DOMAIN
yes
asked by bootstrap
Caddy host, auth URL, QR links
APP_URL
auto
https://DOMAIN
Absolute links in emails and posters
AUTH_SECRET
auto
generated
Session signing
SIGNING_SECRET
auto
generated
Signed file URLs and tracking tokens
CRON_SECRET
auto
generated
Protects cron and deep health endpoints
POSTGRES_PASSWORD
auto
generated
DB password
DATABASE_URL
auto
built from the above
Prisma connection (host db)
ADMIN_EMAIL
yes
asked by bootstrap
Seeded super admin
ADMIN_PASSWORD
auto
generated, shown once
Used only for the first seed
GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
optional
empty
Google login; hidden when empty
SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM
optional
empty
Reset and notification emails (AWS SES SMTP works)
STORAGE_DRIVER
no
local
local or s3
UPLOAD_DIR
no
/data/uploads
Local storage path
S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY
optional
empty
Only for the s3 driver
S3_BACKUP_BUCKET
optional
empty
Off-box backup sync
TURNSTILE_SITE_KEY, TURNSTILE_SECRET
optional
empty
Bot protection on the upload page
MAX_FILE_MB
no
25
Per-file limit (Caddy and app)
MAX_FILES_PER_ORDER
no
10
Per-order limit
AUTO_APPROVE
no
false
Initial value of the platform setting
SEED_DEMO
no
false
Demo shops and orders (never in production)
BACKUP_KEEP_DAILY, BACKUP_KEEP_WEEKLY
no
14, 8
Backup retention
TZ
no
Asia/Kolkata
Cron and daily counters
LOG_LEVEL
no
info
pino level
18. Repo structure
AGENTS.md  README.md  CHANGELOG.md  .env.example  Makefile
Dockerfile  docker-compose.prod.yml  docker-compose.dev.yml
prisma/        schema.prisma, migrations/ (committed), seed.ts
src/           app/ (routes), components/, lib/, server/services/, server/jobs/, i18n/
worker/        entry.ts, converters/ (libreoffice, image, pdf)
deploy/        bootstrap.sh update.sh rollback.sh backup.sh restore.sh status.sh
               logs.sh cli.sh smoke-test.sh Caddyfile.tmpl postgres.conf.tmpl
               systemd/  logrotate/
e2e/           Playwright tests
19. Reliability and performance rules for a small server
• Memory budget on a 4 GB box: app 768 MB, worker 768 MB (LibreOffice capped), db 512 MB, caddy 64 MB, set as compose limits plus Node --max-old-space-size.
• Uploads are streamed to disk (busboy or streams), never buffered whole in RAM. Size and count limits are enforced at Caddy and again in the app.
• Disk guard: refuse new uploads when free space is below 8 percent, run cleanup first, and sweep orphans (files on disk without a DB row, and the reverse).
• Every job is idempotent and safe to run twice. The worker recovers jobs stuck in processing for more than 10 minutes.
• DB: proper indexes, Prisma pool max 10, statement timeout, pagination on every list, no N+1 queries.
• SSE: heartbeat every 25 seconds, auto-reconnect with last event id, a connection cap per shop, polling fallback.
• Graceful shutdown on SIGTERM for app and worker: finish in-flight uploads and jobs.
• Immutable caching for static assets, optimized images, self-hosted fonts.
• Error handling: friendly 404 and 500 pages in both languages, no stack traces for users, every error logged with a request id. Every user action ends in a clear success or an actionable error, never a silent failure.
• Migrations stay backward compatible where possible; a destructive migration needs an explicit note in the CHANGELOG.
• Landing page SEO (title, description, Open Graph image, sitemap, robots). Dashboard, tracking and admin pages are noindex.
• PWA manifest so shopkeepers and customers can add the site to the home screen. No offline caching of documents.
20. Smoke tests (deploy/smoke-test.sh, mirrored in Playwright)
Print PASS or FAIL per check and exit non-zero on any failure. Clean up all temporary data afterwards.
1.  Valid HTTPS certificate, and HTTP redirects to HTTPS.
2.  /api/health and /api/health/deep return ok.
3.  /, /login, /privacy return 200 with no console errors.
4.  Admin can log in with the seeded credentials (one-off token via the CLI).
5.  Create a temporary shop, open /<slug>, upload a small PDF and a PNG, place an order, see it appear on the shop side through SSE within 3 seconds, fetch the print-ready PDF, then mark it ready and collected.
6.  Upload a DOCX and confirm the conversion completes through the worker.
7.  Deactivate the shop in admin: the customer page shows unavailable and the shopkeeper session is invalid within 5 seconds. Reactivate it.
8.  Tenant isolation: shop B can never fetch shop A's order or file (expect 403 or 404).
9.  The cleanup job removes file blobs of a completed order past its retention.
10.  A backup runs and the file is non-empty; restoring it into a scratch database succeeds.
11.  Print a disk, RAM and container report. Document the manual reboot test in the README.
21. README runbook (must exist and be accurate)
• 5-minute quickstart as numbered steps: EC2 launch settings, security group, Elastic IP, DNS record, git clone, sudo ./deploy/bootstrap.sh.
• Google OAuth setup with the exact redirect URI https://DOMAIN/api/auth/callback/google and a reminder to publish the consent screen. Optional AWS SES SMTP setup.
• First login, approving shops, setting prices, printing the poster, and the one-click printing setup for the shop PC (Chrome with --kiosk-printing).
• Update, rollback, backup and restore drill, and the monthly maintenance checklist.
• Troubleshooting table (symptom, cause, fix) covering: certificate not issued (DNS not pointing yet), redirect_uri_mismatch, 502 from Caddy, disk full, build killed for memory, emails not sending, forgotten admin password, a shop that cannot log in (status or expiry).
• Cost note: say it depends on instance type and data transfer and point to the AWS pricing calculator, without inventing exact prices.
22. Start
Start now with phase 1 and report progress after each phase. Do not ask questions; decide, document in the README, and continue. Finish only when section 11 and section 20 are fully satisfied.
