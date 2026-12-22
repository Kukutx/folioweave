// Locanda, the template for a B&B, guesthouse or small hotel: its wording in
// three languages, the options its sample uses, the rooms page, where "Check
// availability" leads depending on the plugins a site enables, the times and
// rooms it gives search engines and the registration codes in its footer.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import * as esbuild from "esbuild";
import {
  loadCatalog,
  templatePages,
  validateExtensionOptions,
} from "../src/core/extensions.mjs";
import { createProjectContext } from "../scripts/project-context.mjs";
import { DEMO_PROFILE } from "../src/core/profile-files.mjs";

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
const copy = await load("src/templates/locanda/copy.ts");
const locanda = await load("src/templates/locanda/locanda.ts");
const data = await load("src/templates/locanda/structured-data.ts");
const legalLib = await load("src/lib/legal.ts");
const manifest = loadCatalog(root).templates.find(
  (item) => item.id === "locanda",
);
const sample = JSON.parse(
  fs.readFileSync(path.join(root, "src/templates/locanda/sample.json"), "utf8"),
);
const settings = sample.template.settings.locanda;
const { rooms, legal } = sample.store;

test("every label is in the options schema and worded in Italian, English and Chinese", () => {
  const schemaKeys =
    manifest.optionsSchema.properties.labels.propertyNames.enum;
  assert.deepEqual([...schemaKeys].sort(), [...copy.LABEL_KEYS].sort());
  for (const locale of ["it-IT", "en-GB", "zh-CN"]) {
    const text = copy.locandaCopy(locale);
    for (const key of copy.LABEL_KEYS)
      assert.ok(text[key]?.trim(), `${locale} has no ${key}`);
  }
  assert.equal(
    copy.locandaCopy("it-IT", { book: "Prenota ora" }).book,
    "Prenota ora",
  );
  assert.equal(copy.locandaCopy("fr-FR").book, "Check availability");
});

test("the sample's settings are valid options and publish the rooms page", () => {
  validateExtensionOptions(manifest, settings);
  assert.throws(
    () => validateExtensionOptions(manifest, { palette: "neon" }),
    /locanda options are not valid/,
  );
  // Rooms and registration details belong to the store block now.
  for (const moved of [{ rooms }, { legal }])
    assert.throws(
      () => validateExtensionOptions(manifest, moved),
      /locanda options are not valid/,
    );
  const pagesFor = (options, store = sample.store) =>
    templatePages({
      template: manifest,
      options,
      profile: {
        store,
        template: { id: "locanda", settings: { locanda: options } },
      },
    }).map((page) => page.href);
  assert.deepEqual(pagesFor(settings), ["/camere"]);
  assert.deepEqual(
    pagesFor({}, { locations: [], rooms: [{ id: "a", name: "A" }] }),
    ["/rooms"],
  );
  assert.deepEqual(pagesFor({ roomsPath: "camere" }, { locations: [] }), []);
});

test("the store block keeps room ids distinct and the codes well formed", async () => {
  const { validate } = await createProjectContext(root);
  const demo = JSON.parse(
    fs.readFileSync(path.join(root, DEMO_PROFILE), "utf8"),
  );
  const withStore = (store) => ({
    ...demo,
    store: { locations: [], ...store },
  });
  assert.ok(
    validate(withStore({ rooms, legal })),
    JSON.stringify(validate.errors),
  );
  // Room ids are their anchors on the rooms page, so they must differ.
  assert.equal(
    validate(
      withStore({
        rooms: [
          { id: "fico", name: "Fico" },
          { id: "fico", name: "Fico 2" },
        ],
      }),
    ),
    false,
  );
  assert.match(JSON.stringify(validate.errors), /uniqueBy/);
  assert.equal(validate(withStore({ legal: { cin: "it-123" } })), false);
});

function context({ links = [], contact = {}, options = {}, store = {} } = {}) {
  return {
    site: {
      identity: { name: "Casa", locale: "it-IT" },
      location: { timeZone: "Europe/Rome" },
      origin: "https://casa.example",
      assets: { socialPreview: "/og.png" },
    },
    store: {
      contact,
      locations: [
        { id: "casa", name: "Casa", city: "Colleverde", country: "IT" },
      ],
      ...store,
    },
    pluginLinks: links,
    language: {
      locale: "it-IT",
      path: "",
      label: "Italiano",
      dir: "ltr",
      default: true,
    },
    options,
    capabilities: { writing: false },
  };
}
const action = (path, title) => ({
  id: path,
  kind: "action",
  path,
  href: `#${path}`,
  title,
});
const room = { id: "fico", name: "Camera Fico" };

test("Check availability opens the booking form, else a chat, else a call", () => {
  const phone = "+390000000000";
  const withBooking = locanda.locandaOf(
    context({
      links: [action("book", "Book")],
      contact: { phone, whatsapp: phone },
    }),
  );
  assert.equal(withBooking.reserveHref, "#book");
  assert.equal(withBooking.reserveRoom(room), "#book");
  const chat = locanda.locandaOf(
    context({ contact: { phone, whatsapp: phone } }),
  );
  assert.match(
    chat.reserveHref,
    /^https:\/\/wa\.me\/390000000000\?text=Buongiorno/,
  );
  // A room's own button names the room in the message it starts.
  assert.match(
    decodeURIComponent(chat.reserveRoom(room)),
    /text=Camera Fico · Buongiorno/,
  );
  assert.equal(
    locanda.locandaOf(context({ contact: { phone } })).reserveHref,
    `tel:${phone}`,
  );
  assert.equal(
    locanda
      .locandaOf(
        context({
          links: [action("book", "Book")],
          options: { reserveHref: "https://booking.example/casa" },
        }),
      )
      .reserveRoom(room),
    "https://booking.example/casa",
  );
  assert.equal(locanda.locandaOf(context()).reserveHref, undefined);
});

