import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

dotenv.config();

function normalizeMysqlUrl(rawUrl) {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  return trimmed.startsWith('jdbc:mysql://') ? trimmed.slice(5) : trimmed;
}

async function verifyMysqlConnection() {
  const mysqlUrl = normalizeMysqlUrl(process.env.MYSQL_URL);
  const host = process.env.MYSQL_HOST || '127.0.0.1';
  const port = Number(process.env.MYSQL_PORT || 3306);
  const user = process.env.MYSQL_USER || 'root';
  const password = process.env.MYSQL_PASSWORD || '';
  const database = process.env.MYSQL_DATABASE || 'voice_upi_db';

  if (!mysqlUrl && !process.env.MYSQL_HOST) {
    console.log(
      'No MYSQL_URL or MYSQL_HOST configured in .env; backend uses encrypted vault fallback (/data/swara_vault.enc).'
    );
    process.exit(0);
  }

  let connection;
  try {
    const isLocal = ['localhost', '127.0.0.1', '::1'].includes(host.toLowerCase());
    connection =
      mysqlUrl && !process.env.MYSQL_USER
        ? await mysql.createConnection({ uri: mysqlUrl, allowPublicKeyRetrieval: true })
        : await mysql.createConnection({
            host,
            port,
            user,
            password,
            database,
            ...(isLocal ? { allowPublicKeyRetrieval: true } : {}),
          });

    const [pingRows] = await connection.query('SELECT 1 AS ok');
    const [tables] = await connection.query('SHOW TABLES');
    console.log('MySQL connection successful:', pingRows);
    console.log('Tables in database:', tables);
  } catch (err) {
    console.error('MySQL connection check failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

void verifyMysqlConnection();
