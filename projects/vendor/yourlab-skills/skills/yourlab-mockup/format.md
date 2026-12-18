## mockup/*.html

- Each file is one static screen, self-contained: styles in a `<style>` block, images as
  inline SVG or `data:` URIs.
- Scripts do not run and nothing is loaded from the internet — the platform shows the
  mockup in a sandbox. Screens link to each other with `<a href="other.html">`.
- `index.html` is the first screen. Give each screen a `<title>`.
- When the mockup changes, replace the files. The platform always shows what is here now.

