import { Panel } from '@/components/ui/panel';
import { TIME_ZONES } from '@/lib/time-zones';
import { requireAdmin } from '@/server/auth/viewer';
import { getSettings } from '@/server/settings/service';
import { businessToday, defaultTimeZone } from '@/server/today';
import { LogoCard } from './logo-card';
import { SettingsForm } from './settings-form';

export const metadata = { title: 'Settings' };

export default async function SettingsPage() {
  // Admins only: anyone else gets the not-found page.
  const viewer = await requireAdmin();
  const [settings, today] = await Promise.all([getSettings(viewer), businessToday()]);

  return (
    <Panel tone="wash" className="flex flex-1 flex-col gap-6 p-5 md:p-8">
      <SettingsForm
        settings={settings}
        zones={TIME_ZONES}
        defaultZone={defaultTimeZone()}
        today={today}
      >
        <LogoCard hasLogo={settings.hasLogo} />
      </SettingsForm>
    </Panel>
  );
}
