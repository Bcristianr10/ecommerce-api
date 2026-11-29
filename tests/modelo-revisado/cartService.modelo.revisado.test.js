// Pruebas del modelo DESPUÉS de la revisión del grupo (A3, apartado 4, tercera columna).
// Punto de partida: tests/modelo-original/cartService.modelo.test.js (sin editar, segunda columna).
// Cambios de la revisión, hechos leyendo el archivo contra las reglas del README. El revisor ya había
// visto el reporte de Stryker de las otras columnas, y eso se declara en el informe:
//   1. Cada it nombra la regla y la clase (válida | límite | inválida), como en la suite propia.
//   2. Los dos PUT inválidos (cantidad 0 y cantidad 6) ahora comprueban también el código 400.
//   3. "Producto inexistente" comprueba además que no se guardó ninguna línea (BD).
//   4. La consulta con dos líneas comprueba itemSubtotal e itemTax de cada línea, no solo cuántas hay.
//   5. Pruebas nuevas: PUT en el límite (cantidad 5 = inventario 5), alta de carrito (createCart) y dos
//      carritos con el mismo producto que no se mezclan.
// Arnés: el router se monta bajo /api/carts; el servidor real usa /cart.
// Redactado con asistencia de IA (Claude); revisado por el grupo.
const express = require('express');
const request = require('supertest');
const { initTestDb, closeTestDb } = require('../setup/testDb');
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
  // IA: caso propuesto por el modelo (tests/modelo-original); revisado por el grupo.
  it('R1 Alta de ítem | válida: cantidad 3 con inventario 5 responde 201 y guarda una línea con quantity 3', async () => {
    const cart = await Cart.create({ userId: 1 });
    const p = await mkProduct();
    const res = await request(app).post(`/api/carts/${cart.id}/items`).send({ productId: p.id, quantity: 3 });
    expect(res.status).toBe(201);
    expect(res.body.quantity).toBe(3);
    const rows = await CartItem.findAll({ where: { cartId: cart.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].quantity).toBe(3);
  });

  // IA: caso propuesto por el modelo (tests/modelo-original); revisado por el grupo.
  it('R1 Alta de ítem | límite: cantidad 5 igual al inventario 5 es aceptada y guarda quantity 5', async () => {
    const cart = await Cart.create({ userId: 1 });
    const p = await mkProduct();
    const item = await CartService.addItemToCart(cart.id, p.id, 5);
    expect(item.quantity).toBe(5);
    expect((await CartItem.findByPk(item.id)).quantity).toBe(5);
  });

  // IA: caso propuesto por el modelo (tests/modelo-original); revisado por el grupo.
  it('R1 Alta de ítem | límite (inválida): cantidad 6 sobre inventario 5 responde 400 "Not enough inventory available" y no crea línea', async () => {
    const cart = await Cart.create({ userId: 1 });
    const p = await mkProduct();
    const res = await request(app).post(`/api/carts/${cart.id}/items`).send({ productId: p.id, quantity: 6 });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Not enough inventory available' });
    expect(await CartItem.count()).toBe(0);
  });

  // IA: caso propuesto por el modelo (tests/modelo-original); revisado por el grupo.
  it.each([[0], [-2], [1.5], ['3']])('R1 Alta de ítem | inválida: cantidad %p responde 400 "Quantity must be a positive integer" y no crea línea', async (q) => {
    const cart = await Cart.create({ userId: 1 });
    const p = await mkProduct();
    const res = await request(app).post(`/api/carts/${cart.id}/items`).send({ productId: p.id, quantity: q });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Quantity must be a positive integer' });
    expect(await CartItem.count()).toBe(0);
  });

  // IA: caso propuesto por el modelo (tests/modelo-original); revisado por el grupo.
  it('R1 Alta de ítem | inválida (cruce con productos): productId 9999 inexistente responde 400 "Product not found" y no crea línea', async () => {
    const cart = await Cart.create({ userId: 1 });
    const res = await request(app).post(`/api/carts/${cart.id}/items`).send({ productId: 9999, quantity: 1 });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Product not found' });
    expect(await CartItem.count()).toBe(0);
  });

  // IA: caso propuesto por el modelo (tests/modelo-original); revisado por el grupo.
  it('R2 Alta repetida | válida: ya hay 2 y se agregan 3 deja una sola línea con quantity 5', async () => {
    const cart = await Cart.create({ userId: 1 });
    const p = await mkProduct();
    await CartService.addItemToCart(cart.id, p.id, 2);
    await CartService.addItemToCart(cart.id, p.id, 3);
    const rows = await CartItem.findAll({ where: { cartId: cart.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].quantity).toBe(5);
  });

  // IA: caso propuesto por el modelo (tests/modelo-original); revisado por el grupo.
  it('R2 Alta repetida | inválida: ya hay 2 y se agregan 4 (suma 6 > 5) lanza "Not enough inventory available" y la línea sigue en 2', async () => {
    const cart = await Cart.create({ userId: 1 });
    const p = await mkProduct();
    await CartService.addItemToCart(cart.id, p.id, 2);
    await expect(CartService.addItemToCart(cart.id, p.id, 4)).rejects.toThrow('Not enough inventory available');
    const row = await CartItem.findOne({ where: { cartId: cart.id } });
    expect(row.quantity).toBe(2);
  });

  // IA: caso añadido en la revisión del grupo con asistencia del modelo (no estaba en el archivo original).
  it('Alta de carrito | válida: POST /api/carts/3 responde 201 con userId 3 y guarda la fila', async () => {
    const res = await request(app).post('/api/carts/3');
    expect(res.status).toBe(201);
    expect(Number(res.body.userId)).toBe(3);
    expect(Number((await Cart.findByPk(res.body.id)).userId)).toBe(3);
  });

  // IA: caso añadido en la revisión del grupo con asistencia del modelo (no estaba en el archivo original).
  it('R2/R4 Aislamiento | válida: dos carritos con el mismo producto (A: 2, B: 3) no se mezclan al agregar ni al consultar', async () => {
    const a = await Cart.create({ userId: 1 });
    const b = await Cart.create({ userId: 2 });
    const p = await mkProduct({ inventory: 10 });
    await CartService.addItemToCart(a.id, p.id, 2);
    await CartService.addItemToCart(b.id, p.id, 3);
    expect((await CartItem.findOne({ where: { cartId: a.id } })).quantity).toBe(2);
    expect((await CartItem.findOne({ where: { cartId: b.id } })).quantity).toBe(3);
    const res = await request(app).get(`/api/carts/${a.id}/items`);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].quantity).toBe(2);
  });
});

