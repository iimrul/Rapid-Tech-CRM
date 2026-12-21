import { Panel } from '@/components/ui/panel';
import { formatDateTime } from '@/lib/dates';
import { describeNotification } from '@/lib/notification-text';
import { requireViewer } from '@/server/auth/viewer';
import { listNotifications } from '@/server/notifications/service';
import { businessTimeZone } from '@/server/today';
import { NotificationList } from './notification-list';

export const metadata = { title: 'Notifications' };

export default async function NotificationsPage() {
  const viewer = await requireViewer();
  const [notifications, timeZone] = await Promise.all([
    listNotifications(viewer),
    businessTimeZone(),
  ]);

  return (
    <Panel tone="wash" className="flex flex-1 flex-col gap-6 p-5 md:p-8">
      <NotificationList
        notifications={notifications.map((notification) => ({
          id: notification.id,
          text: describeNotification(notification),
          when: formatDateTime(notification.createdAt, timeZone),
          read: notification.read,
        }))}
      />
    </Panel>
  );
}
