// The response headers every page carries, shared by next.config.ts (Vercel,
// Cloudflare, local) and scripts/deploy.mjs (static hosts, which serve them
// from their own configuration).

/** A DNS host name with at least one dot (`cdn.example.com`, `xn--…`) and an
 * optional port: the only kind of host a plugin may add to the policy. The URL
 * parser accepts `*`, `;`, `,` and quotes in host names, and any of those in
 * a policy source would widen it or start a directive of its own. */
const hostPattern =
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?(?::\d{1,5})?$/;

/** True for an exact credential-free `https://host[:port]` origin. */
export function isHttpsOrigin(value) {
  return (
    typeof value === "string" &&
    /^https:\/\/[^/?#]+$/.test(value) &&
    hostPattern.test(value.slice("https://".length))
  );
}

/** True for a credential-free HTTPS URL on such a host; its origin is safe to
 * place in the policy. */
export function isHttpsUrl(value) {
  if (
    typeof value !== "string" ||
    !/^https:\/\//.test(value) ||
    /[\s\\]/.test(value)
  )
    return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      isHttpsOrigin(url.origin)
    );
  } catch {
    return false;
  }
}

/**
 * @param {{ development?: boolean, network?: Record<string, string[]> }} options
 *   `network` holds the extra sources plugins declare per CSP directive
 *   (src/portfolio/security.generated.json).
 * @returns {{ key: string, value: string }[]}
 */
export function securityHeaders({ development = false, network = {} } = {}) {
  for (const [name, sources] of Object.entries(network))
    for (const source of sources)
      if (!isHttpsOrigin(source))
        throw new Error(
          `Refusing ${name} source ${JSON.stringify(source)}: not an exact HTTPS origin`,
        );
  const contentSecurityPolicy = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    // mailto: lets a contact form without JavaScript hand its message to
    // the visitor's mail app (the Stack template's form does).
    "form-action 'self' mailto:",
    `script-src 'self' 'unsafe-inline'${development ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${development ? " ws: wss:" : ""}`,
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
  ]
    .map((directive) => {
      const name = directive.split(" ")[0];
      const sources = network[name] ?? [];
      return sources.length ? `${directive} ${sources.join(" ")}` : directive;
    })
    .concat(
      Object.entries(network)
        .filter(([name]) => name === "frame-src")
        .map(([name, sources]) => `${name} 'self' ${sources.join(" ")}`),
    )
    .join("; ");

  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
    {
      key: "Permissions-Policy",
      value:
        "camera=(self), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=(), browsing-topics=()",
    },
    {
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains; preload",
    },
  ];
}
