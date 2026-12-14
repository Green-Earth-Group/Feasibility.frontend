"use client";

/**
 * The topbar's create action (templates/components/head.html): New Project for an account that may create a
 * project (the backend's identity.can_create), else Order a study, on the start page.
 */
export function CreateAction({ canCreate, onNew }: { canCreate: boolean; onNew: () => void }) {
  if (canCreate)
    return (
      <button className="btn-primary" onClick={onNew}>
        <svg viewBox="0 0 20 20" fill="none"><path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
        New Project
      </button>
    );
  return (
    // eslint-disable-next-line @next/next/no-html-link-for-pages -- "/" may still be the backend's page: a full load
    <a className="btn-primary btn-link" href="/" data-order-study>
      <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
      Order a study
    </a>
  );
}
