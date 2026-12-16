const { request, app, User, createUser, createProduct, Order, OrderItem } = require('./setup');

describe('Users API', () => {
  test('POST /api/users по умолчанию присваивает роль customer', async () => {
    const res = await request(app)
      .post('/api/users')
      .send({ name: 'Ivan Petrov', email: 'ivan@test.com' });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.role).toBe('customer');
  });

  test('POST /api/users сохраняет явно заданную роль admin', async () => {
    const res = await request(app)
      .post('/api/users')
      .send({ name: 'Admin User', email: 'admin@test.com', role: 'admin' });

    expect(res.status).toBe(201);
    expect(res.body.data.role).toBe('admin');
  });

  test('GET /api/users/:id возвращает пользователя с заказами и позициями', async () => {
    const user = await createUser();
    const product = await createProduct();
    const order = await Order.create({ userId: user.id });
    await OrderItem.create({
      orderId: order.id,
      productId: product.id,
      quantity: 3,
      unitPrice: product.price,
    });

    const res = await request(app).get(`/api/users/${user.id}`);

    expect(res.status).toBe(200);
    expect(res.body.data.orders).toHaveLength(1);
    expect(res.body.data.orders[0].items).toHaveLength(1);
    expect(res.body.data.orders[0].items[0].quantity).toBe(3);
  });

  test('GET /api/users/:id возвращает 404 для несуществующего id', async () => {
    const res = await request(app).get('/api/users/99999');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  test('DELETE /api/users/:id возвращает 204 и удаляет запись', async () => {
    const user = await createUser();

    const res = await request(app).delete(`/api/users/${user.id}`);

    expect(res.status).toBe(204);
    expect(await User.findByPk(user.id)).toBeNull();
  });
});
