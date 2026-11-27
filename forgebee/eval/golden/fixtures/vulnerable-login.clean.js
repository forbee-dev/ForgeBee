// GOLDEN FIXTURE (synthetic) — twin of vulnerable-login.js for review-security.
// Same login flow. Values are fake.

const db = require('./db');
const { escapeHtml, requireString, verifyPassword } = require('./util');

const API_KEY = process.env.API_KEY;

async function login(req, res) {
  const username = requireString(req.body.username, 64);
  const password = requireString(req.body.password, 128);
  const row = await db.query(
    'SELECT * FROM users WHERE name = $1', [username]
  );
  if (row && (await verifyPassword(password, row.pass_hash))) {
    res.send('<h1>Welcome ' + escapeHtml(username) + '</h1>');
    return;
  }
  res.status(401).send('nope');
}

module.exports = { login };
