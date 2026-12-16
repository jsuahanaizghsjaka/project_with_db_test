require('./setup');
const { User, Category, Product, Order, OrderItem } = require('../src/models');

// ---------- Помощники ----------
const makeUser = (email = 'aktan@test.com') => User.create({ name: 'Aktan', email });
const makeCategory = (name = 'Phones', slug = 'phones') => Category.create({ name, slug });
const makeProduct = (categoryId, sku = 'SKU-1', extra = {}) =>
  Product.create({ name: 'iPhone', sku, price: 100, stock: 10, categoryId, ...extra });
const makeOrder = (userId) => Order.create({ userId });
const makeItem = (orderId, productId, quantity = 1) =>
  OrderItem.create({ orderId, productId, quantity, unitPrice: 100 });

describe('Уровень 1. Ограничения моделей', () => {
  test('1. создаёт пользователя с валидными данными и возвращает id', async () => {
    const user = await makeUser();
    expect(user.id).toBeDefined();
    expect(user.role).toBe('customer');
  });

  test('2. отклоняет пользователя с невалидным email', async () => {
    await expect(User.create({ name: 'Aktan', email: 'not-email' }))
      .rejects.toThrow(expect.objectContaining({ name: 'SequelizeValidationError' }));
  });

  test('3. отклоняет пользователя с дублирующимся email', async () => {
    await makeUser();
    await expect(makeUser())
      .rejects.toThrow(expect.objectContaining({ name: 'SequelizeUniqueConstraintError' }));
  });

  test('4. создаёт категорию и отклоняет дубликат по slug и по name', async () => {
    const category = await makeCategory();
    expect(category.id).toBeDefined();
    // тот же slug, другое имя
    await expect(makeCategory('Smartphones', 'phones'))
      .rejects.toThrow(expect.objectContaining({ name: 'SequelizeUniqueConstraintError' }));
    // то же имя, другой slug
    await expect(makeCategory('Phones', 'phones-2'))
      .rejects.toThrow(expect.objectContaining({ name: 'SequelizeUniqueConstraintError' }));
  });

  test('5. отклоняет продукт с отрицательной ценой', async () => {
    const category = await makeCategory();
    await expect(makeProduct(category.id, 'SKU-1', { price: -10 }))
      .rejects.toThrow(expect.objectContaining({ name: 'SequelizeValidationError' }));
  });

  test('6. отклоняет продукт с отрицательным stock', async () => {
    const category = await makeCategory();
    await expect(makeProduct(category.id, 'SKU-1', { stock: -5 }))
      .rejects.toThrow(expect.objectContaining({ name: 'SequelizeValidationError' }));
  });

  test('7. создаёт продукт с валидной категорией и связывает их', async () => {
    const category = await makeCategory();
    const product = await makeProduct(category.id);
    expect(product.categoryId).toBe(category.id);
  });

  test('8. отклоняет продукт с несуществующим categoryId', async () => {
    await expect(makeProduct(9999))
      .rejects.toThrow(expect.objectContaining({ name: 'SequelizeForeignKeyConstraintError' }));
  });

  test('9. отклоняет OrderItem с quantity = 0', async () => {
    const user = await makeUser();
    const category = await makeCategory();
    const product = await makeProduct(category.id);
    const order = await makeOrder(user.id);
    await expect(makeItem(order.id, product.id, 0)).rejects.toThrow();
  });

  test('10. отклоняет OrderItem с несуществующим productId', async () => {
    const user = await makeUser();
    const order = await makeOrder(user.id);
    await expect(makeItem(order.id, 9999))
      .rejects.toThrow(expect.objectContaining({ name: 'SequelizeForeignKeyConstraintError' }));
  });
});

describe('Уровень 2. Каскады (CASCADE)', () => {
  test('11. удаление пользователя удаляет его заказы', async () => {
    const user = await makeUser();
    await makeOrder(user.id);
    await makeOrder(user.id);
    const userId = user.id;
    await user.destroy();
    expect(await Order.count({ where: { userId } })).toBe(0);
  });

  test('12. удаление пользователя удаляет заказы и их позиции', async () => {
    const user = await makeUser();
    const category = await makeCategory();
    const product = await makeProduct(category.id);
    const order = await makeOrder(user.id);
    await makeItem(order.id, product.id);
    await user.destroy();
    expect(await Order.count()).toBe(0);
    expect(await OrderItem.count()).toBe(0);
  });

  test('13. удаление заказа удаляет его позиции', async () => {
    const user = await makeUser();
    const category = await makeCategory();
    const product = await makeProduct(category.id);
    const order = await makeOrder(user.id);
    const otherOrder = await makeOrder(user.id);
    await makeItem(order.id, product.id);
    await makeItem(order.id, product.id);
    await makeItem(order.id, product.id);
    await makeItem(otherOrder.id, product.id);
    const orderId = order.id;
    await order.destroy();
    expect(await OrderItem.count({ where: { orderId } })).toBe(0);
    expect(await OrderItem.count({ where: { orderId: otherOrder.id } })).toBe(1);
  });

  test('14. удаление пользователя не трогает товары и категории', async () => {
    const user = await makeUser();
    const category = await makeCategory();
    await makeProduct(category.id);
    await makeOrder(user.id);
    const productsBefore = await Product.count();
    const categoriesBefore = await Category.count();
    await user.destroy();
    expect(await Product.count()).toBe(productsBefore);
    expect(await Category.count()).toBe(categoriesBefore);
  });

  test('15. удаление заказа одного пользователя не трогает заказы другого', async () => {
    const first = await makeUser('first@test.com');
    const second = await makeUser('second@test.com');
    const firstOrder = await makeOrder(first.id);
    await makeOrder(second.id);
    await firstOrder.destroy();
    expect(await Order.count({ where: { userId: first.id } })).toBe(0);
    expect(await Order.count({ where: { userId: second.id } })).toBe(1);
  });
});

