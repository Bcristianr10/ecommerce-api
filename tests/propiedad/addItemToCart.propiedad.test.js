// A3, apartado 7 (propiedad): addItemToCart(cartId, productId, quantity) frente a la regla del README
// "Alta de un ítem": se agrega solo si quantity es un entero > 0 y la cantidad resultante (sumada a la
// que ya hay en el carrito) no supera el inventario. Modelos mockeados, como en tests/services.
//
// Generador: PRNG mulberry32 con semilla fija (SEMILLA), así la corrida es reproducible. Produce
//   inventario  entero en [1, 50]
//   previo      0 (sin línea) o entero en [1, inventario] (línea ya en el carrito)
//   quantity    mezcla de enteros en [-50, 120], el 0, y decimales (x.5)
// Oráculo: se calcula desde la regla, no desde el código del servicio:
//   válida   <=> Number.isInteger(q) && q > 0 && previo + q <= inventario
//   si es válida   -> la línea queda con previo + q (create con q si no había línea; save si la había)
//   si no es válida -> lanza el error exacto ("Quantity must be a positive integer" si q no es entero > 0,
//                      si no "Not enough inventory available") y no se crea ni se guarda nada.
// Redactado con asistencia de IA (Claude); caso propuesto por el modelo (// IA:).

jest.mock('../../models/cart', () => ({ create: jest.fn(), findByPk: jest.fn() }));
jest.mock('../../models/cartItem', () => ({
  findOne: jest.fn(),
  findAll: jest.fn(),
  create: jest.fn(),
  findByPk: jest.fn()
}));
jest.mock('../../models/product', () => ({ findByPk: jest.fn() }));

const CartService = require('../../services/cartService');
const CartItem = require('../../models/cartItem');
const Product = require('../../models/product');

const SEMILLA = 20261130;
const ENTRADAS = 500;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generar() {
  const rnd = mulberry32(SEMILLA);
  const entero = (min, max) => min + Math.floor(rnd() * (max - min + 1));
  const casos = [];
  for (let i = 0; i < ENTRADAS; i++) {
    const inventario = entero(1, 50);
    const previo = rnd() < 0.4 ? 0 : entero(1, inventario);
    const tipo = rnd();
    let quantity;
    if (tipo < 0.7) quantity = entero(-50, 120);
    else if (tipo < 0.8) quantity = 0;
    else quantity = entero(-50, 120) + 0.5;
    casos.push({ inventario, previo, quantity });
  }
  return casos;
}

const esValida = ({ inventario, previo, quantity }) =>
  Number.isInteger(quantity) && quantity > 0 && previo + quantity <= inventario;

const errorEsperado = ({ quantity }) =>
  !Number.isInteger(quantity) || quantity <= 0
    ? 'Quantity must be a positive integer'
    : 'Not enough inventory available';

describe('Propiedad: addItemToCart frente a la regla de alta de ítem', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  // IA: propiedad propuesta por el modelo; recorre 500 entradas que las pruebas de A1 no eligieron a mano.
  it(`Alta de ítem | ${ENTRADAS} entradas con semilla ${SEMILLA}: se agrega solo si quantity es entero > 0 y la suma no supera el inventario; si no, error exacto y sin escrituras`, async () => {
    const casos = generar();
    let validas = 0;

    for (const caso of casos) {
      jest.resetAllMocks();
      const linea = caso.previo > 0 ? { quantity: caso.previo, save: jest.fn() } : null;
      Product.findByPk.mockResolvedValue({ id: 1, inventory: caso.inventario });
      CartItem.findOne.mockResolvedValue(linea);
      CartItem.create.mockResolvedValue({ cartId: 1, productId: 1, quantity: caso.quantity });
      const contexto = JSON.stringify(caso);

      if (esValida(caso)) {
        validas++;
        const resultado = await CartService.addItemToCart(1, 1, caso.quantity);
        if (linea) {
          expect({ caso: contexto, quantity: resultado.quantity }).toEqual({ caso: contexto, quantity: caso.previo + caso.quantity });
          expect(linea.save).toHaveBeenCalledTimes(1);
          expect(CartItem.create).not.toHaveBeenCalled();
        } else {
          expect(CartItem.create).toHaveBeenCalledWith({ cartId: 1, productId: 1, quantity: caso.quantity });
        }
      } else {
        await expect(CartService.addItemToCart(1, 1, caso.quantity)).rejects.toThrow(
          new Error(errorEsperado(caso))
        );
        expect(CartItem.create).not.toHaveBeenCalled();
        if (linea) {
          expect(linea.quantity).toBe(caso.previo);
          expect(linea.save).not.toHaveBeenCalled();
        }
      }
    }

    // La muestra tiene que ejercitar los dos lados de la regla, no solo uno.
    expect(validas).toBeGreaterThan(20);
    expect(ENTRADAS - validas).toBeGreaterThan(20);
  });

  // IA: insumo concreto de la propiedad, para citarlo en el informe.
  it('Alta de ítem | insumo concreto: inventario 10, ya hay 6 y quantity 5 (suma 11) lanza "Not enough inventory available" y la línea sigue en 6', async () => {
    const linea = { quantity: 6, save: jest.fn() };
    Product.findByPk.mockResolvedValue({ id: 1, inventory: 10 });
    CartItem.findOne.mockResolvedValue(linea);

    await expect(CartService.addItemToCart(1, 1, 5)).rejects.toThrow(new Error('Not enough inventory available'));

    expect(linea.quantity).toBe(6);
    expect(linea.save).not.toHaveBeenCalled();
  });
});
