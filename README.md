# Xerox Print Hub

A multi-tenant print queue for local print shops. Shopkeepers share a QR poster or customer link. Customers can send files without an account and track their order. Each shop can access its own documents during the retention window. Payments are recorded at the counter.

## Run locally

1. Install Node.js 24, Docker Compose and LibreOffice. On Windows, set `SOFFICE_PATH` to the full path to `soffice.com` if it is outside PATH.
2. Copy `.env.example` to `.env`. Set distinct credentials for any shared environment.
3. Run `npm ci`, `docker compose -f docker-compose.dev.yml up -d --wait`, `npx prisma migrate deploy`, and `npm run seed`.
4. In two terminals run `npm run dev` and `npm run worker`. Run `npx tsx worker/schedule.ts` in a third terminal to test scheduled work.
5. Open `http://localhost:3000`. Use the administrator credentials in the development environment and sign in at `/login?role=admin`.
6. Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`. Run `npx playwright install chromium` and `npm run e2e` against the development stack. Playwright uses throwaway shops and needs direct access to the same database and storage directory. Set `E2E_SKIP_OFFICE=1` only for a partial run without LibreOffice.

## EC2 quickstart

1. Launch Ubuntu Server 24.04 LTS in Mumbai (`ap-south-1`). A `t3.medium` with 40 GB gp3 is the recommended x86_64 host. For light use on a t3.micro, bootstrap provisions 4 GiB swap before package installation. On a fresh single-volume host, allow at least 16 GiB free before bootstrap. Builds and document conversions can be slow. Arm64 hosts require arm64 Ubuntu and compatible instance types.
2. Configure the security group with TCP 80 and 443 reachable from customers. Limit TCP 22 to your public IP. UDP 443 is optional for HTTP/3. Attach an Elastic IP and require IMDSv2.
3. Create DNS A records for the apex domain and `www`, both pointing to the Elastic IP. Remove conflicting AAAA records for this IPv4 setup.
4. SSH into the server, clone this repository, and enter it. Run `sudo ./deploy/bootstrap.sh`. Supply the public hostname and the administrator email. The script installs Docker, prepares persistent data, provisions HTTPS, runs the smoke checks and displays the initial password once.
5. Open `https://DOMAIN/login?role=admin`. Change the password on **Admins**. Approve new shops individually or enable automatic approval in **Settings**.
6. Sign in as the shopkeeper, update rates and the pickup contact in **Settings**, then print the bilingual A4, A5 or table-tent QR poster. Open the link from a phone before placing the poster at the counter.

The bootstrap can read environment variables instead of prompting. Pass them through `sudo --preserve-env` for names explicitly selected by the server operator. Existing `.env` values and secrets are kept on subsequent runs. `--reset-admin-password` generates a new one. `--no-smoke` skips the public-domain smoke suite. PostgreSQL, the worker, the scheduler, and application HTTP stay on the Docker bridge. Only Caddy publishes ports.

