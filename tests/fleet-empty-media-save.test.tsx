import React from 'react';
import {act,create,type ReactTestRenderer} from 'react-test-renderer';
import {beforeEach,expect,it,vi} from 'vitest';

const {upsertVehicle,upsertDriver}=vi.hoisted(()=>({upsertVehicle:vi.fn(async()=>({id:'vehicle-saved'})),upsertDriver:vi.fn(async()=>({id:'driver-saved'}))}));
vi.mock('@/lib/fleet.functions',()=>({upsertVehicle,upsertDriver,listDrivers:vi.fn(),listVehicles:vi.fn(),getVehicleForEditing:vi.fn(),sendDriverWeeklySchedule:vi.fn()}));
vi.mock('@/lib/medicaid.functions',()=>({listMyCredentials:vi.fn(),openCredentialDocument:vi.fn()}));
vi.mock('@/components/portal/preview-data',()=>({usePortalPreview:()=>({active:false,examples:true}),usePortalQuery:()=>({data:[]}),usePortalMutation:(options:any)=>({mutate:()=>options.mutationFn(),isPending:false}),previewBlocked:vi.fn()}));
vi.mock('@/components/portal/VehicleMediaSlots',()=>({VehicleMediaSlots:()=> <section aria-label="Optional vehicle slots">Vehicle insurance document; Vehicle photo 1; Vehicle photo 2; Vehicle photo 3</section>}));
vi.mock('@/components/portal/DriverEmployeeDocuments',()=>({DriverEmployeeDocuments:()=> <section aria-label="Optional driver slot">Driver’s license</section>}));
vi.mock('@/components/portal/DriverScheduleBase',()=>({DriverScheduleBase:()=>null}));
vi.mock('@/components/portal/DetailOverlayFrame',()=>({DetailOverlayFrame:({children}:any)=><div>{children}</div>}));
vi.mock('@/components/portal/DetailSection',()=>({DetailSection:({children}:any)=><section>{children}</section>}));
vi.mock('@/components/portal/use-detail-window',()=>({useDetailWindow:()=>({})}));
vi.mock('@/components/forms/RegionalAddressFields',()=>({RegionalAddressFields:()=>null}));
vi.mock('@/components/forms/RegionalAreaEditor',()=>({RegionalAreaEditor:()=>null,emptyAreaSettings:()=>({areas:[]})}));
vi.mock('@/components/ds/controls',()=>({DsButton:({children,...props}:any)=><button {...props}>{children}</button>,DsSelect:(props:any)=><select {...props}/>,DsField:({label,children}:any)=><label>{label}{children({})}</label>}));
vi.mock('@/components/portal/FleetStatusControl',()=>({FleetStatusControl:()=>null,FleetFilterBar:()=>null,useFleetFilter:()=>[{},vi.fn()],applyFleetFilter:(rows:any[])=>rows}));
vi.mock('sonner',()=>({toast:{success:vi.fn(),error:vi.fn()}}));

import {DriverDialog,VehicleDialog} from '@/components/dashboard/FleetPanel';
const vehicle={name:'Synthetic van',make:'Test',model:'Van',model_year:2026,plate:'TEST1',vehicle_category:'ambulatory',vehicle_type:'sedan',status:'active',capacity:4,wheelchair_capacity:0,service_capabilities:[],service_features:[]};
const driver={first_name:'Synthetic',last_name:'Driver',status:'active',service_capabilities:[]};
async function submit(renderer:ReactTestRenderer){await act(async()=>{renderer.root.findByType('form').props.onSubmit({preventDefault:vi.fn()});});}
beforeEach(()=>{vi.clearAllMocks();(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;});
it('normal add and edit vehicle saves succeed without any of the four optional slots',async()=>{for(const value of [{...vehicle},{...vehicle,id:'00000000-0000-4000-8000-000000000041',insurance_credential_id:'existing-credential'}]){let renderer:ReactTestRenderer;await act(async()=>{renderer=create(<VehicleDialog v={value} drivers={[]} onClose={vi.fn()} onSaved={vi.fn()}/>);});expect(renderer!.root.findByProps({'aria-label':'Optional vehicle slots'})).toBeTruthy();await submit(renderer!);await act(async()=>renderer!.unmount());}expect(upsertVehicle).toHaveBeenCalledTimes(2);expect((upsertVehicle.mock.calls[1]?.[0] as any).data.insurance_credential_id).toBe('existing-credential');for(const call of upsertVehicle.mock.calls){const input=(call[0] as any).data;expect(input.name).toBe('Synthetic van');expect(input.vehicle_media).toBeUndefined();expect(input.photo1).toBeUndefined();expect(input.photo2).toBeUndefined();expect(input.photo3).toBeUndefined();}});
it('normal add and edit driver saves succeed with the optional license slot empty',async()=>{for(const value of [{...driver},{...driver,id:'00000000-0000-4000-8000-000000000021'}]){let renderer:ReactTestRenderer;await act(async()=>{renderer=create(<DriverDialog d={value} vehicles={[]} onClose={vi.fn()} onSaved={vi.fn()}/>);});await submit(renderer!);await act(async()=>renderer!.unmount());}expect(upsertDriver).toHaveBeenCalledTimes(2);for(const call of upsertDriver.mock.calls){const input=(call[0] as any).data;expect(input.first_name).toBe('Synthetic');expect(input.driver_media).toBeUndefined();expect(input.license_file).toBeUndefined();}});