describe('Consulta de carrito y totales', () => {
  // IA: caso propuesto por el modelo (tests/modelo-original); revisado por el grupo.
  it('R4 Total | válida: 2 x 10 (tax 0.1) + 1 x 20 (tax 0.5) da subtotal 40, impuesto 12, total 52 y líneas con sus montos', async () => {
    const cart = await Cart.create({ userId: 1 });
    const a = await mkProduct({ name: 'A', price: 10, taxRate: 0.1, inventory: 10 });
    const b = await mkProduct({ name: 'B', price: 20, taxRate: 0.5, inventory: 10 });
    await CartItem.create({ cartId: cart.id, productId: a.id, quantity: 2 });
    await CartItem.create({ cartId: cart.id, productId: b.id, quantity: 1 });
    const res = await request(app).get(`/api/carts/${cart.id}/items`);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(2);
    const lineaA = res.body.items.find((i) => i.productId === a.id);
    const lineaB = res.body.items.find((i) => i.productId === b.id);
    expect(lineaA.itemSubtotal).toBeCloseTo(20);
    expect(lineaA.itemTax).toBeCloseTo(2);
    expect(lineaB.itemSubtotal).toBeCloseTo(20);
    expect(lineaB.itemTax).toBeCloseTo(10);
    expect(res.body.summary.subtotal).toBeCloseTo(40);
    expect(res.body.summary.totalTax).toBeCloseTo(12);
    expect(res.body.summary.total).toBeCloseTo(52);
  });

  // IA: caso propuesto por el modelo (tests/modelo-original); revisado por el grupo.
  it('R4 Total | límite: carrito vacío devuelve items [] y totales 0', async () => {
    const cart = await Cart.create({ userId: 1 });
    const res = await request(app).get(`/api/carts/${cart.id}/items`);
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
    expect(res.body.summary).toEqual({ subtotal: 0, totalTax: 0, total: 0 });
  });

  // IA: caso propuesto por el modelo (tests/modelo-original); revisado por el grupo.
  it('R5 Consulta | inválida: carrito 9999 inexistente responde 404 "Cart doesn\'t exist"', async () => {
    const res = await request(app).get('/api/carts/9999/items');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Cart doesn't exist" });
  });

  // IA: caso propuesto por el modelo (tests/modelo-original); revisado por el grupo.
  it('R5 Consulta | inválida: id de carrito "abc" responde 400 "Cart ID should be a number"', async () => {
    const res = await request(app).get('/api/carts/abc/items');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Cart ID should be a number' });
  });
});

