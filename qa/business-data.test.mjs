// What every store template shares about a business: its schema.org data,
// its registration line, and how ratings and reviews read in each language.
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import * as esbuild from "esbuild";

const root = path.resolve(import.meta.dirname, "..");
async function load(file) {
  const bundled = await esbuild.build({
    absWorkingDir: root,
    entryPoints: [path.join(root, file)],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    logLevel: "silent",
  });
  return import(
    `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].contents).toString("base64")}`
  );
}
const data = await load("src/lib/business-data.ts");
const reviews = await load("src/lib/reviews.ts");

const location = {
  id: "centro",
  name: "Bottega in centro",
  street: "Via Roma, 1",
  postalCode: "00100",
  city: "Roma",
  country: "IT",
  links: [
    { label: "Instagram", href: "https://example.com/bottega" },
    { label: "Mappa", href: "https://example.com/map" },
  ],
  openingHours: [{ days: ["mo", "tu"], opens: "09:00", closes: "13:00" }],
};
const context = (store = {}) => ({
  site: {
    origin: "https://bottega.example",
    assets: { socialPreview: "/og.png" },
  },
  store: {
    contact: {
      whatsapp: "+390000000001",
      email: "ciao@example.com",
      links: [{ label: "Instagram", href: "https://example.com/bottega" }],
    },
    locations: [location],
    ...store,
  },
});

test("a location is published the same way by every store template", () => {
  const place = data.businessPlace(
    context({ legal: { name: "Bottega S.r.l.", vat: "00000000000" } }),
    location,
    { type: "Store", image: "/hero.jpg", extra: { priceRange: "€€" } },
  );
  assert.equal(place["@type"], "Store");
  assert.equal(place.image, "https://bottega.example/hero.jpg");
  // Without a phone of its own or the store's, WhatsApp is the number.
  assert.equal(place.telephone, "+390000000001");
  assert.equal(place.legalName, "Bottega S.r.l.");
  assert.equal(place.vatID, "00000000000");
  assert.equal(place.priceRange, "€€");
  assert.deepEqual(place.sameAs, [
    "https://example.com/bottega",
    "https://example.com/map",
  ]);
  assert.deepEqual(place.openingHoursSpecification[0].dayOfWeek, [
    "Monday",
    "Tuesday",
  ]);
  assert.equal(place.address.postalCode, "00100");
  const bare = data.businessPlace(
    context(),
    { ...location, links: [] },
    {
      type: "LocalBusiness",
    },
  );
  assert.equal("legalName" in bare, false);
  assert.equal(bare.image, "https://bottega.example/og.png");
  assert.deepEqual(
    data.faqPage([{ question: "Q?", answer: "A." }]).mainEntity,
    [
      {
        "@type": "Question",
        name: "Q?",
        acceptedAnswer: { "@type": "Answer", text: "A." },
      },
    ],
  );
});

test("a rating names its site, scale, count and the day it was read", () => {
  const rating = {
    source: "Google",
    value: 4.8,
    count: 132,
    href: "https://example.com/reviews",
    asOf: "2026-12-01",
  };
  assert.deepEqual(reviews.ratingParts(rating, "it-IT"), {
    source: "Google",
    score: "4,8/5",
    count: "132 recensioni",
    asOf: "aggiornato al 1\u00a0dic\u00a02026",
    link: {
      href: "https://example.com/reviews",
      label: "Leggi le recensioni su Google",
    },
  });
  const booking = reviews.ratingParts(
    {
      source: "Booking.com",
      value: 9.4,
      best: 10,
      count: 1,
      asOf: "2026-12-01",
    },
    "en-GB",
  );
  assert.equal(booking.score, "9.4/10");
  assert.equal(booking.count, "1 review");
  assert.equal(booking.asOf, "as of 1\u00a0Dec\u00a02026");
  assert.equal(booking.link, undefined);
  assert.match(reviews.ratingParts(rating, "zh-CN").asOf, /^截至 2026/);
});

test("a review's stars and byline read naturally", () => {
  assert.deepEqual(reviews.reviewStars(4, "it-IT"), {
    text: "★★★★☆",
    label: "4 stelle su 5",
  });
  assert.equal(reviews.reviewStars(1, "en-GB").label, "1 star out of 5");
  assert.deepEqual(
    reviews.reviewByline(
      { text: "…", author: "Giulia R.", source: "Google", date: "2026-03-31" },
      "it-IT",
    ),
    ["Giulia R.", "Google", "marzo 2026"],
  );
  assert.deepEqual(
    reviews.reviewByline({ text: "…", author: "Luca" }, "en-GB"),
    ["Luca"],
  );
});
