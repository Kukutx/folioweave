// Serves a static export (the Firebase build in out/) on the loopback
// interface, resolving addresses the way static hosts do: /about is
// about.html or about/index.html, and an unknown address gets 404.html.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".pdf": "application/pdf",
};

/** The file under `directory` that a static host serves for `pathname`, or null. */
export function resolveStatic(directory, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const base = path.resolve(directory);
  const target = path.resolve(base, `.${path.posix.normalize(decoded)}`);
  if (target !== base && !target.startsWith(`${base}${path.sep}`)) return null;
  const candidates = decoded.endsWith("/")
    ? [path.join(target, "index.html")]
    : [target, `${target}.html`, path.join(target, "index.html")];
  return (
    candidates.find((file) => {
      try {
        return fs.statSync(file).isFile();
      } catch {
        return false;
      }
    }) ?? null
  );
}

/** Starts the server; resolves to { url, close() }. */
export function serveStatic(directory, { port = 0, host = "127.0.0.1" } = {}) {
  const server = http.createServer((request, response) => {
    const { pathname } = new URL(request.url, "http://localhost");
    const file = resolveStatic(directory, pathname);
    const notFound = file ? null : resolveStatic(directory, "/404.html");
    const served = file ?? notFound;
    if (!served || !["GET", "HEAD"].includes(request.method)) {
      response.writeHead(served ? 405 : 404, { "Content-Type": TYPES[".txt"] });
      response.end(served ? "Method not allowed" : "Not found");
      return;
    }
    response.writeHead(file ? 200 : 404, {
      "Content-Type":
        TYPES[path.extname(served).toLowerCase()] ?? "application/octet-stream",
      "Cache-Control": "no-store",
    });
    if (request.method === "HEAD") response.end();
    else fs.createReadStream(served).pipe(response);
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      const { port: chosen } = server.address();
      resolve({
        url: `http://${host}:${chosen}`,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}
