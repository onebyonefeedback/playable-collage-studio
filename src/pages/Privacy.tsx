import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';

const storage = supabase.storage.from('playables');
const path = 'documents/privacy.txt';
const title = 'Политика конфиденциальности';

export function Privacy() {
  const [content, setContent] = useState('Загрузка…');

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const { data } = storage.getPublicUrl(path);
        const response = await fetch(data.publicUrl, { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) {
          const error = await response.json().catch(() => null);
          if (response.status === 404 || error?.error === 'NoSuchKey' || Number(error?.statusCode) === 404) {
            setContent('Политика пока не опубликована.');
            return;
          }
          throw new Error();
        }
        setContent(await response.text());
      } catch {
        if (!controller.signal.aborted) setContent('Не удалось загрузить документ. Обновите страницу.');
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  return (
    <main className="mx-auto max-w-3xl space-y-8 px-5 py-10">
      <Link to="/" className="text-sm underline">На главную</Link>
      <h1 className="break-words text-2xl font-bold sm:text-4xl">{title}</h1>
      <div className="whitespace-pre-wrap break-words leading-7">{content}</div>
    </main>
  );
}

export function PrivacyPanel() {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get('policy');
    if (!(file instanceof File) || !/\.txt$/i.test(file.name) || file.size > 1048576) {
      setStatus('Выберите файл .txt размером до 1 МБ.');
      return;
    }
    setBusy(true);
    setStatus('Загрузка…');
    try {
      const bytes = await file.arrayBuffer();
      const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      if (!text.trim() || text.includes('\0')) {
        setStatus('Выберите непустой текстовый файл в UTF-8.');
        return;
      }
      const { error } = await storage.upload(path, bytes, {
        contentType: 'application/octet-stream', upsert: true, cacheControl: '0',
      });
      if (error) throw error;
      form.reset();
      setStatus('Политика опубликована.');
    } catch (error) {
      setStatus(error instanceof TypeError ? 'Проверьте кодировку файла (UTF-8) и подключение к сети.' : 'Не удалось опубликовать файл. Попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={publish} className="space-y-4 rounded-lg border bg-card p-5">
      <h2 className="text-xl font-semibold">{title}</h2>
      <Link to="/privacy" target="_blank" rel="noopener" className="block break-all underline">
        {window.location.href.split('#')[0]}#/privacy
      </Link>
      <Label className="block" htmlFor="policy">Файл TXT в UTF-8, до 1 МБ</Label>
      <Input id="policy" name="policy" type="file" accept=".txt" required disabled={busy} onChange={() => setStatus('')} />
      <p className="text-sm text-muted-foreground">При публикации новый файл заменит текущую политику по той же ссылке.</p>
      <Button disabled={busy} type="submit">Опубликовать</Button>
      <p role="status">{status}</p>
    </form>
  );
}
