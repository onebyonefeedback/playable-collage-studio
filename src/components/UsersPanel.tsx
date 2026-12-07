import { useState, useEffect } from 'react';
import { Button } from './ui/button';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';

type Account = Database['public']['Functions']['studio_users']['Returns'][number];

export function UsersPanel({ currentUser }: { currentUser: string }) {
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
    void supabase.rpc('studio_users', { page_number: page }).then(({ data, error }) => {
      if (!active) return;
      if (error) setError(error.message);
      else setRows(data);
      setBusy(false);
    });
    return () => { active = false; };
  }, [page, revision]);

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
    {error && <p role="alert">{error} <button className="underline" onClick={() => refresh(value => value + 1)}>Обновить</button></p>}
    {busy && <p role="status">Подождите…</p>}
    {!busy && !error && !rows.length && <p>На этой странице нет пользователей.</p>}
    <ul className="divide-y">{rows.map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div><p className="break-all font-medium">{row.email}</p><p className="text-sm">{row.admin ? 'Администратор' : 'Пользователь'}{!row.confirmed && ' · Почта не подтверждена'}</p></div>
      {row.id !== currentUser && <Button variant="outline" disabled={busy || (!row.admin && !row.confirmed)} onClick={() => void change(row)}>
        {row.admin ? 'Снять права' : 'Назначить администратором'}
      </Button>}
    </li>)}</ul>
    {(page > 0 || rows.length === 25) && <div className="flex gap-2">
      <Button disabled={busy || !page} onClick={() => setPage(page - 1)}>Назад</Button>
      <Button disabled={busy || rows.length < 25} onClick={() => setPage(page + 1)}>Далее</Button>
    </div>}
  </CardContent></Card>;
}
