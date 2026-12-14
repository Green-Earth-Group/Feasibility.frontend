/**
 * The list of the boundary file's areas (#zonesBox, templates/order_intake.html): hidden until the boundary check
 * lists the file's parts. This renders its frame exactly as the original; the list itself (roles, treatments,
 * trees, the outline) follows in its own component.
 */
export interface ZonesContext {
  title: string;
  hint: string;
  names_note: string;
  caption: string;
  standard_label: string;
  field: string;
  options: string;
  standards: Array<{ value: string; label: string }>;
}

export function ZonesBox({ zones, error }: { zones: ZonesContext; error?: string }) {
  return (
    <div className="fe-field order-zones" data-field="zones" id="zonesBox" data-options={zones.options} hidden>
      <h3 className="order-zones-title" id="zonesTitle" tabIndex={-1}>
        {zones.title}
      </h3>
      <p className="order-hint" id="zones-hint">
        {zones.hint}
      </p>
      <p className="order-hint order-zones-private">{zones.names_note}</p>
      <p className="fe-field-error" id="zones-error" hidden={!error}>
        {error}
      </p>
      <div className="order-zones-layout">
        <figure className="order-zones-map">
          <svg id="zonesMap" viewBox="0 0 1000 1000" role="img" aria-labelledby="zonesMapCaption" focusable="false" />
          <figcaption id="zonesMapCaption">{zones.caption}</figcaption>
        </figure>
        <ol className="order-zones-list" id="zonesList" aria-labelledby="zonesTitle" />
      </div>
      <div className="order-zones-standard">
        <label htmlFor="zonesStandard">
          {zones.standard_label} <span className="order-optional">(optional)</span>
        </label>
        <select className="fe-input" id="zonesStandard" data-zone-standard="" defaultValue="not_decided">
          {zones.standards.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      <input type="hidden" name={zones.field} id={zones.field} value="" />
    </div>
  );
}
