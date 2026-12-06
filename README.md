# arviiyer.dev

Source for [arviiyer.dev](https://arviiyer.dev): guides, detections and technical analysis on
detection engineering, cloud security, networking and self-hosted infrastructure.

It is a static site. [Astro](https://astro.build/) turns Markdown into plain HTML, the files sit
in a private S3 bucket, and CloudFront serves them. The AWS setup is defined in Terraform, and
deploys run from GitHub Actions without any stored AWS credentials.

## How it fits together

```
write Markdown ──> git push ──> GitHub Actions ──> S3 (private) ──> CloudFront ──> visitor
                                  build job: no AWS access
                                  deploy job: short-lived role via OIDC
```

| Folder | What it holds |
|---|---|
| `src/content/writeups/` | Published writeups: one Markdown file each, or a folder with its images |
| `src/content/lab.yaml` | The tools on the Lab page: card text, summary and links |
| `src/content/lab/` | A page of its own for a tool, one Markdown file each (optional) |
| `src/assets/fonts/` | Self-hosted fonts |
| `src/assets/tool-icons/` | The icons of the Lab tools |
| `src/pages/`, `src/components/`, `src/layouts/` | Page templates and building blocks |
| `src/consts.ts` | Site name, navigation, writeup types, topics, social links |
| `src/lib/figures.mjs` | Turns images in writeups into figures; places diagrams inline |
| `drafts/` | Unpublished writeups. Gitignored, so they cannot be deployed |
| `infra/bootstrap/` | Terraform: the bucket that stores Terraform state (one-time) |
| `infra/site/` | Terraform: S3 bucket, CloudFront, certificate, deploy role |
| `.github/workflows/deploy.yml` | Build and deploy on every push to `main` |
| `scripts/npm.sh` | Runs npm inside a container (see "Security choices") |

## Working on the site

Requires Podman or Docker. Nothing from npm runs directly on the host.

```bash
./scripts/npm.sh install        # once, and after changing package.json
./scripts/npm.sh run dev        # live preview at http://localhost:4321, drafts included
./scripts/npm.sh run build      # production build into dist/, without drafts
./scripts/npm.sh run preview    # serve dist/ at http://localhost:4321
```

To see drafts in a production-style build: `SHOW_DRAFTS=1 ./scripts/npm.sh run build`.

Search needs an index that is made from built pages. `run dev` therefore builds the site once
into `.dev-index/` before the live preview starts, and serves the index from there. A writeup
added while the preview is running becomes searchable after a restart.

### The portrait

The portrait on the About page is the one file of the site that is not in this repository.
The page loads `/portrait.webp`, which is uploaded to the site bucket by hand. Deploys leave
it in place.

To replace it, save a square image as `public/portrait.webp` (gitignored, 320 by 320 pixels,
metadata removed) and upload it:

```bash
aws s3 cp public/portrait.webp "s3://$(terraform -chdir=infra/site output -raw site_bucket)/portrait.webp" \
  --content-type image/webp --cache-control "public,max-age=86400"
```

## Adding a writeup

1. Create a draft. One file is enough for text only. Use a folder when the writeup has
   diagrams or screenshots, and put the images next to `index.md`:

   ```
   drafts/my-writeup.md
   drafts/my-writeup/index.md
   drafts/my-writeup/traffic-flow.svg
   ```

   Front matter:

   ```yaml
   ---
   title: Segment IoT devices with a dedicated VLAN
   description: One or two sentences for listings and search results.
   pubDate: 2026-12-03
   type: guide              # guide, detection, analysis or reference
   topic: networking        # detection-engineering, cloud-security, homelab or networking
   tags: [vlan, firewall]
   tools: [opnsense]        # keys from src/content/lab.yaml; links the writeup on the Lab page
   ---
   ```

2. Preview it with `./scripts/npm.sh run dev`. Drafts carry a "Draft" badge.
3. To publish, move the file or folder to `src/content/writeups/`, commit, and push to `main`.

### Writeup types

| Type | Use it for | Usual sections |
|---|---|---|
| `guide` | Building or configuring something | What this covers, Why it matters, Before you start, numbered steps, Verify, Troubleshooting |
| `detection` | One detection | What it detects, Data source, The rule, Test it, Tune it, Respond |
| `analysis` | How something works or why it failed | Summary, Background, Evidence, Findings, What to change |
| `reference` | Lookup material | Whatever is quickest to scan: tables and command lists |

### House style

Writeups are written for a reader who wants to reproduce the result, not as a record of
what happened.

- **Title:** the outcome, e.g. "Segment IoT devices with a dedicated VLAN".
- **Reader:** technical, but possibly new to the topic, such as someone starting a homelab.
  Explain a term and spell out an abbreviation the first time it appears. Where an idea is
  hard to picture, use one plain comparison, such as an email as a letter in an envelope.
  Keep the full technical detail.
- **Order:** say why the topic matters right after the summary, before the requirements.
- **Voice:** address the reader or use the imperative ("Create the VLAN"). No first-person
  narrative. The About page is the one place written in the first person.
- **Completeness:** full commands and configuration, with the reason for each choice.
- **Example values only:** `example.com`, the documentation ranges `192.0.2.0/24`,
  `198.51.100.0/24` and `203.0.113.0/24`, and generic host names. Never real addresses,
  hostnames, VLAN numbers, versions that reveal patch state, or account IDs.
- **Menu paths:** bold with arrows, e.g. **Settings → DNS → Overrides**.

### Diagrams and screenshots

Use a visual where it explains something faster than text. Leave it out where it would only
decorate or repeat what the text already says, such as a before-and-after of the result.

| Use | When |
|---|---|
| Diagram | An idea that is hard to picture from text: what a message contains, how traffic flows, how parts fit together |
| Screenshot | A step in a web interface that is hard to describe, or what the finished result looks like |
| Table | Settings and their values |
| Nothing | Steps that are only commands: a code block is clearer |

Put the image next to the writeup and reference it on a line of its own:

```markdown
![What the image shows, for readers who cannot see it](./traffic-flow.svg "Optional caption")
```

Alt text is required; the build fails without it. Readers can click any figure to enlarge it.

**Diagrams** are SVG files. The build places them inline in the page, so their text uses the
site's fonts and their colors follow the light or dark theme. A diagram file must follow
these rules:

- No `<style>`, no `<script>` and no links to outside files. The build rejects them.
- A `viewBox` about 720 wide, and text of 12.5 or larger, so it stays readable in the column.
- Shapes get their colors from the classes below (`src/styles/global.css`). Repeat the
  light-theme color as a plain attribute, so the file also looks right when opened on its own.

  | Class | Use |
  |---|---|
  | `d-panel` | Background of the whole diagram |
  | `d-box`, `d-box-accent`, `d-box-ok`, `d-box-bad` | Boxes: neutral, highlighted, good outcome, bad outcome |
  | `d-line`, `d-head` | Connector lines and arrowheads |
  | `d-rule` | Dividers |
  | `d-text`, `d-sub` | Main text and secondary text |
  | `d-label`, `d-mono` | Small uppercase labels and monospace text |

- After changing only the diagram file, save the writeup file again (or delete `.astro/`),
  so the preview picks up the change.

**Screenshots** are PNG files. The build converts them to WebP and removes their metadata.
Before adding one:

- Crop it to the part that matters.
- Check it for anything that identifies the environment: addresses, hostnames, account IDs,
  email addresses, usernames, browser tabs and bookmarks. Retake it with example values, or
  cover the detail with a solid box. Blurred text can sometimes be recovered.

## The Lab section

The Lab page shows each tool at three levels of detail:

| Level | Where its content comes from |
|---|---|
| Card | `name`, `category` and `use` in `src/content/lab.yaml` |
| Larger card, which opens from the card | `summary`, `url`, `docs` and `source` in `lab.yaml` |
| The tool's own page at `/lab/<tool>/` | `src/content/lab/<tool>.md` (optional) |

Links to a project's own pages open in a new tab. Links within this site do not.

### Adding a tool

1. Add an entry to `src/content/lab.yaml`; the comment at the top of that file explains
   the fields. Say what the tool does and what it talks to, never where it runs: no
   versions, hostnames, addresses or network layout.
2. Add its icon as described in `src/assets/tool-icons/README.md`. Without one, the
   tool shows two letters.
3. To link a writeup to the tool, list the tool's key under `tools:` in the writeup.

### Adding a tool page

Create `src/content/lab/<tool>.md`, named after the tool's key in `lab.yaml`. The larger
card then links to the page. Front matter:

```yaml
---
description: One or two sentences for search results and link previews.
short: Loki                 # optional: a short name for labels such as "Sends to Loki"
inputs:                     # what sends data to the tool
  - tool: falco             # another tool, by its key in lab.yaml
    what: Runtime security events
  - name: Server logs       # or something that is not on the Lab page
    what: The system log of every server
outputs:                    # what receives data from the tool
  - tool: grafana
    what: Log search and dashboards
---
```

The page shows `inputs` and `outputs` as its "How it connects" block. The usual sections
of the text are "What it does here", "Why <tool>" and "Notes from running it", with one
`###` heading for each note. The house style for writeups applies here as well.

## Infrastructure

Everything is in `us-east-1` in a dedicated AWS account. Terraform is run by hand from a laptop
with a short-lived IAM Identity Center login; the deploy pipeline cannot change infrastructure.

First-time setup:

```bash
aws sso login --sso-session arviiyer
export AWS_PROFILE=admin-prod

# 1. State bucket (one-time)
cd infra/bootstrap
terraform init && terraform apply
# note the state_bucket output

# 2. Site
cd ../site
cp backend.hcl.example backend.hcl      # fill in the state bucket name
terraform init -backend-config=backend.hcl

# 3. Request the certificate, then add the printed CNAME records at the DNS provider
terraform apply -target=aws_acm_certificate.site
terraform output acm_validation_records

# 4. Everything else (waits until the certificate is issued)
terraform apply
```

After the apply:

1. Point the apex and `www` records at the `cloudfront_domain_name` output (CNAME, DNS only).
2. In the GitHub repository, create an environment named `production`, limit it to the `main`
   branch, and add three environment secrets from the Terraform outputs:
   `AWS_DEPLOY_ROLE_ARN`, `SITE_BUCKET`, `CLOUDFRONT_DISTRIBUTION_ID`.
3. In the CloudFront console, subscribe the distribution to the flat-rate **Free** pricing plan.

## Security choices

- **Private bucket.** Block Public Access is on. Only this CloudFront distribution can read
  objects, through Origin Access Control and a bucket policy tied to the distribution's ARN.
- **No stored cloud credentials.** GitHub Actions gets 15-minute credentials through OIDC. The
  role can upload to one bucket and invalidate one distribution, and it trusts only this
  repository's `production` environment. The repository is matched by its numeric ID as well
  as its name, so a deleted and re-registered name cannot take its place.
- **Build and deploy are separate jobs.** The build runs third-party npm packages and has no AWS
  access. The deploy has AWS access and runs no project code.
- **npm guardrails** (`.npmrc`): install scripts are off, versions are exact, and a release must
  be at least 7 days old before it can be installed. Locally, npm only runs inside a container
  that sees this folder and nothing else.
- **Pinned actions.** Every GitHub Action is pinned to a full commit SHA.
- **Content Security Policy.** Each page carries a CSP that allows only this site's own scripts
  and styles, by hash. HSTS and the other security headers come from CloudFront.
- **No tracking.** No cookies, no analytics scripts, no third-party requests.
- **Drafts cannot leak.** `drafts/` is gitignored, so the pipeline never sees it.

To report a security problem, see [`security.txt`](public/.well-known/security.txt).

## License

| What | License |
|---|---|
| Code: page templates, components, styles, scripts, Terraform and the deploy workflow | [MIT](LICENSE) |
| Writeups, their diagrams and screenshots, and the text of the site's pages | [CC BY 4.0](LICENSE-CC-BY-4.0): free to share and adapt, with credit to Arvind Iyer and a link to the original |
| Commands and configuration shown inside a writeup | Either of the two above, so they can be copied into a project without a credit line |
| Fonts in `src/assets/fonts/` | SIL Open Font License; the license files are in `src/assets/fonts/licenses/` |
| Tool icons in `src/assets/tool-icons/` | Logos and trademarks of their projects, not covered by the licenses above; sources and terms are in that folder's `README.md` |
| The portrait on the About page | Not licensed for reuse, and not kept in this repository |
