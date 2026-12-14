import { Logo, MARKETING_HOME } from "./Brand";

/** components/fe_footer.html: logo, the legal links (and Contact when a support address is given), credit line. */
export function PublicFooter({ support }: { support?: string }) {
  return (
    <footer className="fe-footer">
      <div className="fe-footer-inner">
        <div className="fe-footer-top">
          <Logo />
          <nav aria-label="Legal and contact">
            <ul className="fe-footer-links">
              <li>
                <a href={`${MARKETING_HOME}/privacy`}>Privacy</a>
              </li>
              <li>
                <a href={`${MARKETING_HOME}/terms`}>Terms</a>
              </li>
              {support && (
                <li>
                  <a href={`mailto:${support}`}>Contact</a>
                </li>
              )}
            </ul>
          </nav>
        </div>
        <p className="fe-footer-legal">
          <span>© 2026 Feasibility.Earth</span>
          <span>A Green Earth Group NV platform</span>
        </p>
      </div>
    </footer>
  );
}
