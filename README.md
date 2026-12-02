# Print Hub

A simple, private file inbox for print shops. Customers choose files and send; name and phone are optional. Shopkeepers open/print, download and clear files. All screens use a full-width light layout. There is no payment, pricing, customer print-settings or print-status workflow.

## Existing EC2 deployment

After the new commit is on GitHub, run these from your existing checkout:

```bash
cd ~/xerox-print-hub
sudo ./deploy/update.sh
sudo ./deploy/status.sh
sudo ./deploy/smoke-test.sh
```

The updater pulls the branch, builds the new image, pauses writes, takes a rollback snapshot, migrates and verifies the replacement. If you already ran `git pull`, use `sudo ./deploy/update.sh --force` to rebuild and deploy the checked-out release even when Git reports no change. Forced updates use a fresh image tag so the previous image remains available for rollback.

This upgrade keeps existing files and historical database columns. It adds an inbox index and retires pending conversion jobs. The normal stack has four services: app, scheduler, PostgreSQL and Caddy. A disabled `legacy-conversion` profile retains the old worker service name so older update/rollback scripts can stop it.

## What changed for performance

- Uploads stream directly to private storage after size/type validation. No server PDF conversion, thumbnail generation, page counting or merged print PDFs.
- No LibreOffice, PDF.js renderer, native canvas, animation library, chart library or downloaded UI fonts.
- At most two uploads run simultaneously per customer browser. Upload completion requires no polling.
- A single PostgreSQL LISTEN connection wakes the affected shop. Idle SSE heartbeats do not query the database. Hidden shop tabs close their stream; missed events reconcile on reconnect and every three minutes. No customer tracking streams.
- Queue responses contain file metadata only, capped at 150 groups. History is paginated. Payment/print columns are neither queried nor returned.
- Database pools default to five connections per process. Optional storage/backup SDKs and poster generation load only when needed.
- Cleanup processes up to 250 expired groups and 250 abandoned uploads every minute. Orphan scanning runs hourly. Retention is measured from submission; busy periods may delay deletion.
- Production limits: app 448 MiB (256 MiB JS heap), scheduler 128 MiB (64 MiB heap), PostgreSQL 256 MiB, Caddy 64 MiB. These are caps, not guaranteed usage or throughput.

