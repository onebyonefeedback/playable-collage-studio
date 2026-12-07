import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useSession } from '@/hooks/use-session';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { AuthForm } from '@/pages/Auth';
import { Button } from './ui/button';
import { Dialog, DialogTrigger, DialogContent, DialogTitle } from './ui/dialog';

function AccountDetails({ id, email }: { id: string; email?: string }) {
  const [admin, setAdmin] = useState<boolean>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void supabase.rpc('has_role', { _user_id: id, _role: 'admin' }).then(({ data, error }) => {
      if (!active) return;
      if (error) setError('Не удалось проверить роль. Откройте окно ещё раз.');
      else setAdmin(data === true);
    });
    return () => { active = false; };
  }, [id]);
  return <div className="space-y-4">
    <p className="break-all">{email}</p>
    <p role="status">{admin === undefined ? (error || 'Проверяем роль…') : admin ? 'Роль — администратор' : 'Роль — пользователь'}</p>
    {admin && <Button asChild className="w-full"><Link to="/admin">Открыть админку</Link></Button>}
    <Button variant="outline" className="w-full" onClick={async () => {
      const result = await supabase.auth.signOut();
      if (result.error) setError(result.error.message);
    }}>Выйти</Button>
    {admin !== undefined && error && <p role="alert">{error}</p>}
  </div>;
}

export function AccountMenu() {
  const session = useSession();
  const { language } = useLanguage();
  return <Dialog>
    <DialogTrigger asChild><Button size="sm">
      {session ? (language === 'ru' ? 'Аккаунт' : 'Account') : (language === 'ru' ? 'Войти' : 'Sign in')}
    </Button></DialogTrigger>
    <DialogContent aria-describedby={undefined} className="w-[calc(100%-2rem)] max-w-sm">
      <DialogTitle className={session ? '' : 'sr-only'}>{session ? 'Аккаунт' : 'Вход и регистрация'}</DialogTitle>
      {session ? <AccountDetails key={session.user.id} id={session.user.id} email={session.user.email} /> : <AuthForm />}
    </DialogContent>
  </Dialog>;
}
