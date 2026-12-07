import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import { parseEther } from "ethers";

export default buildModule("SurveyFactoryModule", (m) => {
  const minPoolAmount = m.getParameter("minPoolAmount", parseEther("0.01"));
  const minRewardAmount = m.getParameter("minRewardAmount", parseEther("0.001"));
  const factory = m.contract("SurveyFactory", [minPoolAmount, minRewardAmount]);

  return { factory };
});
