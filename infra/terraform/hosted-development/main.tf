variable "provisioning_approved" {
  type        = bool
  default     = false
  description = "Separate operator approval for this reviewed new consumer-project plan."
}

variable "free_quota_verified" {
  type        = bool
  default     = false
  description = "Operator freshly verified organization capacity for another Free project; no plan upgrade."
}

variable "neon_org_id" {
  type = string
  validation {
    condition     = length(trimspace(var.neon_org_id)) > 0
    error_message = "Supply the approved existing Neon organization explicitly."
  }
}

resource "neon_project" "consumer" {
  name          = "game-of-life-hosted-dev"
  org_id        = var.neon_org_id
  region_id     = "aws-us-west-2"
  pg_version    = 17
  database_name = "game_of_life"
  database_user = "life_bootstrap"

  history_retention_seconds = 21600
  branch = {
    name = "hosted-development"
  }
  primary_compute = {
    autoscaling_limit_min_cu = 0.25
    autoscaling_limit_max_cu = 0.25
    # Omit endpoint suspension overrides: retain the Free plan's 300-second default.
  }
  lifecycle {
    prevent_destroy = true
    precondition {
      condition     = var.provisioning_approved && var.free_quota_verified
      error_message = "A separately approved project plan and fresh organization Free-quota verification are required."
    }
  }
}

output "consumer_database" {
  description = "Nonsecret SQL/migration handoff; bootstrap credentials and restricted roles require a separate operator flow."
  value = {
    project_id         = neon_project.consumer.id
    branch_id          = neon_project.consumer.branch.id
    database           = neon_project.consumer.database_name
    bootstrap_user     = neon_project.consumer.database_user
    direct_host        = neon_project.consumer.primary_compute.host
    pooled_host        = neon_project.consumer.primary_compute.host_pooler
    runtime_user       = "life_runtime"
    migration_user     = "life_migrator"
    cloudflare_account = "a309a3b40a4ea0e79eb00215b827da37"
    consumer_origin    = "https://game-of-life-development.wintermuted.workers.dev"
  }
}
