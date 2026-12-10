import { describe, expect, it, vi } from 'vitest';
import { runPostgresTransaction, type PostgresTransaction, type PostgresTransactionClient } from '../server/db/postgres-transaction';

function fixture(fail: string[] = []) {
  const calls: string[] = [];
  const query = vi.fn<PostgresTransactionClient['query']>(async statement => {
    calls.push(statement);
    if (fail.includes(statement)) throw Error('SYNTHETIC_PRIVATE_DRIVER_ERROR');
    return { command: statement.split(' ')[0], rows: [], rowCount: null };
  });
  const release = vi.fn<(discard: boolean) => void>();
  const client = { query, release };
  const connect = vi.fn(async () => client);
  return { calls, query, release, connect, pool: { connect } };
}
const begin = 'BEGIN ISOLATION LEVEL READ COMMITTED';

describe('PostgreSQL transaction lifecycle', () => {
  it('only acknowledges a result after COMMIT resolves', async () => {
    const f = fixture();
    const result = await runPostgresTransaction(f.pool, async tx => {
      await tx.query('UPDATE fixture SET revision=$1', [1]);
      return { revision: 1 };
    });
    expect(result).toEqual({ status: 'committed', value: { revision: 1 } });
    expect(f.calls).toEqual([begin, 'UPDATE fixture SET revision=$1', 'COMMIT']);
    expect(f.query).toHaveBeenCalledWith('UPDATE fixture SET revision=$1', [1]);
    expect(f.release).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('does not execute work when acquisition fails', async () => {
    const f = fixture();
    f.connect.mockRejectedValueOnce(Error('SYNTHETIC_PRIVATE_DRIVER_ERROR'));
    const work = vi.fn(async () => 1);
    expect(await runPostgresTransaction(f.pool, work)).toEqual({ status: 'not-committed' });
    expect(work).not.toHaveBeenCalled();
    expect(f.query).not.toHaveBeenCalled();
    expect(f.release).not.toHaveBeenCalled();
  });

  it('discards the connection if BEGIN fails', async () => {
    const f = fixture([begin]);
    const work = vi.fn(async () => 1);
    expect(await runPostgresTransaction(f.pool, work)).toEqual({ status: 'not-committed' });
    expect(work).not.toHaveBeenCalled();
    expect(f.calls).toEqual([begin]);
    expect(f.release).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('rolls back a rejected write without disclosing driver errors', async () => {
    const f = fixture(['UPDATE fixture']);
    const result = await runPostgresTransaction(f.pool, async tx => {
      await tx.query('UPDATE fixture');
      return 1;
    });
    expect(result).toEqual({ status: 'not-committed' });
    expect(f.calls).toEqual([begin, 'UPDATE fixture', 'ROLLBACK']);
    expect(f.release).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('rolls back when validation rejects the transaction', async () => {
    const f = fixture();
    expect(await runPostgresTransaction(f.pool, async () => {
      throw Error('synthetic validation rejection');
    })).toEqual({ status: 'not-committed' });
    expect(f.calls).toEqual([begin, 'ROLLBACK']);
    expect(f.release).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('discards an unconfirmed rollback without retrying', async () => {
    const f = fixture(['UPDATE fixture', 'ROLLBACK']);
    const result = await runPostgresTransaction(f.pool, async tx => {
      await tx.query('UPDATE fixture');
      return 1;
    });
    expect(result).toEqual({ status: 'uncertain' });
    expect(f.calls).toEqual([begin, 'UPDATE fixture', 'ROLLBACK']);
    expect(f.connect).toHaveBeenCalledTimes(1);
    expect(f.release).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('treats a failed COMMIT as uncertain and never issues rollback or retry', async () => {
    const f = fixture(['COMMIT']);
    const work = vi.fn(async (tx: PostgresTransaction) => {
      await tx.query('UPDATE fixture');
      return 1;
    });
    expect(await runPostgresTransaction(f.pool, work)).toEqual({ status: 'uncertain' });
    expect(f.calls).toEqual([begin, 'UPDATE fixture', 'COMMIT']);
    expect(work).toHaveBeenCalledTimes(1);
    expect(f.connect).toHaveBeenCalledTimes(1);
    expect(f.release).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('does not change a confirmed commit outcome when release throws', async () => {
    const f = fixture();
    f.release.mockImplementationOnce(() => { throw Error('synthetic release failure'); });
    expect(await runPostgresTransaction(f.pool, async () => 3)).toEqual({ status: 'committed', value: 3 });
    expect(f.calls).toEqual([begin, 'COMMIT']);
    expect(f.release).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('rejects use of a transaction handle after its lifetime', async () => {
    const f = fixture();
    const result = await runPostgresTransaction(f.pool, async tx => tx);
    if (result.status !== 'committed') throw Error('Expected commit');
    await expect(result.value.query('SELECT fixture')).rejects.toThrow('Transaction is closed');
    expect(f.calls).toEqual([begin, 'COMMIT']);
  });

  it('does not acknowledge an aborted transaction when COMMIT returns ROLLBACK', async () => {
    const f = fixture();
    f.query.mockResolvedValueOnce({ command: 'BEGIN', rows: [], rowCount: null })
      .mockResolvedValueOnce({ command: 'ROLLBACK', rows: [], rowCount: null });
    expect(await runPostgresTransaction(f.pool, async () => 1)).toEqual({ status: 'not-committed' });
    expect(f.release).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('rolls back even when work catches a query error', async () => {
    const f = fixture(['UPDATE fixture']);
    const result = await runPostgresTransaction(f.pool, async tx => {
      try { await tx.query('UPDATE fixture'); } catch { /* Deliberately caught. */ }
      return 1;
    });
    expect(result).toEqual({ status: 'not-committed' });
    expect(f.calls).toEqual([begin, 'UPDATE fixture', 'ROLLBACK']);
    expect(f.release).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('discards a client with an unexpected COMMIT completion tag', async () => {
    const f = fixture();
    f.query.mockResolvedValueOnce({ command: 'BEGIN', rows: [], rowCount: null })
      .mockResolvedValueOnce({ command: 'SELECT', rows: [], rowCount: null });
    expect(await runPostgresTransaction(f.pool, async () => 1)).toEqual({ status: 'uncertain' });
    expect(f.release).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('does not reuse a handle from a rolled-back transaction', async () => {
    const f = fixture();
    let captured: PostgresTransaction | undefined;
    expect(await runPostgresTransaction(f.pool, async tx => {
      captured = tx;
      throw Error('synthetic rejection');
    })).toEqual({ status: 'not-committed' });
    await expect(captured!.query('SELECT fixture')).rejects.toThrow('Transaction is closed');
    expect(f.calls).toEqual([begin, 'ROLLBACK']);
  });
});
