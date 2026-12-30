// Alt gemmes som ét JSON-dokument: i Postgres hvis DATABASE_URL er sat, ellers i data.json.
const fs = require('fs');
const path = require('path');

const empty = () => ({ players: [], bets: [], results: {}, locked: null });

module.exports = async function openStore() {
  if (process.env.DATABASE_URL) {
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    pool.on('error', (e) => console.error('pg:', e.message));
    await pool.query('CREATE TABLE IF NOT EXISTS tale (id int PRIMARY KEY, data jsonb NOT NULL)');
    await pool.query('INSERT INTO tale VALUES (1, $1) ON CONFLICT DO NOTHING', [empty()]);
    const reset = await pool.query(`UPDATE tale SET data = data || '{"bets": [], "reset": "2026-12-30"}'::jsonb WHERE id = 1 AND data->>'reset' IS DISTINCT FROM '2026-12-30'`);
    console.log('nulstilling af spil, rækker ændret:', reset.rowCount);
    return {
      kind: 'postgres',
      async read() {
        return (await pool.query('SELECT data FROM tale WHERE id = 1')).rows[0].data;
      },
      // Rækken låses, så samtidige væddemål ikke overskriver hinanden.
      async update(fn) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const data = (await client.query('SELECT data FROM tale WHERE id = 1 FOR UPDATE')).rows[0].data;
          const out = fn(data);
          await client.query('UPDATE tale SET data = $1 WHERE id = 1', [JSON.stringify(data)]);
          await client.query('COMMIT');
          return out;
        } catch (e) {
          await client.query('ROLLBACK');
          throw e;
        } finally {
          client.release();
        }
      },
    };
  }

  const file = process.env.DATA_FILE || path.join(__dirname, 'data.json');
  const data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : empty();
  return {
    kind: 'file',
    async read() { return structuredClone(data); },
    async update(fn) {
      const draft = structuredClone(data);
      const out = fn(draft);
      fs.writeFileSync(file + '.tmp', JSON.stringify(draft, null, 2));
      fs.renameSync(file + '.tmp', file);
      Object.assign(data, draft);
      return out;
    },
  };
};
