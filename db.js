const { Pool } = require('pg');

const connectionConfig =
	process.env.NODE_ENV === 'production'
		? {
				connectionString: process.env.DATABASE_URL,
				ssl: { rejectUnauthorized: false },
		  }
		: {
				connectionString: process.env.DATABASE_URL,
		  };

const pool = new Pool({
	...connectionConfig,
	max: parseInt(process.env.DB_POOL_MAX, 10) || 10,
	idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT_MS, 10) || 30_000,
	connectionTimeoutMillis: parseInt(process.env.DB_CONN_TIMEOUT_MS, 10) || 5_000,
});

pool.on('error', (err) => {
	console.error('Unexpected error on idle PostgreSQL client', err);
});

async function closePool() {
	await pool.end();
}

module.exports = { pool, closePool };
