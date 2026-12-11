import Home from "@/site/template-home.generated";
import { templateContext } from "@/core/template-context";

export default function Page() {
  return <Home context={templateContext} />;
}
