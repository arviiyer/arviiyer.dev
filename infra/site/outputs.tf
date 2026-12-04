output "acm_validation_records" {
  description = "CNAME records to add at the DNS provider (DNS only, not proxied) so AWS can issue the certificate."
  value = [
    for o in aws_acm_certificate.site.domain_validation_options : {
      name  = o.resource_record_name
      type  = o.resource_record_type
      value = o.resource_record_value
    }
  ]
}

output "cloudfront_domain_name" {
  description = "Point the apex and www records at this name (CNAME, DNS only)."
  value       = aws_cloudfront_distribution.site.domain_name
}

output "cloudfront_distribution_id" {
  description = "GitHub environment secret CLOUDFRONT_DISTRIBUTION_ID."
  value       = aws_cloudfront_distribution.site.id
}

output "site_bucket" {
  description = "GitHub environment secret SITE_BUCKET."
  value       = aws_s3_bucket.site.id
}

output "deploy_role_arn" {
  description = "GitHub environment secret AWS_DEPLOY_ROLE_ARN."
  value       = aws_iam_role.deploy.arn
}
