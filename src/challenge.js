// A challenge travels inside the link, after the #, so there is no server and nothing to log in to.
// It looks like #c1xa-k3f9z-41-Vijay: version 1, team, how the name is written, balls, runs, name.

export const NAME_LENGTH = 12;
const MOST_RUNS = 200;

const letters = (text) => Array.from(text.normalize("NFC"));
/** A name safe to show: one line, no control or direction-changing characters, and not too long. */
export const tidyName = (name) => letters(String(name).replace(/\s+/g, " ").replace(/\p{Cc}|(?![\u200c\u200d])\p{Cf}/gu, "").trim()).slice(0, NAME_LENGTH).join("").trim();

export const newSeed = () => Math.floor(Math.random() * 2 ** 32);

export function writeChallenge({ seed, runs, name, christmas }) {
  const tidy = tidyName(name) || "A friend";
  const plain = /^[A-Za-z0-9]+( [A-Za-z0-9]+)*$/.test(tidy);
  const written = plain ? tidy.replaceAll(" ", "-") : [...new TextEncoder().encode(tidy)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `#c1${christmas ? "x" : "u"}${plain ? "a" : "h"}-${seed.toString(36)}-${runs}-${written}`;
}

/** The challenge in a link, or null if there is none or it has been damaged. */
export function readChallenge(hash) {
  const found = /^#c1([xu])([ah])-([0-9a-z]{1,7})-(\d{1,3})-([A-Za-z0-9-]{1,120})$/.exec(hash);
  if (!found) return null;
  const [, team, kind, balls, score, written] = found;
  const seed = parseInt(balls, 36), runs = Number(score);
  if (seed >= 2 ** 32 || runs > MOST_RUNS) return null;
  let name = written.replaceAll("-", " ");
  if (kind === "h") {
    if (!/^([0-9a-f]{2})+$/.test(written)) return null;
    try {
      name = new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(written.match(/../g), (b) => parseInt(b, 16)));
    } catch { return null; }
  }
  name = tidyName(name);
  return name ? { seed, runs, name, christmas: team === "x" } : null;
}
