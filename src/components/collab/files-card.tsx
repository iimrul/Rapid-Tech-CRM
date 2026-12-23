import { Card } from '@/components/ui/card';
import { formatDateTime } from '@/lib/dates';
import type { Viewer } from '@/server/auth/viewer';
import { formatFileSize } from '@/server/files/names';
import { listFiles } from '@/server/files/service';
import type { Target } from '@/server/targets';
import { FileRemove } from './file-remove';
import { FileUpload } from './file-upload';

type FilesCardProps = {
  viewer: Viewer;
  target: Target;
  /** The business's time zone: every time is shown in it. */
  timeZone: string;
};

/** The files of a lead, client, project or task, newest first, and a way to add one. */
export async function FilesCard({ viewer, target, timeZone }: FilesCardProps) {
  const list = await listFiles(viewer, target);
  return (
    <section aria-label="Files">
      <Card title="Files">
        {list.length === 0 ? (
          <p className="text-sm text-ink-soft">No files yet.</p>
        ) : (
          <ul role="list" aria-label="Attached files" className="flex flex-col divide-y divide-line">
            {list.map((file) => (
              <li key={file.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                {/* A plain link: the address answers with the file as a download. */}
                <a
                  href={`/files/${file.id}`}
                  download={file.name}
                  className="min-w-0 text-sm font-medium break-all underline decoration-line underline-offset-2 hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  {file.name}
                </a>
                <span className="text-xs text-ink-soft">
                  {formatFileSize(file.size)} · {file.addedByName} ·{' '}
                  {formatDateTime(file.createdAt, timeZone)}
                </span>
                {file.canRemove ? <FileRemove id={file.id} name={file.name} /> : null}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4">
          <FileUpload target={target} />
        </div>
      </Card>
    </section>
  );
}
