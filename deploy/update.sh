#!/usr/bin/env bash
set -euo pipefail
if [[ ${EUID} -ne 0 ]]; then echo 'Run with sudo'; exit 1; fi
if [[ ! -f /etc/internet-shop.env ]]; then echo 'Create /etc/internet-shop.env first'; exit 1; fi
set -a
source /etc/internet-shop.env
set +a
root=/srv/internet-shop
repo=https://github.com/Terractov-zlo/coursework-Khasnov-Aziz.git
ref=${1:-main}
if [[ ! $ref =~ ^[A-Za-z0-9._/-]+$ ]] || [[ $ref == -* ]]; then echo 'Invalid git ref'; exit 1; fi
install -d -o internet-shop -g internet-shop "$root/releases" "$root/backups"
release="$root/releases/$(date -u +%Y%m%dT%H%M%SZ)-$RANDOM"
previous=''
if [[ -L "$root/current" ]]; then
    previous=$(readlink -f "$root/current")
elif [[ -e "$root/current" ]]; then
    echo 'current must be a release symlink'; exit 1
fi
if [[ -n $previous && $previous != "$root/releases/"* ]]; then echo 'Unexpected current symlink'; exit 1; fi
runuser -u internet-shop -- git clone --depth 1 --branch "$ref" "$repo" "$release"
chmod 750 "$release"
if [[ -n $previous ]]; then
    # pg_dump uses the configured connection, and backups stay readable only to the service user.
    runuser -u internet-shop -- node "$release/deploy/backup-db.js" "$root/backups/$(date -u +%Y%m%dT%H%M%SZ).dump"
fi
cd "$release"
runuser -u internet-shop -- npm ci --include=dev
runuser -u internet-shop -- npm run db:generate
runuser -u internet-shop -- npm run db:migrate
runuser -u internet-shop -- npm run db:seed
ln -sfn "$release" "$root/current"
systemctl daemon-reload
ready=0
if systemctl restart internet-shop; then
    for attempt in {1..20}; do
        if runuser -u internet-shop -- env SMOKE_BASE_URL=http://127.0.0.1:3100 node scripts/smoke.js; then ready=1; break; fi
        sleep 2
    done
fi
if [[ $ready != 1 ]]; then
    if [[ -n $previous ]]; then ln -sfn "$previous" "$root/current"; systemctl restart internet-shop; fi
    echo 'Smoke failed; inspect journalctl -u internet-shop. Database migrations were not reversed.'
    exit 1
fi
runuser -u internet-shop -- git rev-parse HEAD
echo 'Release verified. Check the public HTTPS URL as well.'
