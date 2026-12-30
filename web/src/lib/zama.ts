/**
 * Browser-only Zama SDK access (@zama-fhe/sdk 3.10.0).
 *
 * Verified API surface used here (read from the package's .d.ts files):
 *   - createConfig({ chains, relayers, publicClient, walletClient, storage, permitStorage }) from "@zama-fhe/sdk/viem"
 *   - createConfig({ chains, relayers, provider, storage }) from "@zama-fhe/sdk" (generic, signer optional)
 *   - ViemProvider({ publicClient }) from "@zama-fhe/sdk/viem"
 *   - web() relayer from "@zama-fhe/sdk/web"
 *   - bscTestnet preset from "@zama-fhe/sdk/chains"
 *   - new ZamaSDK(config)
 *   - sdk.encrypt({ values: [{ type: "euint64", value }], contractAddress, userAddress })
 *       -> { encryptedValues, inputProof }
 *   - sdk.decryption.decryptValues([{ encryptedValue, contractAddress }]) -> Record<handle, clear>
 *   - sdk.decryption.decryptPublicValues([handle]) -> { clearValues, abiEncodedClearValues, decryptionProof }
 *   - sdk.permits.clear() wipes the transport key pair and permits
 *   - memoryStorage keeps permits/keys in memory only (never IndexedDB / localStorage)
 *
 * Modules are imported dynamically so nothing touches browser-only APIs during SSR/prerender.
 */
import type { Hex, PublicClient, WalletClient } from "viem";
import type { ZamaSDK } from "@zama-fhe/sdk";

let sdkPromise: Promise<ZamaSDK> | null = null;
let sdkWalletKey: string | null = null;
let currentSdk: ZamaSDK | null = null;
let sdkInitGen = 0;

/** SDK bound to the connected wallet (needed for encryption and EIP-712 user decryption). */
export async function getZamaSdk(publicClient: PublicClient, walletClient: WalletClient): Promise<ZamaSDK> {
  const key = `${(walletClient.account?.address ?? "none").toLowerCase()}:${walletClient.chain?.id ?? "none"}`;
  if (sdkPromise && sdkWalletKey === key) return sdkPromise;

  const gen = ++sdkInitGen;
  const previous = currentSdk;
  sdkWalletKey = key;
  const pending = (async () => {
    try {
      const [{ ZamaSDK, memoryStorage }, { createConfig }, { web }, { bscTestnet }] = await Promise.all([
        import("@zama-fhe/sdk"),
        import("@zama-fhe/sdk/viem"),
        import("@zama-fhe/sdk/web"),
        import("@zama-fhe/sdk/chains"),
      ]);
      const config = createConfig({
        chains: [bscTestnet],
        relayers: { [bscTestnet.id]: web() },
        publicClient,
        walletClient,
        storage: memoryStorage,
        permitStorage: memoryStorage,
      });
      const instance = new ZamaSDK(config);
      if (gen !== sdkInitGen) {
        // A newer account/chain switch superseded this init; terminate immediately.
        instance.terminate();
        return currentSdk ?? instance;
      }
      previous?.terminate();
      currentSdk = instance;
      return instance;
    } catch (err) {
      if (gen === sdkInitGen) {
        sdkPromise = null;
        sdkWalletKey = null;
      }
      throw err;
    }
  })();
  sdkPromise = pending;
  return pending;
}

let readOnlyPromise: Promise<ZamaSDK> | null = null;

/** Signer-less SDK for public decryption of the liquidation boolean (works for any keeper). */
export async function getZamaReadOnlySdk(publicClient: PublicClient): Promise<ZamaSDK> {
  if (readOnlyPromise) return readOnlyPromise;
  const pending = (async () => {
    try {
      const [{ ZamaSDK, memoryStorage, createConfig }, { ViemProvider }, { web }, { bscTestnet }] = await Promise.all([
        import("@zama-fhe/sdk"),
        import("@zama-fhe/sdk/viem"),
        import("@zama-fhe/sdk/web"),
        import("@zama-fhe/sdk/chains"),
      ]);
      const config = createConfig({
        chains: [bscTestnet],
        relayers: { [bscTestnet.id]: web() },
        provider: new ViemProvider({ publicClient }),
        storage: memoryStorage,
      });
      return new ZamaSDK(config);
    } catch (err) {
      readOnlyPromise = null;
      throw err;
    }
  })();
  readOnlyPromise = pending;
  return pending;
}

/** Clear the in-memory EIP-712 permit + transport key pair for the current signer. */
export async function clearZamaSession(): Promise<void> {
  const sdk = currentSdk ?? (sdkPromise ? await sdkPromise.catch(() => null) : null);
  if (!sdk) return;
  try {
    await sdk.permits.clear();
  } catch {
    // No signer configured or nothing stored; still drop cached plaintext below.
  }
}

/** True for an empty / uninitialized ciphertext handle (bytes32(0)). */
export function isZeroHandle(h: string | undefined | null): boolean {
  if (!h) return true;
  return /^0x0*$/.test(h.toLowerCase());
}

/**
 * Normalize a decrypted clear value. @zama-fhe/sdk types ClearValue as
 * TypedValue["value"] | bigint | string | undefined, but tolerate a raw TypedValue
 * object ({ type, value }) as well.
 */
function unwrap(v: unknown): unknown {
  if (v && typeof v === "object" && "value" in (v as Record<string, unknown>)) {
    return (v as { value: unknown }).value;
  }
  return v;
}

export function toBigint(input: unknown): bigint {
  const v = unwrap(input);
  if (typeof v === "bigint") return v;
  if (typeof v === "number") return BigInt(v);
  if (typeof v === "boolean") return v ? 1n : 0n;
  if (typeof v === "string" && /^\d+$/.test(v)) return BigInt(v);
  if (typeof v === "string" && /^0x[0-9a-fA-F]+$/.test(v)) return BigInt(v);
  throw new Error("Unexpected decrypted value type");
}

export function toBool(input: unknown): boolean {
  const v = unwrap(input);
  if (typeof v === "boolean") return v;
  if (typeof v === "bigint" || typeof v === "number") return v !== 0 && v !== 0n;
  if (typeof v === "string") return v === "true" || v === "1";
  throw new Error("Unexpected decrypted boolean type");
}

export type PublicDecryptResult = { value: boolean; proof: Hex; abiEncodedClearValues: Hex };

export async function publicDecryptFlag(sdk: ZamaSDK, handle: Hex): Promise<PublicDecryptResult> {
  if (isZeroHandle(handle)) throw new Error("No publicly decryptable liquidation flag for this borrower.");
  const res = await sdk.decryption.decryptPublicValues([handle]);
  const raw = res.clearValues[handle] ?? res.clearValues[handle.toLowerCase() as Hex];
  return { value: toBool(raw), proof: res.decryptionProof, abiEncodedClearValues: res.abiEncodedClearValues };
}
