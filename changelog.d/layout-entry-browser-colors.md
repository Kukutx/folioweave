- Extensions: the generated layout entry reads `browserColors` from the
  layout's module at run time instead of naming the export, so a webpack
  build of a template without it no longer warns "Attempted import error".
  The extension browser check fails on that warning.
