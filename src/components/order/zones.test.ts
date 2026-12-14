import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readStartPage } from "@/lib/api/startContext";
import check from "./__fixtures__/boundary-two-areas.json";
import {
  areaText,
  givenUp,
  initialState,
  parseSettings,
  partName,
  rowAnswer,
  rowView,
  takenBy,
  withTreatment,
  zoneAnswers,
  zoneProblems,
  type ZoneView,
} from "./zones";

const ctx = readStartPage(readFileSync(join(__dirname, "__fixtures__/start-project.html"), "utf8")).context;
const s = parseSettings(ctx.zones!.options);
const view = check.zones as unknown as ZoneView;

describe("zone settings", () => {
  it("come from the page's data-options", () => {
    expect(s.roles.map((r) => r.value)).toEqual(["outline", "intervention", "no_planting", "reference"]);
    expect(s.max_rows).toBe(5);
    expect(s.field).toBe("zones_json");
    expect(parseSettings("not json").treatments).toEqual([]);
  });
});

describe("rowView", () => {
  it("asks for a system only where the treatment has systems", () => {
    expect(rowView({ treatment: "restoration" }, s).systems).toEqual([]);
    const agro = rowView({ treatment: "agroforestry" }, s);
    expect(agro.systemPlaceholder).toBe("Choose the system");
    expect(agro.system).toBe("");
    const silvo = rowView({ treatment: "silvopasture" }, s);
    expect(silvo.systemPlaceholder).toBeNull(); // one default system: no placeholder
    expect(silvo.system).toBe("silvopasture");
    expect(rowView({ treatment: "scattered" }, s).systemPlaceholder).toBe("Not chosen (Parkland assumed)");
  });
  it("hides the trees for pasture, disables them when unknown, shows km for hedgerows", () => {
    expect(rowView({ treatment: "pasture_no_trees" }, s).treesShown).toBe(false);
    expect(rowView({ treatment: "restoration", trees_unknown: true }, s).treesDisabled).toBe(true);
    expect(rowView({ treatment: "agroforestry", system: "hedgerow" }, s).kmShown).toBe(true);
    expect(rowView({ treatment: "agroforestry", system: "hedgerow" }, s).systemHint).toMatch(/^Hedgerow/);
  });
  it("marks trees unknown when the treatment is unknown and no density is given", () => {
    expect(withTreatment({}, "unknown").trees_unknown).toBe(true);
    expect(withTreatment({ trees_per_ha: "400" }, "unknown").trees_unknown).toBeUndefined();
  });
});

describe("answers", () => {
  it("leave out empty and disabled fields, as the original reads its controls", () => {
    expect(rowAnswer({ treatment: "restoration", trees_per_ha: "800", area_ha: "" }, s)).toEqual({
      treatment: "restoration",
      trees_per_ha: "800",
      trees_unknown: false,
    });
    expect(rowAnswer({ treatment: "restoration", trees_per_ha: "800", trees_unknown: true }, s)).toEqual({ treatment: "restoration", trees_unknown: true });
    expect(rowAnswer({ treatment: "pasture_no_trees", trees_per_ha: "5" }, s)).toEqual({ treatment: "pasture_no_trees" });
    expect(rowAnswer({ treatment: "silvopasture", hedgerow_km: "2" }, s)).toEqual({ treatment: "silvopasture", system: "silvopasture", trees_unknown: false });
  });
  it("write rows only for intervention areas, with each part's hash", () => {
    const state = initialState(view);
    state.rows[1] = [{ treatment: "restoration", trees_per_ha: "600" }];
    expect(zoneAnswers(view, state, s)).toEqual({
      parts: [
        { index: 0, role: "outline", hash: view.parts[0].hash },
        { index: 1, role: "intervention", hash: view.parts[1].hash, rows: [{ treatment: "restoration", trees_per_ha: "600", trees_unknown: false }] },
      ],
      standard: "not_decided",
    });
  });
});

describe("zoneProblems", () => {
  it("says the summary first, then each area's fields in order", () => {
    const state = initialState(view);
    expect(zoneProblems(view, state, s)).toEqual([
      ["zones", s.messages.summary],
      ["zone-1-0-treatment", s.messages.treatment],
    ]);
    state.rows[1] = [{ treatment: "agroforestry", trees_per_ha: "x" }, { treatment: "restoration", trees_unknown: true }];
    expect(zoneProblems(view, state, s).map(([f]) => f)).toEqual([
      "zones",
      "zone-1-0-system",
      "zone-1-0-trees",
      "zone-1-0-area",
      "zone-1-1-area",
    ]);
    state.roles[0] = "";
    expect(zoneProblems(view, state, s)[1]).toEqual(["zone-0-role", s.messages.role]);
  });
  it("is empty without a list", () => {
    expect(zoneProblems(null, null, s)).toEqual([]);
  });
});

describe("overlaps", () => {
  it("give an intervention's overlap to an area without planting, and refuse an area left with nothing", () => {
    const state = initialState(view);
    expect(givenUp(view.parts[1], view, state.roles)).toEqual([]); // the outline is no unit
    state.roles[0] = "no_planting";
    expect(givenUp(view.parts[1], view, state.roles)).toEqual([{ to: 0, hectares: 123.06 }]);
    expect(takenBy(view.parts[1], view, state.roles)?.number).toBe(1);
    expect(zoneProblems(view, state, s)).toContainEqual(["zone-1-role", s.messages.nothing_left.split("{other}").join("1")]);
  });
});

describe("texts", () => {
  it("format areas and names as the original", () => {
    expect(areaText(1107.53)).toBe("1,108 ha");
    expect(areaText(2.345)).toBe("2.3 ha");
    expect(partName({ index: 0, number: 1, hectares: 1 }, 1)).toBe("Area 1");
    expect(partName({ index: 0, number: 2, hectares: 1, polygons: 250 }, 2)).toBe("The other 250 polygons of your file, taken together");
  });
});
