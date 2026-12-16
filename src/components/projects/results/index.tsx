import type { AnalysisKey, Json } from "@/lib/project";
import { CarbonResults } from "./CarbonResults";
import { ClimatologyResults } from "./ClimatologyResults";
import { EligibilityResults } from "./EligibilityResults";
import { LulcResults } from "./LulcResults";
import { SoilResults } from "./SoilResults";
import { SpeciesResults } from "./SpeciesResults";
import { TopographyResults } from "./TopographyResults";

/** Each analysis's full results on the project page (the old page's "View Results" pop-ups, in the page). */
const VIEWS: Record<AnalysisKey, (props: { doc: Json }) => React.ReactNode> = {
  Eligibility: EligibilityResults,
  Topography: TopographyResults,
  Climatology: ClimatologyResults,
  LULC: LulcResults,
  Soil: SoilResults,
  Species: SpeciesResults,
  CarbonSequestration: CarbonResults,
};

export function AnalysisResults({ kind, doc }: { kind: AnalysisKey; doc: Json }) {
  const View = VIEWS[kind];
  return <View doc={doc} />;
}
