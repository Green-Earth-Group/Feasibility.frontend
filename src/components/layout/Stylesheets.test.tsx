import { render } from "@testing-library/react";
import { BRAND_SHEETS, ORDER_SHEETS, STYLESHEETS } from "@/lib/stylesheets";
import { Stylesheets } from "./Stylesheets";

function hrefs(): string[] {
  return Array.from(document.querySelectorAll('link[rel="stylesheet"]')).map((l) => l.getAttribute("href") ?? "");
}

describe("Stylesheets", () => {
  it("links each sheet once, in the order given", () => {
    render(<Stylesheets sheets={["fonts", "brand", "login"]} />);
    expect(hrefs()).toEqual([STYLESHEETS.fonts, STYLESHEETS.brand, STYLESHEETS.login]);
  });

  it("serves every sheet from the copied original stylesheets", () => {
    for (const href of Object.values(STYLESHEETS)) {
      expect(href).toMatch(/^\/static\/css\/(inline\/[a-z_]+-[0-9]+|ported\/[a-z_]+|[a-z_]+)\.css$/);
    }
  });

  it("orders the shared heads as the original templates did", () => {
    expect(BRAND_SHEETS).toEqual(["fonts", "brand"]);
    expect(ORDER_SHEETS).toEqual(["fonts", "brand", "order"]);
  });
});
