import { describe, expect, it } from "vitest";
import { CHAIN_ID } from "../index";

describe("core", () => {
  it("targets Base Sepolia", () => {
    expect(CHAIN_ID).toBe(84532);
  });
});
