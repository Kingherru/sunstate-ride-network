import { useMemo } from "react";
import { listContacts } from "@/lib/crm.functions";
import { listMyPayers } from "@/lib/payers.functions";
import { usePortalQuery } from "@/components/portal/preview-data";
import { PortalTabbedLayout } from "@/components/portal/PortalTabbedLayout";
import { ContactsPanel } from "@/components/dashboard/ContactsPanel";
import { PayersPanel } from "@/components/dashboard/PayersPanel";
import { PatientManagement } from '@/components/portal/PatientManagement';
import { PeopleTable } from '@/components/portal/PeopleTable';

export type ContactOption = { id: string; name: string };

/** Merged Patient/Facility Contacts & Payers page: two tabs over the same
 *  underlying records, so a linked payer contact appears on both tabs without
 *  being duplicated. */
export function ContactsPayersPanel({ tab, onTab,patient=false }: { tab: "patients" | "contacts" | "payers"; onTab: (t: "patients" | "contacts" | "payers") => void;patient?:boolean;workspaceId?:string }) {
  const contactsQ = usePortalQuery({ queryKey: ["contacts"], queryFn: () => listContacts() });
  const payersQ = usePortalQuery({ queryKey: ["my-payers"], queryFn: () => listMyPayers() });

  const payerOptions = useMemo(
    () => (payersQ.data ?? []).map((p) => ({ id: p.id, name: p.name })),
    [payersQ.data],
  );
  const contactOptions: ContactOption[] = useMemo(
    () =>
      (contactsQ.data ?? []).map((c: any) => ({
        id: c.id,
        name: c.company_name || `${c.first_name ?? ""} ${c.last_name ?? ""}`.trim() || "Unnamed contact",
      })),
    [contactsQ.data],
  );

  if (!patient) {
    // Provider/facility People: one combined table; old patients/contacts/payers deep links land on it.
    return <div className="portal-compact-module space-y-4"><PortalTabbedLayout label="People sections" value="patients" onChange={onTab}
      options={[{ value: 'patients' as const, label: 'People' }]}>
      <PeopleTable /></PortalTabbedLayout></div>;
  }
  return (
    <div className="portal-compact-module space-y-4">
      <PortalTabbedLayout
        label="People sections"
        value={tab}
        onChange={onTab}
        options={[...(!patient?[{value:'patients' as const,label:'Patients'}]:[]),{ value: "contacts" as const, label: "Contacts" }, { value: "payers" as const, label: "Payers" }]}
      >
      {tab === "patients"&&!patient ? <PatientManagement /> : tab === "contacts"||tab==='patients' ? <ContactsPanel payers={payerOptions} /> : <PayersPanel contacts={contactOptions} />}
    </PortalTabbedLayout>
    </div>
  );
}
