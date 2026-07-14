# UIA Roadmap VPS Operations Guide

This guide covers routine maintenance for the production deployment:

- Ubuntu VPS
- Docker Compose
- Caddy
- Express and Socket.IO server
- React/Vite frontend
- Prisma migrations
- Persistent SQLite database

The production project directory is assumed to be:

```text
/opt/UIA-ROADMAP
```

Replace this path if the project is installed elsewhere.

## Important safety rules

- Never commit `.env`, database files, passwords, or JWT secrets.
- Never run `docker compose down -v`; it deletes named volumes and can delete the database.
- Back up the database before migrations or major updates.
- Keep the existing `JWT_SECRET` when updating the application. Changing it logs out all users.
- Do not expose port `4000` publicly. Caddy should be the public entry point.
- Use `git pull --ff-only` so local production changes are not overwritten silently.

## Connect to the VPS

```bash
ssh ubuntu@YOUR_VPS_IP
cd /opt/UIA-ROADMAP
```

Check the current deployment:

```bash
sudo docker compose ps
sudo docker compose logs --tail=100 server
sudo docker compose logs --tail=100 caddy
```

## Check the website health

For IP deployment:

```bash
curl http://YOUR_VPS_IP/api/health
```

For domain deployment:

```bash
curl https://YOUR_DOMAIN/api/health
```

Expected response:

```json
{"ok":true}
```

## Database backup

The SQLite database is stored in the named Docker volume `roadmap-data`.

First identify the actual volume name:

```bash
sudo docker volume ls | grep roadmap
```

The usual name is:

```text
uia-roadmap_roadmap-data
```

Create a backup directory:

```bash
sudo mkdir -p /opt/roadmap-backups
sudo chmod 700 /opt/roadmap-backups
```

Create a consistent backup:

```bash
sudo docker compose stop server
sudo docker run --rm \
  -v uia-roadmap_roadmap-data:/data:ro \
  -v /opt/roadmap-backups:/backup \
  alpine \
  sh -c 'cp /data/roadmap.db /backup/roadmap-$(date +%F-%H%M).db'
sudo docker compose start server
```

Confirm the backup exists:

```bash
sudo ls -lh /opt/roadmap-backups
```

Copy important backups to another machine or cloud storage. A backup stored only on the same VPS does not protect against VPS loss.

### Restore a database backup

Only restore when the application is stopped and after making a backup of the current database:

```bash
sudo docker compose stop server
sudo docker run --rm \
  -v uia-roadmap_roadmap-data:/data \
  -v /opt/roadmap-backups:/backup \
  alpine \
  sh -c 'cp /backup/roadmap-YYYY-MM-DD-HHMM.db /data/roadmap.db'
sudo docker compose start server
```

Replace the backup filename with the actual file. Check the server logs after restoring.

## Update code from GitHub

Create a database backup first, then update the code:

```bash
cd /opt/UIA-ROADMAP
sudo docker compose stop server
sudo docker run --rm \
  -v uia-roadmap_roadmap-data:/data:ro \
  -v /opt/roadmap-backups:/backup \
  alpine \
  sh -c 'cp /data/roadmap.db /backup/roadmap-before-update-$(date +%F-%H%M).db'
sudo docker compose start server

git status
git pull --ff-only
```

If `git status` reports unexpected changes, stop and review them before pulling.

Rebuild and restart both services:

```bash
sudo docker compose up -d --build --force-recreate
```

This process:

1. Rebuilds the React frontend.
2. Rebuilds the Express server.
3. Generates Prisma Client.
4. Runs `prisma migrate deploy` when the server starts.
5. Restarts Caddy and the server.
6. Preserves the SQLite database volume.

## Update only frontend code

Use this when only files under `client/` changed:

```bash
cd /opt/UIA-ROADMAP
git pull --ff-only
sudo docker compose build --no-cache caddy
sudo docker compose up -d --force-recreate caddy
```

Use a no-cache build if the browser appears to load an old JavaScript bundle.

## Update only server code

Use this when only files under `server/` or `deploy/Dockerfile.server` changed:

```bash
cd /opt/UIA-ROADMAP
git pull --ff-only
sudo docker compose build --no-cache server
sudo docker compose up -d --force-recreate server
```

Always make a database backup first if the update includes a Prisma migration.

## Update database schema

When a new migration is committed to GitHub:

```bash
cd /opt/UIA-ROADMAP
sudo docker compose stop server
sudo docker run --rm \
  -v uia-roadmap_roadmap-data:/data:ro \
  -v /opt/roadmap-backups:/backup \
  alpine \
  sh -c 'cp /data/roadmap.db /backup/roadmap-before-migration-$(date +%F-%H%M).db'
sudo docker compose start server

git pull --ff-only
sudo docker compose up -d --build --force-recreate server
```

Inspect the migration result:

```bash
sudo docker compose logs --tail=150 server
```

