# VPS deployment

This project is prepared for a single Ubuntu VPS running Docker Compose and Caddy.
Caddy serves the React build and proxies `/api` and `/socket.io` to Express. It supports an initial HTTP deployment by IP and a later HTTPS deployment by domain.
SQLite is stored in the persistent `roadmap-data` Docker volume.

## Prerequisites

- Ubuntu VPS with a public IPv4 address
- A domain name
- DNS `A` record pointing the domain to the VPS
- Docker Engine and the Docker Compose plugin
- Git

Open ports 80 and 443 in the VPS firewall. Do not expose port 4000 publicly.

## First deployment

On the VPS:

```bash
git clone <YOUR_REPOSITORY_URL> uia-roadmap
cd uia-roadmap
cp .env.example .env
nano .env
```

For an initial IP-based deployment, set these values in `.env`:

```env
PUBLIC_ORIGIN=http://YOUR_VPS_IP
CADDY_ADDRESS=:80
COOKIE_SECURE=false
```

Replace `YOUR_VPS_IP` with the VPS public IP. Replace `JWT_SECRET` with a random value:

```bash
openssl rand -base64 48
```

Start the application:

```bash
docker compose up -d --build
```

Check the services:

```bash
docker compose ps
docker compose logs -f --tail=100 server
docker compose logs -f --tail=100 caddy
```

Open `http://YOUR_VPS_IP/`. IP mode is HTTP only; a public HTTPS certificate normally requires a domain name.

When you later obtain a domain, change `.env` to:

```env
PUBLIC_ORIGIN=https://roadmap.example.com
CADDY_ADDRESS=roadmap.example.com
COOKIE_SECURE=true
```

Point the domain's DNS record to the VPS, then run `docker compose up -d --build`. Caddy will automatically obtain the HTTPS certificate.

The server container runs `prisma migrate deploy` before starting Express. It does not run development migrations.

## Create or update an administrator

Do not put passwords in Git. Run this on the VPS, replacing the values as needed:

```bash
docker compose exec server node --input-type=module -e "import { PrismaClient } from '@prisma/client'; import bcrypt from 'bcryptjs'; const prisma = new PrismaClient(); const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12); const user = await prisma.user.upsert({ where: { email: process.env.ADMIN_EMAIL }, update: { passwordHash, role: 'ADMIN', name: process.env.ADMIN_NAME }, create: { email: process.env.ADMIN_EMAIL, passwordHash, role: 'ADMIN', name: process.env.ADMIN_NAME } }); console.log({ email: user.email, role: user.role }); await prisma.\$disconnect();" \
  -e ADMIN_EMAIL=admin@example.com \
  -e ADMIN_NAME="Site Administrator" \
  -e ADMIN_PASSWORD='replace-this-password'
```

Use a strong password and remove it from your shell history when finished.

## Updating the deployed website

The source remains editable locally. Commit and push changes to Git, then update the VPS:

```bash
cd ~/uia-roadmap
git pull --ff-only
docker compose up -d --build
```

The client and server are rebuilt. Database migrations are applied automatically before the server starts. The SQLite data volume is preserved.

To check the deployed health endpoint:

```bash
curl https://YOUR_DOMAIN/api/health
```

Expected response:

```json
{"ok":true}
```

## Backups

The database is inside the `roadmap-data` Docker volume. Create a backup before deployments and regularly with cron:

```bash
mkdir -p ~/roadmap-backups
docker compose stop server
docker run --rm \
  -v uia-roadmap_roadmap-data:/data:ro \
  -v ~/roadmap-backups:/backup \
  alpine sh -c 'cp /data/roadmap.db /backup/roadmap-$(date +%F-%H%M).db'
docker compose start server
```

The exact volume name can be checked with `docker volume ls`. Copy backups to another machine or cloud storage; a backup on the same VPS is not sufficient protection.

## Useful commands

```bash
docker compose restart
docker compose logs -f server
docker compose logs -f caddy
docker compose down                 # stops containers; keeps named volumes
docker compose up -d --build
docker volume ls
```

Never run `docker compose down -v` unless you intentionally want to delete the database and Caddy certificates.

## Firewall example

With UFW:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

## Editing after deployment

Recommended workflow:

1. Edit and test locally.
2. Run `npm run build` in `client`.
3. Commit and push to Git.
4. SSH into the VPS.
5. Run `git pull --ff-only` and `docker compose up -d --build`.

For automatic deployment, add a GitHub Actions workflow later that SSHes into the VPS and runs the same two commands. Keep `.env`, the SQLite volume, and SSH private keys outside the repository.
