# Tool icons

One icon per Lab tool, named after the tool's key in `src/content/lab.yaml`
(`uptime-kuma.svg` for `uptime-kuma`). A tool without an icon shows two letters.

There are three ways to give a tool an icon:

| Way | When | How |
|---|---|---|
| Flat icon | The tool is in Simple Icons | A file with one path in the brand color (see "Flat icons") |
| The project's own logo | The tool has a logo that Simple Icons does not carry | The project's SVG file, unchanged (see "Logo files") |
| A shared icon | The tool is part of a larger project and has no logo of its own | `icon: <key of the other tool>` in `lab.yaml`, no file |

## Flat icons

These are from [Simple Icons](https://simpleicons.org/), release 16.39.0. Each file is
the icon's single path, filled with the brand color that Simple Icons lists for it.

To add or update one, copy the path and the color from that project into a file of
exactly this shape. A file of any other shape is treated as a logo file:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#F46800"><path d="..."/></svg>
```

A flat icon keeps its brand color. The one exception is a color that would almost
disappear on the tile behind it in the light or in the dark theme (contrast below
1.8 to 1). In that theme the icon is drawn in the text color. `src/lib/icons.ts` works
this out from the color in the file.

## Logo files

| File | Source |
|---|---|
| `loki.svg` | Grafana Labs, `https://grafana.com/static/img/logos/logo-loki.svg`, unchanged |

A logo file is shown as an image, in its own colors in both themes. The build rejects a
file with a `<script>`, an event handler or a link to an outside file.

## Shared icons

| Tool | Uses the icon of | Reason |
|---|---|---|
| Alertmanager | Prometheus | Alertmanager is a component of the Prometheus project |
| Proxmox Backup Server | Proxmox VE | Both products carry the same Proxmox mark |

## Licenses and trademarks

Simple Icons releases its collection under CC0 1.0. That does not change the rights in
the logos themselves:

- The names and logos are trademarks of their owners. They are used here only to
  identify the tools the lab runs. This site is not affiliated with or endorsed by any
  of these projects.
- The Loki logo belongs to Grafana Labs and is used unchanged.
- The Forgejo logo is licensed under
  [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) by the Forgejo
  authors ([branding](https://codeberg.org/forgejo/meta/src/branch/readme/branding/README.md#logo)).

Brand guidelines that Simple Icons lists for these projects:

| Tool | Guidelines |
|---|---|
| Falco | https://falco.org/community/falco-brand |
| Forgejo | https://codeberg.org/forgejo/meta/src/branch/readme/branding/README.md#logo |
| Pi-hole | https://pi-hole.net/trademark-rules-and-brand-guidelines/ |
| Proxmox VE | https://www.proxmox.com/en/news/media-kit |
| Renovate | https://docs.renovatebot.com/logo-brand-guidelines |
| Terraform | https://www.hashicorp.com/brand |
| Trivy | https://www.aquasec.com/brand |
