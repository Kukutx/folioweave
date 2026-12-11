import type { PluginProps } from "@/extension";
import BookingButton from "./booking-button";
import { buttonLabel } from "./button";
import type { BookingOptions } from "./options.generated";

/** Rendered on the server: the button gets the page's word alone. The form's
 * wording loads with the form, the first time a visitor opens it. */
export default function Booking(props: PluginProps<BookingOptions>) {
  const label = buttonLabel(props.context.locale, props.options.copy);
  return <BookingButton {...props} label={label} />;
}
