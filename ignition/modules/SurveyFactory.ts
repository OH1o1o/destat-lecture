import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import { minPoolAmount, minRewardAmount } from "../survey-settings.js";

export default buildModule("SurveyFactoryModule", (m) => {
  const pool = m.getParameter("minPoolAmount", minPoolAmount);
  const reward = m.getParameter("minRewardAmount", minRewardAmount);
  const factory = m.contract("SurveyFactory", [pool, reward]);

  return { factory };
});
