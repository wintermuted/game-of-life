import { artifactJson } from './archive.js';
import {
  object,
  parseJson,
  requireEvidence,
  sha256,
  verifyRun,
  consumerRepository,
  providerRepository,
  type EvidenceOrigin,
} from './contracts.js';

/**
 * Reads release evidence from the GitHub REST API with repository-scoped tokens.
 *
 * Only the consumer and provider repositories can be read. Requests time out after 15 seconds,
 * don't follow redirects automatically and have fixed response size limits.
 */
export class EvidenceGitHub {
  /**
   * Creates a client with a token for each canonical repository.
   *
   * @param tokens - The GitHub tokens for the consumer and provider repositories.
   * @param fetcher - The `fetch` implementation. Defaults to the global `fetch`.
   * @param testTime - The fixed current time for tests, in milliseconds since the Unix epoch.
   * Defaults to the real current time on each check.
   * @throws `Error` if either token is empty.
   */
  constructor(
    private readonly tokens: { consumer: string; provider: string },
    private readonly fetcher: typeof fetch = fetch,
    private readonly testTime?: number,
  ) {
    requireEvidence(
      Boolean(tokens.consumer) && Boolean(tokens.provider),
      'Consumer and provider-scoped GitHub metadata tokens are required.',
    );
  }

  private get now(): number {
    return this.testTime ?? Date.now();
  }

  private credential(repository: string): string {
    requireEvidence(
      repository === consumerRepository || repository === providerRepository,
      'Only canonical repository credentials are permitted.',
    );
    return repository === consumerRepository ? this.tokens.consumer : this.tokens.provider;
  }

