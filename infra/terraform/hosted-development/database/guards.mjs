import { projectName, Refusal, sha256, workflowPath as infrastructurePath } from '../ci/guards.mjs';

export const workflowPath = '.github/workflows/hosted-database.yml';
export const operations = [
  'preflight',
  'inspect',
  'bootstrap',
  'initialize-login',
  'migrate',
  'verify',
];

export function requireCondition(condition, message) {
  if (!condition) throw new Refusal(message);
}

export function dispatchContext(env, event) {
  const inputs = event.inputs ?? {};
  requireCondition(
    env.GITHUB_ACTIONS === 'true' &&
      env.GITHUB_EVENT_NAME === 'workflow_dispatch' &&
      env.GITHUB_REPOSITORY === 'wintermuted/game-of-life' &&
      env.GITHUB_REF === 'refs/heads/master' &&
      env.GITHUB_WORKFLOW_REF === `wintermuted/game-of-life/${workflowPath}@refs/heads/master` &&
      env.GITHUB_WORKFLOW_SHA === env.GITHUB_SHA &&
      env.GITHUB_RUN_ATTEMPT === '1' &&
      env.GITHUB_TRIGGERING_ACTOR === env.GITHUB_ACTOR &&
      /^[1-9]\d*$/.test(env.GITHUB_RUN_ID ?? '') &&
      /^[a-f0-9]{40}$/.test(inputs.source_sha ?? '') &&
      inputs.source_sha === env.GITHUB_SHA &&
      /^[1-9]\d*$/.test(inputs.infrastructure_run_id ?? '') &&
      operations.includes(inputs.operation) &&
      inputs.confirmation === inputs.operation.toUpperCase(),
    'Only a fresh, explicitly confirmed manual master dispatch at the reviewed source is permitted.',
  );
  requireCondition(
    inputs.operation === 'preflight'
      ? !inputs.target_sha256 && !inputs.approval_reference
      : /^[a-f0-9]{64}$/.test(inputs.target_sha256 ?? '') &&
          /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,159}$/.test(inputs.approval_reference ?? ''),
    'Database operations require the reviewed preflight target digest and an existing approval reference.',
  );
  return inputs;
}

export function verifyInfrastructureRun(run, runId) {
  requireCondition(
    String(run.id) === runId &&
      run.run_attempt === 1 &&
      run.status === 'completed' &&
      run.conclusion === 'success' &&
      run.event === 'workflow_dispatch' &&
      run.head_branch === 'master' &&
      /^[a-f0-9]{40}$/.test(run.head_sha ?? '') &&
      run.path === infrastructurePath &&
      run.repository?.full_name === 'wintermuted/game-of-life',
    'The original infrastructure run must be a successful canonical first-attempt manual master run.',
  );
}

export function targetFromState(current, applied, org, run, source) {
  requireCondition(
    current.equals(applied),
    'Current ownership state differs from the original apply snapshot. Stop for reconciliation; never recreate or adopt.',
  );
  const state = JSON.parse(current.toString('utf8'));
  const resource = state.resources?.[0];
  const value = resource?.instances?.[0]?.attributes;
  const target = state.outputs?.consumer_database?.value;
  requireCondition(
    /^org-[a-z0-9-]+$/.test(org ?? '') &&
      state.version === 4 &&
      typeof state.lineage === 'string' &&
      state.lineage.length > 0 &&
      Number.isInteger(state.serial) &&
      state.serial > 0 &&
      state.resources.length === 1 &&
      resource.mode === 'managed' &&
      !resource.module &&
      resource.type === 'neon_project' &&
      resource.name === 'consumer' &&
      resource.provider === 'provider["registry.terraform.io/neondatabase/neon"]' &&
      resource.instances.length === 1 &&
      !resource.instances[0].deposed &&
      resource.instances[0].index_key === undefined &&
      value?.name === projectName &&
      value.org_id === org &&
      value.region_id === 'aws-us-west-2' &&
      value.pg_version === 17 &&
      value.database_name === 'game_of_life' &&
      value.database_user === 'life_bootstrap' &&
      value.branch?.name === 'hosted-development' &&
      value.autoscaling_limit_min_cu === 0.25 &&
      value.autoscaling_limit_max_cu === 0.25 &&
      value.history_retention_seconds === 21600 &&
      target?.project_id === value.id &&
      /^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(target.project_id) &&
      target.branch_id === value.branch.id &&
      /^br-[a-z0-9-]+$/.test(target.branch_id) &&
      target.database === 'game_of_life' &&
      target.bootstrap_user === 'life_bootstrap' &&
      target.migration_user === 'life_migrator' &&
      target.runtime_user === 'life_runtime' &&
      target.direct_host === value.primary_compute?.host &&
      /^ep-[a-z0-9-]+\.[a-z0-9.-]+\.aws\.neon\.tech$/.test(target.direct_host) &&
      !target.direct_host.split('.')[0].endsWith('-pooler') &&
      target.pooled_host === value.primary_compute?.host_pooler &&
      target.pooled_host === target.direct_host.replace('.', '-pooler.'),
    'Dedicated consumer state, resource defaults or nonsecret database outputs failed ownership checks.',
  );
  // Never spread Terraform/provider objects: they can contain administrative credentials.
  return {
    projectId: target.project_id,
    branchId: target.branch_id,
    directHost: target.direct_host,
    pooledHost: target.pooled_host,
    database: 'game_of_life',
    organization: org,
    infrastructureRun: String(run.id),
    infrastructureSource: run.head_sha,
    source,
    stateDigest: sha256(current),
  };
}

