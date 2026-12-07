import { useState, useEffect } from 'react';
import { Input } from './ui/input';
import { Button } from './ui/button';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';

type Account = Database['public']['Functions']['studio_search_users']['Returns'][number];

export function UsersPanel({ currentUser }: { currentUser: string }) {
  const [email, setEmail] = useState('');
  const [query, setQuery] = useState('');
  const [hasNext, setHasNext] = useState(false);
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<Account[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [revision, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    setBusy(true);
    setRows([]);
    setError('');
    void supabase.rpc('studio_search_users', { page_number: page, email_query: query }).then(({ data, error }) => {
      if (!active) return;
      if (error) setError(error.message);
      else { setRows(data.slice(0, 25)); setHasNext(data.length > 25); }
      setBusy(false);
    });
    return () => { active = false; };
  }, [page, query, revision]);

  async function change(row: Account) {
    const action = row.admin ? 'Снять права администратора' : 'Выдать права администратора';
    if (!window.confirm(action + ' для ' + row.email + '?')) return;
    setBusy(true);
    setError('');
    const { error } = await supabase.rpc('studio_set_admin', { target_id: row.id, enabled: !row.admin });
    if (error) setError(error.message);
    else setRows(values => values.map(value => value.id === row.id ? { ...value, admin: !row.admin } : value));
    setBusy(false);
  }

  return <Card><CardHeader><CardTitle>Пользователи</CardTitle></CardHeader><CardContent className="space-y-4">
    <form className="flex flex-wrap gap-2" role="search" onSubmit={event => {
      event.preventDefault();
      setPage(0);
      setQuery(email.trim());
    }}>
      <Input aria-label="Поиск по email" className="w-full sm:max-w-xs" type="search" value={email} onChange={event => {
        setEmail(event.target.value);
        if (!event.target.value) { setPage(0); setQuery(''); }
      }} placeholder="Поиск по email" />
      <Button type="submit" disabled={busy}>Найти</Button>
    </form>
    {error && <p role="alert">{error} <button className="underline" onClick={() => refresh(value => value + 1)}>Обновить</button></p>}
    {busy && <p role="status">Подождите…</p>}
    {!busy && !error && !rows.length && <p>{query ? 'По этому email ничего не найдено.' : 'На этой странице нет пользователей.'}</p>}
    <ul className="divide-y">{rows.map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div><p className="break-all font-medium">{row.email}</p><p className="text-sm">{row.admin ? 'Администратор' : 'Пользователь'}{!row.confirmed && ' · Почта не подтверждена'}</p></div>
      {row.id !== currentUser && <Button variant="outline" disabled={busy || (!row.admin && !row.confirmed)} onClick={() => void change(row)}>
        {row.admin ? 'Снять права' : 'Назначить администратором'}
      </Button>}
    </li>)}</ul>
    {(page > 0 || hasNext) && <div className="flex gap-2">
      <Button disabled={busy || !page} onClick={() => setPage(page - 1)}>Назад</Button>
      <Button disabled={busy || !hasNext} onClick={() => setPage(page + 1)}>Далее</Button>
    </div>}
  </CardContent></Card>;
}
