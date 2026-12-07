import type { ActionFunctionArgs } from "react-router";
import { saveSurveyMetadata } from "./survey.server";

export function action({ request }: ActionFunctionArgs) {
  return saveSurveyMetadata(request);
}
