import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export type Preview = { title: string; url: string; html?: never } | { title: string; html: string; url?: never };

export function PlayableDialog({ preview, onClose }: { preview: Preview | null; onClose: () => void }) {
  return (
    <Dialog open={preview !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-5xl w-[calc(100%-1rem)] h-[90dvh] p-0 flex flex-col gap-0">
        <DialogHeader className="p-4 pr-12">
          <DialogTitle>{preview?.title}</DialogTitle>
          <DialogDescription className="sr-only">{preview?.title}</DialogDescription>
        </DialogHeader>
        {preview && <iframe
          title={preview.title}
          src={preview.url}
          srcDoc={preview.html}
          sandbox="allow-scripts allow-pointer-lock"
          className="flex-1 w-full min-h-0 border-0 rounded-b-lg"
        />}
      </DialogContent>
    </Dialog>
  );
}
