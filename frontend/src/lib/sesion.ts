let cerrando = false;

// La API respondió 401: el token venció. Se cierra la sesión web y se lleva a iniciar sesión
// (una sola vez, aunque fallen varias llamadas al mismo tiempo). Solo actúa en el navegador.
export function sesionVencida() {
  if (typeof window === 'undefined' || cerrando) return;
  cerrando = true;
  void import('next-auth/react').then(({ signOut }) => signOut({ callbackUrl: '/login?expirada=1' }));
}
