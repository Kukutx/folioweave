import { unstable_cache } from "next/cache";
import { NextResponse } from "next/server";
import { XMLParser } from "fast-xml-parser";
import { cachePolicy, publicCacheControl } from "@/config/cache";
import { podcastFeeds } from "@/demo/podcasts";
import { siteConfig } from "@/config/site";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: false,
  trimValues: true,
});

function firstHttp(...values: unknown[]) {
  for (const value of values.flat(3)) {
    if (typeof value === "string" && /^https?:\/\//i.test(value.trim())) {
      return value.trim();
    }
  }
  return "";
}

function pickArtwork(channel: Record<string, unknown>) {
  const itunes = channel["itunes:image"] as Record<string, unknown> | undefined;
  const image = channel.image as Record<string, unknown> | undefined;
  const media = channel["media:thumbnail"] as
    Record<string, unknown> | undefined;
  return firstHttp(itunes?.["@_href"], image?.url, media?.["@_url"]);
}

/** A feed's title and artwork; throws when the feed cannot be read. */
async function readFeed(feed: (typeof podcastFeeds)[number]) {
  const policy = cachePolicy.podcasts;
  // Some feeds are several megabytes, above Next's per-entry Data Cache limit.
  // Fetch raw XML uncached, parse it, then cache only the compact summaries.
  const response = await fetch(feed.rss, {
    cache: "no-store",
    signal: AbortSignal.timeout(policy.requestTimeoutMs),
    headers: {
      "User-Agent": `${siteConfig.identity.initials}Portfolio/1.0 (+${siteConfig.origin})`,
    },
  });
  if (!response.ok) throw new Error(String(response.status));

  const maximumBytes = 8 * 1024 * 1024;
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Empty feed");
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maximumBytes) throw new Error("Feed exceeds 8 MiB");
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
  const xml = Buffer.concat(chunks).toString("utf8");
  const parsed = parser.parse(xml);
  const channel = (parsed?.rss?.channel ?? parsed?.feed ?? {}) as Record<
    string,
    unknown
  >;
  const title = typeof channel.title === "string" ? channel.title : feed.title;
  return { ...feed, title, artwork: pickArtwork(channel) };
}

/** Each feed's summary is cached on its own and only when it was read: a
 * failure throws past the cache, so one upstream blip never blanks a feed's
 * artwork for the whole revalidation period. */
const feedSummaries = podcastFeeds.map((feed) =>
  unstable_cache(
    () => readFeed(feed),
    ["portfolio-podcast-summary-v3", feed.rss],
    {
      revalidate: cachePolicy.podcasts.dataRevalidateSeconds,
      tags: ["portfolio-podcasts"],
    },
  ),
);

async function getPodcastSummaries() {
  const results = await Promise.allSettled(
    feedSummaries.map((summary) => summary()),
  );
  return {
    complete: results.every((result) => result.status === "fulfilled"),
    feeds: results.map((result, index) =>
      result.status === "fulfilled"
        ? result.value
        : { ...podcastFeeds[index], artwork: "" },
    ),
  };
}

export async function handlePodcastRequest() {
  if (!siteConfig.features.demoRoutes) {
    return NextResponse.json({ error: "Not Found" }, { status: 404 });
  }

  const policy = cachePolicy.podcasts;
  const { complete, feeds } = await getPodcastSummaries();
  // A partial answer is not cached downstream either; the next request
  // tries the missing feeds again.
  return NextResponse.json(feeds, {
    headers: {
      "Cache-Control": complete ? publicCacheControl(policy) : "no-store",
    },
  });
}
