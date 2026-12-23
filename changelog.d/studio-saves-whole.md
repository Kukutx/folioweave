- Studio: a long part in Chinese, or in any script outside ASCII, is saved
  whole; some of its characters could arrive broken. A part that is too large is
  refused with the limit, and a page left open while Studio was started again
  says so, instead of "Studio does not answer" and "Forbidden".
- Studio: saving the text of a block that was removed from `site.json` meanwhile
  is refused; it put the block back unseen.
- Saving a translation leaves `site.json` as its author formatted it, and works
  while another program holds that file open; it failed and then blocked every
  later save, as a save on a full disk could. A language that cannot be added no
  longer takes away what its author wrote to the translation meanwhile.
