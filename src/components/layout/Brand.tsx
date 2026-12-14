/** components/fe_mark.html: the layered orange mark. The surrounding link names it. */
export function Mark() {
  return (
    <span className="fe-mark" aria-hidden="true">
      <svg width="34" height="28" viewBox="0 0 32 26" xmlns="http://www.w3.org/2000/svg" focusable="false">
        <polygon points="0,0 32,0 32,7 0,8" fill="#E04020" />
        <polygon points="0,9 32,8 32,15 0,16" fill="#E87020" />
        <polygon points="0,17 32,16 32,23 0,24" fill="#E8A020" />
      </svg>
    </span>
  );
}

export const MARKETING_HOME = "https://www.feasibility.earth";

/** The mark and the "feasibility.earth" wordmark, linking to the marketing site, as header and footer have. */
export function Logo() {
  return (
    <a className="fe-logo" href={MARKETING_HOME}>
      <Mark />
      <span className="fe-wordmark">
        feasibility<span>.earth</span>
      </span>
      <span className="fe-visually-hidden">(Feasibility.Earth home)</span>
    </a>
  );
}
