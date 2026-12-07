import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { useSession } from '@/hooks/use-session';
import logo from '@/assets/duck-logo.png';

export function AuthForm() {
  const session = useSession();
  const [register, setRegister] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const credentials = { email: String(form.get('email')).trim(), password: String(form.get('password')) };
    setPending(true);
    setError('');
    setNotice('');
    try {
      if (register) {
        const { data, error } = await supabase.auth.signUp({
          ...credentials,
          options: { emailRedirectTo: new URL(import.meta.env.BASE_URL, window.location.href).href },
        });
        if (error) throw error;
        if (!data.session) setNotice('Проверьте почту и подтвердите регистрацию.');
      } else {
        const { error } = await supabase.auth.signInWithPassword(credentials);
        if (error) throw error;
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось выполнить запрос.');
    } finally {
      setPending(false);
    }
  }



  return (
    <>
        <CardHeader>
          <img src={logo} className="w-12 h-12 mb-3" alt="onebyone studio" />
          <CardTitle>{register ? 'Регистрация' : 'Вход'}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="email">Электронная почта</Label>
              <Input id="email" name="email" type="email" autoComplete="email" required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="password">Пароль</Label>
              <Input id="password" name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 6 : undefined} required />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {notice && <p role="status" className="text-sm">{notice}</p>}
            <Button className="w-full" disabled={pending || session === undefined}>
              {pending ? 'Подождите…' : register ? 'Создать аккаунт' : 'Войти'}
            </Button>
          </form>
          <div className="flex flex-wrap gap-3 justify-between text-sm">
            <button type="button" className="underline" disabled={pending} onClick={() => {
              setRegister(!register);
              setError('');
              setNotice('');
            }}>{register ? 'Войти в аккаунт' : 'Создать аккаунт'}</button>
          </div>
        </CardContent>
    </>
  );
}

export default function Auth() {
  const session = useSession();
  if (session) return <Navigate to="/admin" replace />;
  return <main className="min-h-screen grid place-items-center px-4 py-10 bg-muted">
    <Card className="w-full max-w-sm"><AuthForm />
      <Link to="/" className="block px-6 pb-5 text-sm underline">На сайт</Link>
    </Card>
  </main>;
}
