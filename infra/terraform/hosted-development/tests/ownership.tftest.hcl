mock_provider "neon" {}

variables {
  neon_org_id = "org-approved-test"
}

run "refuse_without_approvals" {
  command         = plan
  expect_failures = [neon_project.consumer]
}

run "refuse_without_quota_verification" {
  command = plan
  variables {
    provisioning_approved = true
  }
  expect_failures = [neon_project.consumer]
}

run "refuse_missing_organization" {
  command = plan
  variables {
    neon_org_id           = ""
    provisioning_approved = true
    free_quota_verified   = true
  }
  expect_failures = [var.neon_org_id]
}

run "create_dedicated_consumer_project" {
  command = plan
  variables {
    provisioning_approved = true
    free_quota_verified   = true
  }
  assert {
    condition     = neon_project.consumer.name == "game-of-life-hosted-dev" && neon_project.consumer.org_id == "org-approved-test"
    error_message = "Create only the dedicated consumer project in the approved organization."
  }
  assert {
    condition     = neon_project.consumer.database_name == "game_of_life" && neon_project.consumer.database_user == "life_bootstrap"
    error_message = "The generated administrative role must never be the runtime or migrator."
  }
  assert {
    condition     = neon_project.consumer.region_id == "aws-us-west-2" && neon_project.consumer.pg_version == 17 && neon_project.consumer.branch.name == "hosted-development"
    error_message = "Keep the approved Oregon PostgreSQL 17 development branch."
  }
  assert {
    condition     = neon_project.consumer.autoscaling_limit_min_cu == 0.25 && neon_project.consumer.autoscaling_limit_max_cu == 0.25
    error_message = "Set fixed 0.25-CU project defaults for the initial compute, without an endpoint update."
  }
  assert {
    condition     = length(regexall("(?m)^\\s*primary_compute\\s*=", file("${path.module}/main.tf"))) == 0
    error_message = "Omit primary_compute configuration to avoid the pinned provider's empty branch_id create-time PATCH."
  }
  assert {
    condition     = output.consumer_database.runtime_user == "life_runtime" && output.consumer_database.migration_user == "life_migrator"
    error_message = "Runtime and migration remain separate SQL-created restricted roles."
  }
}
