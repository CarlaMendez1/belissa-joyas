'use client';
import { useEffect } from 'react';
import { SessionProvider, useSession } from 'next-auth/react';
import { sesionVencida } from '@/lib/sesion';
import { CarritoProvider } from '@/context/carrito-context';
import { FavoritosProvider } from '@/context/favoritos-context';
import CarritoSidebar from '@/components/carrito-sidebar';

// Cierra la sesión web cuando se cumple su vencimiento (24 h clientes, 8 h administración),
// aunque la persona no toque nada: así no queda una pantalla "logueada" con el token vencido.
function VigilanteDeSesion() {
  const { data: session } = useSession();
  const expira = (session as any)?.expira as number | undefined;
  const vencida = (session as any)?.error === 'SesionExpirada';

  useEffect(() => {
    if (vencida) {
      sesionVencida();
      return;
    }
    if (!expira) return;
    // setTimeout admite hasta ~24,8 días: alcanza para 24 h
    const espera = Math.max(expira - Date.now(), 0);
    const id = setTimeout(sesionVencida, espera);
    return () => clearTimeout(id);
  }, [expira, vencida]);

  return null;
}

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <VigilanteDeSesion />
      <CarritoProvider>
        <FavoritosProvider>
          {children}
          <CarritoSidebar />
        </FavoritosProvider>
      </CarritoProvider>
    </SessionProvider>
  );
}