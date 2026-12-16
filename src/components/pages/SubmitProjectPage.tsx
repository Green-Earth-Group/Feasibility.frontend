import { SubmitProjectForm } from "@/components/forms/SubmitProjectForm";
import { Stylesheets } from "@/components/layout/Stylesheets";
import type { SubmitContext } from "@/lib/api/submitContext";

export const SUBMIT_TITLE = "Submit a nature project · Feasibility.Earth";
export const SUBMIT_DESCRIPTION = "Submit a nature project and its boundary to Green Earth.";

/**
 * The free project submission page (templates/submit_project.html): its own header (not the order pages'), the form
 * while submissions are open, otherwise "Submissions are closed for now" with the RFP link.
 */
export function SubmitProjectPage({ context: c }: { context: SubmitContext }) {
  return (
    <>
      <Stylesheets sheets={["fonts", "submitProject"]} />
      <a className="skip-link" href="#main">
        Skip to the form
      </a>

      <header className="site-header">
        <a className="wordmark" href="https://www.feasibility.earth">
          <span className="wordmark-icon" aria-hidden="true">
            <svg viewBox="0 0 32 26" fill="none" xmlns="http://www.w3.org/2000/svg">
              <polygon points="0,0 32,0 32,7 0,8" fill="#E04020" />
              <polygon points="0,9 32,8 32,15 0,16" fill="#E87020" />
              <polygon points="0,17 32,16 32,23 0,24" fill="#E8A020" />
            </svg>
          </span>
          <span className="wordmark-text">
            feasibility<span>.earth</span>
          </span>
          <span className="visually-hidden">(Feasibility.Earth home)</span>
        </a>
        <a className="header-signin" href="/login">
          <span className="header-signin-long">Already have an account? </span>Sign in
        </a>
      </header>

      <main id="main" className="page">
        {c.intake_open ? (
          <SubmitProjectForm context={c} />
        ) : (
          <div className="intro">
            <h1>Submit a nature project</h1>
            <p className="lede">
              Submissions are closed for now — use <a href={c.rfp_url}>{c.rfp_url}</a>
            </p>
            <p className="lede">
              Already have an account? <a href="/login">Sign in</a>
            </p>
          </div>
        )}
      </main>
    </>
  );
}
