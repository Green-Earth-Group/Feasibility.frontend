/**
 * The notifications' and activity's readers (FET-86; ISO/IEC 27001:2022 A.8.3, GDPR Art. 5(1)(c)): only whitelisted
 * fields, no link that leaves the app, no topic but the account's own inbox, and the bell's badge and times.
 */
import { ago, badge, dayLabel, readActivity, readInbox, safeLink } from "./notifications";

const ID = "6b12c0609434c670b1286937";

describe("readInbox", () => {
  it("keeps the whitelisted fields and drops unusable items", () => {
    const inbox = readInbox({
      items: [
        { id: "n1", event: "report_released", title: "Your report for FE-TEST0001 is ready", body: "Open it.", link: "/account/orders/pub_x", created_at: "2026-12-17T09:00:00Z", read: false, user_id: ID },
        { id: "n2", title: "" },
        "junk",
      ],
      unread: 3,
      topic: `inbox:${ID}`,
    });
    expect(inbox.items).toEqual([
      { id: "n1", event: "report_released", title: "Your report for FE-TEST0001 is ready", body: "Open it.", link: "/account/orders/pub_x", createdAt: "2026-12-17T09:00:00Z", read: false },
    ]);
    expect(inbox.unread).toBe(3);
    expect(inbox.topic).toBe(`inbox:${ID}`);
  });

  it("follows no topic but an inbox", () => {
    expect(readInbox({ topic: `project:${ID}` }).topic).toBeNull();
    expect(readInbox({ topic: "inbox:not-an-id" }).topic).toBeNull();
    expect(readInbox(null)).toEqual({ items: [], unread: 0, topic: null });
    expect(readInbox({ unread: -4 }).unread).toBe(0);
    expect(readInbox({ unread: "7" }).unread).toBe(0);
  });
});

describe("safeLink", () => {
  it.each([
    ["/account/orders/x", "/account/orders/x"],
    ["//evil.example", null],
    ["/\\evil.example", null],
    ["https://evil.example", null],
    ["javascript:alert(1)", null],
    [42, null],
  ])("%s → %s", (value, expected) => expect(safeLink(value)).toBe(expected));
});

describe("readActivity", () => {
  it("reads lines and the next page", () => {
    const page = readActivity({
      items: [{ id: "a1", at: "2026-12-17T09:00:00Z", action: "report_released", summary: "Report for FE-TEST0001 released", ref: "FE-TEST0001", owner_id: ID }, { id: "a2" }],
      next_before: "2026-12-01T00:00:00Z",
    });
    expect(page.items).toEqual([{ id: "a1", at: "2026-12-17T09:00:00Z", action: "report_released", summary: "Report for FE-TEST0001 released", ref: "FE-TEST0001" }]);
    expect(page.nextBefore).toBe("2026-12-01T00:00:00Z");
  });
});

describe("badge and times", () => {
  it("caps the badge", () => {
    expect([badge(0), badge(5), badge(99), badge(100)]).toEqual(["", "5", "99", "99+"]);
  });

  it("says how long ago", () => {
    const now = new Date("2026-12-17T12:00:00Z");
    expect(ago("2026-12-17T11:59:30Z", now)).toBe("just now");
    expect(ago("2026-12-17T11:40:00Z", now)).toBe("20 min ago");
    expect(ago("2026-12-17T09:00:00Z", now)).toBe("3 h ago");
    expect(ago("2026-12-16T09:00:00Z", now)).toBe("yesterday");
    expect(ago("2026-12-13T09:00:00Z", now)).toBe("4 days ago");
    expect(ago("2026-12-01T09:00:00Z", now)).toBe("1 Dec 2026");
    expect(ago(null, now)).toBe("");
    expect(ago("nope", now)).toBe("");
  });

  it("names the days", () => {
    const now = new Date("2026-12-17T12:00:00");
    expect(dayLabel("2026-12-17T08:00:00", now)).toBe("Today");
    expect(dayLabel("2026-12-16T08:00:00", now)).toBe("Yesterday");
    expect(dayLabel("2026-12-02T08:00:00", now)).toBe("2 Dec 2026");
  });
});
