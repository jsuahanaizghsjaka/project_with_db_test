const {
  request,
  app,
  Product,
  Order,
  OrderItem,
  createUser,
  createProduct,
} = require('./setup');

describe('Orders API', () => {
  test('POST /api/orders создаёт заказ, уменьшает stock и считает totalAmount', async () => {
    const user = await createUser();
    const product = await createProduct({ price: 100, stock: 10 });

    const res = await request(app)
      .post('/api/orders')
      .send({ userId: user.id, items: [{ productId: product.id, quantity: 3 }] });

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('pending');
    expect(Number(res.body.data.totalAmount)).toBe(300);
    expect(res.body.data.items).toHaveLength(1);

    const updated = await Product.findByPk(product.id);
    expect(updated.stock).toBe(7);
  });

  test('POST /api/orders с несуществующим userId возвращает 400 и не создаёт заказ', async () => {
    const product = await createProduct();

    const res = await request(app)
      .post('/api/orders')
      .send({ userId: 99999, items: [{ productId: product.id, quantity: 1 }] });

    expect(res.status).toBe(400);
    expect(await Order.count()).toBe(0);
    expect(await OrderItem.count()).toBe(0);
  });

  test('POST /api/orders с несуществующим productId возвращает 400 и ничего не меняет', async () => {
    const user = await createUser();
    const good = await createProduct({ stock: 10 });

    const res = await request(app)
      .post('/api/orders')
      .send({
        userId: user.id,
        items: [
          { productId: good.id, quantity: 2 },
          { productId: 99999, quantity: 1 },
        ],
      });

    expect(res.status).toBe(400);
    expect(await Order.count()).toBe(0);
    expect(await OrderItem.count()).toBe(0);
    expect((await Product.findByPk(good.id)).stock).toBe(10);
  });

  test('GET /api/orders/:id возвращает заказ с пользователем, позициями и товарами', async () => {
    const user = await createUser({ email: 'buyer@test.com' });
    const product = await createProduct({ name: 'Red Shoes', sku: 'RS-1' });
    const created = await request(app)
      .post('/api/orders')
      .send({ userId: user.id, items: [{ productId: product.id, quantity: 1 }] });

    const res = await request(app).get(`/api/orders/${created.body.data.id}`);

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('buyer@test.com');
    expect(res.body.data.items[0].product.sku).toBe('RS-1');
    expect(res.body.data.items[0].product.name).toBe('Red Shoes');
  });

  test('DELETE /api/orders/:id возвращает 204 и каскадно удаляет позиции', async () => {
    const user = await createUser();
    const product = await createProduct();
    const created = await request(app)
      .post('/api/orders')
      .send({ userId: user.id, items: [{ productId: product.id, quantity: 1 }] });

    const res = await request(app).delete(`/api/orders/${created.body.data.id}`);

    expect(res.status).toBe(204);
    expect(await Order.count()).toBe(0);
    expect(await OrderItem.count()).toBe(0);
    expect(await Product.count()).toBe(1); // товар не затронут
  });

  test('POST /api/orders без userId возвращает 400', async () => {
    const product = await createProduct();

    const res = await request(app)
      .post('/api/orders')
      .send({ items: [{ productId: product.id, quantity: 1 }] });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('POST /api/orders не меняет stock, если заказ не создан из-за ошибки', async () => {
    const user = await createUser();
    const product = await createProduct({ stock: 5 });

    const res = await request(app)
      .post('/api/orders')
      .send({ userId: user.id, items: [{ productId: product.id, quantity: 10 }] });

    expect(res.status).toBe(400);
    expect((await Product.findByPk(product.id)).stock).toBe(5);
    expect(await Order.count()).toBe(0);
  });
});
