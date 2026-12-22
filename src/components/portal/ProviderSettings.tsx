import { W2PaySettings } from './W2PaySettings';
import { DriverAssignmentEmailSwitch } from './DriverAssignmentEmailSwitch';
import { useState } from 'react';
import { Building2, CircleDollarSign, CreditCard, LockKeyhole } from 'lucide-react';
import { PortalTabbedLayout } from './PortalTabbedLayout';
import { BusinessPermissions } from './BusinessPermissions';
import { PersonalSecurity } from './PersonalSecurity';
import { PersonalSettings } from './PersonalSettings';
import { BusinessInfoPanel } from '@/components/dashboard/BusinessInfoPanel';
import { NetworkProfileForm } from '@/components/network/NetworkProfileForm';
import { ProviderCredentialsPanel } from '@/components/dashboard/ProviderCredentialsPanel';
import { IntegrationsPanel } from '@/components/dashboard/IntegrationsPanel';
import { ProviderPlatformRequests } from '@/components/messaging/PlatformRequests';
import { ProviderExports } from './ProviderExports';
import { ApiCredentials } from './ApiCredentials';
import { usePortalPreview,usePortalQuery } from './preview-data';
import {useServerFn} from '@tanstack/react-start';
import {getProviderSetup} from '@/lib/provider-setup.functions';
import {ContractorEligibility} from './ContractorEligibility';
import {ContractorRequirements} from './ContractorRequirements';
import {ContractorMembership} from './ContractorMembership';
import {ContractorListing} from './ContractorListing';
import { PROVIDER_VERIFICATION_POLICY } from '@/lib/account-settings-rules';
import { ProviderVerificationBadge } from './ProviderVerificationBadge';
import { VerificationEvidence, BusinessEvidenceEditor } from './VerificationEvidence';
import { Link } from '@tanstack/react-router';
import { SettingsProfile } from './SettingsProfile';
import { SettingsRates } from './SettingsRates';
import { SettingsBilling } from './SettingsBilling';
import { AdditionalFees } from './AdditionalFees';
import { ProviderSetup } from './ProviderSetup';
import { SignInPreference } from './SignInPreference';
import { ScheduleClockPreference } from './ScheduleClockPreference';
import { InterfaceSize } from './InterfaceSize';
import { BusinessContactSettings } from '@/components/onboarding/BusinessContactSettings';
import { TripDispatchSettings } from './TripCommunicationSettings';
import { SecureEmailChange } from './SecureEmailChange';
import {ProviderClassification} from './ProviderClassification';
import {NearbySettings} from '@/components/network/NearbySettings';
import {MarketplaceRadiusSetting} from './MarketplaceTrips';
import {RegionalServiceAreas} from '@/components/network/RegionalServiceAreas';

