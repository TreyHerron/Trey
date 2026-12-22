# Team Fuel · Trey Herron: website

Static site for Team Fuel (mentors Trey & Mamie Herron).

- `index.html`: home
- `about.html`: about Trey
- `offer.html`: The System
- `clients.html`: Clients
- `img/`: photos

No build step. On Cloudflare (Workers, connected to this repository): leave the build command empty, deploy command `npx wrangler deploy`. Settings are in `wrangler.jsonc`.
