import { describe, expect, test } from "bun:test";
import { unitId } from "./unit-id";

describe("unitId", () => {
  test("formats YYYYMMDDHHmm-slug with zero padding", () => {
    expect(unitId(new Date(Date.UTC(2026, 0, 5, 3, 7)), "my-slug")).toBe("202601050307-my-slug");
  });

  test("uses UTC fields, not local time", () => {
    expect(unitId(new Date("2026-12-04T23:59:00-05:00"), "x")).toBe("202612050459-x");
  });

  test("ignores seconds", () => {
    expect(unitId(new Date(Date.UTC(2026, 11, 4, 15, 30, 59)), "a1")).toBe("202612041530-a1");
  });

  test.each(["", "Foo", "foo_bar", "-foo", "foo-", "foo--bar", "foo bar", "foo/bar"])(
    "rejects invalid slug %p",
    (slug) => {
      expect(() => unitId(new Date(), slug)).toThrow(/invalid slug/);
    },
  );
});
