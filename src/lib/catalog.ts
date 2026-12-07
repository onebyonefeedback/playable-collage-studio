import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import type { Preview } from '@/components/PlayableDialog';

export async function savePlayable(
  files: { title: string; thumbnail: File | null; video: File | null; html: File | null },
  item?: Tables<'portfolio_items'>,
) {
  const id = item?.id ?? crypto.randomUUID();
  const version = crypto.randomUUID();
  const media = supabase.storage.from('playables');
  const games = supabase.storage.from('modules');
  const uploaded: string[] = [];
  let htmlPath: string | undefined;
  let safeToCleanUp = true;

  async function uploadMedia(kind: string, file: File) {
    const path = `portfolio/${id}/${version}/${kind}`;
    const { error } = await media.upload(path, file, { contentType: file.type });
    if (error) throw error;
    uploaded.push(path);
    return media.getPublicUrl(path).data.publicUrl;
  }

  for (const file of [files.thumbnail, files.video, files.html]) {
    if (file && (!file.size || file.size > 50 * 1024 * 1024)) throw new Error('Каждый файл должен быть от 1 байта до 50 МБ.');
  }

  try {
    const thumbnail_url = files.thumbnail ? await uploadMedia('thumbnail', files.thumbnail) : item?.thumbnail_url ?? './placeholder.svg';
    const video_url = files.video ? await uploadMedia('preview', files.video) : item?.video_url ?? null;
    let playable_url = item?.playable_url ?? null;
    if (files.html) {
      const path = `${id}/${version}.html`;
      const { error } = await games.upload(path, files.html, { contentType: 'text/html' });
      if (error) throw error;
      htmlPath = path;
      playable_url = 'module:' + path;
    }
    const fields = { title: files.title, thumbnail_url, video_url, playable_url };
    const result = item
      ? await supabase.from('portfolio_items').update(fields).eq('id', id).eq('updated_at', item.updated_at).select('id').maybeSingle()
      : await supabase.from('portfolio_items').insert({ ...fields, id, published: false }).select('id').single();
    if (result.error) {
      // A transport failure may have happened after the database saved the references.
      if (result.status === 0 || result.status >= 500) {
        safeToCleanUp = false;
        throw new Error('Не удалось подтвердить сохранение. Обновите каталог.');
      }
      throw result.error;
    }
    if (!result.data) throw new Error('Запись уже изменилась. Обновите каталог и попробуйте снова.');
  } catch (error) {
    if (safeToCleanUp) {
      if (uploaded.length) await media.remove(uploaded);
      if (htmlPath) await games.remove([htmlPath]);
    }
    throw error;
  }
}

export async function openPlayable(title: string, url: string): Promise<Preview> {
  if (url.startsWith('module:')) {
    const { data, error } = await supabase.storage.from('modules').download(url.slice(7));
    if (error) throw error;
    return { title, html: await data.text() };
  }
  const source = new URL(url, location.href);
  if (source.origin === location.origin) return { title, url: source.href };
  if (source.protocol !== 'https:') throw new Error('HTTPS required');
  const response = await fetch(source);
  if (!response.ok) throw new Error('Unable to load playable');
  return { title, html: await response.text() };
}

export function messageFrom(error: unknown) {
  return typeof error === 'object' && error && 'message' in error
    ? String(error.message)
    : 'Не удалось выполнить запрос.';
}
