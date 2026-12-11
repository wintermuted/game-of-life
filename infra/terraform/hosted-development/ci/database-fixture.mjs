export const source = 'a'.repeat(40);
export const directHost = 'ep-consumer-test.us-west-2.aws.neon.tech';
export const infrastructureRun = {
  id: 100,
  run_attempt: 1,
  status: 'completed',
  conclusion: 'success',
  event: 'workflow_dispatch',
  head_branch: 'master',
  head_sha: 'b'.repeat(40),
  path: '.github/workflows/hosted-infrastructure.yml',
  repository: { full_name: 'wintermuted/game-of-life' },
};

export function stateFixture() {
  return {
    version: 4,
    lineage: 'dedicated-consumer',
    serial: 1,
    resources: [
      {
        mode: 'managed',
        type: 'neon_project',
        name: 'consumer',
        provider: 'provider["registry.terraform.io/neondatabase/neon"]',
        instances: [
          {
            attributes: {
              id: 'consumer-test-123',
              name: 'game-of-life-hosted-dev',
              org_id: 'org-test',
              region_id: 'aws-us-west-2',
              pg_version: 17,
              database_name: 'game_of_life',
              database_user: 'life_bootstrap',
              branch: { name: 'hosted-development', id: 'br-consumer-123' },
              autoscaling_limit_min_cu: 0.25,
              autoscaling_limit_max_cu: 0.25,
              history_retention_seconds: 21600,
              primary_compute: {
                host: directHost,
                host_pooler: directHost.replace('.', '-pooler.'),
              },
              database_password: 'protected-state-password',
            },
          },
        ],
      },
    ],
    outputs: {
      consumer_database: {
        value: {
          project_id: 'consumer-test-123',
          branch_id: 'br-consumer-123',
          database: 'game_of_life',
          bootstrap_user: 'life_bootstrap',
          migration_user: 'life_migrator',
          runtime_user: 'life_runtime',
          direct_host: directHost,
          pooled_host: directHost.replace('.', '-pooler.'),
          malicious_password: 'protected-output-password',
        },
      },
    },
  };
}

export function inventoryFixture() {
  return {
    organization: { id: 'org-test', plan: 'free_v2' },
    projects: [
      {
        id: 'consumer-test-123',
        name: 'game-of-life-hosted-dev',
        org_id: 'org-test',
        region_id: 'aws-us-west-2',
        pg_version: 17,
        history_retention_seconds: 21600,
        default_endpoint_settings: {
          autoscaling_limit_min_cu: 0.25,
          autoscaling_limit_max_cu: 0.25,
        },
      },
    ],
    branches: [
      {
        id: 'br-consumer-123',
        project_id: 'consumer-test-123',
        name: 'hosted-development',
        current_state: 'ready',
      },
    ],
    endpoints: [
      {
        id: 'ep-consumer-test',
        project_id: 'consumer-test-123',
        branch_id: 'br-consumer-123',
        host: directHost,
        type: 'read_write',
        region_id: 'aws-us-west-2',
        autoscaling_limit_min_cu: 0.25,
        autoscaling_limit_max_cu: 0.25,
        suspend_timeout_seconds: 300,
        disabled: false,
        passwordless_access: false,
      },
    ],
    databases: [
      { branch_id: 'br-consumer-123', name: 'game_of_life', owner_name: 'life_bootstrap' },
    ],
  };
}
