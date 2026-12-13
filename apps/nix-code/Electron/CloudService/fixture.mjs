import { DatabaseSync } from 'node:sqlite';
import { NixQuotas } from './worker.mjs';

export const fixtureSecret = 'FE'.repeat(32);

export function localLedger() {
  const db = new DatabaseSync(':memory:');
  const storage = {
    sql: { exec: (statement, ...args) => {
      const query = db.prepare(statement);
      if (statement.startsWith('SELECT')) return { toArray: () => query.all(...args) };
      query.run(...args);
      return { toArray: () => [] };
    } },
    transactionSync: callback => {
      db.exec('BEGIN');
      try { const value = callback(); db.exec('COMMIT'); return value; }
      catch (error) { db.exec('ROLLBACK'); throw error; }
    },
  };
  const ledger = new NixQuotas({ storage }, { NIX_RPM: '4', NIX_PERSON_RPM: '1' });
  return {
    idFromName: value => value,
    get: () => ({ fetch: (url, init) => ledger.fetch(new Request(url, init)) }),
  };
}
