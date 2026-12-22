"use client";

import { useState } from "react";
import { PluginDialog } from "@/components/plugin-ui/dialog";
import type { PluginProps } from "@/extension";
import ContactForm from "./form";
import type { ContactWords } from "./copy";
import type { ContactFormOptions } from "./options.generated";

export default function ContactDialog({
  options,
  context,
  words,
  title,
  onClose,
}: PluginProps<ContactFormOptions> & {
  words: ContactWords;
  title: string;
  onClose: () => void;
}) {
  const [dirty, setDirty] = useState(false);
  return (
    <PluginDialog
      plugin="contact-form"
      title={title}
      intro={options.intro && <p>{options.intro}</p>}
      closeLabel={words.shared.close}
      onClose={onClose}
      guard={dirty}
    >
      <ContactForm
        options={options}
        context={context}
        words={words}
        onDirty={setDirty}
        onDone={onClose}
      />
    </PluginDialog>
  );
}
