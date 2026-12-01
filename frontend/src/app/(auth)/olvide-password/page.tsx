'use client';

import { useState } from 'react';
import { Gem, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export default function OlvidePasswordPage() {
  const [loading, setLoading] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError('');
    const email = new FormData(e.currentTarget).get('email');
    try {
      const res = await fetch(`${API}/auth/olvide-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) throw new Error();
      setEnviado(true);
    } catch {
      setError('No pudimos procesar el pedido. Probá de nuevo en unos minutos.');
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
            <CardTitle className="font-serif text-3xl font-medium tracking-tight">Recuperar contraseña</CardTitle>
            <CardDescription className="text-pretty">
              Ingresá tu correo y te enviamos un enlace para crear una contraseña nueva
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {enviado ? (
            <p className="text-center text-sm text-muted-foreground">
              Si el correo está registrado, te enviamos un enlace para restablecer tu contraseña. Revisá tu bandeja de
              entrada y también la carpeta de spam. El enlace vence en 1 hora.
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Correo electrónico</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <Input id="email" name="email" type="email" autoComplete="email" required placeholder="tu@email.com" className="pl-9" />
                </div>
              </div>
              {error && <p className="text-sm text-red-500 text-center">{error}</p>}
              <Button type="submit" className="w-full" style={{ backgroundColor: '#574949' }} disabled={loading}>
                {loading ? 'Enviando...' : 'Enviar enlace'}
              </Button>
            </form>
          )}
          <p className="text-center text-sm text-muted-foreground">
            <a href="/login" className="font-medium text-primary underline-offset-4 hover:underline">
              Volver a iniciar sesión
            </a>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
