import type { TemplateModule } from "@/extension";
import { appearanceOf } from "./data";
import { fontVariables } from "./fonts";
import s from "./stack.module.css";
import "./shell.css";

const Layout: TemplateModule["Layout"] = ({ children, context, slots }) => (
  <div
    className={`${s.shell} ${fontVariables}`}
    data-stack-appearance={appearanceOf(context)}
  >
    <div className={s.page}>{children}</div>
    {slots.languages}
    {slots.footer}
    {slots.floating}
  </div>
);
export default Layout;
