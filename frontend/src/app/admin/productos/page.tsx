'use client';
import { useEffect, useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { getProductos, getSubcategorias, getCategorias, etiquetaSubcategoria } from '@/lib/api';
import { crearProducto, eliminarProducto } from '@/lib/admin-api';
import { Plus, Trash2, X, ChevronRight, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import ConfirmDialog from '@/components/confirm-dialog';

// Para buscar sin importar mayúsculas ni tildes ("Pulsera" encuentra "pulsera" y "PÚLSERA")
const normalizar = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export default function AdminProductosListaPage() {
  const { data: session } = useSession();
  const token = (session as any)?.access_token;
  const router = useRouter();

  const [productos, setProductos] = useState<any[]>([]);
  const [subcategorias, setSubcategorias] = useState<any[]>([]);
  const [categorias, setCategorias] = useState<any[]>([]);
  const [cargando, setCargando] = useState(true);

  const [mostrarForm, setMostrarForm] = useState(false);
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [idSubcategoria, setIdSubcategoria] = useState<string>('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const [confirmando, setConfirmando] = useState<any>(null);

  // Filtros de la lista
  const [busqueda, setBusqueda] = useState('');
  const [filtroCategoria, setFiltroCategoria] = useState('');
  const [filtroSubcategoria, setFiltroSubcategoria] = useState('');

  async function cargar() {
    setCargando(true);
    const [prods, subs, cats] = await Promise.all([getProductos(), getSubcategorias(), getCategorias()]);
    setProductos(prods);
    setSubcategorias(subs);
    setCategorias(cats);
    setCargando(false);
  }

  useEffect(() => {
    cargar();
  }, []);

  function nombreSubcategoria(id_subcategoria: number) {
    return etiquetaSubcategoria(
      subcategorias.find((s: any) => s.id_subcategoria === id_subcategoria),
      categorias,
    );
  }

  // Subcategorías que se ofrecen en el filtro: solo las de la categoría elegida
  const subcategoriasDelFiltro = useMemo(
    () =>
      filtroCategoria
        ? subcategorias.filter((s: any) => String(s.id_categoria) === filtroCategoria)
        : subcategorias,
    [subcategorias, filtroCategoria],
  );

  const productosFiltrados = useMemo(() => {
    const q = normalizar(busqueda);
    const categoriaDeSub = new Map<number, number>(
      subcategorias.map((s: any) => [s.id_subcategoria, s.id_categoria]),
    );
    return productos.filter((p: any) => {
      if (q && !normalizar(`${p.nombre} ${p.codigo_sku ?? ''}`).includes(q)) return false;
      if (filtroSubcategoria && String(p.id_subcategoria) !== filtroSubcategoria) return false;
      if (filtroCategoria && String(categoriaDeSub.get(p.id_subcategoria)) !== filtroCategoria) return false;
      return true;
    });
  }, [productos, subcategorias, busqueda, filtroCategoria, filtroSubcategoria]);

  const hayFiltros = !!(busqueda || filtroCategoria || filtroSubcategoria);

  function limpiarFiltros() {
    setBusqueda('');
    setFiltroCategoria('');
    setFiltroSubcategoria('');
  }

  function abrirCrear() {
    setNombre('');
    setDescripcion('');
    setIdSubcategoria(subcategorias[0] ? String(subcategorias[0].id_subcategoria) : '');
    setError('');
    setMostrarForm(true);
  }

  async function handleGuardar() {
    if (!nombre.trim() || !idSubcategoria) {
      setError('Nombre y subcategoría son obligatorios');
      return;
    }
    setGuardando(true);
    setError('');
    try {
      const nuevoProducto = await crearProducto(token, {
        nombre,
        descripcion,
        id_subcategoria: Number(idSubcategoria),
      });
      setMostrarForm(false);
      router.push(`/admin/productos/${nuevoProducto.id_producto}`);
    } catch (err: any) {
      setError(err.message || 'Error al crear el producto');
      setGuardando(false);
    }
  }

  function pedirEliminar(producto: any) {
    setConfirmando(producto);
  }

  async function confirmarEliminacion() {
    if (!confirmando) return;
    try {
      await eliminarProducto(token, confirmando.id_producto);
      await cargar();
    } catch (err: any) {
      alert(err.message || 'Error al eliminar el producto');
    }
    setConfirmando(null);
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-serif text-stone-800">Productos</h1>
        <Button
          onClick={abrirCrear}
          className="bg-cocoa-taupe hover:bg-espresso-brown text-white rounded-full flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Nuevo producto
        </Button>
      </div>

      {mostrarForm && (
        <div className="bg-white border border-stone-200 rounded-xl p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-medium text-stone-800">Nuevo producto</h2>
            <button onClick={() => setMostrarForm(false)}>
              <X className="w-4 h-4 text-stone-400 hover:text-stone-700" />
            </button>
          </div>
          <div className="flex flex-col gap-3">
            <div>
              <label className="text-sm text-stone-600 mb-1 block">Nombre</label>
              <Input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: Anillo Solitario" />
            </div>
            <div>
              <label className="text-sm text-stone-600 mb-1 block">Descripción</label>
              <Input value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="Opcional" />
            </div>
            <div>
              <label className="text-sm text-stone-600 mb-1 block">Subcategoría</label>
              <select
                value={idSubcategoria}
                onChange={(e) => setIdSubcategoria(e.target.value)}
                className="w-full border border-stone-300 rounded-md px-3 py-2 text-sm text-stone-700"
              >
                {subcategorias.map((s: any) => (
                  <option key={s.id_subcategoria} value={s.id_subcategoria}>
                    {etiquetaSubcategoria(s, categorias)}
                  </option>
                ))}
              </select>
            </div>
            {error && <p className="text-sm text-red-500">{error}</p>}
            <div className="flex gap-2 mt-2">
              <Button
                onClick={handleGuardar}
                disabled={guardando}
                className="bg-cocoa-taupe hover:bg-espresso-brown text-white rounded-full"
              >
                {guardando ? 'Creando...' : 'Guardar'}
              </Button>
              <Button onClick={() => setMostrarForm(false)} variant="outline" className="rounded-full">
                Cancelar
              </Button>
            </div>
          </div>
        </div>
      )}

      {cargando ? (
        <p className="text-stone-400">Cargando...</p>
      ) : productos.length === 0 ? (
        <p className="text-stone-400">No hay productos cargados.</p>
      ) : (
        <>
        <div className="flex flex-wrap items-center gap-3 mb-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por nombre o SKU"
              aria-label="Buscar producto"
              className="pl-9"
            />
          </div>
          <select
            value={filtroCategoria}
            onChange={(e) => {
              setFiltroCategoria(e.target.value);
              setFiltroSubcategoria('');
            }}
            aria-label="Filtrar por categoría"
            className="h-9 rounded-md border border-stone-300 bg-white px-3 text-sm text-stone-700"
          >
            <option value="">Todas las categorías</option>
            {categorias.map((c: any) => (
              <option key={c.id_categoria} value={c.id_categoria}>
                {c.nombre}
              </option>
            ))}
          </select>
          <select
            value={filtroSubcategoria}
            onChange={(e) => setFiltroSubcategoria(e.target.value)}
            aria-label="Filtrar por subcategoría"
            className="h-9 rounded-md border border-stone-300 bg-white px-3 text-sm text-stone-700"
          >
            <option value="">Todas las subcategorías</option>
            {subcategoriasDelFiltro.map((s: any) => (
              <option key={s.id_subcategoria} value={s.id_subcategoria}>
                {filtroCategoria ? s.nombre : etiquetaSubcategoria(s, categorias)}
              </option>
            ))}
          </select>
          {hayFiltros && (
            <button type="button" onClick={limpiarFiltros} className="text-sm text-cocoa-taupe underline">
              Limpiar filtros
            </button>
          )}
        </div>
        <p className="text-xs text-stone-500 mb-3 ml-0.5">
          Mostrando {productosFiltrados.length} de {productos.length} productos
        </p>
        {productosFiltrados.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-xl p-8 text-center">
            <p className="text-stone-500 mb-3">Ningún producto coincide con la búsqueda.</p>
            <button type="button" onClick={limpiarFiltros} className="text-sm text-cocoa-taupe underline">
              Limpiar filtros
            </button>
          </div>
        ) : (
        <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-stone-50 text-stone-500 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">SKU</th>
                <th className="px-4 py-3 font-medium">Nombre</th>
                <th className="px-4 py-3 font-medium">Subcategoría</th>
                <th className="px-4 py-3 font-medium w-20">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {productosFiltrados.map((p: any) => (
                <tr key={p.id_producto} className="border-t border-stone-100">
                  <td className="px-4 py-3 font-mono text-xs text-stone-500">{p.codigo_sku}</td>
                  <td className="px-4 py-3 text-stone-800">{p.nombre}</td>
                  <td className="px-4 py-3 text-stone-500">{nombreSubcategoria(p.id_subcategoria)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Link
                        href={`/admin/productos/${p.id_producto}`}
                        className="text-stone-400 hover:text-cocoa-taupe"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </Link>
                      <button onClick={() => pedirEliminar(p)} className="text-stone-400 hover:text-red-500">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
        </>
      )}

      <ConfirmDialog
        abierto={!!confirmando}
        titulo="Eliminar producto"
        mensaje={`¿Eliminar el producto "${confirmando?.nombre}"? También se ocultarán sus variantes.`}
        onConfirmar={confirmarEliminacion}
        onCancelar={() => setConfirmando(null)}
      />
    </div>
  );
}