Use the checkout as a stable deployment directory. Compose bind mounts are under `/opt/printhub/data` by default. Treat `.env`, the database and database dumps as private. Use an encrypted EBS volume. See [Docker Engine on Ubuntu](https://docs.docker.com/engine/install/ubuntu/) and [EC2 metadata access](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/instancedata-data-retrieval.html).

### Google sign-in

Create a Web application OAuth client in Google Cloud. Enter `https://DOMAIN/api/auth/callback/google` as the authorized redirect URI and publish the consent screen for public use. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env`, then run `sudo docker compose -f docker-compose.prod.yml up -d --no-build --wait`. A first-time Google user sets their shop link in onboarding. Email accounts keep their existing sign-in method. [Google OAuth web-server setup](https://developers.google.com/identity/protocols/oauth2/web-server).

### Optional email, storage and bot protection

Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `SMTP_FROM`. For AWS SES, use SMTP credentials from the SES region you choose, verify the From identity and request production access if you need to email unverified recipients. The admin can generate a time-limited reset link on the shop detail page without SMTP. [AWS SES SMTP](https://docs.aws.amazon.com/ses/latest/dg/send-email-smtp.html).

Local disk is the default upload store. S3-compatible storage uses `STORAGE_DRIVER=s3` and the S3 fields in `.env.example`. Grant a role access only to the configured private bucket. Use a separate `S3_BACKUP_BUCKET` if you want off-box backup copies. Both Turnstile keys are needed to enable its widget and server verification. Public checkout smoke tests need a checkout environment that serves synthetic submissions, so run them before enabling Turnstile or through a dedicated environment configured for testing.

### Printing at the counter

Preview the document and open the print screen. The generated PDF applies the page range, orientation, paper and pages per sheet. Set the displayed colour, copies and duplex preferences in the printer dialog. Print individual files when preferences differ. Use **Open printable PDF** if the browser hands PDF previews off to another viewer.

For single-click printing on a dedicated Chrome workstation, set the desired default printer and create a Chrome shortcut with `--kiosk-printing` after the executable path. Fully close Chrome, start it from that shortcut and try with a test order. Printer-driver defaults still govern copies, paper, colour and duplex in kiosk mode.

## Operations

| Task | Command |
| --- | --- |
| Check service, certificate, disk and memory | `sudo ./deploy/status.sh` |
| Follow logs | `sudo ./deploy/logs.sh worker` |
| Update to branch head or a release tag | `sudo ./deploy/update.sh [tag]` |
| Return to the previous image | `sudo ./deploy/rollback.sh` |
| Restore the previous pre-update database too | `sudo ./deploy/rollback.sh --restore-db` |
| Create a verified database backup | `sudo ./deploy/backup.sh` |
| Drill a restore in an isolated scratch database | `sudo ./deploy/restore.sh --check /path/to/printhub-â€¦.dump` |
| Restore a database on a prepared host | `sudo ./deploy/restore.sh /path/to/printhub-â€¦.dump` |
| Reset an administrator password | `sudo ./deploy/cli.sh reset-admin-password admin@example.com` |
| Clean up expired files | `sudo ./deploy/cli.sh purge-files` |
| Run end-to-end HTTP and database checks | `sudo ./deploy/smoke-test.sh https://DOMAIN` |

The updater builds while the previous release is serving and uses a maintenance page while writers are paused. It pauses writers, takes a pre-migration snapshot, applies migrations and checks readiness. A failed release restarts the previous image and restores its snapshot if migration started. The pause targets 30 seconds for a small, healthy database. Time to drain work, dump and apply migrations determines actual downtime. A database rollback overwrites changes made after that snapshot. Keep Compose console output available during an update. If both update and recovery fail, restore services before removing the maintenance marker at `/opt/printhub/data/ops/offline`.

Scheduled database dumps keep 14 distinct daily and eight distinct weekly snapshots, with overlap when a file satisfies both. Routine dumps omit temporary documents, document placement records, reset tokens and rate-limit rows. Restore reconciles orders with the empty document store and invalidates existing sessions. Pre-update rollback snapshots retain metadata for files still on the same disk. Use the restore check before a disaster drill. To drill on another host, bootstrap a fresh host at a separate test hostname, copy one routine backup to it, restore it and confirm the order metadata is available. If the source admin email differs, set the destinationâ€™s ADMIN_EMAIL to an administrator present in the dump.

For reboot verification, create a test shop and order, run `sudo reboot`, wait for SSH and then run `sudo ./deploy/status.sh` and `sudo ./deploy/smoke-test.sh`. Check that the previously created test order and its document survived. Record the elapsed time from reboot to the first successful public and deep health checks.

### Monitoring and monthly maintenance

- Configure an UptimeRobot HTTPS monitor for `https://DOMAIN/api/health`. Keep the deep health endpoint secret or use signed-in admin access.
- Set a CloudWatch EC2 alarm for `StatusCheckFailed` and an instance-type-appropriate `CPUCreditBalance` alarm on burstable machines. Install and configure the CloudWatch agent with the hostâ€™s IAM role to publish disk usage on the filesystem that contains `/opt/printhub/data`. Alarm at 80% used. [EC2 monitoring](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/monitoring_ec2.html) and [CloudWatch agent](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/Install-CloudWatch-Agent.html).
- Monthly, review unattended security upgrades, test a backup restore, check disk capacity and certificate expiry, review recent conversion failures and remove obsolete rollback snapshots after confirming a newer backup.
- EC2, EBS, public IPv4 and transfer charges depend on the region, instance type and usage. [AWS Pricing Calculator](https://calculator.aws/).

### Troubleshooting

| Symptom | Common cause | What to check |
| --- | --- | --- |
| Certificate is missing | Domain points elsewhere or ports are blocked | Check A records for apex and www, verify 80 and 443, then inspect Caddy logs. |
| `redirect_uri_mismatch` | OAuth redirect differs from the public origin | Register the exact HTTPS URL ending in `/api/auth/callback/google`. |
| Caddy returns 502/503 | App unavailable, database restarting or migration failure | Run `status.sh` and inspect app and DB logs before retrying. |
| Uploads refused for disk space | Less than 8% available | Run cleanup, review backups and expand the gp3 filesystem if needed. |
| Docker build was killed | Host ran out of RAM | Check swap, free RAM and disk, then rebuild. |
| No emails arrive | SMTP settings, SES sandbox or From verification | Check the configured region and credentials, then check relay logs. Use a manual reset link when SMTP is unavailable. |
| Admin forgot the password | Password unavailable | Use the reset CLI over SSH. |
| Shopkeeper cannot sign in | Lockout, account status, email verification or expiry | Check the shop detail and expiry and wait for any 15-minute lockout. |
| Office conversion fails | Office format is unsupported, encrypted or exceeds conversion limits | Check worker state and try saving an unlocked PDF. |
| An order notification did not play | Browser needs a user gesture before enabling sound | Click **Notifications** in the dashboard and enable the relevant shop preferences. |

## Assumptions

- The interface uses a consistent light theme. Customers choose files, adjust shared print settings and enter pickup details. Per-file Edit opens advanced options. Shop orders are grouped into New orders, Printing and Ready tabs on desktop and mobile.
- **Xerox Print Hub** is the working brand. The application uses the origin configured as `APP_URL`. Production links use a domain supplied during bootstrap.
- Print charges are per printed side after n-up layout, multiplied by copies. Duplex rates may differ. The minimum applies before add-ons. The daily counter and operating hours use Asia/Kolkata.
- Customers complete file preparation before submitting the order so Office page counts and prices can be confirmed. The current conversion limit is 500 pages per source file.
- Stored documents are private. A signed file link also requires the owning shopâ€™s active session. The customerâ€™s tracking link grants access to status and payment instructions.
- Off-box backup copies are optional. Routine database backups omit document blobs. EBS snapshots can capture files present on the bound volume at snapshot time and should be treated accordingly.
- The operations suite targets Ubuntu with Docker Engine and a public HTTPS origin. Run the live-domain, reboot and restore drills on an EC2 host before accepting real customer documents.
