import { BaseError } from "viem";

export const shorten = (hex: string) => `${hex.slice(0, 6)}…${hex.slice(-4)}`;

export const formatDate = (unixSeconds: number) =>
  new Date(unixSeconds * 1000).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

export const nowSeconds = () => Math.floor(Date.now() / 1000);

export function errorMessage(error: unknown): string {
  if (error instanceof BaseError) return error.shortMessage;
  return error instanceof Error ? error.message : String(error);
}
