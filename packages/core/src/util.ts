import { toHex } from "viem";

export const randomBytes32 = () => toHex(crypto.getRandomValues(new Uint8Array(32)));
export const nowSeconds = () => Math.floor(Date.now() / 1000);
