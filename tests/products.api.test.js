const { request, app, createCategory, createProduct } = require('./setup');

describe('Products API', () => {
  test('GET /api/products?active=false возвращает только неактивные товары', async () => {
    const category = await createCategory();
    await createProduct({ categoryId: category.id, active: true });
    const hidden = await createProduct({ categoryId: category.id, active: false });

    const res = await request(app).get('/api/products?active=false');

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].id).toBe(hidden.id);
  });

  test('GET /api/products?category=slug возвращает только товары этой категории', async () => {
    const shoes = await createCategory({ name: 'Shoes', slug: 'shoes' });
    const hats = await createCategory({ name: 'Hats', slug: 'hats' });
    await createProduct({ categoryId: shoes.id });
    await createProduct({ categoryId: shoes.id });
    await createProduct({ categoryId: hats.id });

    const res = await request(app).get('/api/products?category=shoes');

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    res.body.data.forEach((p) => expect(p.category.slug).toBe('shoes'));
  });

  test('GET /api/products/:id возвращает товар с вложенной категорией', async () => {
    const category = await createCategory({ name: 'Bags', slug: 'bags' });
    const product = await createProduct({ categoryId: category.id });

    const res = await request(app).get(`/api/products/${product.id}`);

    expect(res.status).toBe(200);
    expect(res.body.data.category.name).toBe('Bags');
  });

  test('GET /api/products/:id возвращает 404 для несуществующего id', async () => {
    const res = await request(app).get('/api/products/99999');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  test('POST /api/products возвращает 409 при дубликате SKU', async () => {
    const category = await createCategory();
    const body = { name: 'Sneakers', sku: 'DUP-1', price: 50, stock: 5, categoryId: category.id };

    const first = await request(app).post('/api/products').send(body);
    const second = await request(app).post('/api/products').send({ ...body, name: 'Other name' });

    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
    expect(second.body.success).toBe(false);
  });
});
