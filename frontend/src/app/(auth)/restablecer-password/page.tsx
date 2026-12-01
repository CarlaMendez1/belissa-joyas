'use client';

import { useEffect, useState } from 'react';
import { Gem, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export default function RestablecerPasswordPage() {
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [listo, setListo] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get('token') ?? '');
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    const password = String(datos.get('password') ?? '');
    if (password.length < 6) return setError('La contraseña debe tener al menos 6 caracteres.');
    if (password !== datos.get('confirmar')) return setError('Las contraseñas no coinciden.');

    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API}/auth/restablecer-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const cuerpo = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = Array.isArray(cuerpo.message) ? cuerpo.message[0] : cuerpo.message;
        throw new Error(msg || 'No pudimos actualizar la contraseña.');
      }
      setListo(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-stone-50 px-4">
      <Card className="w-full max-w-md border-border/60 shadow-xl shadow-primary/5">
        <CardHeader className="items-center space-y-3 text-center">
          <div className="flex size-14 items-center justify-center rounded-full bg-primary/15 text-primary ring-1 ring-primary/30">
            <Gem className="size-7" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <CardTitle className="font-serif text-3xl font-medium tracking-tight">Nueva contraseña</CardTitle>
            <CardDescription className="text-pretty">Elegí una contraseña nueva para tu cuenta</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {listo ? (
            <div className="space-y-4 text-center">
              <p className="text-sm text-muted-foreground">Tu contraseña se actualizó. Ya podés iniciar sesión.</p>
              <Button asChild className="w-full" style={{ backgroundColor: '#574949' }}>
                <a href="/login">Iniciar sesión</a>
              </Button>
            </div>
          ) : !token ? (
            <p className="text-center text-sm text-red-500">
              El enlace no es válido. <a href="/olvide-password" className="underline">Pedí uno nuevo</a>.
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {(['password', 'confirmar'] as const).map((campo) => (
                <div className="space-y-2" key={campo}>
                  <Label htmlFor={campo}>{campo === 'password' ? 'Contraseña nueva' : 'Repetir contraseña'}</Label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                    <Input id={campo} name={campo} type="password" autoComplete="new-password" required minLength={6} className="pl-9" />
                  </div>
                </div>
              ))}
              {error && (
                <p className="text-sm text-red-500 text-center">
                  {error}{' '}
                  {error.includes('enlace') && <a href="/olvide-password" className="underline">Pedir uno nuevo</a>}
                </p>
              )}
              <Button type="submit" className="w-full" style={{ backgroundColor: '#574949' }} disabled={loading}>
                {loading ? 'Guardando...' : 'Guardar contraseña'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
