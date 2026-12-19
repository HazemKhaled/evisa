import { handleActionError, isActionError } from "../errors";

describe("handleActionError", () => {
  let consoleSpy: jest.SpyInstance;

  beforeEach(() => {
    consoleSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    consoleSpy.mockRestore();
  });

  it("keeps the fallback message for an unknown failure and logs the original", () => {
    const error = new Error("D1_ERROR: no such table: countries");

    const result = handleActionError(error, "Could not save the country");

    expect(result).toEqual({
      success: false,
      error: "Could not save the country",
    });
    expect(consoleSpy).toHaveBeenCalledWith(
      "Could not save the country",
      error
    );
  });

  it.each([
    ["duplicate key value violates unique constraint", "already exists"],
    ["UNIQUE constraint failed: countries.code", "already exists"],
  ])("maps %s to the duplicate message", (message, expected) => {
    const result = handleActionError(new Error(message), "fallback");

    expect(result.success).toBe(false);
    expect(result.error).toContain(expected);
    expect(result.error).not.toContain("constraint failed");
  });

  it("maps a foreign key failure without leaking the constraint name", () => {
    const result = handleActionError(
      new Error("FOREIGN KEY constraint failed: visa_types.destination_code"),
      "fallback"
    );

    expect(result.error).toBe(
      "Cannot perform this operation due to existing relationships"
    );
    expect(result.error).not.toContain("visa_types");
  });

  it("handles a thrown non-Error value", () => {
    const result = handleActionError("boom", "Could not save");

    expect(result).toEqual({ success: false, error: "Could not save" });
  });
});

describe("isActionError", () => {
  it("narrows a failed result with a message", () => {
    expect(isActionError({ success: false, error: "nope" })).toBe(true);
  });

  it("rejects a successful result and a failure without a message", () => {
    expect(isActionError({ success: true })).toBe(false);
    expect(isActionError({ success: false })).toBe(false);
  });
});
