import { createConfig, injected } from "@wagmi/core";
import {
  BaseError, createPublicClient, getAddress, http, isAddress, isAddressEqual,
  parseAbi, parseEventLogs, zeroAddress, type Address, type Chain, type Hash,
} from "viem";
import { hardhat, kairos } from "viem/chains";

const chainId = import.meta.env.VITE_CHAIN_ID || "1001";
if (chainId !== "1001" && chainId !== "31337") throw new Error("Unsupported VITE_CHAIN_ID.");
export const chain: Chain = chainId === "31337" ? hardhat : kairos;
const transport = http(import.meta.env.VITE_RPC_URL || chain.rpcUrls.default.http[0]);
export const config = createConfig({
  chains: [chain], connectors: [injected()], transports: { [chain.id]: transport }, ssr: true,
});
export const publicClient = createPublicClient({ chain, transport });

export const factoryAbi = parseAbi([
  "struct Question { string question; string[] options; }",
  "struct SurveySchema { string title; string description; uint256 targetNumber; Question[] questions; }",
  "function createSurvey(SurveySchema _survey) payable",
  "function min_pool_amount() view returns (uint256)",
  "function min_reward_amount() view returns (uint256)",
  "function getSurveys() view returns (address[])",
  "event SurveyCreated(address survey)",
]);
export const surveyAbi = parseAbi([
  "struct Question { string question; string[] options; }",
  "struct Answer { address respondent; uint8[] answers; }",
  "function title() view returns (string)",
  "function description() view returns (string)",
  "function targetNumber() view returns (uint256)",
  "function rewardAmount() view returns (uint256)",
  "function getQuestions() view returns (Question[])",
  "function getAnswers() view returns (Answer[])",
  "function submitAnswer(Answer _answer)",
]);

export function factoryAddress(): Address {
  const value = import.meta.env.VITE_SURVEY_FACTORY_ADDRESS || "";
  if (!isAddress(value) || isAddressEqual(value, zeroAddress)) {
    throw new Error("The SurveyFactory address has not been configured for " + chain.name + ".");
  }
  return getAddress(value);
}

export interface SurveySummary {
  address: Address;
  title: string;
  description: string;
  targetNumber: bigint;
  rewardAmount: bigint;
  responseCount: number;
  closed: boolean;
  respondents: readonly Address[];
}
export interface SurveyQuestion { question: string; options: readonly string[] }
export interface SurveyDetail extends SurveySummary {
  questions: readonly SurveyQuestion[];
  answers: readonly { respondent: Address; answers: readonly number[] }[];
}

async function readSurvey(address: Address) {
  const contract = { address, abi: surveyAbi } as const;
  const [title, description, targetNumber, rewardAmount, answers] = await Promise.all([
    publicClient.readContract({ ...contract, functionName: "title" }),
    publicClient.readContract({ ...contract, functionName: "description" }),
    publicClient.readContract({ ...contract, functionName: "targetNumber" }),
    publicClient.readContract({ ...contract, functionName: "rewardAmount" }),
    publicClient.readContract({ ...contract, functionName: "getAnswers" }),
  ]);
  return { address, title, description, targetNumber, rewardAmount, responseCount: answers.length,
    closed: BigInt(answers.length) >= targetNumber, respondents: answers.map(answer => answer.respondent), answers };
}

function surveyAddresses() {
  return publicClient.readContract({ address: factoryAddress(), abi: factoryAbi, functionName: "getSurveys" });
}

export async function listSurveys(): Promise<SurveySummary[]> {
  const addresses = await surveyAddresses();
  const entries = await Promise.all([...addresses].reverse().map(readSurvey));
  return entries.map(({ answers, ...summary }) => summary);
}

export async function getSurvey(value: string): Promise<SurveyDetail> {
  if (!isAddress(value)) throw new Error("Invalid survey address.");
  const address = getAddress(value);
  if (!(await surveyAddresses()).some(item => isAddressEqual(item, address))) {
    throw new Error("This survey was not created by the configured SurveyFactory.");
  }
  const [summary, questions] = await Promise.all([
    readSurvey(address),
    publicClient.readContract({ address, abi: surveyAbi, functionName: "getQuestions" }),
  ]);
  return { ...summary, questions };
}

export async function factoryMinimums() {
  const contract = { address: factoryAddress(), abi: factoryAbi } as const;
  const [pool, reward] = await Promise.all([
    publicClient.readContract({ ...contract, functionName: "min_pool_amount" }),
    publicClient.readContract({ ...contract, functionName: "min_reward_amount" }),
  ]);
  return { pool, reward };
}

export class RevertedTransaction extends Error {}

export async function confirmTransaction(hash: Hash) {
  let replaced = false;
  const receipt = await publicClient.waitForTransactionReceipt({
    hash,
    onReplaced: replacement => { replaced = replacement.reason !== "repriced"; },
  });
  if (replaced) throw new RevertedTransaction("The original transaction was cancelled or replaced in your wallet.");
  if (receipt.status !== "success") throw new RevertedTransaction("Transaction reverted. You can submit again.");
  return receipt;
}

export async function createdSurvey(hash: Hash) {
  const receipt = await confirmTransaction(hash);
  const events = parseEventLogs({ abi: factoryAbi, eventName: "SurveyCreated", logs: receipt.logs });
  const event = events.find(event => isAddressEqual(event.address, factoryAddress()));
  if (!event) throw new Error("The transaction did not create a survey with this factory.");
  return { address: event.args.survey, creator: receipt.from, transactionHash: receipt.transactionHash };
}

export function errorMessage(error: unknown) {
  if (error instanceof BaseError) return error.shortMessage;
  return error instanceof Error ? error.message : "An unexpected error occurred. Please try again.";
}
