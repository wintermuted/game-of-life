import { Client } from 'pg';
import type { ClientConfig } from 'pg';

export interface IsolationConnection {
  connect(): Promise<unknown>;
  query(text: string): Promise<unknown>;
  end(): Promise<void>;
}

export type IsolationClient = (config: ClientConfig) => IsolationConnection;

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
