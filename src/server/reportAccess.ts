import { env } from "cloudflare:workers";
import {
  createHmac,
  createPrivateKey,
  createPublicKey,
  sign,
} from "node:crypto";
import { Buffer } from "node:buffer";
function key() {
  if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32)
    throw Error("Signing unavailable");
  const seed = createHmac("sha256", env.BETTER_AUTH_SECRET)
    .update("geniotek-read-only-reports-v1")
    .digest();
  return createPrivateKey({
    key: Buffer.concat([
      Buffer.from("302e020100300506032b657004220420", "hex"),
      seed,
    ]),
    format: "der",
    type: "pkcs8",
  });
}
export function reportPublicKey() {
  return createPublicKey(key()).export({ format: "jwk" }).x;
}
const allowed = new Set([
  "/api/sources",
  "/api/sources/snapshot",
  "/api/sources/ga4",
  "/api/sources/gsc",
  "/api/sources/clarity",
  "/api/date-report",
  "/api/ga-breakdown",
  "/api/page-releases",
  "/api/weekly-report",
]);
export async function getReport(path: string) {
  const origin = "https://metribee-analytics.hybrid-l120v-5109.chatgpt.site";
  const url = new URL(path, origin);
  if (
    url.origin !== origin ||
    !allowed.has(url.pathname) ||
    url.pathname + url.search !== path
  )
    throw Error("Invalid report");
  const time = String(Date.now());
  const signature = sign(
    null,
    Buffer.from(["geniotek-reports-v1", time, path].join("\n")),
    key(),
  ).toString("base64");
  const res = await fetch(url, {
    headers: { "x-report-time": time, "x-report-signature": signature },
    redirect: "manual",
    cache: "no-store",
  });
  if (!res.headers.get("content-type")?.includes("application/json"))
    return { status: 502, body: "{}" };
  return { status: res.status, body: await res.text() };
}
