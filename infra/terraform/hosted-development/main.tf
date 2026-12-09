variable "provisioning_approved" {
  type        = bool
  default     = false
  description = "Separate operator approval for this reviewed consumer-database plan."
}

variable "free_quota_verified" {
  type        = bool
  default     = false
  description = "Operator freshly verified existing Free-plan database/role/compute quota; no upgrade."
}

variable "neon_project_id" {
  type    = string
  default = "late-sky-16729029"
  validation {
    condition     = var.neon_project_id == "late-sky-16729029"
    error_message = "Reference the existing shared Neon project; never create or adopt another project."
  }
}

variable "neon_branch_id" {
  type    = string
  default = "br-shy-wind-bfz4jglu"
  validation {
    condition     = var.neon_branch_id == "br-shy-wind-bfz4jglu"
    error_message = "Reference only the approved existing branch and compute."
  }
}

variable "database_owner" {
  type        = string
  default     = "identity_bootstrap"
  description = "Existing administrative owner reference only, never an application login."
  validation {
    condition     = var.database_owner == "identity_bootstrap"
    error_message = "Use the existing administrative owner, not a Neon-created runtime role."
  }
}

data "neon_project" "existing" {
  id = var.neon_project_id
}

locals {
  compute = data.neon_project.existing.primary_compute
}

resource "neon_database" "consumer" {
  project_id = var.neon_project_id
  branch_id  = var.neon_branch_id
  name       = "game_of_life"
  owner_name = var.database_owner

  lifecycle {
    prevent_destroy = true
    precondition {
      condition     = var.provisioning_approved && var.free_quota_verified
      error_message = "A separately approved plan and fresh shared Free-quota verification are required."
    }
    precondition {
      condition = try(
        data.neon_project.existing.branch.id == var.neon_branch_id &&
        data.neon_project.existing.pg_version == 17 &&
        local.compute.branch_id == var.neon_branch_id &&
        local.compute.type == "read_write" &&
        local.compute.region_id == "aws-us-west-2" &&
        local.compute.autoscaling_limit_min_cu == 0.25 &&
        local.compute.autoscaling_limit_max_cu == 0.25 &&
        contains([0, 300], local.compute.suspend_timeout_seconds),
        false
      )
      error_message = "Expected the existing PostgreSQL 17 branch and Oregon 0.25-CU suspended primary compute; review drift without changing it here."
    }
  }
}

output "consumer_database" {
  description = "Nonsecret SQL/migration handoff; application roles still require separate approved SQL."
  value = {
    project_id         = neon_database.consumer.project_id
    branch_id          = neon_database.consumer.branch_id
    database           = neon_database.consumer.name
    direct_host        = try(local.compute.host, null)
    pooled_host        = try(local.compute.host_pooler, null)
    runtime_user       = "life_runtime"
    migration_user     = "life_migrator"
    cloudflare_account = "a309a3b40a4ea0e79eb00215b827da37"
    consumer_origin    = "https://game-of-life-development.wintermuted.workers.dev"
  }
}