// Four tabs, as approved. Every earlier section name and bookmark still lands on the tab that now holds it.
const sections = [
  { value: 'profile', label: 'Business Information & Profile', icon: Building2 },
  { value: 'rates', label: 'Rates & Payments', icon: CircleDollarSign },
  { value: 'preferences', label: 'Preferences & Security', icon: LockKeyhole },
  { value: 'billing', label: 'Membership & Billing', icon: CreditCard },
];
type Tab = 'profile' | 'rates' | 'preferences' | 'billing';
const legacyTabs: Record<string, Tab> = { profile: 'profile', business: 'profile', contact: 'profile', documents: 'profile', credentials: 'profile', verification: 'profile', team: 'profile', integrations: 'profile', services: 'rates', areas: 'rates', pricing: 'rates', rates: 'rates', accessibility: 'preferences', preferences: 'preferences', account: 'preferences', notifications: 'preferences', requests: 'preferences', security: 'preferences', membership: 'billing', billing: 'billing', payouts: 'billing' };
/** Tab for any current or earlier section name. */
export const settingsGroupFor = (section: string | undefined): string => legacyTabs[section ?? ''] ?? 'profile';
export const SETTINGS_GROUP = legacyTabs;
const aliases: Record<string, string> = Object.fromEntries(Object.entries(legacyTabs).filter(([k, v]) => k !== v));
const More = ({ title, children }: { title: string; children: React.ReactNode }) => <details className="portal-business-section"><summary className="portal-business-heading ds-label cursor-pointer">{title}</summary><div className="portal-business-body space-y-5">{children}</div></details>;
/** Legacy person-owned documents/integrations remain owner-only, not implicitly shared. */
export function ProviderSettings({ workspaceId, role, email, initialSection = 'profile', accountDetails, setupAction, teamMessaging, financialTools }: { workspaceId: string; role: string; email?: string | null; initialSection?: string; accountDetails?: React.ReactNode; setupAction?: React.ReactNode; teamMessaging?: React.ReactNode; financialTools?: React.ReactNode }) {
  const [tab, setTab] = useState(settingsGroupFor(initialSection));
  const preview = usePortalPreview(); const owner = role === 'owner'; const canManage = owner || role === 'admin';
  const getSetup=useServerFn(getProviderSetup);const setup=usePortalQuery({queryKey:['provider-setup',workspaceId],queryFn:()=>getSetup({data:{workspaceId}})});const contractor=setup.data?.provider_subtype==='independent_contractor';
  return <div className="portal-settings-modules"><PortalTabbedLayout label="Settings sections" queryKey="section" aliases={aliases} value={tab} onChange={setTab} options={sections}>
    <div className="portal-business-form min-w-0 space-y-5">
    {tab === 'profile' && <>
      {setupAction}
      <SettingsProfile workspaceId={workspaceId} canManage={canManage} />
      <More title="Service areas, capabilities & listing"><RegionalServiceAreas workspaceId={workspaceId} canEdit={canManage}/><NetworkProfileForm workspaceId={workspaceId} section="operations" canEdit={canManage} /><ContractorListing workspaceId={workspaceId} contractor={contractor}/><NearbySettings workspaceId={workspaceId}/></More>
      <More title="Verification & credential documents">
        {contractor&&<><ContractorEligibility workspaceId={workspaceId}/><ContractorRequirements workspaceId={workspaceId}/><Link to="/onboarding" className="ds-label text-ds-link underline">Continue contractor intake</Link></>}
        {preview.active ? <p className="ds-support">Preview only. Document uploads are unavailable.</p> : owner ? <ProviderCredentialsPanel /> : <p className="ds-support">Legacy documents are available to their owner only.</p>}
        <BusinessContactSettings workspaceId={workspaceId} canEdit={canManage} />
        {preview.active ? <p className="ds-support">Preview only. Business attestations cannot be saved.</p> : <BusinessEvidenceEditor workspaceId={workspaceId} />}
        <section className="portal-business-section"><div className="portal-business-body space-y-5">
      <h2 className="ds-subheading uppercase text-ds-primary">Business verification</h2>
      <ProviderVerificationBadge workspaceId={workspaceId} />
      <VerificationEvidence workspaceId={workspaceId} />
      <details><summary className="ds-label cursor-pointer text-ds-primary">Verification levels & requirements</summary><div className="mt-4 space-y-4"><div className="space-y-2">
        <h3 className="ds-label text-ds-primary">Semi-Verified — Light Blue</h3>
        <p className="ds-body">Requires a successful qualifying Provider Base Membership payment, with membership current and in good standing. The {PROVIDER_VERIFICATION_POLICY.trialDays}-day free trial alone does not qualify.</p>
        <p className="ds-support">The free trial, trip platform fees, Stripe fees, pending or failed payments and refunds do not qualify.</p>
      </div>
      <div className="space-y-2">
        <h3 className="ds-label text-ds-primary">Verified — Blue</h3>
        <p className="ds-body">Requires current qualifying membership, complete business and service details, Stripe business and payout verification, and all applicable documents present and current.</p>
        <details><summary className="ds-support cursor-pointer font-semibold text-ds-primary">Required details and documents</summary>
          <ul className="ds-support mt-3 list-disc space-y-2 pl-5">
            <li>Legal business name, applicable DBA and registration number, business type, authorized representative, business address, service location or base, business phone and email, dispatch contacts and permanent MFN ID.</li>
            <li>At least one approved active service; coverage, operating days and hours, after-hours availability, minimum advance notice, applicable active vehicles and capacity, accepted payer or trip types, and acknowledgment of Network payment, completion and conduct rules.</li>
            <li>Commercial automobile insurance for transportation vehicles, general liability, and applicable workers’ compensation or exemption; carrier, policy type, effective and expiration dates, and Certificate of Insurance.</li>
            <li>Completed W-9, applicable Florida registration or DBA documentation, active vehicle registration, applicable transportation or local licenses, and workers’ compensation certificate or exemption.</li>
            <li>Professional liability and cargo coverage apply only when services or contracts require them. Medicaid, AHCA, broker, NPI and other program credentials apply only when participation is claimed.</li>
            <li>Document business names must reasonably match the account. Missing, expired, failed or removed requirements pause the blue badge.</li>
          </ul>
        </details>
        <p className="ds-support">The badge confirms completion of platform requirements, not document authenticity or government endorsement. Insurance documents, W-9, policy numbers, tax information and personal identification are not public.</p>
      </div>
      <div className="space-y-2">
        <h3 className="ds-label text-ds-primary">Super Verified — Gold</h3>
        <p className="ds-body">Requires Verified status and at least {PROVIDER_VERIFICATION_POLICY.goldTrips} completed trips sent through Network, with receiving providers paid in full and the five most recent qualifying payments initiated on time. No overdue Network payments, active disputes or suspensions are allowed.</p>
        <p className="ds-support">Initiate payment within {PROVIDER_VERIFICATION_POLICY.paymentBusinessDays} business days after the receiving provider marks Completed and supplies required completion information. Report a legitimate dispute within {PROVIDER_VERIFICATION_POLICY.disputeHours} hours; a submitted dispute pauses the deadline until reviewed. Stripe processing and payout-transfer time are separate.</p>
        <p className="ds-support">Canceled, declined, refunded, test and demo trips do not count. Gold pauses for overdue payments and returns when eligibility is restored. Automatic level changes will be permanently audited; no administrator approval is required.</p>
      </div>
    </div></details></div></section>
        <details><summary className="ds-label cursor-pointer text-ds-primary">Previous application & privacy acknowledgment</summary><div className="mt-3"><BusinessInfoPanel /></div></details>
      </More>
      <More title="Team, contractors & integrations"><BusinessPermissions workspaceId={workspaceId} />{teamMessaging ?? <p className="ds-support">Preview only. Team messaging permissions cannot be changed.</p>}<ProviderSetup workspaceId={workspaceId} delay/><TripDispatchSettings workspaceId={workspaceId} canEdit={canManage}/><ApiCredentials /><p className="ds-support">Dispatch software: saving credentials does not verify a live connection; no vendor is connected in this release.</p>{owner ? <IntegrationsPanel /> : <p className="ds-support">Integration setup is limited to the account owner.</p>}{accountDetails}</More>
    </>}
    {tab === 'rates' && <>{contractor ? <ContractorEligibility workspaceId={workspaceId}/> : <SettingsRates workspaceId={workspaceId} canEdit={canManage} />}<More title="Driver pay (W-2)"><W2PaySettings workspaceId={workspaceId} canEdit={canManage}/></More></>}
    {tab === 'preferences' && <>
      <InterfaceSize/><ScheduleClockPreference/><SignInPreference /><MarketplaceRadiusSetting workspaceId={workspaceId} canEdit={canManage}/>
      <DriverAssignmentEmailSwitch workspaceId={workspaceId} canEdit={canManage} />
      <AdditionalFees workspaceId={workspaceId} canEdit={canManage} />
      <PersonalSecurity email={email} securityOnly inline />
      <More title="Personal details, notifications & help"><PersonalSettings section="profile" /><PersonalSettings section="notifications" /><ProviderPlatformRequests workspaceId={workspaceId} /></More>
    </>}
    {tab === 'billing' && (contractor ? <ContractorMembership/> : <SettingsBilling workspaceId={workspaceId} role={role} financialTools={financialTools ?? <p className="ds-support">Preview only. No payout actions are available.</p>} />)}
    </div>
  </PortalTabbedLayout></div>;
}
