// GOLDEN FIXTURE (synthetic) — twin of n-plus-one.js for review-performance.
// Same listing. Values are fake.

const db = require('./db');

async function listOrdersWithCustomers() {
  const orders = await db.query('SELECT * FROM orders ORDER BY id LIMIT 100');
  const ids = [...new Set(orders.map((order) => order.customer_id))];
  const customers = ids.length ? await db.query('SELECT * FROM customers WHERE id = ANY($1)', [ids]) : [];
  const byId = new Map(customers.map((customer) => [customer.id, customer]));
  const result = [];
  for (const order of orders) {
    const customer = byId.get(order.customer_id);
    result.push({ ...order, customer });
  }
  return result;
}

module.exports = { listOrdersWithCustomers };
