import { createHash } from 'node:crypto';

export const workflowPath = '.github/workflows/hosted-infrastructure.yml';
export const prefix = 'game-of-life/hosted-development';
export const bucket = 'game-of-life-terraform-state';
export const endpoint = 'https://a309a3b40a4ea0e79eb00215b827da37.r2.cloudflarestorage.com';
export const projectName = 'game-of-life-hosted-dev';
export const sha256 = (value) => createHash('sha256').update(value).digest('hex');
export class Refusal extends Error {}

function requireCondition(condition, message) {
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
      /^[1-9]\d*$/.test(env.GITHUB_RUN_ID ?? ''),
    'Only a fresh manual master dispatch in the canonical repository is permitted; never rerun apply.',
  );
  requireCondition(
    /^[a-f0-9]{40}$/.test(inputs.source_sha ?? '') && inputs.source_sha === env.GITHUB_SHA,
    'The explicitly reviewed source SHA must match the immutable master dispatch.',
  );
  requireCondition(
    ['plan', 'apply'].includes(inputs.operation) &&
      inputs.confirmation === inputs.operation.toUpperCase() &&
      inputs.free_quota_verified === 'true' &&
      inputs.state_recovery_verified === 'true',
    'Explicit operation confirmation, fresh Free capacity and off-machine state recovery attestations are required.',
  );
  if (inputs.operation === 'apply') {
    requireCondition(
      /^[1-9]\d*$/.test(inputs.plan_run_id ?? '') &&
        inputs.plan_run_id !== env.GITHUB_RUN_ID &&
        /^[a-f0-9]{64}$/.test(inputs.plan_sha256 ?? ''),
      'Apply requires a separate successful plan run and its exact reviewed SHA-256.',
    );
  } else {
    requireCondition(
      !inputs.plan_run_id && !inputs.plan_sha256,
      'Plan dispatch cannot contain apply inputs.',
    );
  }
  return inputs;
}

export function verifyAuthority(env, actor, permission, master) {
  requireCondition(
    actor.type === 'User' &&
      actor.login === env.GITHUB_ACTOR &&
      ['admin', 'maintain', 'write'].includes(permission.permission) &&
      master.object?.sha === env.GITHUB_SHA,
    'A user with repository write access must dispatch the current master revision.',
  );
}

export function verifyOrigin(run, currentRun, inputs, now = Date.now()) {
  requireCondition(
    String(run.id) === inputs.plan_run_id &&
      run.run_attempt === 1 &&
      run.status === 'completed' &&
      run.conclusion === 'success' &&
      run.event === 'workflow_dispatch' &&
      run.head_branch === 'master' &&
      run.head_sha === inputs.source_sha &&
      run.path === workflowPath &&
      run.workflow_id === currentRun.workflow_id &&
      run.repository?.full_name === 'wintermuted/game-of-life' &&
      now >= Date.parse(run.created_at) &&
      now - Date.parse(run.created_at) < 6 * 60 * 60 * 1000,
    'Plan provenance, successful first attempt, source or six-hour freshness check failed.',
  );
}

export function stateSnapshot(bytes) {
  if (bytes === null) return { digest: 'absent', lineage: null, serial: null };
  const state = JSON.parse(bytes.toString('utf8'));
  requireCondition(
    state.version === 4 &&
      Array.isArray(state.resources) &&
      state.resources.length === 0 &&
      typeof state.lineage === 'string' &&
      state.lineage.length > 0 &&
      Number.isInteger(state.serial) &&
      state.serial >= 0,
    'Only new or empty dedicated consumer state is allowed; never transition or adopt existing resources.',
  );
  return { digest: sha256(bytes), lineage: state.lineage, serial: state.serial };
}

export function verifyPlan(plan, org) {
  const changes = plan.resource_changes ?? [];
  const values = changes[0]?.change?.after;
  const config = plan.configuration?.root_module;
  requireCondition(
    plan.terraform_version === '1.14.0' &&
      plan.errored !== true &&
      plan.applyable === true &&
      plan.complete === true &&
      (plan.resource_drift ?? []).length === 0 &&
      (plan.deferred_changes ?? []).length === 0 &&
      (plan.action_invocations ?? []).length === 0 &&
      (config?.module_calls === undefined || Object.keys(config.module_calls).length === 0) &&
      config?.resources?.length === 1 &&
      config.resources[0].address === 'neon_project.consumer' &&
      config.resources[0].provider_config_key === 'neon' &&
      (config.resources[0].provisioners ?? []).length === 0 &&
      config.resources[0].expressions?.primary_compute === undefined &&
      changes.length === 1 &&
      changes[0].address === 'neon_project.consumer' &&
      changes[0].mode === 'managed' &&
      changes[0].provider_name === 'registry.terraform.io/neondatabase/neon' &&
      JSON.stringify(changes[0].change.actions) === '["create"]' &&
      changes[0].change.before === null &&
      !changes[0].change.importing &&
      !changes[0].previous_address &&
      !changes[0].generated_config,
    'Only one new consumer project creation is permitted; no imports, drift, modules, endpoint overrides or updates.',
  );
  const fieldChecks = {
    'environment.NEON_ORG_ID': typeof org === 'string' && /^org-[a-z0-9-]+$/.test(org),
    'variables.neon_org_id': plan.variables?.neon_org_id?.value === org,
    'variables.provisioning_approved': plan.variables?.provisioning_approved?.value === true,
    'variables.free_quota_verified': plan.variables?.free_quota_verified?.value === true,
    name: values?.name === projectName,
    org_id: values?.org_id === org,
    region_id: values?.region_id === 'aws-us-west-2',
    pg_version: values?.pg_version === 17,
    database_name: values?.database_name === 'game_of_life',
    database_user: values?.database_user === 'life_bootstrap',
    'branch.name': values?.branch?.name === 'hosted-development',
    history_retention_seconds: values?.history_retention_seconds === 21600,
    autoscaling_limit_min_cu: values?.autoscaling_limit_min_cu === 0.25,
    autoscaling_limit_max_cu: values?.autoscaling_limit_max_cu === 0.25,
    suspend_timeout_seconds: values?.suspend_timeout_seconds === 0,
  };
  const mismatches = Object.keys(fieldChecks).filter((field) => !fieldChecks[field]);
  requireCondition(
    mismatches.length === 0,
    `The saved plan does not match the approved organization, dedicated project or Free-tier defaults. Mismatched fields: ${mismatches.join(', ')}. Values withheld.`,
  );
  requireCondition(
    Array.isArray(plan.checks) &&
      plan.checks.length > 0 &&
      plan.checks.every((check) => check.status === 'pass'),
    'Every plan validation and precondition must be known and passing.',
  );
}

export function verifyManifest(manifest, expected, bytes) {
  requireCondition(
    manifest.version === 1 &&
      manifest.runId === expected.runId &&
      manifest.attempt === 1 &&
      manifest.source === expected.source &&
      manifest.sourceDigest === expected.sourceDigest &&
      manifest.organization === expected.organization &&
      manifest.planDigest === expected.planDigest &&
      manifest.planDigest === sha256(bytes) &&
      manifest.state?.digest === expected.state.digest &&
      manifest.state?.lineage === expected.state.lineage &&
      manifest.state?.serial === expected.state.serial,
    'Saved plan, source/lockfile, provenance or original state changed; request a fresh reviewed plan.',
  );
}
