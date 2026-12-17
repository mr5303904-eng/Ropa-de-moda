// Control Ropa - servidor (Google Apps Script)
const HOJAS = {
  Productos: ['id','sku','nombre','categoria','precio','creado','usuario'],
  Variantes: ['id','productoId','talla','color'],
  Lotes: ['id','fecha','proveedor','varianteId','cantidad','costo','disponible','estado','usuario'],
  Ventas: ['id','fecha','varianteId','cantidad','precio','costoTotal','ganancia','cliente','canal','pago','usuario']
};

// Ejecuta una vez desde el editor para crear las hojas
function instalar() {
  const libro = SpreadsheetApp.getActive();
  Object.keys(HOJAS).forEach(n => {
    if (!libro.getSheetByName(n)) libro.insertSheet(n).appendRow(HOJAS[n]);
  });
}

function doPost(e) {
  const candado = LockService.getScriptLock();
  let bloqueado = false;
  try {
    const p = JSON.parse(e.postData.contents);
    const usuario = autenticar(p.usuario, p.clave);
    candado.waitLock(20000);
    bloqueado = true;
    const acciones = { datos: leerTodo, producto: crearProducto, compra: crearCompra, recibir: recibir, venta: vender };
    if (!acciones.hasOwnProperty(p.accion)) throw new Error('Acción desconocida');
    const resultado = acciones[p.accion](p.datos || {}, usuario);
    SpreadsheetApp.flush();
    return responder({ ok: true, resultado: resultado });
  } catch (err) {
    return responder({ ok: false, error: err.message });
  } finally {
    if (bloqueado) candado.releaseLock();
  }
}

function responder(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Las claves se guardan en Propiedades del script: CLAVE_<usuario>
function autenticar(usuario, clave) {
  const real = PropertiesService.getScriptProperties().getProperty('CLAVE_' + usuario);
  if (!real || real !== clave) throw new Error('Usuario o clave incorrectos');
  return usuario;
}

function hoja(n) { return SpreadsheetApp.getActive().getSheetByName(n); }

function leer(n) {
  const filas = hoja(n).getDataRange().getValues();
  const cab = filas.shift();
  return filas.map((f, i) => {
    const o = { _fila: i + 2 };
    cab.forEach((c, j) => o[c] = f[j]);
    return o;
  });
}

// Evita que un texto se interprete como fórmula
function limpio(v) { return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v; }

function agregar(n, o) { hoja(n).appendRow(HOJAS[n].map(c => limpio(o[c] === undefined ? '' : o[c]))); }

function cambiar(n, fila, campo, valor) { hoja(n).getRange(fila, HOJAS[n].indexOf(campo) + 1).setValue(valor); }

function texto(v, nombre) {
  const t = String(v || '').trim();
  if (!t) throw new Error('Falta: ' + nombre);
  return t;
}

function numero(v, nombre, entero) {
  const n = Number(v);
  if (v === '' || !isFinite(n) || n < 0 || (entero && (!Number.isInteger(n) || n === 0))) throw new Error('Valor inválido: ' + nombre);
  return n;
}

function existe(n, id) {
  const o = leer(n).find(x => x.id === id);
  if (!o) throw new Error('No se encontró el registro en ' + n);
  return o;
}

function leerTodo() {
  const r = {};
  Object.keys(HOJAS).forEach(n => r[n] = leer(n));
  return r;
}

function crearProducto(d, usuario) {
  const nombre = texto(d.nombre, 'nombre'), categoria = texto(d.categoria, 'categoría');
  const precio = numero(d.precio, 'precio');
  const tallas = texto(d.tallas, 'tallas').split(',').map(s => s.trim()).filter(String);
  const colores = texto(d.colores, 'colores').split(',').map(s => s.trim()).filter(String);
  const id = Utilities.getUuid();
  const sku = 'CR-' + categoria.slice(0, 3).toUpperCase() + '-' + ('00000' + (leer('Productos').length + 1)).slice(-6);
  agregar('Productos', { id, sku, nombre, categoria, precio, creado: new Date(), usuario });
  tallas.forEach(talla => colores.forEach(color => agregar('Variantes', { id: Utilities.getUuid(), productoId: id, talla, color })));
  return sku;
}

// Cada compra es un lote; no suma inventario hasta recibirla
function crearCompra(d, usuario) {
  existe('Variantes', d.varianteId);
  agregar('Lotes', { id: Utilities.getUuid(), fecha: new Date(), proveedor: texto(d.proveedor, 'proveedor'), varianteId: d.varianteId,
    cantidad: numero(d.cantidad, 'cantidad', true), costo: numero(d.costo, 'costo'), disponible: 0, estado: 'pendiente', usuario });
}

function recibir(d) {
  const l = existe('Lotes', d.loteId);
  if (l.estado !== 'pendiente') throw new Error('Este lote ya fue recibido');
  // La fecha pasa a ser la de recepción: define el orden FIFO
  cambiar('Lotes', l._fila, 'fecha', new Date());
  cambiar('Lotes', l._fila, 'disponible', l.cantidad);
  cambiar('Lotes', l._fila, 'estado', 'recibido');
}

function vender(d, usuario) {
  existe('Variantes', d.varianteId);
  const cantidad = numero(d.cantidad, 'cantidad', true), precio = numero(d.precio, 'precio');
  const lotes = leer('Lotes').filter(l => l.varianteId === d.varianteId && l.estado === 'recibido' && l.disponible > 0)
    .sort((a, b) => new Date(a.fecha) - new Date(b.fecha) || a._fila - b._fila);
  if (lotes.reduce((s, l) => s + Number(l.disponible), 0) < cantidad) throw new Error('No hay existencias suficientes');
  let falta = cantidad, costoTotal = 0;
  lotes.forEach(l => {
    const toma = Math.min(falta, Number(l.disponible));
    if (!toma) return;
    cambiar('Lotes', l._fila, 'disponible', l.disponible - toma);
    costoTotal += toma * l.costo;
    falta -= toma;
  });
  const ganancia = cantidad * precio - costoTotal;
  agregar('Ventas', { id: Utilities.getUuid(), fecha: new Date(), varianteId: d.varianteId, cantidad, precio, costoTotal, ganancia,
    cliente: d.cliente || '', canal: d.canal, pago: d.pago, usuario });
  return { costoTotal, ganancia };
}
