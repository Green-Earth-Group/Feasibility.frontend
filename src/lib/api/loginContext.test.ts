import { parse } from "node-html-parser";
import { describe, expect, it } from "vitest";
import { fetchLoginContext, readLoginPage } from "./loginContext";

const page = (links: "0" | "1", widget = "") =>
  `<html><body data-links="${links}"><form><div id="linkPanel"${links === "1" ? "" : " hidden"}>${widget}<button id="linkBtn">Email me a sign-in link</button></div></form></body></html>`;

describe("readLoginPage", () => {
  it("links on, with the spam check's key, as the backend renders it", () => {
    const html = page("1", '<div class="auth-turnstile cf-turnstile" data-sitekey="1x00000000000000000000AA" data-action="signin"></div>');
    expect(readLoginPage(parse(html))).toEqual({ linksOn: true, turnstileSiteKey: "1x00000000000000000000AA" });
  });
  it("links on without a spam check", () => {
    expect(readLoginPage(parse(page("1")))).toEqual({ linksOn: true, turnstileSiteKey: "" });
  });
  it("links off: password only, no key", () => {
    expect(readLoginPage(parse(page("0")))).toEqual({ linksOn: false, turnstileSiteKey: "" });
  });
});

describe("fetchLoginContext", () => {
  it("fails, without guessing, when the backend's page does not answer", async () => {
    const fetcher = (async () => new Response("down", { status: 502 })) as unknown as typeof fetch;
    await expect(fetchLoginContext(fetcher)).rejects.toThrow(/502/);
  });
});
