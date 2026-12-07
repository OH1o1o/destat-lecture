import { keccak256, type Address, type Hash, type Hex } from "viem";
import { chain, factoryAddress } from "~/lib/chain";
import { supabase } from "./supaclient";

export const coverBucket = "survey-covers";
export const maxCoverBytes = 2 * 1024 * 1024;
export const coverMimeTypes = ["image/png", "image/jpeg", "image/webp"];

export interface SurveyMetadata {
  address: string;
  title: string;
  description: string;
  creator: string;
  coverUrl: string | null;
  createdAt: string;
  transactionHash: string;
}

export async function readSurveyMetadata(addresses?: readonly string[]): Promise<SurveyMetadata[]> {
  const db = supabase();
  if (!db || addresses?.length === 0) return [];
  const factory = factoryAddress().toLowerCase();
  const baseQuery = () => db.from("survey").select("address,title,description,creator,cover_path,created_at,transaction_hash")
    .eq("chain_id", chain.id).eq("factory_address", factory);
  const results: SurveyMetadata[] = [];
  const batchSize = 100;
  const uniqueAddresses = addresses && [...new Set(addresses.map(address => address.toLowerCase()))];
  for (let start = 0;; start += batchSize) {
    let query = baseQuery().order("created_at", { ascending: false }).order("address");
    if (uniqueAddresses) {
      const batch = uniqueAddresses.slice(start, start + batchSize);
      if (!batch.length) break;
      query = query.in("address", batch);
    } else {
      query = query.range(start, start + batchSize - 1);
    }
    const { data, error } = await query;
    if (error) throw new Error("Survey metadata could not be loaded from Supabase.");
    for (const row of data) {
      results.push({
        address: row.address,
        title: row.title,
        description: row.description,
        creator: row.creator,
        coverUrl: row.cover_path ? db.storage.from(coverBucket).getPublicUrl(row.cover_path).data.publicUrl : null,
        createdAt: row.created_at,
        transactionHash: row.transaction_hash,
      });
    }
    if (!uniqueAddresses && data.length < batchSize) break;
  }
  return results;
}

export function coverMessage(txHash: Hash, address: string, digest: Hash) {
  return [
    "Publish this DESTAT survey cover",
    "Chain ID: " + chain.id,
    "Factory: " + factoryAddress().toLowerCase(),
    "Survey: " + address.toLowerCase(),
    "Creation transaction: " + txHash.toLowerCase(),
    "Image hash: " + digest.toLowerCase(),
  ].join("\n");
}

export async function persistSurveyMetadata({
  txHash, surveyAddress, image, signMessage, endpoint = "/api/survey-metadata",
}: {
  txHash: Hash;
  surveyAddress: Address;
  image?: File | null;
  signMessage: (message: string) => Promise<Hex>;
  endpoint?: string;
}): Promise<void> {
  const form = new FormData();
  form.set("txHash", txHash);
  form.set("surveyAddress", surveyAddress);
  if (image) {
    if (image.size === 0 || image.size > maxCoverBytes || !coverMimeTypes.includes(image.type)) {
      throw new Error("Choose a PNG, JPEG or WebP cover up to 2 MiB.");
    }
    const digest = keccak256(new Uint8Array(await image.arrayBuffer()));
    form.set("signature", await signMessage(coverMessage(txHash, surveyAddress, digest)));
    form.set("image", image);
  }
  const response = await fetch(endpoint, { method: "POST", body: form });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.error ?? "Saving to Supabase failed. The survey is already on-chain.");
  }
}
