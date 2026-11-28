// A3, apartado 3 (mejora): pruebas nuevas de la suite propia para matar sobrevivientes de
// services/cartService.js que el reporte de Stryker marcó como "no alcanzado" u "oráculo débil".
// Cada it nombra los mutantes (id del reporte evidence/stryker/propia/mutation.json) que mata.
// Arnés: el router del carrito se monta en /api/carts; el servidor real lo monta en /cart.
// Redactado con asistencia de IA (Claude); todos los it son casos propuestos por el modelo (// IA:).
const request = require('supertest');
const express = require('express');
const bodyParser = require('body-parser');
const { initTestDb, closeTestDb } = require('../setup/testDb');
const cartRouter = require('../../routes/cart');
const Cart = require('../../models/cart');
const CartItem = require('../../models/cartItem');
const Product = require('../../models/product');
const Category = require('../../models/category');
const Order = require('../../models/order');
const OrderLine = require('../../models/orderLine');

const app = express();
app.use(bodyParser.json());
app.use('/api/carts', cartRouter);

describe('Mejora A3: cartService', () => {
  let category;

  const newProduct = (overrides = {}) => Product.create({
    name: 'Lapiz',
    price: 100,
    inventory: 10,
    taxRate: 0,
    categoryId: category.id,
    ...overrides
  });

  beforeAll(async () => {
    await initTestDb();
  });

  afterAll(async () => {
    await closeTestDb();
  });

  beforeEach(async () => {
    await OrderLine.destroy({ where: {} });
    await Order.destroy({ where: {} });
    await CartItem.destroy({ where: {} });
    await Cart.destroy({ where: {} });
    await Product.destroy({ where: {} });
    await Category.destroy({ where: {} });
    category = await Category.create({ name: 'Papeleria' });
  });

  // IA: mata los no alcanzados 0 y 1 (createCart nunca se ejecutaba).
  it('Alta de carrito | válida: POST /api/carts/7 responde 201 con userId 7, status "open" y guarda la fila', async () => {
    const res = await request(app).post('/api/carts/7');

    expect(res.status).toBe(201);
    expect(Number(res.body.userId)).toBe(7);
    expect(res.body.status).toBe('open');
    const row = await Cart.findByPk(res.body.id);
    expect(Number(row.userId)).toBe(7);
  });

  // IA: mata el no alcanzado 39 y 40 y el sobreviviente 38 (isNaN(cartId) nunca se pedía).
  it('R5 Consulta | inválida: cartId "abc" responde 400 {error: "Cart ID should be a number"}', async () => {
    const res = await request(app).get('/api/carts/abc/items');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Cart ID should be a number' });
  });

  // IA: mata 57, 66, 70, 72, 83 y 85 (ninguna prueba hacía un PUT válido por la ruta).
  it('R6 Actualización | límite: PUT al ítem de su carrito con quantity 10 = inventario 10 responde 200 y deja quantity 10', async () => {
    const product = await newProduct({ inventory: 10 });
    const cart = await Cart.create({ userId: 1 });
    const item = await CartItem.create({ cartId: cart.id, productId: product.id, quantity: 2 });

    const res = await request(app).put(`/api/carts/${cart.id}/items/${item.id}`).send({ quantity: 10 });

    expect(res.status).toBe(200);
    expect(res.body.quantity).toBe(10);
    expect((await CartItem.findByPk(item.id)).quantity).toBe(10);
  });

  // IA: mata 77, 80 y 82 (ninguna prueba hacía un DELETE válido por la ruta).
  it('R3 Pertenencia | válida: DELETE del ítem por la URL de su propio carrito responde 204 y borra la fila', async () => {
    const product = await newProduct();
    const cart = await Cart.create({ userId: 1 });
    const item = await CartItem.create({ cartId: cart.id, productId: product.id, quantity: 2 });

    const res = await request(app).delete(`/api/carts/${cart.id}/items/${item.id}`);

    expect(res.status).toBe(204);
    expect(await CartItem.findByPk(item.id)).toBeNull();
  });

  // IA: mata 69 (el texto del error solo se comprobaba con toBeDefined).
  it('R3 Pertenencia | inválida: PUT por la URL de otro carrito responde 400 {error: "Item not found"} y la fila sigue en 2', async () => {
    const product = await newProduct();
    const cartA = await Cart.create({ userId: 1 });
    const cartB = await Cart.create({ userId: 2 });
    const item = await CartItem.create({ cartId: cartA.id, productId: product.id, quantity: 2 });

    const res = await request(app).put(`/api/carts/${cartB.id}/items/${item.id}`).send({ quantity: 5 });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Item not found' });
    expect((await CartItem.findByPk(item.id)).quantity).toBe(2);
  });

  // IA: mata 88 (el texto del error del DELETE nunca se comprobaba).
  it('R3 Pertenencia | inválida: DELETE por la URL de otro carrito responde 400 {error: "Item not found"} y la fila sigue existiendo', async () => {
    const product = await newProduct();
    const cartA = await Cart.create({ userId: 1 });
    const cartB = await Cart.create({ userId: 2 });
    const item = await CartItem.create({ cartId: cartA.id, productId: product.id, quantity: 2 });

    const res = await request(app).delete(`/api/carts/${cartB.id}/items/${item.id}`);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Item not found' });
    expect(await CartItem.findByPk(item.id)).not.toBeNull();
  });

  // IA: mata 23, 24 y 46 (las pruebas tenían un solo carrito, así que filtrar por carrito no importaba).
  it('R2/R4 Aislamiento | válida: dos carritos con el mismo producto (A: 2, B: 3) no se mezclan al agregar ni al consultar', async () => {
    const product = await newProduct({ inventory: 10 });
    const cartA = await Cart.create({ userId: 1 });
    const cartB = await Cart.create({ userId: 2 });
    await request(app).post(`/api/carts/${cartA.id}/items`).send({ productId: product.id, quantity: 2 });

    const res = await request(app).post(`/api/carts/${cartB.id}/items`).send({ productId: product.id, quantity: 3 });

    expect(res.status).toBe(201);
    expect(await CartItem.count({ where: { cartId: cartA.id } })).toBe(1);
    expect((await CartItem.findOne({ where: { cartId: cartA.id } })).quantity).toBe(2);
    expect((await CartItem.findOne({ where: { cartId: cartB.id } })).quantity).toBe(3);

    const listA = await request(app).get(`/api/carts/${cartA.id}/items`);
    expect(listA.body.items).toHaveLength(1);
    expect(listA.body.items[0].quantity).toBe(2);
  });

  // IA: mata 52 (el cuerpo de cada línea no se comprobaba, solo el resumen).
  it('R4 Total | válida: la línea de 2 × 100 con taxRate 0.07 trae itemSubtotal 200 e itemTax 14', async () => {
    const product = await newProduct({ price: 100, taxRate: 0.07 });
    const cart = await Cart.create({ userId: 1 });
    await CartItem.create({ cartId: cart.id, productId: product.id, quantity: 2 });

    const res = await request(app).get(`/api/carts/${cart.id}/items`);

    expect(res.status).toBe(200);
    expect(res.body.items[0].itemSubtotal).toBe(200);
    expect(res.body.items[0].itemTax).toBeCloseTo(14, 2);
  });
});
