variable "domain_name" {
  description = "The site's domain. www.<domain> is added automatically and redirects to it."
  type        = string
  default     = "arviiyer.dev"
}

variable "name_prefix" {
  description = "Prefix for resource names."
  type        = string
  default     = "arviiyer-dev"
}

variable "github_subject_prefix" {
  description = <<-EOT
    How GitHub identifies the repository that is allowed to deploy, inside the
    token of a workflow job. Repositories created after 2026-07-15 use the form
    repo:OWNER@OWNER-ID/NAME@REPO-ID. The numeric IDs are public and never change,
    so an account or repository name that is deleted and registered again by
    someone else does not match. Read the value with:
    gh api repos/OWNER/NAME/actions/oidc/customization/sub --jq .sub_claim_prefix
  EOT
  type        = string
  default     = "repo:arviiyer@26136879/arviiyer.dev@1484455339"
}

variable "github_environment" {
  description = "The GitHub Actions environment allowed to deploy."
  type        = string
  default     = "production"
}
