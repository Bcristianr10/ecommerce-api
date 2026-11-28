// Pruebas adicionales del carrito. El router se monta bajo /api/carts (el servidor real usa /cart).
const express = require('express');
const request = require('supertest');
const { sequelize, initTestDb, closeTestDb } = require('../setup/testDb');
const Cart = require('../../models/cart');
const CartItem = require('../../models/cartItem');
const Product = require('../../models/product');
const CartService = require('../../services/cartService');
const cartRouter = require('../../routes/cart');

const app = express();
app.use(express.json());
app.use('/api/carts', cartRouter);

beforeAll(async () => { await initTestDb(); });
afterAll(async () => { await closeTestDb(); });
beforeEach(async () => {
  await CartItem.destroy({ where: {} });
  await Cart.destroy({ where: {} });
  await Product.destroy({ where: {} });
});

const mkProduct = (o = {}) => Product.create({ name: 'Lapiz', price: 10, inventory: 5, taxRate: 0, ...o });

describe('Alta de item', () => {
  it('valida: cantidad 3 con inventario 5 crea item con quantity 3 en BD', async () => {
    const cart = await Cart.create({ userId: 1 });
    const p = await mkProduct();
    const res = await request(app).post(`/api/carts/${cart.id}/items`).send({ productId: p.id, quantity: 3 });
    expect(res.status).toBe(201);
    expect(res.body.quantity).toBe(3);
    const rows = await CartItem.findAll({ where: { cartId: cart.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].quantity).toBe(3);
  });

  it('limite: cantidad 5 igual al inventario 5 es aceptada', async () => {
    const cart = await Cart.create({ userId: 1 });
    const p = await mkProduct();
    const item = await CartService.addItemToCart(cart.id, p.id, 5);
    expect(item.quantity).toBe(5);
  });

  it('invalida: cantidad 6 sobre inventario 5 -> "Not enough inventory available" y no crea item', async () => {
    const cart = await Cart.create({ userId: 1 });
    const p = await mkProduct();
    const res = await request(app).post(`/api/carts/${cart.id}/items`).send({ productId: p.id, quantity: 6 });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Not enough inventory available' });
    expect(await CartItem.count()).toBe(0);
  });

  it.each([[0], [-2], [1.5], ['3']])('invalida: cantidad %p -> "Quantity must be a positive integer"', async (q) => {
    const cart = await Cart.create({ userId: 1 });
    const p = await mkProduct();
    const res = await request(app).post(`/api/carts/${cart.id}/items`).send({ productId: p.id, quantity: q });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Quantity must be a positive integer' });
    expect(await CartItem.count()).toBe(0);
  });

  it('invalida: producto inexistente 9999 -> "Product not found"', async () => {
    const cart = await Cart.create({ userId: 1 });
    const res = await request(app).post(`/api/carts/${cart.id}/items`).send({ productId: 9999, quantity: 1 });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Product not found' });
  });

  it('valida: producto ya en carrito (2) + 3 suma a 5 en un solo item', async () => {
    const cart = await Cart.create({ userId: 1 });
    const p = await mkProduct();
    await CartService.addItemToCart(cart.id, p.id, 2);
    await CartService.addItemToCart(cart.id, p.id, 3);
    const rows = await CartItem.findAll({ where: { cartId: cart.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].quantity).toBe(5);
  });

  it('invalida: suma 2 + 4 = 6 supera inventario 5 -> error y cantidad queda en 2', async () => {
    const cart = await Cart.create({ userId: 1 });
    const p = await mkProduct();
    await CartService.addItemToCart(cart.id, p.id, 2);
    await expect(CartService.addItemToCart(cart.id, p.id, 4)).rejects.toThrow('Not enough inventory available');
    const row = await CartItem.findOne({ where: { cartId: cart.id } });
    expect(row.quantity).toBe(2);
  });
});

describe('Consulta de carrito y totales', () => {
  it('valida: 2 x 10 (tax 0.1) + 1 x 20 (tax 0.5) -> subtotal 40, impuesto 12, total 52', async () => {
    const cart = await Cart.create({ userId: 1 });
    const a = await mkProduct({ name: 'A', price: 10, taxRate: 0.1, inventory: 10 });
    const b = await mkProduct({ name: 'B', price: 20, taxRate: 0.5, inventory: 10 });
    await CartItem.create({ cartId: cart.id, productId: a.id, quantity: 2 });
    await CartItem.create({ cartId: cart.id, productId: b.id, quantity: 1 });
    const res = await request(app).get(`/api/carts/${cart.id}/items`);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(2);
    expect(res.body.summary.subtotal).toBeCloseTo(40);
    expect(res.body.summary.totalTax).toBeCloseTo(12);
    expect(res.body.summary.total).toBeCloseTo(52);
  });

  it('limite: carrito vacio devuelve items [] y totales 0', async () => {
    const cart = await Cart.create({ userId: 1 });
    const res = await request(app).get(`/api/carts/${cart.id}/items`);
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
    expect(res.body.summary).toEqual({ subtotal: 0, totalTax: 0, total: 0 });
  });

  it('invalida: carrito inexistente 9999 -> 404 "Cart doesn\'t exist"', async () => {
    const res = await request(app).get('/api/carts/9999/items');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Cart doesn't exist" });
  });

  it('invalida: id de carrito "abc" -> 400 "Cart ID should be a number"', async () => {
    const res = await request(app).get('/api/carts/abc/items');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Cart ID should be a number' });
  });
});

describe('Item pertenece al carrito de la URL', () => {
  it('invalida: PUT de item del carrito A usando URL del carrito B -> "Item not found" y cantidad intacta', async () => {
    const a = await Cart.create({ userId: 1 });
    const b = await Cart.create({ userId: 2 });
    const p = await mkProduct();
    const item = await CartItem.create({ cartId: a.id, productId: p.id, quantity: 1 });
    const res = await request(app).put(`/api/carts/${b.id}/items/${item.id}`).send({ quantity: 4 });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Item not found' });
    expect((await CartItem.findByPk(item.id)).quantity).toBe(1);
  });

  it('invalida: DELETE de item del carrito A usando URL del carrito B -> "Item not found" y item sigue en BD', async () => {
    const a = await Cart.create({ userId: 1 });
    const b = await Cart.create({ userId: 2 });
    const p = await mkProduct();
    const item = await CartItem.create({ cartId: a.id, productId: p.id, quantity: 1 });
    const res = await request(app).delete(`/api/carts/${b.id}/items/${item.id}`);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Item not found' });
    expect(await CartItem.findByPk(item.id)).not.toBeNull();
  });

  it('valida: DELETE con carrito correcto responde 204 y elimina el item', async () => {
    const a = await Cart.create({ userId: 1 });
    const p = await mkProduct();
    const item = await CartItem.create({ cartId: a.id, productId: p.id, quantity: 1 });
    const res = await request(app).delete(`/api/carts/${a.id}/items/${item.id}`);
    expect(res.status).toBe(204);
    expect(await CartItem.findByPk(item.id)).toBeNull();
  });

  it('valida: PUT con carrito correcto cambia cantidad 1 -> 4 en BD', async () => {
    const a = await Cart.create({ userId: 1 });
    const p = await mkProduct();
    const item = await CartItem.create({ cartId: a.id, productId: p.id, quantity: 1 });
    const res = await request(app).put(`/api/carts/${a.id}/items/${item.id}`).send({ quantity: 4 });
    expect(res.status).toBe(200);
    expect((await CartItem.findByPk(item.id)).quantity).toBe(4);
  });

  it('invalida: PUT con cantidad 0 -> "Quantity must be a positive integer" y cantidad intacta', async () => {
    const a = await Cart.create({ userId: 1 });
    const p = await mkProduct();
    const item = await CartItem.create({ cartId: a.id, productId: p.id, quantity: 2 });
    const res = await request(app).put(`/api/carts/${a.id}/items/${item.id}`).send({ quantity: 0 });
    expect(res.body).toEqual({ error: 'Quantity must be a positive integer' });
    expect((await CartItem.findByPk(item.id)).quantity).toBe(2);
  });

  it('invalida: PUT con cantidad 6 sobre inventario 5 -> "Not enough inventory available"', async () => {
    const a = await Cart.create({ userId: 1 });
    const p = await mkProduct();
    const item = await CartItem.create({ cartId: a.id, productId: p.id, quantity: 2 });
    const res = await request(app).put(`/api/carts/${a.id}/items/${item.id}`).send({ quantity: 6 });
    expect(res.body).toEqual({ error: 'Not enough inventory available' });
    expect((await CartItem.findByPk(item.id)).quantity).toBe(2);
  });
});
