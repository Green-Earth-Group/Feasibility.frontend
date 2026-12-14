/** The footnote under the forgot- and reset-password cards (.auth-footnote): the support address and the credit. */
export function AuthFootnote({ support }: { support: string }) {
  return (
    <div className="auth-footnote">
      <p>
        Questions? Write to <a href={`mailto:${support}`}>{support}</a>.
      </p>
      <p>Feasibility.Earth is a product of Green Earth Group NV.</p>
    </div>
  );
}
