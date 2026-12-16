/**
 * The report's markdown in the app (ISO/IEC 27001:2022 A.8.28 secure coding): text written by a model and edited by
 * people becomes React text, never HTML, and only data-URI images are drawn.
 */
import { render, screen } from "@testing-library/react";
import { Markdown, texToText } from "./markdown";

describe("Markdown", () => {
  it("reads headings, paragraphs, lists, tables, emphasis and rules", () => {
    const { container } = render(
      <Markdown
        source={"## Soil\n\nThe soil is **sandy** and *dry*.\nIt holds `11 g/kg`.\n\n- one\n- two\n\n1. first\n2. second\n\n| Class | Area |\n|---|---|\n| Forest | 1 ha |\n\n---\n"}
      />,
    );
    expect(screen.getByRole("heading", { level: 3, name: "Soil" })).toBeInTheDocument();
    expect(container.querySelector("strong")).toHaveTextContent("sandy");
    expect(container.querySelector("em")).toHaveTextContent("dry");
    expect(container.querySelector("p.md-p")).toHaveTextContent("The soil is sandy and dry. It holds 11 g/kg.");
    expect(container.querySelectorAll("ul li")).toHaveLength(2);
    expect(container.querySelectorAll("ol li")).toHaveLength(2);
    expect(screen.getByRole("columnheader", { name: "Class" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "1 ha" })).toBeInTheDocument();
    expect(container.querySelector("hr")).not.toBeNull();
  });

  it("never turns the text into HTML", () => {
    const { container } = render(<Markdown source={'Hello <img src=x onerror="alert(1)"> <script>alert(2)</script> **bold**'} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("script")).toBeNull();
    expect(container.textContent).toContain('<img src=x onerror="alert(1)">');
  });

  it("draws data-URI charts only, and names any other image", () => {
    const { container } = render(<Markdown source={"![Slope map](data:image/png;base64,iVBORw0KGgo=)\n\n![Tracker](https://evil.example/x.png)\n\n![Missing]()"} />);
    const imgs = container.querySelectorAll("img");
    expect(imgs).toHaveLength(1);
    expect(imgs[0].getAttribute("src")).toBe("data:image/png;base64,iVBORw0KGgo=");
    expect(container.textContent).toContain("Tracker: shown in the PDF.");
  });

  it("leaves pictures and their captions out for a page that draws its own charts", () => {
    const { container } = render(<Markdown images={false} source={"Before.\n\n![Chart](data:image/png;base64,iVBORw0KGgo=)\n\n*Figure: the chart above.*\n\nAfter."} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toBe("Before.After.");
  });

  it("lines up columns of figures on the right", () => {
    const { container } = render(<Markdown source={"| Class | Area |\n|---|---|\n| Forest | 1,234.5 |\n| Water | 12% |"} />);
    const [label, area] = Array.from(container.querySelectorAll("th"));
    expect(label).not.toHaveClass("is-num");
    expect(area).toHaveClass("is-num");
  });

  it("shows links as their text, formulas as text, and drops the backend's tokens", () => {
    const { container } = render(<Markdown source={"See [the registry](https://example.org).\n\n$$AGB = \\exp\\left(a \\times b\\right)$$\n\n{{pagebreak}}\n\n{{link:https://registry.verra.org/x}}Verra{{/link}}"} />);
    expect(container.querySelector("a")).toBeNull();
    expect(container.textContent).toContain("See the registry.");
    expect(container.textContent).toContain("AGB = exp(a × b)");
    expect(container.textContent).toContain("Verra");
    expect(container.textContent).not.toContain("{{");
  });

  it("turns TeX into readable text", () => {
    expect(texToText("\\text{CO}_2 \\cdot x")).toBe("CO_2 · x");
  });
});