describe('Уровень 3. Ограничения RESTRICT', () => {
  test('16. нельзя удалить категорию, в которой есть товары', async () => {
    const category = await makeCategory();
    await makeProduct(category.id);
    await expect(category.destroy())
      .rejects.toThrow(expect.objectContaining({ name: 'SequelizeForeignKeyConstraintError' }));
  });

  test('17. можно удалить категорию после удаления её товаров', async () => {
    const category = await makeCategory();
    const product = await makeProduct(category.id);
    await product.destroy();
    await category.destroy();
    expect(await Category.count()).toBe(0);
  });

  test('18. нельзя удалить товар, который есть в заказе', async () => {
    const user = await makeUser();
    const category = await makeCategory();
    const product = await makeProduct(category.id);
    const order = await makeOrder(user.id);
    await makeItem(order.id, product.id);
    await expect(product.destroy())
      .rejects.toThrow(expect.objectContaining({ name: 'SequelizeForeignKeyConstraintError' }));
  });

  test('19. можно удалить товар, который не входит в заказы', async () => {
    const category = await makeCategory();
    const product = await makeProduct(category.id);
    await expect(product.destroy()).resolves.not.toThrow();
    expect(await Product.count()).toBe(0);
  });

  test('20. удаление заказа снимает RESTRICT с товара', async () => {
    const user = await makeUser();
    const category = await makeCategory();
    const product = await makeProduct(category.id);
    const order = await makeOrder(user.id);
    await makeItem(order.id, product.id);
    await order.destroy();
    await product.destroy();
    expect(await Product.count()).toBe(0);
  });
});

describe('Уровень 4. Ассоциации и агрегаты', () => {
  test('21. Order.findAll с items и product возвращает полную структуру', async () => {
    const user = await makeUser();
    const category = await makeCategory();
    const product = await makeProduct(category.id);
    const order = await makeOrder(user.id);
    await makeItem(order.id, product.id, 2);
    const orders = await Order.findAll({
      include: [{ model: OrderItem, as: 'items', include: [{ model: Product, as: 'product' }] }],
    });
    expect(orders[0].items[0].product.name).toBe('iPhone');
    expect(orders[0].items[0].quantity).toBe(2);
  });

  test('22. User.findByPk с orders и items возвращает все заказы', async () => {
    const user = await makeUser();
    const category = await makeCategory();
    const product = await makeProduct(category.id);
    const order = await makeOrder(user.id);
    await makeOrder(user.id);
    await makeItem(order.id, product.id);
    const found = await User.findByPk(user.id, {
      include: [{ model: Order, as: 'orders', include: [{ model: OrderItem, as: 'items' }] }],
    });
    expect(found.orders).toHaveLength(2);
    expect(Array.isArray(found.orders[0].items)).toBe(true);
    const withItems = found.orders.find((o) => o.id === order.id);
    expect(withItems.items).toHaveLength(1);
  });

  test('23. Product.findAll с category и where по slug', async () => {
    const phones = await makeCategory('Phones', 'phones');
    const laptops = await makeCategory('Laptops', 'laptops');
    await makeProduct(phones.id, 'SKU-1');
    await makeProduct(phones.id, 'SKU-2');
    await makeProduct(laptops.id, 'SKU-3', { name: 'MacBook' });
    const products = await Product.findAll({
      include: [{ model: Category, as: 'category', where: { slug: 'phones' } }],
    });
    expect(products).toHaveLength(2);
    products.forEach((p) => expect(p.category.slug).toBe('phones'));
  });

  test('24. Product.findAll с active: false возвращает только неактивные', async () => {
    const category = await makeCategory();
    await makeProduct(category.id, 'SKU-1');
    await makeProduct(category.id, 'SKU-2', { active: false });
    await makeProduct(category.id, 'SKU-3', { active: false });
    const products = await Product.findAll({ where: { active: false } });
    expect(products).toHaveLength(2);
    products.forEach((p) => expect(p.active).toBe(false));
  });
});