export function verifyInventory(target, inventory) {
  const { organization, projects, branches, endpoints, databases } = inventory;
  const project = Array.isArray(projects)
    ? projects.find((item) => item.id === target.projectId)
    : undefined;
  const branch = branches?.[0];
  const endpoint = endpoints?.[0];
  const database = databases?.[0];
  const checks = {
    'organization.id': organization?.id === target.organization,
    'organization.plan': ['free', 'free_v2'].includes(organization?.plan),
    'projects.unique_name':
      Array.isArray(projects) && projects.filter((item) => item.name === projectName).length === 1,
    'project.name': project?.name === projectName,
    'project.org_id': project?.org_id === target.organization,
    'project.region_id': project?.region_id === 'aws-us-west-2',
    'project.pg_version': project?.pg_version === 17,
    'project.history_retention_seconds': project?.history_retention_seconds === 21600,
    'project.autoscaling_limit_min_cu':
      project?.default_endpoint_settings?.autoscaling_limit_min_cu === 0.25,
    'project.autoscaling_limit_max_cu':
      project?.default_endpoint_settings?.autoscaling_limit_max_cu === 0.25,
    'branches.count': Array.isArray(branches) && branches.length === 1,
    'branch.id': branch?.id === target.branchId,
    'branch.project_id': branch?.project_id === target.projectId,
    'branch.name': branch?.name === 'hosted-development',
    'branch.parent_id': branch !== undefined && !branch.parent_id,
    'branch.current_state': branch?.current_state === 'ready',
    'endpoints.count': Array.isArray(endpoints) && endpoints.length === 1,
    'endpoint.project_id': endpoint?.project_id === target.projectId,
    'endpoint.branch_id': endpoint?.branch_id === target.branchId,
    'endpoint.host': endpoint?.host === target.directHost,
    'endpoint.type': endpoint?.type === 'read_write',
    'endpoint.region_id': endpoint?.region_id === 'aws-us-west-2',
    'endpoint.autoscaling_limit_min_cu': endpoint?.autoscaling_limit_min_cu === 0.25,
    'endpoint.autoscaling_limit_max_cu': endpoint?.autoscaling_limit_max_cu === 0.25,
    'endpoint.suspend_timeout_seconds': endpoint?.suspend_timeout_seconds === 300,
    'endpoint.disabled': endpoint?.disabled === false,
    'endpoint.passwordless_access': endpoint?.passwordless_access === false,
    'databases.count': Array.isArray(databases) && databases.length === 1,
    'database.branch_id': database?.branch_id === target.branchId,
    'database.name': database?.name === target.database,
    'database.owner_name': database?.owner_name === 'life_bootstrap',
  };
  const mismatches = Object.keys(checks).filter((field) => !checks[field]);
  requireCondition(
    mismatches.length === 0,
    `Live Neon inventory failed approved defaults. Mismatched fields: ${mismatches.join(', ')}. Values withheld.`,
  );
}

export function targetDigest(target) {
  return sha256(JSON.stringify(target));
}
