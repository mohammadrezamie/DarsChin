/**
 * Driver-neutral PostgreSQL transaction boundary for trusted server code.
 * No driver, database configuration or live connection is created here.
 */
export interface PostgresTransactionClient {
  query(statement: string, values?: readonly unknown[]): Promise<{
    rows: readonly Record<string, unknown>[];
    rowCount: number | null;
  }>;
  /** Must return the client to its pool or destroy it when discard is true. */
  release(discard: boolean): void;
}

export interface PostgresTransactionPool {
  connect(): Promise<PostgresTransactionClient>;
}

export interface PostgresTransaction {
  query: PostgresTransactionClient['query'];
}

export type PostgresTransactionResult<T> =
  | { status: 'committed'; value: T }
  | { status: 'not-committed' }
  | { status: 'uncertain' };

/**
 * The work callback must be trusted, await all queries, and never issue its
 * own transaction-control statements, release the client or perform external
 * side effects. Authorization and domain validation belong inside this
 * transaction; no automatic retry is performed.
 *
 * A COMMIT failure is conservatively uncertain: the server may have applied
 * the transaction before the connection failed. Reconcile a durable operation
 * receipt through a new connection before deciding whether to retry.
 */
export async function runPostgresTransaction<T>(
  pool: PostgresTransactionPool,
  work: (transaction: PostgresTransaction) => Promise<T>,
): Promise<PostgresTransactionResult<T>> {
  let client: PostgresTransactionClient;
  try {
    client = await pool.connect();
  } catch {
    return { status: 'not-committed' };
  }

  let discard = true;
  let open = false;
  try {
    try {
      await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
      open = true;
    } catch {
      return { status: 'not-committed' };
    }

    let value: T;
    try {
      value = await work({
        query: (statement, values) => {
          if (!open) return Promise.reject(new Error('Transaction is closed'));
          return client.query(statement, values);
        },
      });
    } catch {
      open = false;
      try {
        await client.query('ROLLBACK');
        discard = false;
        return { status: 'not-committed' };
      } catch {
        // Do not return an unconfirmed connection to the pool.
        return { status: 'uncertain' };
      }
    }

    open = false;
    try {
      await client.query('COMMIT');
      discard = false;
      return { status: 'committed', value };
    } catch {
      // Do not attempt a compensating write, blind retry or further queries on
      // this connection. The operation may already be durable.
      return { status: 'uncertain' };
    }
  } finally {
    open = false;
    // The driver adapter must make release nonthrowing. If it nevertheless
    // throws, do not misreport a server-confirmed COMMIT as failed.
    try { client.release(discard); } catch { /* No private driver details escape. */ }
  }
}