test("navigation follows the content; plugin actions use the site's words", () => {
  const plain = locanda.locandaOf(
    context({ links: [action("contact-form", "Contact")] }),
  );
  assert.deepEqual(
    plain.nav.map((item) => item.href),
    ["/#stores", "/#contact"],
  );
  assert.equal(plain.roomsHref, undefined);
  assert.deepEqual(
    plain.actions.map((item) => item.label),
    ["Scrivici un messaggio"],
  );
  const full = locanda.locandaOf(
    context({ options: settings, store: { rooms } }),
  );
  assert.deepEqual(
    full.nav.map((item) => item.href),
    ["/camere", "/#house", "/#stay", "/#around", "/#stores", "/#contact"],
  );
  assert.equal(full.roomHref("gelso"), "/camere#gelso");
  // Every link in the navigation lands on a section the template declares.
  for (const item of full.nav.filter((entry) => entry.href.includes("#")))
    assert.ok(manifest.sections.includes(item.href.split("#")[1]), item.href);
});

test("room facts read naturally in each language", () => {
  const it = copy.locandaCopy("it-IT");
  const en = copy.locandaCopy("en-GB");
  assert.equal(locanda.guestsLabel(it, 1), "1 ospite");
  assert.equal(locanda.guestsLabel(it, 3), "3 ospiti");
  assert.equal(locanda.guestsLabel(en, 2), "2 guests");
  assert.equal(locanda.sizeLabel(it, 18.5, "it-IT"), "18,5 m²");
  assert.equal(locanda.sizeLabel(en, 24, "en-GB"), "24 m²");
});

test("search engines get the lodging type, times, amenities and rooms", () => {
  assert.equal(data.clockTime("15:00–20:00", "first"), "15:00");
  assert.equal(data.clockTime("entro le 10.30", "last"), "10:30");
  assert.equal(data.clockTime("dalle 9:00 alle 11:00", "last"), "11:00");
  assert.equal(data.clockTime("su richiesta", "first"), undefined);
  assert.equal(data.clockTime(undefined, "first"), undefined);
  const graph = data.structuredData(
    context({ options: settings, store: { rooms } }),
  )["@graph"];
  assert.equal(graph.length, 1);
  const [place] = graph;
  assert.equal(place["@type"], "BedAndBreakfast");
  assert.equal(place.checkinTime, "15:00");
  assert.equal(place.checkoutTime, "10:30");
  assert.equal(place.petsAllowed, true);
  assert.equal(place.numberOfRooms, rooms.length);
  assert.equal(place.amenityFeature.length, settings.amenities.length);
  const suite = place.containsPlace.find((item) => item.name === "Suite Ulivo");
  assert.deepEqual(suite.occupancy, {
    "@type": "QuantitativeValue",
    maxValue: 4,
  });
  assert.equal(suite.floorSize.unitCode, "MTK");
  assert.equal(suite.url, "https://casa.example/camere#ulivo");
  const bare = data.structuredData(
    context({ options: { lodgingType: "Hotel" } }),
  )["@graph"][0];
  assert.equal(bare["@type"], "Hotel");
  assert.equal("containsPlace" in bare, false);
  assert.equal("checkinTime" in bare, false);
});

test("the footer names the national and regional codes Italian lodging must show", () => {
  const codes = (legal) =>
    locanda.registrationCodes(locanda.locandaOf(context({ store: { legal } })));
  assert.deepEqual(codes(legal), [
    { label: "CIN", code: "IT000000C2EXAMPLE1" },
    { label: "CIR", code: "000000-BB-00001" },
  ]);
  assert.deepEqual(codes({ vat: "00000000000" }), []);
  // Every store template writes the same line from the store block.
  assert.deepEqual(
    legalLib.legalLine(legal, {
      holder: "Casa Gelso",
      copyright: "© 2026",
      labels: legalLib.legalLabels("it-IT"),
    }),
    [
      "© 2026 Casa Gelso di Gelsi Maria",
      "P.IVA 00000000000",
      "CIN IT000000C2EXAMPLE1",
      "CIR 000000-BB-00001",
    ],
  );
  assert.deepEqual(
    legalLib.legalLine(undefined, {
      holder: "Casa Gelso",
      copyright: "© 2026",
      labels: legalLib.legalLabels("en-GB"),
    }),
    ["© 2026 Casa Gelso"],
  );
  // A professional's certified email and register entry follow the codes.
  assert.deepEqual(
    legalLib.legalLine(
      {
        vat: "01234567890",
        pec: "studio@pec.example.it",
        details: [
          { label: "Albo", value: "Ordine degli Avvocati di Milano n. 12345" },
        ],
      },
      {
        holder: "Studio Rinaldi",
        copyright: "© 2026",
        labels: legalLib.legalLabels("it-IT"),
      },
    ),
    [
      "© 2026 Studio Rinaldi",
      "P.IVA 01234567890",
      "PEC studio@pec.example.it",
      "Albo: Ordine degli Avvocati di Milano n. 12345",
    ],
  );
});
