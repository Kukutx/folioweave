- Deploys leave out the framework's files a site does not use. The example
  profile's files (`/assets/demo/`, such as `example-resume.pdf`,
  `/assets/showcase/`, `/media/` and `/ogportfolio-logo.webp`) and the
  pictures of a template's sample are published only when the site's content
  uses them; a template's own files (`/templates/refract/` with its fonts and
  credits, `/templates/stack/`, `/templates/ticket-club/`, and Classic's
  `/assets/bird-cells-new.svg`, `/fonts/caveat-latin-400.woff2` and
  `/fonts/Caveat-OFL.txt`) only with that template. A site's own files in
  `public/` always stay, also in those folders. Before, every Firebase export,
  Cloudflare Worker and Vercel build served all of them; the next deploy takes
  them off a live site. Vercel leaves them out in its own builds, not in
  `vercel build` on your computer.
