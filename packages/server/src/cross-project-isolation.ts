import { Client } from 'pg';
import type { ClientConfig } from 'pg';

/** A database connection that the project-isolation probe can open, query and close. */
export interface IsolationConnection {
  /** Opens the connection. */
  connect(): Promise<unknown>;
  /** Runs a SQL query. */
  query(text: string): Promise<unknown>;
  /** Closes the connection. */
  end(): Promise<void>;
}

/** A factory that creates an {@link IsolationConnection} for a client configuration. */
export type IsolationClient = (config: ClientConfig) => IsolationConnection;

/**
 * Checks that the app's database and the identity database are separate PostgreSQL projects that
 * each reject the other's runtime credentials.
 *
 * Connects to both databases with their own credentials, then with each other's, and expects the
 * swapped logins to fail authentication.
 *
 * @param consumer - The app's `game_of_life` database, as the `life_runtime` user.
 * @param identity - The `identity` database, as the `identity_runtime` user.
 * @param client - Creates database connections. Defaults to a `pg` {@link Client}.
 * @throws `Error` if the configurations share an endpoint or password, or name the wrong databases
 * or users.
 * @throws `Error` if either database rejects its own credentials or fails without an
 * authentication error.
 * @throws `Error` if either database accepts the other's credentials.
 */
export async function verifyCrossProjectIsolation(
  consumer: ClientConfig,
  identity: ClientConfig,
  client: IsolationClient = (config): Client => new Client(config),
): Promise<void> {
  if (
    !consumer.host ||
    !identity.host ||
    (consumer.host === identity.host && (consumer.port ?? 5432) === (identity.port ?? 5432)) ||
    consumer.database !== 'game_of_life' ||
    identity.database !== 'identity' ||
    consumer.user !== 'life_runtime' ||
    identity.user !== 'identity_runtime' ||
    !consumer.password ||
    !identity.password ||
    consumer.password === identity.password
  )
    throw new Error('Distinct project endpoints and independent runtime credentials are required.');

  async function probe(config: ClientConfig, denied: boolean): Promise<void> {
    const connection = client(config);
    try {
      try {
        await connection.connect();
        await connection.query('SELECT 1');
      } catch (error) {
        if (
          denied &&
          error instanceof Error &&
          'code' in error &&
          (error.code === '28P01' || error.code === '28000')
        )
          return;
        throw new Error(
          'Project-isolation probe failed without the required authentication evidence.',
        );
      }
      if (denied) throw new Error('Foreign project accepted the other application credential.');
    } finally {
      await connection.end();
    }
  }
  // Successful target probes distinguish real auth rejection from a broken endpoint.
  await probe(consumer, false);
  await probe(identity, false);
  await probe({ ...identity, user: consumer.user, password: consumer.password }, true);
  await probe({ ...consumer, user: identity.user, password: identity.password }, true);
}
