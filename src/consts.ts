// Site-wide facts. Change them here and every page follows.
export const SITE = {
  title: 'Arvind Iyer',
  domain: 'arviiyer.dev',
  tagline: 'Detection, cloud security and self-hosting, tested in a working lab',
  description:
    'Guides, detections and technical analysis on detection engineering, cloud security, networking and self-hosted infrastructure, built and tested in a working homelab.',
  author: 'Arvind Iyer',
  github: 'https://github.com/arviiyer',
  // Leave empty to hide the link.
  linkedin: 'https://www.linkedin.com/in/arviiyer/',
  repo: 'https://github.com/arviiyer/arviiyer.dev',
} as const;

export const NAV = [
  { href: '/writeups/', label: 'Writeups' },
  { href: '/lab/', label: 'Lab' },
  { href: '/about/', label: 'About' },
] as const;

// Every writeup has one type (its format) and one topic (its subject).
export const TYPES = [
  {
    slug: 'guide',
    label: 'Guide',
    plural: 'Guides',
    blurb: 'How to build or configure something, step by step, with a way to verify the result.',
  },
  {
    slug: 'detection',
    label: 'Detection',
    plural: 'Detections',
    blurb: 'One detection explained: what it catches, the rule, how to test it and how to tune it.',
  },
  {
    slug: 'analysis',
    label: 'Analysis',
    plural: 'Analysis',
    blurb: 'How something works or why it failed, with the evidence and what to change.',
  },
  {
    slug: 'reference',
    label: 'Reference',
    plural: 'Reference',
    blurb: 'Short lookup material: commands, checklists and configuration snippets.',
  },
] as const;

export const TOPICS = [
  {
    slug: 'detection-engineering',
    label: 'Detection Engineering',
    blurb: 'Building, tuning and testing detections, from log pipelines to alert rules.',
  },
  {
    slug: 'cloud-security',
    label: 'Cloud Security',
    blurb: 'Securing AWS accounts and workloads: identity, logging, guardrails and infrastructure as code.',
  },
  {
    slug: 'homelab',
    label: 'Homelab',
    blurb: 'Deploying and operating self-hosted services: virtualization, backups, updates and monitoring.',
  },
  {
    slug: 'networking',
    label: 'Networking',
    blurb: 'Segmentation, DNS, email authentication and private remote access.',
  },
] as const;

export const LAB_CATEGORIES = [
  'Detection',
  'Observability',
  'Networking',
  'Identity',
  'Platform',
  'Automation',
] as const;

export function typeLabel(slug: string): string {
  return TYPES.find((t) => t.slug === slug)?.label ?? slug;
}

export function topicLabel(slug: string): string {
  return TOPICS.find((t) => t.slug === slug)?.label ?? slug;
}
