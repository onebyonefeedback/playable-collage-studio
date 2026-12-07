import { UsersPanel } from '@/components/UsersPanel';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Play, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PlayableDialog, type Preview } from '@/components/PlayableDialog';
import { useSession } from '@/hooks/use-session';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { bundledModules } from '@/lib/bundled-modules';
import { messageFrom, openModule, openPlayable, publishPlayable, uploadModule } from '@/lib/catalog';

const acceptedImages = 'image/jpeg,image/png,image/gif,image/webp';
const acceptedVideos = 'video/mp4,video/webm';
const isHtml = (file: File) => /\.html?$/i.test(file.name);

export default function Admin() {
  const session = useSession();
  if (session === undefined) return <p className="p-8" role="status">Проверяем сессию…</p>;
  if (!session) return <Navigate to="/auth" replace />;
  return <AdminWorkspace key={session.user.id} userId={session.user.id} email={session.user.email} />;
}

function AdminWorkspace({ userId, email }: { userId: string; email?: string }) {
  const [admin, setAdmin] = useState<boolean>();
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void supabase.rpc('has_role', { _user_id: userId, _role: 'admin' }).then(({ data, error }) => {
      if (!active) return;
      if (error) setError('Не удалось проверить доступ. Обновите страницу.');
      else setAdmin(data === true);
    });
    return () => { active = false; };
  }, [userId]);

  return (
    <main className="min-h-screen bg-muted px-4 py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b pb-5">
          <div className="min-w-0">
            <h1 className="text-3xl font-bold">Админка студии</h1>
            <p className="break-all text-sm text-muted-foreground">{email}{admin === true && ' · Администратор'}</p>
          </div>
          <div className="flex items-center gap-3">
            <Button asChild variant="outline"><Link to="/">На сайт</Link></Button>
            <Button variant="outline" onClick={async () => {
              const { error } = await supabase.auth.signOut();
              if (error) setError(messageFrom(error));
            }}>Выйти</Button>
          </div>
        </header>
        {error && <p role="alert" className="text-destructive">{error}</p>}
        {admin === undefined && !error && <p role="status">Проверяем права доступа…</p>}
        {admin === false && <Card><CardContent className="p-6">
          <h2 className="text-lg font-semibold">Доступ для администраторов</h2>
          <p className="mt-1 text-sm text-muted-foreground">Вы вошли как пользователь. Для доступа к админке владельцу проекта нужно выдать вашему аккаунту роль администратора.</p>
        </CardContent></Card>}
        {admin === true && <Tabs defaultValue="playables">
          <TabsList aria-label="Разделы админки">
            <TabsTrigger value="playables">Плееблы</TabsTrigger>
            <TabsTrigger value="modules">Модули</TabsTrigger>
            <TabsTrigger value="users">Пользователи</TabsTrigger>
          </TabsList>
          <TabsContent value="playables"><Catalog kind="playables" /></TabsContent>
          <TabsContent value="modules"><Catalog kind="modules" /></TabsContent>
          <TabsContent value="users"><UsersPanel currentUser={userId} /></TabsContent>
        </Tabs>}
      </div>
    </main>
  );
}

