import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';

const storage = supabase.storage.from('playables');
const path = 'documents/privacy.json';
const title = 'Политика конфиденциальности';
type Policy = { text: string; attachment: string | null; fileName?: string };

async function readFile(key: string) {
  const { data } = storage.getPublicUrl(key);
  const response = await fetch(data.publicUrl + '?v=' + Date.now(), { cache: 'no-store' });
  if (response.ok) return response.text();
  const error = await response.json();
  if (error.code === 'NoSuchKey' || Number(error.statusCode) === 404) return null;
  throw new Error();
}

function usePolicy() {
  const [policy, setPolicy] = useState<Policy>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    async function load() {
      const raw = await readFile(path);
      if (raw === null) {
        const txt = await readFile('documents/privacy.txt');
        return { text: txt ?? '', attachment: txt };
      }
      const data: Policy = JSON.parse(raw);
      if (typeof data.text !== 'string' || (data.attachment !== null && typeof data.attachment !== 'string')) throw new Error();
      return data;
    }
    let active = true;
    load().then(data => { if (active) setPolicy(data); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);
  return { policy, setPolicy, loading: <p role="status">{failed ? 'Не удалось загрузить документ. Обновите страницу.' : 'Загрузка…'}</p> };
}

function DocumentBody({ text, attachment, fileName = 'privacy.txt' }: Policy) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!attachment) return;
    const href = URL.createObjectURL(new Blob([attachment], { type: 'text/plain;charset=utf-8' }));
    setUrl(href);
    return () => URL.revokeObjectURL(href);
  }, [attachment]);

  return (
    <article className="whitespace-pre-wrap break-words leading-7">
      {text.split(/\r?\n/).map((line, i) => {
        const heading = line.startsWith('## ');
        const bullet = line.startsWith('- ');
        const parts = line.replace(/^(## |- )/, '').split(/(\*\*.+?\*\*|_.+?_)/g).map((part, j) =>
          j % 2 === 0 ? part : part.startsWith('**')
            ? <strong key={j}>{part.slice(2, -2)}</strong>
            : <em key={j}>{part.slice(1, -1)}</em>);
        if (heading) return <h2 key={i} className="mb-2 mt-6 text-xl font-bold">{parts}</h2>;
        return <div key={i} className={bullet ? 'ml-6 list-item list-disc' : ''}>{line ? parts : <br />}</div>;
      })}
      {attachment && url && <footer className="mt-8 border-t pt-4">
        <a href={url} download={fileName} className="underline">{fileName}</a>
      </footer>}
    </article>
  );
}

export function Privacy() {
  const { policy, loading } = usePolicy();
  return (
    <main className="mx-auto max-w-4xl space-y-8 px-5 py-10">
      <Link to="/" className="text-sm underline">На главную</Link>
      <h1 className="break-words text-2xl font-bold sm:text-4xl">{title}</h1>
      {!policy ? loading : policy.text ? <DocumentBody {...policy} /> : 'Политика пока не опубликована.'}
    </main>
  );
}

export function PrivacyPanel() {
  const { policy, setPolicy, loading } = usePolicy();
  const editor = useRef<HTMLTextAreaElement>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [preview, setPreview] = useState(false);
  if (!policy) return loading;

  function format(marker: string, inline = false) {
    const field = editor.current!;
    const start = field.selectionStart;
    const end = field.selectionEnd;
    const from = inline ? start : field.value.slice(0, start).lastIndexOf('\n') + 1;
    const selection = field.value.slice(from, end);
    const replacement = selection.split('\n').map(line =>
      inline ? marker + line + marker : line.startsWith(marker) ? line.slice(marker.length) : marker + line
    ).join('\n');
    field.setRangeText(replacement, from, end, 'end');
    field.focus();
    if (inline && !selection) field.setSelectionRange(start + marker.length, start + marker.length);
    setPolicy(current => current && ({ ...current, text: field.value }));
    setStatus('');
  }

  async function attach(file: File) {
    setBusy(true);
    try {
      if (!/\.txt$/i.test(file.name) || file.size > 1048576) throw new Error();
      const attachment = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      if (!attachment.trim() || attachment.includes('\0')) throw new Error();
      setPolicy(current => current && ({ ...current, attachment, fileName: file.name }));
      setStatus('Файл выбран. Для сохранения нажмите «Опубликовать».');
    } catch {
      setStatus('Файл не изменён. Выберите непустой TXT в UTF-8 до 1 МБ.');
    } finally { setBusy(false); }
  }

  async function publish() {
    setBusy(true);
    setStatus('Публикация…');
    try {
      const { error } = await storage.upload(path, new TextEncoder().encode(JSON.stringify(policy)).buffer, {
        contentType: 'application/octet-stream', upsert: true, cacheControl: '0',
      });
      if (error) throw error;
      setStatus('Политика опубликована.');
    } catch {
      setStatus('Не удалось опубликовать документ. Попробуйте ещё раз.');
    } finally { setBusy(false); }
  }

  return (
    <fieldset disabled={busy} className="min-w-0 space-y-4 rounded-lg border bg-card p-5">
      <h2 className="text-xl font-semibold">{title}</h2>
      <Link to="/privacy" target="_blank" rel="noopener" className="block break-all underline">
        {window.location.origin}{window.location.pathname}#/privacy
      </Link>
      <div className="flex flex-wrap gap-2">
        {!preview && <>
          <Button variant="outline" onClick={() => format('## ')}>Заголовок</Button>
          <Button variant="outline" onClick={() => format('**', true)}><b>Жирный</b></Button>
          <Button variant="outline" onClick={() => format('_', true)}><i>Курсив</i></Button>
          <Button variant="outline" onClick={() => format('- ')}>• Список</Button>
        </>}
        <Button variant="secondary" onClick={() => setPreview(!preview)}>{preview ? 'Редактировать' : 'Предпросмотр'}</Button>
      </div>
      {preview ? <DocumentBody {...policy} /> :
        <Textarea ref={editor} aria-label="Текст политики" className="min-h-[45vh] leading-6" value={policy.text}
          onChange={event => { setPolicy({ ...policy, text: event.target.value }); setStatus(''); }} />}
      <Label className="block" htmlFor="policy">Отдельный файл для скачивания (TXT в UTF-8 до 1 МБ, необязательно)</Label>
      <p className="text-sm text-muted-foreground">Изменения текста и вложения сохраняются независимо друг от друга после публикации.</p>
      {policy.attachment && <p className="break-all">{policy.fileName ?? 'privacy.txt'}</p>}
      {policy.attachment && <Button variant="outline" onClick={() => { setPolicy({ ...policy, attachment: null, fileName: undefined }); setStatus(''); }}>Убрать файл со страницы</Button>}
      <Input id="policy" type="file" accept=".txt" onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) void attach(file);
      }} />
      <Button disabled={!policy.text.trim()} onClick={publish}>Опубликовать</Button>
      <p role="status">{status}</p>
    </fieldset>
  );
}
