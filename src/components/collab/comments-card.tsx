import { Card } from '@/components/ui/card';
import { formatDateTime } from '@/lib/dates';
import type { Viewer } from '@/server/auth/viewer';
import { listComments } from '@/server/comments/service';
import type { Target } from '@/server/targets';
import { CommentThread } from './comment-thread';

type CommentsCardProps = {
  viewer: Viewer;
  target: Target;
  /** The business's time zone: every time is shown in it. */
  timeZone: string;
};

/** The comment thread of a lead, client, project or task, with a box to add one. */
export async function CommentsCard({ viewer, target, timeZone }: CommentsCardProps) {
  const thread = await listComments(viewer, target);
  return (
    <section aria-label="Comments">
      <Card title="Comments">
        <CommentThread
          target={target}
          comments={thread.map((comment) => ({
            id: comment.id,
            body: comment.body,
            authorName: comment.authorName,
            when: formatDateTime(comment.createdAt, timeZone),
            at: comment.createdAt.toISOString(),
            edited: comment.editedAt !== null,
            canEdit: comment.canEdit,
            canDelete: comment.canDelete,
          }))}
        />
      </Card>
    </section>
  );
}