describe('Item pertenece al carrito de la URL', () => {
  // IA: caso propuesto por el modelo (tests/modelo-original); revisado por el grupo.
  it('R3 Pertenencia | inválida: PUT del ítem del carrito A por la URL del carrito B responde 400 "Item not found" y la cantidad sigue en 1', async () => {
    const a = await Cart.create({ userId: 1 });
    const b = await Cart.create({ userId: 2 });
    const p = await mkProduct();
    const item = await CartItem.create({ cartId: a.id, productId: p.id, quantity: 1 });
    const res = await request(app).put(`/api/carts/${b.id}/items/${item.id}`).send({ quantity: 4 });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Item not found' });
    expect((await CartItem.findByPk(item.id)).quantity).toBe(1);
  });

  // IA: caso propuesto por el modelo (tests/modelo-original); revisado por el grupo.
  it('R3 Pertenencia | inválida: DELETE del ítem del carrito A por la URL del carrito B responde 400 "Item not found" y la fila sigue en BD', async () => {
    const a = await Cart.create({ userId: 1 });
    const b = await Cart.create({ userId: 2 });
    const p = await mkProduct();
    const item = await CartItem.create({ cartId: a.id, productId: p.id, quantity: 1 });
    const res = await request(app).delete(`/api/carts/${b.id}/items/${item.id}`);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Item not found' });
    expect(await CartItem.findByPk(item.id)).not.toBeNull();
  });

  // IA: caso propuesto por el modelo (tests/modelo-original); revisado por el grupo.
  it('R3 Pertenencia | válida: DELETE por la URL del carrito correcto responde 204 y elimina la fila', async () => {
    const a = await Cart.create({ userId: 1 });
    const p = await mkProduct();
    const item = await CartItem.create({ cartId: a.id, productId: p.id, quantity: 1 });
    const res = await request(app).delete(`/api/carts/${a.id}/items/${item.id}`);
    expect(res.status).toBe(204);
    expect(await CartItem.findByPk(item.id)).toBeNull();
  });

  // IA: caso propuesto por el modelo (tests/modelo-original); revisado por el grupo.
  it('R6 Actualización | válida: PUT por la URL del carrito correcto cambia la cantidad de 1 a 4 en BD', async () => {
    const a = await Cart.create({ userId: 1 });
    const p = await mkProduct();
    const item = await CartItem.create({ cartId: a.id, productId: p.id, quantity: 1 });
    const res = await request(app).put(`/api/carts/${a.id}/items/${item.id}`).send({ quantity: 4 });
    expect(res.status).toBe(200);
    expect(res.body.quantity).toBe(4);
    expect((await CartItem.findByPk(item.id)).quantity).toBe(4);
  });

  // IA: caso añadido en la revisión del grupo con asistencia del modelo (no estaba en el archivo original).
  it('R6 Actualización | límite: PUT con cantidad 5 igual al inventario 5 responde 200 y deja quantity 5', async () => {
    const a = await Cart.create({ userId: 1 });
    const p = await mkProduct();
    const item = await CartItem.create({ cartId: a.id, productId: p.id, quantity: 2 });
    const res = await request(app).put(`/api/carts/${a.id}/items/${item.id}`).send({ quantity: 5 });
    expect(res.status).toBe(200);
    expect((await CartItem.findByPk(item.id)).quantity).toBe(5);
  });

  // IA: caso propuesto por el modelo (tests/modelo-original); revisado por el grupo.
  it('R1 Cantidad | inválida: PUT con cantidad 0 responde 400 "Quantity must be a positive integer" y la cantidad sigue en 2', async () => {
    const a = await Cart.create({ userId: 1 });
    const p = await mkProduct();
    const item = await CartItem.create({ cartId: a.id, productId: p.id, quantity: 2 });
    const res = await request(app).put(`/api/carts/${a.id}/items/${item.id}`).send({ quantity: 0 });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Quantity must be a positive integer' });
    expect((await CartItem.findByPk(item.id)).quantity).toBe(2);
  });

  // IA: caso propuesto por el modelo (tests/modelo-original); revisado por el grupo.
  it('R6 Actualización | límite (inválida): PUT con cantidad 6 sobre inventario 5 responde 400 "Not enough inventory available" y la cantidad sigue en 2', async () => {
    const a = await Cart.create({ userId: 1 });
    const p = await mkProduct();
    const item = await CartItem.create({ cartId: a.id, productId: p.id, quantity: 2 });
    const res = await request(app).put(`/api/carts/${a.id}/items/${item.id}`).send({ quantity: 6 });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Not enough inventory available' });
    expect((await CartItem.findByPk(item.id)).quantity).toBe(2);
  });
});
