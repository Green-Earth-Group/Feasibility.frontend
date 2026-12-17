/** /projects, the backend's old inventory page, goes to this app's projects page. */
import Projects from "./page";

describe("/projects", () => {
  it("redirects to /projects-list", () => {
    let thrown: unknown;
    try {
      Projects();
    } catch (err) {
      thrown = err;
    }
    expect(String((thrown as { digest?: string })?.digest)).toContain("/projects-list");
  });
});
