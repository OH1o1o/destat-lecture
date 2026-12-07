import { Outlet, useParams } from "react-router";

export default function SurveyLayout() {
  const { surveyId } = useParams();

  return (
    <main
      className="survey-layout"
      data-view={surveyId ? "detail" : "list"}
    >
      <Outlet />
    </main>
  );
}