Look for successful Prisma migration output and:

```text
Server listening on http://localhost:4000
```

Never use `prisma migrate dev` against the production database. Production uses:

```text
prisma migrate deploy
```

## Restart services without rebuilding

Restart everything:

```bash
sudo docker compose restart
```

Restart only the server:

```bash
sudo docker compose restart server
```

Restart only Caddy:

```bash
sudo docker compose restart caddy
```

## Verify after an update

```bash
sudo docker compose ps
curl http://YOUR_VPS_IP/api/health
sudo docker compose logs --tail=100 server
sudo docker compose logs --tail=100 caddy
```

Then open the website in a private browser window and verify:

1. Login works.
2. Existing events and categories are present.
3. Creating or editing an event works.
4. Target dragging works if applicable.
5. Comments and connections work.
6. Realtime updates work in a second browser window.

For IP deployment, the browser URL must be:

```text
http://YOUR_VPS_IP/
```

The login request must be sent to:

```text
http://YOUR_VPS_IP/api/auth/login
```

It must not be sent to `http://api/auth/login` or `http://localhost:4000`.

## View logs

Follow server logs:

```bash
sudo docker compose logs -f server
```

Follow Caddy logs:

```bash
sudo docker compose logs -f caddy
```

Show the last 200 lines:

```bash
sudo docker compose logs --tail=200 server
sudo docker compose logs --tail=200 caddy
```

## Troubleshooting

### Site does not open

```bash
sudo docker compose ps
sudo ss -tulpn | grep -E ':80|:443'
sudo docker compose logs --tail=100 caddy
```

Check the VPS firewall:

```bash
sudo ufw status
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
```

### Login returns a network error

Check the client request URL in the browser Network panel. It should use the same IP or domain as the page.

Then rebuild the frontend without cache:

```bash
sudo docker compose build --no-cache caddy
sudo docker compose up -d --force-recreate caddy
```

Check CORS configuration:

```bash
sudo docker compose exec server printenv CLIENT_ORIGIN
```

For IP deployment it should be:

```text
http://YOUR_VPS_IP
```

For HTTPS domain deployment it should be:

```text
https://YOUR_DOMAIN
```

### Server container is restarting

```bash
sudo docker compose logs --tail=200 server
sudo docker compose ps
```

Common causes include an invalid `JWT_SECRET`, an invalid `DATABASE_URL`, a failed Prisma migration, or a port/configuration error.

### The browser shows an old version

```bash
sudo docker compose build --no-cache caddy
sudo docker compose up -d --force-recreate caddy
```

Then use a private browser window or hard reload with `Ctrl+Shift+R`.

### Roll back application code

First make a database backup. Then inspect available commits:

```bash
git log --oneline -10
```

Temporarily check out a known-good commit:

```bash
git checkout KNOWN_GOOD_COMMIT
sudo docker compose up -d --build --force-recreate
```

To return to the main branch later:

```bash
git checkout main
git pull --ff-only
sudo docker compose up -d --build --force-recreate
```

Do not roll back application code past a database migration unless the database schema is compatible. Restore the database backup only if necessary.

## Create or update an administrator

Run this inside the production server container. Do not create the account against a local Windows database:

```bash
sudo docker compose exec \
  -e ADMIN_EMAIL='admin@example.com' \
  -e ADMIN_NAME='Site Administrator' \
  -e ADMIN_PASSWORD='replace-with-a-strong-password' \
  server \
  node --input-type=module -e "import { PrismaClient } from '@prisma/client'; import bcrypt from 'bcryptjs'; const prisma = new PrismaClient(); const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12); const user = await prisma.user.upsert({ where: { email: process.env.ADMIN_EMAIL }, update: { passwordHash, role: 'ADMIN', name: process.env.ADMIN_NAME }, create: { email: process.env.ADMIN_EMAIL, passwordHash, role: 'ADMIN', name: process.env.ADMIN_NAME } }); console.log({ email: user.email, name: user.name, role: user.role }); await prisma.\$disconnect();"
```

Use a strong password. Do not commit the password or put it in `.env`.

## Switch from IP to HTTPS domain

Update `/opt/UIA-ROADMAP/.env`:

```env
PUBLIC_ORIGIN=https://YOUR_DOMAIN
CADDY_ADDRESS=YOUR_DOMAIN
COOKIE_SECURE=true
```

Keep the same `JWT_SECRET`. Point the domain DNS `A` record to the VPS, allow port 443, and rebuild:

```bash
sudo ufw allow 443/tcp
sudo docker compose up -d --build --force-recreate
```

Caddy will obtain and renew the HTTPS certificate automatically.

## Daily maintenance checklist

- Check `sudo docker compose ps`.
- Check disk space with `df -h`.
- Check logs for repeated errors.
- Confirm recent database backups exist.
- Keep the operating system and Docker packages updated.
- Do not delete Docker volumes unless the database is intentionally being removed.
