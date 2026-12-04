terraform {
  required_version = ">= 1.11.0"

  required_providers {
    aws = {
      source = "hashicorp/aws"
      # Exact pin. Raise it on purpose, and not to a release that is only days old.
      version = "6.74.0"
    }
  }

  # Remote state in S3 with a native lock file. The bucket name and profile come
  # from backend.hcl, which is gitignored: terraform init -backend-config=backend.hcl
  backend "s3" {
    key          = "site/terraform.tfstate"
    encrypt      = true
    use_lockfile = true
  }
}

# Everything lives in us-east-1: CloudFront certificates must be issued there.
provider "aws" {
  region = "us-east-1"

  default_tags {
    tags = {
      Project   = "arviiyer.dev"
      ManagedBy = "terraform"
    }
  }
}
