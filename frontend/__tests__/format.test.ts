import { fmtPrice, fmtPct, fmtDollar, fmtQty, pnlClass, dirClass } from "@/lib/format";

describe("fmtPrice", () => {
  it("formats a whole number with two decimal places", () => {
    expect(fmtPrice(100)).toBe("100.00");
  });

  it("formats a price with cents", () => {
    expect(fmtPrice(123.456)).toBe("123.46");
  });

  it("formats a large price with comma separators", () => {
    expect(fmtPrice(1234.56)).toBe("1,234.56");
  });
});

describe("fmtPct", () => {
  it("adds + sign for positive values by default", () => {
    expect(fmtPct(2.5)).toBe("+2.50%");
  });

  it("does not add + sign for negative values", () => {
    expect(fmtPct(-1.5)).toBe("-1.50%");
  });

  it("omits sign when includeSign is false", () => {
    expect(fmtPct(3.14, false)).toBe("3.14%");
  });

  it("formats zero", () => {
    expect(fmtPct(0)).toBe("0.00%");
  });
});

describe("fmtDollar", () => {
  it("formats a positive value without sign by default", () => {
    expect(fmtDollar(500)).toBe("$500.00");
  });

  it("formats a negative value with a minus sign", () => {
    expect(fmtDollar(-250.5)).toBe("-$250.50");
  });

  it("adds + sign for positive when includeSign is true", () => {
    expect(fmtDollar(100, true)).toBe("+$100.00");
  });
});

describe("fmtQty", () => {
  it("formats whole number without decimals", () => {
    expect(fmtQty(10)).toBe("10");
  });

  it("formats fractional quantity with 4 decimals", () => {
    expect(fmtQty(1.5)).toBe("1.5000");
  });
});

describe("pnlClass", () => {
  it("returns text-up for positive P&L", () => {
    expect(pnlClass(10)).toBe("text-up");
  });

  it("returns text-down for negative P&L", () => {
    expect(pnlClass(-5)).toBe("text-down");
  });

  it("returns text-flat for zero", () => {
    expect(pnlClass(0)).toBe("text-flat");
  });
});

describe("dirClass", () => {
  it("returns text-up for up direction", () => {
    expect(dirClass("up")).toBe("text-up");
  });

  it("returns text-down for down direction", () => {
    expect(dirClass("down")).toBe("text-down");
  });

  it("returns text-flat for flat direction", () => {
    expect(dirClass("flat")).toBe("text-flat");
  });
});
