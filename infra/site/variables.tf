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

variable "github_repository" {
  description = "The GitHub repository allowed to deploy, as owner/name."
  type        = string
  default     = "arviiyer/arviiyer.dev"
}

variable "github_environment" {
  description = "The GitHub Actions environment allowed to deploy."
  type        = string
  default     = "production"
}
