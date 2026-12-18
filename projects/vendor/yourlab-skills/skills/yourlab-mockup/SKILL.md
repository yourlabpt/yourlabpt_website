---
name: yourlab-mockup
description: Make or change static mockup screens in a YourLab repository (yourlab/mockup/*.html) - self-contained HTML the platform shows in a sandbox, linked screen to screen. Use when a task asks for a mockup, a screen, a prototype of the interface, or a visual demo of a flow before code.
---

# Mockups

**Read `format.md` (next to this file) before writing.**

## Checklist

- [ ] One file per screen; `index.html` is the first. Each has a `<title>`.
- [ ] Self-contained: styles in one `<style>`, images as inline SVG or `data:` URIs.
- [ ] No `<script>`, no external URL (fonts, CDNs, images): the platform shows it in a sandbox.
- [ ] Screens link with `<a href="outra.html">`.
- [ ] Portuguese (pt-PT) text that a real user of this business would read; real labels from the
      task or the code, not lorem ipsum, and no prices, names or hours nobody gave.
- [ ] Readable on a phone: `<meta name="viewport" content="width=device-width, initial-scale=1">`, labels on every field.

## Check

Open the file and look for `<script`, `http://`, `https://` (outside `<a href` to another screen): none may stay.
