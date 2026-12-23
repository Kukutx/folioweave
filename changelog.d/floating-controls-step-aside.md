- The launcher's drop and the music record no longer cover text or buttons.
  Where either would, on phones above all, it steps to the edge of the window
  and keeps a strip of itself in the page's margin; that strip still opens it,
  keyboard focus brings it out, and it returns by itself where there is room.
  The space it leaves takes no press meant for the page. Extension authors:
  `data-floating-over` and the `floatingover` event say when a registered
  surface lies on the page's text, and `--fw-floating-room` how wide the
  margin beside that text is
  ([docs/PLUGINS.md](docs/PLUGINS.md#shared-floating-surfaces)).
