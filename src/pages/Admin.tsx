import { UsersPanel } from '@/components/UsersPanel';
import { PrivacyPanel } from './Privacy';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { PlayableMedia } from '@/components/PlayableMedia';
import { PlayableDialog, type Preview } from '@/components/PlayableDialog';
import { useSession } from '@/hooks/use-session';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { messageFrom, openPlayable, savePlayable } from '@/lib/catalog';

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
    <main className="min-h-screen bg-muted/40 px-4 py-8">
      <div className="mx-auto max-w-6xl space-y-6">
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
          <TabsList className="h-auto flex-wrap" aria-label="Разделы админки">
            <TabsTrigger value="playables">Плееблы</TabsTrigger>
            <TabsTrigger value="users">Пользователи</TabsTrigger>
            <TabsTrigger value="privacy">Политика</TabsTrigger>
          </TabsList>
          <TabsContent value="playables"><Catalog /></TabsContent>
          <TabsContent value="users"><UsersPanel currentUser={userId} /></TabsContent>
          <TabsContent value="privacy"><PrivacyPanel /></TabsContent>
        </Tabs>}
      </div>
    </main>
  );
}

type Playable = Tables<'portfolio_items'>;

function Catalog() {
  const [items, setItems] = useState<Playable[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [editing, setEditing] = useState<Playable | null | undefined>();
  const [draggedId, setDraggedId] = useState<string>();
  const [dropTarget, setDropTarget] = useState<string>();
  const [publishedOnly, setPublishedOnly] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void supabase.from('portfolio_items').select('*').order('display_order').order('created_at').order('id')
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setError(messageFrom(error));
        else setItems(data);
        setLoading(false);
      });
    return () => { active = false; };
  }, [revision]);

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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const title = String(fields.get('title')).trim();
    const file = (name: string) => {
      const field = fields.get(name);
      return field instanceof File && field.name ? field : null;
    };
    const html = file('html');
    const thumbnail = file('thumbnail');
    const video = file('video');

    setFormError('');
    setBusy(true);
    try {
      if (!title) throw new Error('Введите название.');
      if ((!editing && !html) || (html && !isHtml(html))) throw new Error('Выберите HTML-файл.');
      if (thumbnail && !acceptedImages.split(',').includes(thumbnail.type)) throw new Error('Проверьте формат изображения.');
      if (video && !acceptedVideos.split(',').includes(video.type)) throw new Error('Выберите MP4 или WebM.');
      await savePlayable({ title, thumbnail, video, html }, editing ?? undefined);
      setEditing(undefined);
      setNotice(editing ? 'Изменения сохранены.' : 'Плеебл добавлен в черновики.');
      setError('');
      refresh();
    } catch (error) {
      setFormError(messageFrom(error));
      refresh();
    } finally {
      setBusy(false);
    }
  }

  const visible = publishedOnly ? items.filter((item) => item.published) : items;
  const disabled = busy || loading;

  function reorder(sourceId: string, targetId: string) {
    setDraggedId(undefined);
    setDropTarget(undefined);
    if (disabled || sourceId === targetId) return;
    const expected_ids = visible.map(item => item.id);
    const from = expected_ids.indexOf(sourceId);
    const to = expected_ids.indexOf(targetId);
    if (from < 0 || to < 0) return;
    const ordered_ids = [...expected_ids];
    ordered_ids.splice(from, 1);
    ordered_ids.splice(to, 0, sourceId);
    void run(async () => {
      const { error } = await supabase.rpc('reorder_playables', { expected_ids, ordered_ids });
      refresh();
      if (error) throw error;
    }, 'Порядок обновлён.');
  }
  return <section className="space-y-5 pt-4">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Каталог плееблов</h2>
        <p className="mt-1 text-sm text-muted-foreground">{items.length} в каталоге · {items.filter(item => item.published).length} в портфолио</p>
      </div>
      <Button onClick={() => { setFormError(''); setEditing(null); }} disabled={disabled}>
        <Plus className="mr-2 h-4 w-4" /> Добавить плеебл
      </Button>
    </div>
    <div className="flex flex-wrap gap-2" aria-label="Видимость плееблов">
      <Button size="sm" variant={!publishedOnly ? 'default' : 'outline'} aria-pressed={!publishedOnly} onClick={() => setPublishedOnly(false)}>Все</Button>
      <Button size="sm" variant={publishedOnly ? 'default' : 'outline'} aria-pressed={publishedOnly} onClick={() => setPublishedOnly(true)}>В портфолио</Button>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error} <button type="button" className="underline" onClick={() => { setError(''); refresh(); }}>Обновить</button></p>}
    {notice && <p role="status" className="text-sm">{notice}</p>}
    {loading && <p role="status" className="text-sm text-muted-foreground">Загружаем каталог…</p>}
    {!loading && !error && !visible.length && <p className="text-sm text-muted-foreground">{publishedOnly ? 'В портфолио пока нет работ.' : 'Добавьте первый плеебл.'}</p>}
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {visible.map((item, index) => {
        const html = item.playable_url;
        return <li key={item.id} data-playable-card={item.id}
          className={`relative overflow-hidden rounded-lg border bg-background shadow-sm ${dropTarget === item.id && draggedId !== item.id ? 'border-foreground ring-2 ring-foreground' : 'border-border'} ${draggedId === item.id ? 'opacity-50' : ''}`}
        >
          <button type="button" className="group relative block w-full disabled:cursor-default" aria-label={`Запустить ${item.title}`}
            disabled={disabled || !html} onClick={() => { if (html) void run(async () => setPreview(await openPlayable(item.title, html))); }}>
            <PlayableMedia title={item.title} image={item.thumbnail_url} video={item.video_url} />
          </button>
          <div className="space-y-3 p-4">
            <div className="flex items-start justify-between gap-2">
              <h3 className="min-w-0 break-words font-bold">{item.title}</h3>
              <span className={`shrink-0 rounded px-2 py-1 text-xs ${item.published ? 'bg-accent/20' : 'bg-muted text-muted-foreground'}`}>
                {item.published ? 'Опубликован' : 'Черновик'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <Button size="sm" variant="outline" aria-label={`Редактировать ${item.title}`} disabled={disabled} onClick={() => { setFormError(''); setEditing(item); }}>
                <Pencil className="mr-1 h-4 w-4" /> Изменить
              </Button>
              <Button size="icon" variant="outline"
                aria-label={`Переместить ${item.title}`} title="Перетащите карточку. С клавиатуры — Alt и стрелки."
                disabled={disabled || visible.length < 2} className="absolute left-3 top-3 z-10 touch-none cursor-grab active:cursor-grabbing"
                onPointerDown={event => {
                  if (event.button !== 0) return;
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setDraggedId(item.id);
                }}
                onPointerMove={event => {
                  if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-playable-card]');
                  setDropTarget(target?.dataset.playableCard);
                }}
                onPointerUp={event => {
                  if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-playable-card]');
                  reorder(item.id, target?.dataset.playableCard ?? item.id);
                }}
                onPointerCancel={() => { setDraggedId(undefined); setDropTarget(undefined); }}
                onKeyDown={event => {
                  if (!event.altKey || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
                  event.preventDefault();
                  const step = ['ArrowUp', 'ArrowLeft'].includes(event.key) ? -1 : 1;
                  const neighbor = visible[index + step];
                  if (neighbor) reorder(item.id, neighbor.id);
                }}><GripVertical className="h-4 w-4" /></Button>
              <Button size="icon" variant="ghost" aria-label={`Удалить ${item.title}`} disabled={disabled} onClick={() => {
                if (!window.confirm(`Удалить плеебл «${item.title}» из каталога?`)) return;
                void run(async () => {
                  const { error } = await supabase.from('portfolio_items').delete().eq('id', item.id).select('id').single();
                  if (error) throw error;
                  refresh();
                }, 'Плеебл удалён.');
              }}><Trash2 className="h-4 w-4" /></Button>
            </div>
            <Button className="w-full" variant={item.published ? 'outline' : 'default'} size="sm" disabled={disabled} onClick={() => void run(async () => {
              const { error } = await supabase.from('portfolio_items').update({ published: !item.published }).eq('id', item.id).select('id').single();
              if (error) throw error;
              refresh();
            }, item.published ? 'Плеебл скрыт.' : 'Плеебл опубликован.')}>{item.published ? 'Скрыть из портфолио' : 'В портфолио'}</Button>
          </div>
        </li>;
      })}
    </ul>
    <Dialog open={editing !== undefined} onOpenChange={open => { if (!open && !busy) setEditing(undefined); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-lg">
        <DialogTitle>{editing ? 'Редактировать плеебл' : 'Добавить плеебл'}</DialogTitle>
        <DialogDescription>{editing ? 'Выберите файлы, которые хотите заменить.' : 'Для черновика достаточно названия и HTML.'}</DialogDescription>
        <form key={editing?.id ?? 'new'} onSubmit={submit}>
          <fieldset disabled={busy} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="item-title">Название</Label>
              <Input id="item-title" name="title" defaultValue={editing?.title} maxLength={120} required />
            </div>
            <FileField name="html" accept=".html,.htm,text/html" required={!editing}>HTML-файл</FileField>
            <FileField name="thumbnail" accept={acceptedImages}>Стоп-кадр</FileField>
            <FileField name="video" accept={acceptedVideos}>Видео превью</FileField>
            {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
            <Button type="submit">{busy ? 'Сохраняем…' : editing ? 'Сохранить изменения' : 'Сохранить черновик'}</Button>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
    <PlayableDialog preview={preview} onClose={() => setPreview(null)} />
  </section>;
}

function FileField({ name, accept, required, children }: { name: string; accept: string; required?: boolean; children: ReactNode }) {
  return <div className="space-y-1">
    <Label htmlFor={name}>{children}</Label>
    <Input id={name} name={name} type="file" accept={accept} required={required} />
  </div>;
}