  private async request(url: string, token?: string): Promise<Response> {
    try {
      return await this.fetcher(url, {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
              Accept: 'application/vnd.github+json',
              'X-GitHub-Api-Version': '2022-11-28',
            }
          : {},
        redirect: 'manual',
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new Error(
        'GitHub evidence request failed; network/TLS errors are not readiness evidence.',
      );
    }
  }

  private async bytes(response: Response, limit: number): Promise<Buffer> {
    requireEvidence(response.ok && response.body, 'GitHub evidence metadata/download unavailable.');
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > limit) {
        throw new Error('GitHub evidence response exceeds the fixed size limit.');
      }
      chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  /**
   * Reads a JSON API resource of a canonical repository with that repository's token.
   *
   * @param repository - The repository, in `owner/name` form.
   * @param path - The path and query after `/repos/{repository}/`, with no leading `/` or `..`.
   * @returns The parsed JSON response, at most 1 MiB.
   * @throws `Error` if the repository or path isn't permitted, or the request fails.
   */
  async metadata(repository: string, path: string): Promise<unknown> {
    requireEvidence(
      /^wintermuted\/(game-of-life|player-character)$/.test(repository) &&
        !path.startsWith('/') &&
        !path.includes('..'),
      'Only canonical repository metadata is permitted.',
    );
    const response = await this.request(
      `https://api.github.com/repos/${repository}/${path}`,
      this.credential(repository),
    );
    return parseJson((await this.bytes(response, 1024 * 1024)).toString('utf8'));
  }

  /**
   * Checks that a run's actor is a user who still has write, maintain or admin permission on a
   * repository.
   *
   * @param repository - The repository, in `owner/name` form.
   * @param actorValue - The run's `actor` object from the GitHub API.
   * @throws `Error` if the actor is not a user or lacks write authority.
   */
  async authority(repository: string, actorValue: unknown): Promise<void> {
    const actor = object(actorValue);
    requireEvidence(
      actor.type === 'User' &&
        typeof actor.login === 'string' &&
        /^[a-zA-Z0-9-]+$/.test(actor.login),
      'An authorized human dispatch is required.',
    );
    const permission = object(
      await this.metadata(
        repository,
        `collaborators/${encodeURIComponent(actor.login)}/permission`,
      ),
    );
    requireEvidence(
      ['admin', 'maintain', 'write'].includes(String(permission.permission)) &&
        object(permission.user).id === actor.id,
      'Run dispatcher no longer has verified repository write authority.',
    );
  }

  /**
   * Fetches a workflow run and its workflow, and verifies them with {@link verifyRun} and the
   * dispatcher's current write authority.
   *
   * @param expected - The run the evidence must come from.
   * @param branch - The branch the run must have used.
   * @param fresh - Whether the run must be recent. Defaults to `true`.
   * @returns The verified run.
   */
  async successfulRun(
    expected: EvidenceOrigin,
    branch: string,
    fresh = true,
  ): Promise<Record<string, unknown>> {
    const [run, workflow] = await Promise.all([
      this.metadata(expected.repository, `actions/runs/${expected.runId}`),
      this.metadata(
        expected.repository,
        `actions/workflows/${encodeURIComponent(expected.workflow.split('/').at(-1) ?? '')}`,
      ),
    ]);
    const checked = verifyRun(run, workflow, expected, branch, this.now, fresh);
    await this.authority(expected.repository, checked.actor);
    return checked;
  }

  /**
   * Downloads and parses the evidence report of a verified, fresh workflow run.
   *
   * The run must have exactly one unexpired artifact with the given name, created during the
   * run. A redirect to signed storage is followed without the GitHub token, and the downloaded
   * archive must match the artifact's SHA-256 digest.
   *
   * @param expected - The run the evidence must come from.
   * @param branch - The branch the run must have used.
   * @param artifactName - The name of the evidence artifact.
   * @returns The parsed `evidence.json` from the artifact.
   * @throws `Error` if the run, artifact, redirect, size or digest checks fail, including a
   * redirect with a missing or unparseable `Location`.
   */
  async report(expected: EvidenceOrigin, branch: string, artifactName: string): Promise<unknown> {
    const run = await this.successfulRun(expected, branch);
    const listing = object(
      await this.metadata(
        expected.repository,
        `actions/runs/${expected.runId}/artifacts?per_page=100`,
      ),
    );
    requireEvidence(
      listing.total_count === 1 &&
        Array.isArray(listing.artifacts) &&
        listing.artifacts.length === 1,
      'Exactly one unambiguous immutable evidence artifact is required.',
    );
    const artifact = object(listing.artifacts[0]);
    const origin = object(artifact.workflow_run);
    const created = Date.parse(String(artifact.created_at));
    requireEvidence(
      Number.isSafeInteger(artifact.id) &&
        artifact.name === artifactName &&
        artifact.expired === false &&
        Date.parse(String(artifact.expires_at)) > this.now &&
        origin.id === run.id &&
        origin.head_sha === expected.sourceSha &&
        origin.head_branch === branch &&
        origin.repository_id === object(run.repository).id &&
        origin.head_repository_id === object(run.repository).id &&
        created >= Date.parse(String(run.created_at)) &&
        created <= Date.parse(String(run.updated_at)) &&
        typeof artifact.digest === 'string' &&
        /^sha256:[a-f0-9]{64}$/.test(artifact.digest),
      'Artifact origin, retention or immutable archive digest is unverified.',
    );
    const download = await this.request(
      `https://api.github.com/repos/${expected.repository}/actions/artifacts/${artifact.id}/zip`,
      this.credential(expected.repository),
    );
    let response = download;
    if (download.status === 302) {
      const target = download.headers.get('location');
      const location = target && URL.canParse(target) ? new URL(target) : undefined;
      requireEvidence(
        location &&
          location.protocol === 'https:' &&
          !location.username &&
          !location.password &&
          !location.hash,
        'Artifact redirect must be an authenticated API-issued HTTPS URL.',
      );
      // The signed storage URL never receives the GitHub bearer token.
      response = await this.request(location.href);
    }
    const bytes = await this.bytes(response, 65536);
    requireEvidence(
      artifact.digest === `sha256:${sha256(bytes)}`,
      'Downloaded evidence archive differs from the authenticated GitHub artifact digest.',
    );
    return artifactJson(bytes);
  }

  /**
   * Checks that a run is still the latest `workflow_dispatch` run of its workflow on a branch.
   *
   * @throws `Error` if a later dispatch exists or the listing is empty.
   */
  async latestDispatch(expected: EvidenceOrigin, branch: string): Promise<void> {
    const listing = object(
      await this.metadata(
        expected.repository,
        `actions/workflows/${expected.workflow.split('/').at(-1)}/runs?branch=${branch}&event=workflow_dispatch&per_page=1`,
      ),
    );
    requireEvidence(
      Number(listing.total_count) > 0 &&
        Array.isArray(listing.workflow_runs) &&
        listing.workflow_runs.length === 1 &&
        String(object(listing.workflow_runs[0]).id) === expected.runId,
      'A later canonical dispatch superseded this evidence; reconcile and obtain fresh verification.',
    );
  }

  /**
   * Checks that a provider run on `main` actually deployed, through a successful `deploy` job
   * with a successful `Build and deploy the approved release` step. The run need not be fresh.
   *
   * @throws `Error` if the run, its jobs or the deploy step can't be verified.
   */
  async providerDeployment(expected: EvidenceOrigin): Promise<void> {
    const run = await this.successfulRun(expected, 'main', false);
    const listing = object(
      await this.metadata(
        expected.repository,
        `actions/runs/${expected.runId}/attempts/1/jobs?per_page=100`,
      ),
    );
    requireEvidence(
      Number.isSafeInteger(listing.total_count) &&
        Number(listing.total_count) <= 100 &&
        Array.isArray(listing.jobs) &&
        listing.jobs.length === listing.total_count,
      'Provider deployment jobs could not be enumerated without ambiguity.',
    );
    const deployments = listing.jobs.map(object).filter((job) => job.name === 'deploy');
    requireEvidence(deployments.length === 1, 'Actual canonical provider deploy job is missing.');
    const deploy = deployments[0];
    requireEvidence(
      deploy.run_id === run.id &&
        deploy.run_attempt === 1 &&
        deploy.head_sha === expected.sourceSha &&
        deploy.status === 'completed' &&
        deploy.conclusion === 'success' &&
        Date.parse(String(deploy.started_at)) >= Date.parse(String(run.created_at)) &&
        Date.parse(String(deploy.completed_at)) <= Date.parse(String(run.updated_at)) &&
        Array.isArray(deploy.steps),
      'A skipped/check-only provider run is not deployment evidence.',
    );
    const steps = deploy.steps
      .map(object)
      .filter((step) => step.name === 'Build and deploy the approved release');
    requireEvidence(
      steps.length === 1 && steps[0].status === 'completed' && steps[0].conclusion === 'success',
      'The real approved provider deployment step did not succeed.',
    );
  }
}
