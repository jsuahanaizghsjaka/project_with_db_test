// Общий помощник для всех тестов: жизненный цикл БД и фабрики данных
process.env.NODE_ENV = 'test'; // модели используют SQLite в памяти

const request = require('supertest');
const app = require('../src/app');
const { sequelize, User, Category, Product, Order, OrderItem } = require('../src/models');

beforeAll(async () => {
  await sequelize.authenticate();
});

beforeEach(async () => {
  // перед каждым тестом пересоздаём таблицы, чтобы тесты не влияли друг на друга
  await sequelize.sync({ force: true });
});

afterAll(async () => {
  await sequelize.close();
});

// ---- фабрики: заполняют таблицы напрямую через Sequelize ----
let counter = 0;
const next = () => ++counter;

const createUser = (data = {}) =>
  User.create({ name: 'Test User', email: `user${next()}@test.com`, ...data });

const createCategory = (data = {}) => {
  const n = next();
  return Category.create({ name: `Category ${n}`, slug: `category-${n}`, ...data });
};

const createProduct = async (data = {}) => {
  const categoryId = data.categoryId || (await createCategory()).id;
  const n = next();
  return Product.create({
    name: `Product ${n}`,
    sku: `SKU-${n}`,
    price: 100,
    stock: 10,
    categoryId,
    ...data,
  });
};

module.exports = {
  request,
  app,
  sequelize,
  User,
  Category,
  Product,
  Order,
  OrderItem,
  createUser,
  createCategory,
  createProduct,
};
