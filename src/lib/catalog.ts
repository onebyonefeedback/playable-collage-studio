import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import type { Preview } from '@/components/PlayableDialog';

export async function publishPlayable(title: string, thumbnail: File, video: File, html: File) {
  const bucket = supabase.storage.from('playables');
  const id = crypto.randomUUID();
  const uploaded: string[] = [];
  try {
    async function upload(kind: string, file: File, contentType: string) {
      if (!file.size || file.size > 50 * 1024 * 1024) throw new Error('Размер файла должен быть от 1 байта до 50 МБ.');
      const path = `portfolio/${id}/${kind}`;
      const { error } = await bucket.upload(path, file, { contentType });
      if (error) throw error;
      uploaded.push(path);
      return bucket.getPublicUrl(path).data.publicUrl;
    }

    const thumbnail_url = await upload('thumbnail', thumbnail, thumbnail.type);
    const video_url = await upload('preview', video, video.type);
    const playable_url = await upload('playable.html', html, 'text/html');
    const { error } = await supabase.from('portfolio_items').insert({ id, title, thumbnail_url, video_url, playable_url });
    if (error) throw error;
  } catch (error) {
    if (uploaded.length) await bucket.remove(uploaded);
    throw error;
  }
}

export async function uploadModule(title: string, file: File) {
  if (!file.size || file.size > 50 * 1024 * 1024) throw new Error('Размер HTML должен быть от 1 байта до 50 МБ.');
  const id = crypto.randomUUID();
  const storage_path = `${id}.html`;
  const bucket = supabase.storage.from('modules');
  const { error: uploadError } = await bucket.upload(storage_path, file, { contentType: 'text/html' });
  if (uploadError) throw uploadError;
  const { error } = await supabase.from('modules').insert({ id, title, storage_path });
  if (error) {
    await bucket.remove([storage_path]);
    throw error;
  }
}

export async function openModule(item: Tables<'modules'>): Promise<Preview> {
  const { data, error } = await supabase.storage.from('modules').download(item.storage_path);
  if (error) throw error;
  return { title: item.title, html: await data.text() };
}

export async function openPlayable(title: string, url: string): Promise<Preview> {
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