function Catalog({ kind }: { kind: 'playables' | 'modules' }) {
  const modules = kind === 'modules';
  const [items, setItems] = useState<Array<Tables<'portfolio_items'> | Tables<'modules'>>>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const [preview, setPreview] = useState<Preview | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      const result = modules
        ? await supabase.from('modules').select('*').order('created_at', { ascending: false })
        : await supabase.from('portfolio_items').select('*').order('display_order').order('created_at');
      if (!active) return;
      if (result.error) setError(messageFrom(result.error));
      else setItems(result.data);
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, [modules, revision]);

  async function run(action: () => Promise<void>, success = '') {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(success);
    } catch (error) {
      setError(messageFrom(error));
    } finally {
      setBusy(false);
    }
  }

  function refresh() {
    setLoading(true);
    setRevision((value) => value + 1);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const title = String(fields.get('title')).trim();
    const html = fields.get('html');
    const thumbnail = fields.get('thumbnail');
    const video = fields.get('video');

    void run(async () => {
      if (!title) throw new Error('Введите название.');
      if (!(html instanceof File) || !isHtml(html)) throw new Error('Выберите HTML-файл.');
      if (modules) {
        await uploadModule(title, html);
      } else {
        if (!(thumbnail instanceof File) || !acceptedImages.split(',').includes(thumbnail.type)) {
          throw new Error('Выберите стоп-кадр в формате PNG, JPEG, GIF или WebP.');
        }
        if (!(video instanceof File) || !acceptedVideos.split(',').includes(video.type)) {
          throw new Error('Выберите видео в формате MP4 или WebM.');
        }
        await publishPlayable(title, thumbnail, video, html);
      }
      form.reset();
      refresh();
    }, modules ? 'Модуль загружен.' : 'Плеебл опубликован.');
  }

  return (
    <div className="space-y-5 pt-2">
      <Card>
        <CardHeader><CardTitle>{modules ? 'Загрузка модуля' : 'Загрузка плеебла'}</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={submit}>
            <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="item-title">Название</Label>
                <Input id="item-title" name="title" maxLength={120} required />
              </div>
              <FileField name="html" accept=".html,.htm,text/html">HTML-файл</FileField>
              {!modules && <>
                <FileField name="thumbnail" accept={acceptedImages}>Стоп-кадр</FileField>
                <FileField name="video" accept={acceptedVideos}>Видео превью</FileField>
              </>}
              <Button className="justify-self-start" type="submit"><Plus className="mr-2 h-4 w-4" />
                {busy ? 'Выполняется…' : modules ? 'Загрузить модуль' : 'Опубликовать плеебл'}
              </Button>
            </fieldset>
          </form>
          {error && <p className="mt-3 text-sm text-destructive" role="alert">{error}</p>}
          {notice && <p className="mt-3 text-sm" role="status">{notice}</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>{modules ? 'Хаб модулей' : 'Загруженные плееблы'}</CardTitle></CardHeader>
        <CardContent>
          <ul className="divide-y">
            {modules && bundledModules.map((module) => (
              <Entry key={module.url} title={module.title} disabled={busy} play={() => setPreview(module)} />
            ))}
            {items.map((item) => {
              if ('storage_path' in item) return <Entry key={item.id} title={item.title} disabled={busy}
                play={() => void run(async () => setPreview(await openModule(item)))} />;
              return <Entry key={item.id} title={item.title} disabled={busy}
                play={item.playable_url ? () => void run(async () => setPreview(await openPlayable(item.title, item.playable_url!))) : undefined}
                remove={() => {
                  if (!window.confirm(`Удалить плеебл «${item.title}» из портфолио?`)) return;
                  void run(async () => {
                    const { error } = await supabase.from('portfolio_items').delete().eq('id', item.id).select('id').single();
                    if (error) throw error;
                    refresh();
                  }, 'Плеебл удалён.');
                }} />;
            })}
          </ul>
          {loading && <p role="status" className="py-2 text-sm text-muted-foreground">Загружаем список…</p>}
          {!loading && !error && !modules && items.length === 0 && <p className="text-sm text-muted-foreground">Пока нет загруженных плееблов.</p>}
        </CardContent>
      </Card>
      <PlayableDialog preview={preview} onClose={() => setPreview(null)} />
    </div>
  );
}

function FileField({ name, accept, children }: { name: string; accept: string; children: ReactNode }) {
  return <div className="space-y-1">
    <Label htmlFor={name}>{children}</Label>
    <Input id={name} name={name} type="file" accept={accept} required />
  </div>;
}

function Entry({ title, disabled, play, remove }: { title: string; disabled: boolean; play?: () => void; remove?: () => void }) {
  return <li className="flex flex-wrap items-center justify-between gap-3 py-3">
    <span className="min-w-0 break-all font-medium">{title}</span>
    <div className="flex gap-2">
      {play && <Button variant="outline" size="sm" disabled={disabled} onClick={play} aria-label={`Запустить ${title}`}>
        <Play className="mr-1 h-4 w-4" /> Запустить
      </Button>}
      {remove && <Button variant="outline" size="sm" disabled={disabled} onClick={remove} aria-label={`Удалить ${title}`}><Trash2 className="h-4 w-4" /></Button>}
    </div>
  </li>;
}
