'use client';
import { useCallback, useEffect, useState, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { getProducto, getVariantesPorProducto, getOpciones } from '@/lib/api';
import { useCarrito } from '@/context/carrito-context';
import BotonFavorito from '@/components/boton-favorito';
import { Gem, ArrowLeft, ShoppingBag, Package } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Caracteristica {
  id_opcion: number;
  valor: string;
}

interface Variante {
  id_variante: number;
  precio_venta: number | string;
  stock_disponible: number;
  // Unidades que otras clientas tienen reservadas en sus carritos
  stock_reservado?: number;
  caracteristicas?: Caracteristica[];
  imagenes?: string[];
}

interface Opcion {
  id_opcion: number;
  nombre: string;
  tipo_dato?: string;
  unidad?: string;
}

interface Producto {
  nombre: string;
  codigo_sku?: string;
  descripcion?: string;
  imagenes?: string[];
}

export default function ProductoPage() {
  const { id } = useParams();
  const router = useRouter();
  const { status } = useSession();
  const { agregarItem, carrito, setAbierto: abrirCarrito } = useCarrito();

  const [producto, setProducto] = useState<Producto | null>(null);
  const [variantes, setVariantes] = useState<Variante[]>([]);
  const [varianteSeleccionada, setVarianteSeleccionada] = useState<Variante | null>(null);
  const [seleccion, setSeleccion] = useState<Record<number, string>>({});
  const [opciones, setOpciones] = useState<Opcion[]>([]);
    // null = todavía no tocó la cantidad: se parte de la que ya tiene en el carrito (o 1)
  const [cantidadElegida, setCantidadElegida] = useState<number | null>(null);
  const [agregando, setAgregando] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [requiereLogin, setRequiereLogin] = useState(false);
  const [imagenSeleccionada, setImagenSeleccionada] = useState(0);
  // El stock libre cambia cuando otras clientas reservan o liberan: se vuelve a pedir
  // cada tanto y al volver a la pestaña, conservando la variante elegida.
  const refrescarVariantes = useCallback(async () => {
    if (!id) return;
    const data = await getVariantesPorProducto(Number(id));
    if (!Array.isArray(data)) return;
    setVariantes(data);
    setVarianteSeleccionada((prev) => (prev ? (data.find((v: Variante) => v.id_variante === prev.id_variante) ?? prev) : prev));
  }, [id]);

  useEffect(() => {
    const cada = setInterval(() => {
      if (document.visibilityState === 'visible') refrescarVariantes().catch(() => {});
    }, 15000);
    const alVolver = () => {
      if (document.visibilityState === 'visible') refrescarVariantes().catch(() => {});
    };
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      clearInterval(cada);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [refrescarVariantes]);

  useEffect(() => {
    if (id) {
      getProducto(Number(id)).then(setProducto);
      getOpciones().then(setOpciones);
      getVariantesPorProducto(Number(id)).then((data) => {
        setVariantes(data);
        if (data.length > 0) {
          setVarianteSeleccionada(data[0]);
          const inicial: Record<number, string> = {};
          data[0].caracteristicas?.forEach((c: Caracteristica) => {
            // Si una variante guardada tiene más de una característica de la misma opción, se parte de la primera
            if (!(c.id_opcion in inicial)) inicial[c.id_opcion] = c.valor;
          });
          setSeleccion(inicial);
        }
      });
    }
  }, [id]);

   const enCarrito: number | undefined = (carrito?.items ?? []).find(
    (i: { id_variante: number; cantidad: number }) => i.id_variante === varianteSeleccionada?.id_variante,
  )?.cantidad;
  // Stock libre: el real menos lo que reservaron otras clientas. Lo que está en mi
  // propio carrito ya figura como reservado, así que se suma de vuelta mientras la reserva siga vigente.
  const miReservaVigente = !!carrito?.reservado_hasta && new Date(carrito.reservado_hasta).getTime() > Date.now();
  const stockDisponible = Math.max(
    0,
    (varianteSeleccionada?.stock_disponible ?? 0) -
      (varianteSeleccionada?.stock_reservado ?? 0) +
      (miReservaVigente ? (enCarrito ?? 0) : 0),
  );
  const sinStock = !!varianteSeleccionada && stockDisponible <= 0;
  const otrasReservan = Math.max(
    0,
    (varianteSeleccionada?.stock_reservado ?? 0) - (miReservaVigente ? (enCarrito ?? 0) : 0),
  );
  // Nunca se muestra más cantidad que el stock disponible
  const cantidad = Math.max(1, Math.min(cantidadElegida ?? enCarrito ?? 1, stockDisponible || 1));
  const sinCambios = enCarrito !== undefined && cantidad === enCarrito;
  const gruposOpciones = useMemo(() => {
    const mapa: Record<number, Set<string>> = {};
    variantes.forEach((v: Variante) => {
      v.caracteristicas?.forEach((c: Caracteristica) => {
        if (!mapa[c.id_opcion]) mapa[c.id_opcion] = new Set();
        mapa[c.id_opcion].add(c.valor);
      });
    });
         return Object.entries(mapa).map(([id_opcion, valores]) => {
      const opcion = opciones.find((o: Opcion) => o.id_opcion === Number(id_opcion));
      return {
        id_opcion: Number(id_opcion),
        nombre: opcion?.nombre || `Opción ${id_opcion}`,
        // Solo las opciones numéricas tienen unidad (ej: cm)
        unidad: opcion?.tipo_dato === 'numero' ? (opcion.unidad as string) : '',
        valores: Array.from(valores),
      };
    });
  }, [variantes, opciones]);

  function buscarVariante(sel: Record<number, string>) {
    return variantes.find((v: Variante) => {
      // Valores de la variante agrupados por opción (normalmente uno solo por opción)
      const porOpcion = new Map<number, string[]>();
      (v.caracteristicas || []).forEach((c: Caracteristica) => {
        porOpcion.set(c.id_opcion, [...(porOpcion.get(c.id_opcion) || []), c.valor]);
      });
      if (porOpcion.size !== Object.keys(sel).length) return false;
      return [...porOpcion].every(([id_opcion, valores]) => valores.includes(sel[id_opcion]));
    });
  }

  function handleSeleccionarOpcion(id_opcion: number, valor: string) {
    const nuevaSeleccion = { ...seleccion, [id_opcion]: valor };
    setSeleccion(nuevaSeleccion);
    const encontrada = buscarVariante(nuevaSeleccion);
    setVarianteSeleccionada(encontrada || null);
    setCantidadElegida(null);
    setImagenSeleccionada(0);
  }

  async function handleAgregarAlCarrito() {
    if (!varianteSeleccionada) return;

    if (status !== 'authenticated') {
      setMensaje('Iniciá sesión para agregar productos al carrito.');
      setRequiereLogin(true);
      return;
    }

    setAgregando(true);
    setMensaje('');
    setRequiereLogin(false);
    try {
          await agregarItem(varianteSeleccionada.id_variante, cantidad);
      setMensaje(enCarrito ? '¡Cantidad actualizada en el carrito!' : '¡Producto agregado al carrito!');
      setCantidadElegida(null);
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'NO_AUTENTICADO') {
        setMensaje('Iniciá sesión para agregar productos al carrito.');
        setRequiereLogin(true);
      } else if (err instanceof Error && err.message && err.message !== 'ERROR_SERVIDOR') {
        // Motivo que informa el servidor, por ejemplo unidades reservadas por otras clientas
        setMensaje(err.message);
        setCantidadElegida(null);
        refrescarVariantes().catch(() => {});
      } else {
        setMensaje('Error al agregar el producto. Intentá de nuevo.');
      }
    }
    setAgregando(false);
  }

  if (!producto) return (
    <div className="min-h-screen flex items-center justify-center bg-stone-50">
      <p className="text-stone-400">Cargando producto...</p>
    </div>
  );

  // Si la variante seleccionada tiene sus propias imágenes, se usan esas.
  // Si no tiene, se cae de vuelta a las imágenes generales del producto.
 const imagenesVariante = (varianteSeleccionada?.imagenes || []).filter(Boolean);
const imagenes: string[] =
  imagenesVariante.length > 0 ? imagenesVariante : (producto.imagenes || []).filter(Boolean);
  const imagenPrincipal = imagenes[imagenSeleccionada];

  return (
    <div className="min-h-screen bg-stone-50">

      {/* Navbar simple */}
      <nav className="bg-white border-b border-stone-200 px-8 py-4">
        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 text-stone-600 hover:text-cocoa-taupe transition-colors text-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver al catálogo
        </button>
      </nav>

      <div className="max-w-5xl mx-auto px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-12">

          {/* Imagen del producto + galería */}
          <div className="flex flex-col gap-3">
            <div className="bg-gradient-to-br from-stone-100 to-milk rounded-2xl flex items-center justify-center h-96 overflow-hidden">
              {imagenPrincipal ? (
                <img src={imagenPrincipal} alt={producto.nombre} className="w-full h-full object-cover" />
              ) : (
                <Gem className="w-24 h-24 text-dusty-rose opacity-60" />
              )}
            </div>

            {imagenes.length > 1 && (
              <div className="flex gap-2">
                {imagenes.map((url, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setImagenSeleccionada(i)}
                    className={`w-16 h-16 rounded-lg overflow-hidden border-2 transition-colors flex-shrink-0 ${
                      i === imagenSeleccionada ? 'border-cocoa-taupe' : 'border-transparent hover:border-stone-300'
                    }`}
                  >
                    <img src={url} alt={`${producto.nombre} - miniatura ${i + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Info del producto */}
          <div className="flex flex-col gap-6">
            <div>
              <p className="text-xs text-cocoa-taupe font-mono mb-2">{producto.codigo_sku}</p>
              <div className="mb-3 flex items-start justify-between gap-4">
                <h1 className="text-3xl font-serif text-stone-800">{producto.nombre}</h1>
                <BotonFavorito idProducto={Number(id)} className="shrink-0 border border-stone-200" />
              </div>
              <p className="text-stone-500 leading-relaxed">{producto.descripcion}</p>
            </div>

            {/* Selectores agrupados por tipo de opción */}
            {gruposOpciones.map((grupo) => (
              <div key={grupo.id_opcion}>
                <p className="text-sm font-medium text-stone-700 mb-3">{grupo.nombre}:</p>
                <div className="flex flex-wrap gap-2">
                  {grupo.valores.map((valor) => {
                    const isSelected = seleccion[grupo.id_opcion] === valor;
                    return (
                      <button
                        key={valor}
                        type="button"
                        onClick={() => handleSeleccionarOpcion(grupo.id_opcion, valor)}
                        className={`px-4 py-2 rounded-lg border text-sm transition-all ${
                          isSelected
                            ? 'bg-cocoa-taupe text-white border-cocoa-taupe'
                            : 'bg-white text-stone-700 border-stone-300 hover:border-dusty-rose'
                        }`}
                      >
                        {valor}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Precio y stock, o aviso de combinación no disponible */}
            {varianteSeleccionada ? (
              <div className="bg-white rounded-xl p-4 border border-stone-200">
                <div className="flex justify-between items-center">
                  <span className="text-2xl font-semibold text-stone-800">
                    ${Number(varianteSeleccionada.precio_venta).toLocaleString('es-AR')}
                  </span>
                  <div className="flex items-center gap-2 text-sm text-stone-500">
                    <Package className="w-4 h-4" />
                    <span>Stock: {stockDisponible}</span>
                  </div>
                </div>
                {otrasReservan > 0 && (
                  <p className="mt-2 text-xs text-stone-500">
                    {otrasReservan === 1 ? 'Hay 1 unidad reservada' : `Hay ${otrasReservan} unidades reservadas`} por otras
                    clientas. Si no completan la compra, vuelven a estar disponibles.
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-stone-500 italic">
                Esta combinación no está disponible.
              </p>
            )}

            {/* Control de cantidad */}
            {sinStock ? (
              <p className="text-sm font-medium text-red-600">Sin stock por el momento</p>
            ) : (
              <div className="flex items-center gap-4">
                <p className="text-sm font-medium text-stone-700">Cantidad:</p>
                <div className="flex items-center border border-stone-300 rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setCantidadElegida(Math.max(1, cantidad - 1))}
                    disabled={cantidad <= 1}
                    className="px-3 py-2 text-stone-600 hover:bg-stone-100 transition-colors disabled:opacity-40"
                  >−</button>
                  <span className="px-4 py-2 text-stone-800 font-medium min-w-8 text-center">{cantidad}</span>
                  <button
                    type="button"
                    onClick={() => setCantidadElegida(Math.min(stockDisponible, cantidad + 1))}
                    disabled={!varianteSeleccionada || cantidad >= stockDisponible}
                    className="px-3 py-2 text-stone-600 hover:bg-stone-100 transition-colors disabled:opacity-40"
                  >+</button>
                </div>
                {enCarrito !== undefined && (
                  <span className="text-xs text-stone-500">Ya tenés {enCarrito} en el carrito</span>
                )}
              </div>
            )}

            {/* Botón agregar al carrito: si no cambió la cantidad, permite volver al carrito */}
            <Button
              onClick={sinCambios ? () => abrirCarrito(true) : handleAgregarAlCarrito}
              disabled={agregando || !varianteSeleccionada || sinStock}
              className="w-full bg-cocoa-taupe hover:bg-espresso-brown text-white py-3 rounded-full flex items-center justify-center gap-2"
            >
              <ShoppingBag className="w-4 h-4" />
              {sinStock && 'Sin stock'}
              {!sinStock && agregando && 'Guardando...'}
              {!sinStock && !agregando && sinCambios && 'Volver al carrito'}
              {!sinStock && !agregando && !sinCambios && enCarrito !== undefined && 'Actualizar cantidad'}
              {!sinStock && !agregando && enCarrito === undefined && 'Agregar al carrito'}
            </Button>

            {/* Mensaje de confirmación */}
            {mensaje && (
              <p className={`text-sm text-center ${
                mensaje.includes('Error') || requiereLogin ? 'text-red-500' : 'text-green-600'
              }`}>
                {mensaje}
                {requiereLogin && (
                  <>
                    {' '}
                    <button
                      onClick={() => router.push('/login')}
                      className="underline font-medium"
                    >
                      Ir a login
                    </button>
                  </>
                )}
              </p>
            )}

          </div>
        </div>
      </div>
    </div>
  );
}