mock_provider "neon" {}

override_data {
  target = data.neon_project.existing
  values = {
    pg_version = 17
    branch     = { id = "br-shy-wind-bfz4jglu" }
    primary_compute = {
      id                       = "ep-mock"
      host                     = "ep-mock.us-west-2.aws.neon.tech"
      host_pooler              = "ep-mock-pooler.us-west-2.aws.neon.tech"
      branch_id                = "br-shy-wind-bfz4jglu"
      type                     = "read_write"
      region_id                = "aws-us-west-2"
      autoscaling_limit_min_cu = 0.25
      autoscaling_limit_max_cu = 0.25
      suspend_timeout_seconds  = 300
    }
  }
}

run "refuse_without_approvals" {
  command         = plan
  expect_failures = [neon_database.consumer]
}

run "refuse_without_quota_verification" {
  command = plan
  variables {
    provisioning_approved = true
  }
  expect_failures = [neon_database.consumer]
}

run "reference_only_existing_branch" {
  command = plan
  variables {
    neon_branch_id        = "br-unapproved"
    provisioning_approved = true
    free_quota_verified   = true
  }
  expect_failures = [var.neon_branch_id]
}

run "refuse_privileged_runtime_owner" {
  command = plan
  variables {
    database_owner        = "life_runtime"
    provisioning_approved = true
    free_quota_verified   = true
  }
  expect_failures = [var.database_owner]
}

run "refuse_compute_drift" {
  command = plan
  variables {
    provisioning_approved = true
    free_quota_verified   = true
  }
  override_data {
    target = data.neon_project.existing
    values = {
      pg_version = 17
      branch     = { id = "br-shy-wind-bfz4jglu" }
      primary_compute = {
        branch_id                = "br-shy-wind-bfz4jglu"
        type                     = "read_write"
        region_id                = "aws-us-west-2"
        autoscaling_limit_min_cu = 0.25
        autoscaling_limit_max_cu = 1
        suspend_timeout_seconds  = 300
      }
    }
  }
  expect_failures = [neon_database.consumer]
}

run "create_only_consumer_database" {
  command = plan
  variables {
    provisioning_approved = true
    free_quota_verified   = true
  }
  assert {
    condition     = neon_database.consumer.name == "game_of_life" && neon_database.consumer.owner_name == "identity_bootstrap"
    error_message = "Only the consumer database may be created under the existing administrative owner."
  }
  assert {
    condition     = output.consumer_database.runtime_user == "life_runtime" && output.consumer_database.migration_user == "life_migrator"
    error_message = "Runtime and migration remain separate SQL-created restricted roles."
  }
  assert {
    condition     = output.consumer_database.pooled_host == "ep-mock-pooler.us-west-2.aws.neon.tech"
    error_message = "Reuse the existing branch endpoint instead of provisioning compute."
  }
}
