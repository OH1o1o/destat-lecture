import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  index("features/dashboard/pages/dashboard.tsx"),
  route("api/survey-metadata", "postgres/survey-resource.ts"),
  layout("features/survey/layout.tsx", [
    route("/survey/all", "features/survey/pages/all-survey.tsx"),
    route("/survey/:surveyId", "features/survey/pages/survey.tsx"),
    route("/survey/:surveyId/results", "features/survey/pages/results.tsx"),
  ]),
  route("/survey/create", "features/survey/pages/create-survey.tsx"),
  route("/archive/finish", "features/archive/pages/finished-survey.tsx"),
  route("/profile/survey", "features/profile/pages/my-survey.tsx"),
  route("/profile/response", "features/profile/pages/my-response.tsx"),
] satisfies RouteConfig;