A t3.micro has 1 GiB RAM, two vCPUs and a 10% baseline per vCPU; sustained work uses CPU credits. See [AWS T3 specifications](https://aws.amazon.com/ec2/instance-types/t3/) and [CPU-credit behavior](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/burstable-credits-baseline-concepts.html). Builds still need temporary memory and disk; bootstrap provisions 4 GiB swap on small hosts. Keep swap for builds, but sustained swap activity during normal use indicates insufficient RAM.

**1,000 registered shops and 10,000 daily customers are not a validated capacity guarantee.** Concurrent users, login bursts, files per customer, file sizes, retention, network speed and CPU credits determine capacity. At 10,000 customers × two 2 MB files, original documents alone consume about 40 GB per retention day. Measure the expected peak mix on EC2 before promising that load. Local test numbers do not establish t3.micro performance.

## Files and printing

PDFs and JPG/PNG/WebP images have separate **Print** and **Preview** actions. Both open a protected modal in the current dashboard without a new tab. Print requests the browser print dialog after the file loads; **Print now** and **Download** remain available when the browser blocks automatic printing. Close the modal with its close button or Escape to return to the same queue position. Images print without dashboard controls. Original bytes are preserved. Word, Excel and PowerPoint files download and open in the shop computer's installed application. There is no automatic Office-to-PDF conversion or combined Print all operation.

Customers do not need accounts. They see a sent confirmation and receipt code. Existing tracking links show a receipt without status or payment information. Names and phone numbers are optional even when older shop settings required them.

Only the receiving, active shop account can open files. Signed links expire after 90 seconds and also require that account's session. Super administrators manage shops and see upload metadata, not customer documents. File signatures, size limits, optional antivirus scanning, rate limits, origin checks and account revocation remain enabled.

## Local development

1. Install Node.js 24 and Docker Compose.
2. Copy `.env.example` to `.env`, configure local database and secret values.
3. Run `npm ci`, `docker compose -f docker-compose.dev.yml up -d --wait`, `npx prisma migrate deploy` and `npm run seed`.
4. Run `npm run dev`. For scheduled cleanup/backups, run `npx tsx worker/schedule.ts` with PostgreSQL 16 client tools installed.
5. Sign in at `/login?role=admin` with the locally configured admin credentials.
6. Validate with `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `npm run e2e`. Install Playwright Chromium first. E2E uses temporary shops and direct access to the same database.

## First EC2 installation

1. Use Ubuntu 24.04 on x86_64. Provision enough EBS for retained uploads plus at least 12 GiB free for deployment; build cache also occupies disk.
2. Allow inbound TCP 80/443; restrict SSH to your address. Point your domain at a stable public IP.
3. Clone the repository, enter it, run `sudo ./deploy/bootstrap.sh` and supply the hostname/admin email. It prepares Docker, persistent storage, HTTPS and smoke checks.
4. Change the initial admin password, approve shops, set upload limits and retention, and distribute shop QR posters.

Only Caddy publishes ports. Data lives under `/opt/printhub/data`. Keep `.env`, backups and database storage private.

## Operations

| Task | Command |
| --- | --- |
| Service, disk, RAM and certificate status | `sudo ./deploy/status.sh` |
| Application logs | `sudo ./deploy/logs.sh app` |
| Upgrade | `sudo ./deploy/update.sh [tag]` |
| Roll back image | `sudo ./deploy/rollback.sh` |
| Roll back image and pre-update database | `sudo ./deploy/rollback.sh --restore-db` |
| Verified backup | `sudo ./deploy/backup.sh` |
| Test restore without replacing the live DB | `sudo ./deploy/restore.sh --check /path/to/backup.dump` |
| Restore database | `sudo ./deploy/restore.sh /path/to/backup.dump` |
| Reset admin password | `sudo ./deploy/cli.sh reset-admin-password admin@example.com` |
| Clean expired files | `sudo ./deploy/cli.sh purge-files` |
| HTTPS and full smoke checks | `sudo ./deploy/smoke-test.sh` |

When downgrading to a conversion-era release, new originals have no generated PDFs. Prefer a forward fix once customers have used the new version. A database rollback restores the pre-update snapshot and discards metadata changes after that snapshot; the updater uses this only while writes are paused during a failed upgrade.

Scheduled backups retain 14 daily and eight weekly snapshots, with overlap. Routine dumps omit document records/blobs, temporary tokens and rate-limit rows. Restores invalidate sessions and reconcile metadata with an empty file store. Pre-update rollback dumps preserve file metadata for objects still on the volume. Off-box backup copies are optional.

For slowness, collect:

```bash
cd ~/xerox-print-hub
sudo docker stats --no-stream
free -h
vmstat 1 10
df -h /opt
sudo ./deploy/logs.sh app
```

Check CloudWatch CPUUtilization, CPUCreditBalance and CPU surplus metrics too. Low available RAM alone is not proof of a fault; sustained swap-in/swap-out, OOM restarts, exhausted credits and request timings identify the bottleneck. Monitor disk usage, backups and the HTTPS health endpoint. Never use `docker system prune --volumes` to resolve deployment space.

## Optional integrations

Google OAuth callback: `https://DOMAIN/api/auth/callback/google`. Configure both Google credentials in `.env`. SMTP enables email reset/verification; admins can also issue reset links without SMTP. Private S3-compatible storage and S3 backup copies remain optional. Both Cloudflare Turnstile keys are required to enable verification; smoke tests need a test environment without the challenge.

Restart affected services after environment changes. Run public HTTPS smoke checks and a backup/restore drill on the actual EC2 host. Local validation does not test its DNS, certificate, CPU credits or real traffic.
