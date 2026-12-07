import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import {
  isAddress, isAddressEqual, isHash, isHex, keccak256, parseEventLogs, verifyMessage,
  type Address, type Hash,
} from "viem";
import { chain, factoryAbi, factoryAddress, publicClient, surveyAbi } from "~/lib/chain";
import type { Database } from "./database.types";
import { coverBucket, coverMessage, maxCoverBytes } from "./survey-metadata";

export { readSurveyMetadata as loadSurveyMetadata } from "./survey-metadata";

class SaveError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

function storageClient() {
  if (import.meta.env.DEV && !process.env.SUPABASE_SERVICE_ROLE_KEY && existsSync(".env.local")) {
    process.loadEnvFile(".env.local");
  }
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new SaveError(503, "Supabase storage has not been configured on the server.");
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function limitedForm(request: Request) {
  const limit = maxCoverBytes + 64 * 1024;
  if (!request.body || !request.headers.get("content-type")?.startsWith("multipart/form-data")) {
    throw new SaveError(400, "A multipart form is required.");
  }
  if (Number(request.headers.get("content-length")) > limit) throw new SaveError(413, "Cover is too large.");
  let total = 0;
  const bounded = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(bytes, controller) {
      total += bytes.length;
      if (total > limit) throw new SaveError(413, "Cover is too large.");
      controller.enqueue(bytes);
    },
  }));
  try {
    return await new Response(bounded, { headers: request.headers }).formData();
  } catch {
    if (total > limit) throw new SaveError(413, "Cover is too large.");
    throw new SaveError(400, "Could not read the submitted form.");
  }
}

function imageType(bytes: Uint8Array) {
  const matches = (prefix: number[], offset = 0) => prefix.every((value, i) => bytes[offset + i] === value);
  if (matches([137, 80, 78, 71, 13, 10, 26, 10])) return { extension: "png", mime: "image/png" };
  if (matches([255, 216, 255])) return { extension: "jpg", mime: "image/jpeg" };
  if (matches([82, 73, 70, 70]) && matches([87, 69, 66, 80], 8)) return { extension: "webp", mime: "image/webp" };
  throw new SaveError(400, "Choose a PNG, JPEG or WebP cover.");
}

async function verifiedSurvey(hash: Hash, survey: Address) {
  const factory = factoryAddress();
  const receipt = await publicClient.getTransactionReceipt({ hash });
  const logs = parseEventLogs({ abi: factoryAbi, eventName: "SurveyCreated", logs: receipt.logs });
  if (receipt.status !== "success" || !receipt.to || !isAddressEqual(receipt.to, factory) ||
      !logs.some(log => isAddressEqual(log.address, factory) && isAddressEqual(log.args.survey, survey))) {
    throw new SaveError(422, "This transaction did not create the specified survey with this factory.");
  }
  const contract = { address: survey, abi: surveyAbi } as const;
  const [title, description, targetNumber, rewardAmount, questions, block] = await Promise.all([
    publicClient.readContract({ ...contract, functionName: "title" }),
    publicClient.readContract({ ...contract, functionName: "description" }),
    publicClient.readContract({ ...contract, functionName: "targetNumber" }),
    publicClient.readContract({ ...contract, functionName: "rewardAmount" }),
    publicClient.readContract({ ...contract, functionName: "getQuestions" }),
    publicClient.getBlock({ blockHash: receipt.blockHash }),
  ]);
  return {
    chain_id: chain.id, factory_address: factory.toLowerCase(), address: survey.toLowerCase(),
    transaction_hash: hash.toLowerCase(), creator: receipt.from.toLowerCase(), title, description,
    target_number: targetNumber.toString(), reward_amount: rewardAmount.toString(),
    questions: questions.map(({ question, options }) => ({ question, options: [...options] })),
    created_at: new Date(Number(block.timestamp) * 1000).toISOString(),
  };
}

export async function saveSurveyMetadata(request: Request): Promise<Response> {
  try {
    if (request.method !== "POST") return Response.json({ error: "POST required." }, { status: 405, headers: { Allow: "POST" } });
    const form = await limitedForm(request);
    const hash = form.get("txHash");
    const survey = form.get("surveyAddress");
    if (typeof hash !== "string" || !isHash(hash) || typeof survey !== "string" || !isAddress(survey)) {
      throw new SaveError(400, "A valid creation transaction and survey address are required.");
    }
    const db = storageClient();
    const row = await verifiedSurvey(hash, survey);
    const image = form.get("image");
    let coverPath: string | null = null;
    if (image !== null) {
      if (typeof image === "string" || image.size === 0 || image.size > maxCoverBytes) {
        throw new SaveError(400, "Choose a cover up to 2 MiB.");
      }
      const bytes = new Uint8Array(await image.arrayBuffer());
      const { extension, mime } = imageType(bytes);
      const digest = keccak256(bytes);
      const signature = form.get("signature");
      if (typeof signature !== "string" || !isHex(signature) ||
          !await verifyMessage({ address: row.creator as Address, message: coverMessage(hash, survey, digest), signature })
            .catch(() => false)) {
        throw new SaveError(403, "The survey creator must sign the selected cover.");
      }
      coverPath = [row.chain_id, row.factory_address, row.address, digest + "." + extension].join("/");
      const upload = await db.storage.from(coverBucket).upload(coverPath, bytes, { contentType: mime, upsert: true });
      if (upload.error) throw new SaveError(503, "Supabase could not store the cover. You can retry.");
    }

    const inserted = await db.from("survey").upsert({ ...row, cover_path: coverPath }, {
      onConflict: "chain_id,factory_address,address", ignoreDuplicates: true,
    });
    if (inserted.error) throw new SaveError(503, "Supabase could not save the survey. Check the migration and retry.");
    if (coverPath) {
      const id = { chain_id: row.chain_id, factory_address: row.factory_address, address: row.address };
      // A metadata-only retry must preserve any cover. A signed retry can fill an empty cover.
      const updated = await db.from("survey").update({ cover_path: coverPath }).match(id).is("cover_path", null);
      if (updated.error) throw new SaveError(503, "Supabase could not link the cover. You can retry.");
      const stored = await db.from("survey").select("cover_path").match(id).single();
      if (stored.error) throw new SaveError(503, "Supabase could not confirm the cover. You can retry.");
      if (stored.data.cover_path !== coverPath) throw new SaveError(409, "This survey already has a different cover.");
    }
    return Response.json({ address: row.address });
  } catch (error) {
    if (error instanceof SaveError) return Response.json({ error: error.message }, { status: error.status });
    return Response.json({ error: "Could not verify or save the confirmed survey. You can retry." }, { status: 503 });
  }
}
