import localFont from "next/font/local";

// Two families, self-hosted: Public Sans for text and Source Serif 4 for the
// name and headings (both SIL Open Font License 1.1; files from Fontsource,
// variable weight, upright only, so the template sets no italics). Each
// family is split like Google Fonts serves it: the Latin file covers Italian
// and English, the Latin Extended file loads only for pages that use those
// letters (unicode-range). The halves are separate font families, listed
// extended first in the stylesheet (--sans, --serif), as Bottega explains in
// its fonts.ts. Font loader values must be literals, so the ranges are
// written out. The metric-matched fallbacks are written in host.css.

export const sans = localFont({
  src: "./fonts/public-sans-latin.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--scrittoio-sans",
  adjustFontFallback: false,
  fallback: ["Scrittoio Sans Fallback", "system-ui", "sans-serif"],
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
});

export const sansExtended = localFont({
  src: "./fonts/public-sans-latin-ext.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--scrittoio-sans-extended",
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

export const serif = localFont({
  src: "./fonts/source-serif-latin.woff2",
  weight: "200 900",
  style: "normal",
  display: "swap",
  variable: "--scrittoio-serif",
  adjustFontFallback: false,
  fallback: ["Scrittoio Serif Fallback", "Georgia", "serif"],
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
});

export const serifExtended = localFont({
  src: "./fonts/source-serif-latin-ext.woff2",
  weight: "200 900",
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--scrittoio-serif-extended",
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});
