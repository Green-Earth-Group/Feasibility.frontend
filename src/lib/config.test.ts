import { loginNotice } from "./config";

describe("loginNotice", () => {
  it("accepts the backend's notices only", () => {
    expect(loginNotice("staff")).toBe("staff");
    expect(loginNotice("order_linked")).toBe("order_linked");
    expect(loginNotice("signed_out")).toBe("signed_out");
    expect(loginNotice("<script>")).toBeNull();
    expect(loginNotice(undefined)).toBeNull();
  });
});
