import { NavButton } from "@/components/ui/Button";
import { Logo } from "./Brand";

/**
 * components/fe_header.html: the logo, and on the right one button with optional words before it (shown from
 * 481px, .fe-long). "Start here" is solid (primary), "Sign in" outlined.
 */
export interface HeaderCta {
  href: string;
  label: string;
  text?: string;
  primary?: boolean;
}

export function PublicHeader({ cta }: { cta?: HeaderCta }) {
  return (
    <header className="fe-header">
      <div className="fe-header-inner">
        <Logo />
        {cta && (
          <p className="fe-header-cta">
            {cta.text && <span className="fe-long">{cta.text}</span>}
            <NavButton href={cta.href} primary={cta.primary}>
              {cta.label}
            </NavButton>
          </p>
        )}
      </div>
    </header>
  );
}
