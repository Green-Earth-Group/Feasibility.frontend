"use client";

import type { Identity } from "@/components/workspace/identity";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";

/**
 * /methodology (templates/methodology.html). The reference text is the backend's own, read from its page, so the
 * wording stays where the platform's thresholds are decided; it holds no script and no visitor data.
 */
export function MethodologyPage({ identity, content }: { identity: Identity; content: string }) {
  return (
    <WorkspaceShell
      identity={identity}
      path="/methodology"
      title="VM0047 Methodology"
      subtitle="Feasibility.Earth · Reference"
      sheets={["methodologyInline"]}
      actions={
        <button className="btn-primary" onClick={() => window.location.assign("/dashboard")}>
          <svg viewBox="0 0 20 20" fill="none"><path d="M12 5l-5 5 5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          Back to Overview
        </button>
      }
    >
      <div className="mth-content" dangerouslySetInnerHTML={{ __html: content }} />
    </WorkspaceShell>
  );
}
