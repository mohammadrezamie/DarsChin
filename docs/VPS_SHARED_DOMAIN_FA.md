# A separate DarsChin domain on a shared VPS without changing Tekin

A VPS can host multiple domains and separate applications. Keep domain ownership, databases, environments, internal ports, services, and certificates separate. Buying a domain does not require buying a new server.

This is a proposed pilot topology, not a record of what is deployed or authorization to change the server. Follow the [deployment and rollback guide](DEPLOYMENT.md) and the [shared-host operations boundary](SHARED_VPS_GITHUB_OPERATIONS_2026-10-26_FA.md) before any separately authorized server work.

## 1. Proposed topology

```text
                     Internet
                        |
                   Shared VPS IP
                        |
               Existing Nginx :80/:443
                    /                   \
         takin.example.ir          darschyn.example.ir
         Takin: PHP/Laravel        DarsChin: Node/Express
         existing upstream        127.0.0.1:3001
                    \                   /
               Separate environments, files, and databases
```

- Point the DarsChin `A` record at the same server IPv4 address. Add `AAAA` only if IPv6 actually works. Do not change Tekin's records.
- Keep existing Nginx as the only public listener on ports 80 and 443. Use a separate DarsChin virtual host (example: `deploy/nginx-darschyn.conf.example`). Do not start the full Caddy stack with `docker compose ... up` if Tekin's Nginx already owns those ports.
- Bind DarsChin to a loopback-only host port such as `127.0.0.1:3001`. If 3001 is occupied, choose a free port; the internal container port stays 3000.
- Use separate files, private environment variables, backups, volumes, and system accounts. Do not run installation or removal commands in the Tekin directory.
- Nginx must forward the original `Host` to Express. Once DNS is in place, use the existing certificate tooling to enable TLS for the new domain. Check HTTPS and Tekin availability before and after the change.

## 2. Bring up the local service first

For authorized server work only, in the DarsChin checkout, after preparing the private `deploy/.env.vps` file:

```bash
sudo ss -lntp | grep -E ':(80|443|3000|3001)\\b' || true
# Set DARSCHYN_LOCAL_PORT=3001 and dedicated secrets in deploy/.env.vps.
docker compose -f compose.yaml -f compose.pilot-ssh.yaml --env-file deploy/.env.vps config -q
docker compose -f compose.yaml -f compose.pilot-ssh.yaml --env-file deploy/.env.vps up -d --build darschin
curl -fsS http://127.0.0.1:3001/api/health
```

Start only the `darschin` service, not the Caddy proxy. To test from an authorized laptop, use an SSH tunnel:

```bash
ssh -L 3001:127.0.0.1:3001 USER@VPS_IP
```

Open `http://localhost:3001/demo/student`. Do not test real account forms over the public internet until TLS is working.

## 3. Enable the separate Nginx domain

1. Choose a separate domain (for example, under .ir or .com). Check availability and the current price with the registrar before buying.
2. Point DNS to the shared VPS. DNS propagation and certificate setup can take minutes to hours depending on TTL; do not promise an exact duration.
3. Copy the example virtual host into a **new file** for DarsChin. Change the example upstream from 3000 to `3001` and set `server_name` to the new domain.
4. Back up the current configuration and run `sudo nginx -t` before enabling or reloading it. Do not reload if validation fails.
5. Issue the new HTTPS certificate using the existing Nginx procedure. Verify both `curl -I https://YOUR_DARSCHYN_DOMAIN/` and `curl -I https://TAKIN_EXISTING_DOMAIN/`.
6. Add the new domain to `TURNSTILE_ALLOWED_HOSTNAMES` and scope its CAPTCHA key to that hostname.

Sharing a VPS couples the applications' availability and security to the same storage, CPU, memory, and network. Reassess resources and physical isolation before university-wide operation. The pilot allows a single process only; JSON persistence is not suitable for multiple replicas.

## 4. Operations to avoid

- Do not use `docker compose up -d` to start Caddy while Tekin's Nginx owns ports 80 and 443.
- Do not assign the same host port to both services or expose Node at `0.0.0.0:3001`.
- Do not use `rm -rf`, `git clean`, or `reset` in the Tekin or DarsChin production checkout.
- Do not share an `.env` file, JWT secret, NiazPardaz credential, backup, or database between the products.
- Do not present the installation as ready for real student data until SMTP/SMS, registration, permissions, backup, and restoration have been tested.

## 5. Future dedicated deployment

On an empty VPS dedicated to DarsChin, `compose.yaml` and Caddy can handle HTTPS. On the shared Tekin VPS, keep the existing Nginx and run only the DarsChin application service.
