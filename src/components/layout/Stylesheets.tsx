import { stylesheetHref, type StylesheetName } from "@/lib/stylesheets";

/**
 * Links the original stylesheets a page needs, in order. React 19 hoists each <link precedence> into <head>,
 * keeps them in the order first rendered and loads each URL once, however many components ask for it.
 */
export function Stylesheets({ sheets }: { sheets: readonly StylesheetName[] }) {
  return (
    <>
      {sheets.map((name) => (
        <link key={name} rel="stylesheet" href={stylesheetHref(name)} precedence="fe" />
      ))}
    </>
  );
}
