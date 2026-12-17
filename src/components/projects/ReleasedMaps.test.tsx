/**
 * A released study's maps (FET-83; ISO/IEC 27001:2022 A.8.28): only this site's released-map paths become images (the
 * page's CSP is img-src 'self'), each map once (with its legend when stored so) and a season chart on its own, and a map that does not load
 * says so instead of a broken image.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { ReleasedMaps, mapFigures } from "./ReleasedMaps";

const BASE = "/api/account/orders/AbCdEfGhIjKlMnOpQrStUv/results/maps/Climatology";

describe("mapFigures", () => {
  it("shows each map once, the one with its legend first, keeps season charts apart and orders them", () => {
    const figures = mapFigures({
      temperature_season_filepath: `${BASE}/temperature_season_filepath`,
      precipitation_legend_filepath: `${BASE}/precipitation_legend_filepath`,
      precipitation_image_path: `${BASE}/precipitation_image_path`,
      soil_carbon_image_path: `${BASE}/soil_carbon_image_path`,
    });
    expect(figures.map((f) => [f.title, f.image.split("/").pop()])).toEqual([
      ["Soil organic carbon", "soil_carbon_image_path"],
      ["Rainfall", "precipitation_legend_filepath"],
      ["Temperature through the year", "temperature_season_filepath"],
    ]);
  });

  it("drops anything that is not this site's released map", () => {
    expect(
      mapFigures({
        slope_image_path: "https://bucket.s3.example/slope.png",
        aspect_image_path: "javascript:alert(1)",
        elevation_image_path: "/api/project/x/elevation.png",
        intro_report_md: `${BASE}/intro_report_md`,
      }),
    ).toEqual([]);
  });
});

describe("ReleasedMaps", () => {
  it("shows each map with alt text, and says when one cannot be loaded", () => {
    render(<ReleasedMaps kind="Climatology" maps={{ precipitation_image_path: `${BASE}/precipitation_image_path` }} />);
    const img = screen.getByRole("img", { name: "Rainfall map of the project area" });
    fireEvent.error(img);
    expect(screen.getByText("This map could not be loaded. Reload the page to try again.")).toBeInTheDocument();
  });

  it("renders nothing without maps", () => {
    const { container } = render(<ReleasedMaps kind="Soil" maps={{}} />);
    expect(container).toBeEmptyDOMElement();
  });
});
