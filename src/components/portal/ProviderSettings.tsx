import { useState } from 'react';
import { Building2, CircleDollarSign, CreditCard, KeyRound, LockKeyhole } from 'lucide-react';
import { PortalTabbedLayout } from './PortalTabbedLayout';
import { PersonalSettings } from './PersonalSettings';
import { ProviderPlatformRequests } from '@/components/messaging/PlatformRequests';
import { usePortalQuery } from './preview-data';
import { useServerFn } from '@tanstack/react-start';
import { getProviderSetup } from '@/lib/provider-setup.functions';
import { ContractorEligibility } from './ContractorEligibility';
import { ContractorMembership } from './ContractorMembership';
import { SettingsProfile } from './SettingsProfile';
import { SettingsRates } from './SettingsRates';
import { SettingsBilling } from './SettingsBilling';
import { SettingsPreferences } from './SettingsPreferences';
import { SettingsApi } from './SettingsApi';

// Four approved tabs plus API. Every earlier section name and bookmark still lands on the tab that now holds it.
const sections = [
  { value: 'profile', label: 'Business Information & Profile', icon: Building2 },
  { value: 'rates', label: 'Rates & Payments', icon: CircleDollarSign },
  { value: 'preferences', label: 'Preferences & Security', icon: LockKeyhole },
  { value: 'billing', label: 'Membership & Billing', icon: CreditCard },
  { value: 'api', label: 'API', icon: KeyRound },
];
type Tab = 'profile' | 'rates' | 'preferences' | 'billing' | 'api';
const legacyTabs: Record<string, Tab> = { profile: 'profile', business: 'profile', contact: 'profile', documents: 'profile', credentials: 'profile', verification: 'profile', team: 'profile', integrations: 'api', api: 'api', services: 'rates', areas: 'rates', pricing: 'rates', rates: 'rates', accessibility: 'preferences', preferences: 'preferences', account: 'preferences', notifications: 'preferences', requests: 'preferences', security: 'preferences', membership: 'billing', billing: 'billing', payouts: 'billing' };
/** Tab for any current or earlier section name. */
export const settingsGroupFor = (section: string | undefined): string => legacyTabs[section ?? ''] ?? 'profile';
export const SETTINGS_GROUP = legacyTabs;
const aliases: Record<string, string> = Object.fromEntries(Object.entries(legacyTabs).filter(([k, v]) => k !== v));
const More = ({ title, children }: { title: string; children: React.ReactNode }) => <details className="portal-business-section"><summary className="portal-business-heading ds-label cursor-pointer">{title}</summary><div className="portal-business-body space-y-5">{children}</div></details>;
/**
 * Main Settings shows only the approved tabs. Service-area listings, contractor visibility, nearby opportunities,
 * the duplicate verification documents, team and vendor integrations keep their data and components but are not listed here.
 */
export function ProviderSettings({ workspaceId, role, email, initialSection = 'profile', setupAction, financialTools }: { workspaceId: string; role: string; email?: string | null; initialSection?: string; accountDetails?: React.ReactNode; setupAction?: React.ReactNode; teamMessaging?: React.ReactNode; financialTools?: React.ReactNode }) {
  const [tab, setTab] = useState(settingsGroupFor(initialSection));
  const owner = role === 'owner'; const canManage = owner || role === 'admin';
  const getSetup=useServerFn(getProviderSetup);const setup=usePortalQuery({queryKey:['provider-setup',workspaceId],queryFn:()=>getSetup({data:{workspaceId}})});const contractor=setup.data?.provider_subtype==='independent_contractor';
  return <div className="portal-settings-modules"><PortalTabbedLayout label="Settings sections" queryKey="section" aliases={aliases} value={tab} onChange={setTab} options={sections}>
    <div className="portal-business-form min-w-0 space-y-5">
    {tab === 'profile' && <>{setupAction}<SettingsProfile workspaceId={workspaceId} canManage={canManage} /></>}
    {tab === 'rates' && (contractor ? <ContractorEligibility workspaceId={workspaceId}/> : <SettingsRates workspaceId={workspaceId} canEdit={canManage} />)}
    {tab === 'preferences' && <>
      <SettingsPreferences workspaceId={workspaceId} canEdit={canManage} email={email} />
      <More title="Personal details, notifications & help"><PersonalSettings section="profile" /><PersonalSettings section="notifications" /><ProviderPlatformRequests workspaceId={workspaceId} /></More>
    </>}
    {tab === 'billing' && (contractor ? <ContractorMembership/> : <SettingsBilling workspaceId={workspaceId} role={role} financialTools={financialTools ?? <p className="ds-support">Preview only. No payout actions are available.</p>} />)}
    {tab === 'api' && <SettingsApi owner={owner} />}
    </div>
  </PortalTabbedLayout></div>;
}
