import { describe, expect, it } from "vitest";
import { CONTRACTS, CONTRACTS_READY, MODES, NETWORK, TIERS, contractAddress } from "../../src/config";
import { daysSealed, packWeight, streakFactor } from "../../src/lib/streak";
import { commitmentFor, draftToItem, newSalt, packProblem, validateDraft } from "../../src/lib/items";
import { formatEth } from "../../src/lib/format";

const token = "0x1111111111111111111111111111111111111111";

describe("config", () => {
  it("matches the brief", () => {
    expect(NETWORK).toMatchObject({ chainId: 57073, rpcUrl: "https://rpc-gel.inkonchain.com", explorerUrl: "https://explorer.inkonchain.com" });
    expect(TIERS.map((t) => [t.name, t.burn, t.maxItems, t.base])).toEqual([
      ["Standard Seal", 10_000, 4, 1], ["Blind Booster", 25_000, 8, 1.5], ["Collector Slab", 50_000, 12, 2],
    ]);
    expect(MODES.map((m) => m.name)).toEqual(["Transparent Slab", "Light Mystery", "Blind Pool"]);
  });
  it("stays in demo mode and refuses live calls while an address is empty", () => {
    if (Object.values(CONTRACTS).some((a) => a === ("" as string))) {
      expect(CONTRACTS_READY).toBe(false);
      expect(() => contractAddress("SHRINK_PACK_VAULT")).toThrow(/not set/);
    }
  });
});

describe("streak", () => {
  it.each([[0, 1], [45, 2], [90, 3], [365, 3], [-5, 1]])("factor at %d days is %d", (days, want) => {
    expect(streakFactor(days)).toBeCloseTo(want, 10);
  });
  it("multiplies by the tier base", () => {
    expect(packWeight(1.5, 45)).toBeCloseTo(3);
    expect(packWeight(2, 90)).toBeCloseTo(6);
  });
  it("never counts a future seal as negative", () => expect(daysSealed(2000, 1000)).toBe(0));
});

describe("items", () => {
  it("explains each bad field", () => {
    expect(Object.keys(validateDraft({ kind: "erc721", address: "0x12", id: "abc", amount: "" }))).toEqual(["address", "id"]);
    expect(validateDraft({ kind: "erc20", address: token, id: "", amount: "0" }).amount).toBeTruthy();
    expect(validateDraft({ kind: "erc1155", address: token, id: "1", amount: "1.5" }).amount).toBeTruthy();
    expect(validateDraft({ kind: "erc721", address: `0x${"0".repeat(40)}`, id: "1", amount: "" }).address).toBeTruthy();
  });
  it("accepts good drafts and applies decimals", () => {
    const draft = { kind: "erc20" as const, address: token, id: "", amount: "0.5" };
    expect(validateDraft(draft)).toEqual({});
    expect(draftToItem(draft, { decimals: 6 }).amount).toBe(500_000n);
  });
  it("enforces tier limits", () => {
    expect(packProblem(0, TIERS[0])).toMatch(/at least one/);
    expect(packProblem(4, TIERS[0])).toBeNull();
    expect(packProblem(5, TIERS[0], TIERS[1])).toBe("Standard Seal holds 4 items. Remove 1 item or choose Blind Booster.");
  });
  it("binds the commitment to the items and the salt", () => {
    const item = draftToItem({ kind: "erc721", address: token, id: "7", amount: "" });
    const other = draftToItem({ kind: "erc721", address: token, id: "8", amount: "" });
    const salt = newSalt();
    expect(salt).toMatch(/^0x[0-9a-f]{64}$/);
    expect(commitmentFor([item], salt)).toBe(commitmentFor([item], salt));
    expect(commitmentFor([item], salt)).not.toBe(commitmentFor([other], salt));
    expect(commitmentFor([item], salt)).not.toBe(commitmentFor([item], newSalt()));
  });
});

describe("formatEth", () => {
  it("never shows dust as zero", () => {
    expect(formatEth(0n)).toBe("0 ETH");
    expect(formatEth(1n)).toBe("under 0.000001 ETH");
    expect(formatEth(1_234_567_000_000_000_000n)).toBe("1.234567 ETH");
  });
});
