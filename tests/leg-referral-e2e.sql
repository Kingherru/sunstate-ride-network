-- Isolated end-to-end leg referral check (run through the project database tool; final RAISE rolls back).
-- Real pilot_accept_offer returns "no longer available" while the Network pilot flag is OFF and the fixture partner lacks eligibility;
-- the verified run reproduces acceptance with apply_referral_legs + fixture selection (see conversation record).
DO $$
DECLARE own uuid:='3620f469-7892-49b9-86f1-d66b1877bc5b'; ou uuid:='2222a3e3-3dad-4af8-804c-03ded3212019';
 pw uuid:='84828f4f-dc7d-4c9e-9605-a1f52d15a919'; pu uuid:='f880efd2-299b-46d6-9a9d-07f4682f0fb3';
 t uuid:='00000000-0000-4000-8000-0000000001e1'; d1 uuid:='00000000-0000-4000-8000-0000000001d1'; pd uuid:='00000000-0000-4000-8000-0000000001d3';
 dist uuid:='00000000-0000-4000-8000-0000000001f1'; wave uuid:='00000000-0000-4000-8000-0000000001a1'; ofr uuid:='00000000-0000-4000-8000-0000000001b1';
 outb uuid; ret uuid; r jsonb; out text:=''; n int; msg text; lnk uuid; em text;
BEGIN
 em:='jaxnemt@gmail.com'; -- fixture owner's verified email (read separately)
 INSERT INTO drivers(id,workspace_id,owner_id,created_by,first_name,last_name,email,status,employment_type,availability,service_capabilities) VALUES (d1,own,ou,ou,'Syn','Own',em,'active','full_time','{"mode":"flexible"}',ARRAY['ambulatory']);
 INSERT INTO drivers(id,workspace_id,owner_id,created_by,first_name,last_name,status,employment_type,availability,service_capabilities) VALUES (pd,pw,pu,pu,'Syn','Partner','active','independent_contractor','{"mode":"flexible"}',ARRAY['ambulatory']);
 INSERT INTO trips(id,patient_first_name,patient_last_name,pickup_address,pickup_city,pickup_date,pickup_time,dropoff_address,dropoff_city,created_by,assigned_to,trip_kind,transport_type,status,round_trip,return_pickup_time,pickup_state,dropoff_state)
 VALUES (t,'Syn','Rider','1 Synthetic Way','Orlando','2026-12-10','09:00','2 Synthetic Ave','Kissimmee','e9ad9129-cedd-46bd-920e-92cba48245f4',ou,'passenger','ambulatory','scheduled',true,'15:00','FL','FL');
 SELECT id INTO outb FROM trip_schedule_legs WHERE trip_id=t AND leg_key='outbound'; SELECT id INTO ret FROM trip_schedule_legs WHERE trip_id=t AND leg_key='return';
 out:='split_legs='||(outb IS NOT NULL AND ret IS NOT NULL AND outb<>ret);
 -- Return-only distribution + partner offer (fixture rows; eligibility guards bypassed only for these inserts).
 SET LOCAL session_replication_role=replica;
 INSERT INTO trip_distributions(id,trip_id,acting_person_id,submission_source,source_mfn_id,service_type,pickup_area,destination_area,pickup_date,pickup_time,trip_type,amount_cents,capability,pickup_lat,pickup_lng,expires_at,leg_ids,status,source_workspace_id)
 VALUES(dist,t,ou,'provider_shared','SYN','ambulatory','Kissimmee','Orlando','2026-12-10','15:00','one_way',5000,'ambulatory',28.5,-81.4,now()+interval '1 day',ARRAY[ret],'offers_sent',own);
 INSERT INTO trip_distribution_waves(id,distribution_id,radius_miles,sent_by) VALUES(wave,dist,25,ou);
 INSERT INTO provider_trip_offers(id,distribution_id,wave_id,provider_workspace_id,amount_cents,expires_at,status) VALUES(ofr,dist,wave,pw,5000,now()+interval '1 day','pending');
 SET LOCAL session_replication_role=origin;
 SET LOCAL role authenticated;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',pu,'role','authenticated')::text,true);
 r:=network_accept_offer(ofr,false); out:=out||' | accept='||coalesce(r::text,'ok');
 BEGIN r:=network_accept_offer(ofr,false); out:=out||' | accept_retry='||coalesce(r::text,'ok'); EXCEPTION WHEN OTHERS THEN out:=out||' | accept_retry_refused='||left(SQLERRM,50); END;
 SELECT count(*) INTO n FROM trip_schedule_legs WHERE trip_id=t AND performing_workspace_id=pw; out:=out||' | partner_legs='||n;
 SELECT count(*) INTO n FROM trips WHERE network_distribution_id=dist; out:=out||' whole_trip_transferred='||n;
 SELECT count(*) INTO n FROM trip_schedule_legs WHERE trip_id=t; out:=out||' partner_visible_legs='||n;
 BEGIN r:=assign_schedule_leg(t,'outbound','2026-12-10',pd,NULL,'09:00','10:00'); out:=out||' | partner_assign_outbound=ALLOWED'; EXCEPTION WHEN OTHERS THEN out:=out||' | partner_assign_outbound_blocked'; END;
 r:=assign_schedule_leg(t,'return','2026-12-10',pd,NULL,'15:00','16:00'); r:=set_schedule_leg_payout(ret,2800,'w9');
 PERFORM set_config('request.jwt.claims',json_build_object('sub',ou,'role','authenticated')::text,true);
 BEGIN r:=assign_schedule_leg(t,'return','2026-12-10',d1,NULL,'15:00','16:00'); out:=out||' | owner_moves_referred=ALLOWED'; EXCEPTION WHEN OTHERS THEN out:=out||' | owner_moves_referred_blocked'; END;
 r:=assign_schedule_leg(t,'outbound','2026-12-10',d1,NULL,'09:00','10:00'); r:=set_schedule_leg_payout(outb,4500,'w2');
 r:=complete_schedule_leg(outb); out:=out||' | outbound_done booking_completed='||(r->>'booking_completed');
 SELECT status INTO msg FROM trips WHERE id=t; out:=out||' booking='||msg;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',pu,'role','authenticated')::text,true);
 BEGIN PERFORM network_record_completion(dist,true); out:=out||' | early_settle=ALLOWED'; EXCEPTION WHEN OTHERS THEN out:=out||' | early_settle_blocked'; END;
 r:=complete_schedule_leg(ret); out:=out||' | return_done booking_completed='||(r->>'booking_completed');
 r:=complete_schedule_leg(ret); out:=out||' retry_already='||(r->>'already');
 PERFORM network_record_completion(dist,true); PERFORM network_record_completion(dist,true);
 SELECT count(*), max(state), max(receiver_payout_cents)::text INTO n, msg, em FROM network_settlements WHERE distribution_id=dist;
 out:=out||' | settlements='||n||' state='||coalesce(msg,'-')||' receiver_payout='||coalesce(em,'-');
 SELECT coalesce(sum(payout_cents),0) INTO n FROM trip_schedule_legs WHERE trip_id=t AND status='completed' AND performing_workspace_id=pw; out:=out||' | partner_report_payout='||n;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',ou,'role','authenticated')::text,true);
 SELECT status INTO msg FROM trips WHERE id=t; out:=out||' booking='||msg;
 SELECT coalesce(sum(payout_cents),0) INTO n FROM trip_schedule_legs WHERE trip_id=t AND status='completed' AND coalesce(performing_workspace_id,workspace_id)=own; out:=out||' owner_report_payout='||n;
 -- Driver account link: invite twice, accept twice as the matching verified user, then revoke.
 r:=invite_driver_account(d1); lnk:=(r->>'id')::uuid; r:=invite_driver_account(d1); out:=out||' | invite_retry_already='||(r->>'already');
 SELECT count(*) INTO n FROM my_driver_invitations() WHERE id=lnk; out:=out||' invite_visible='||n;
 r:=accept_driver_invitation(lnk); r:=accept_driver_invitation(lnk); out:=out||' accept_retry_already='||(r->>'already');
 SELECT count(*) INTO n FROM my_driver_legs('2026-12-01','2026-12-31') WHERE trip_id=t; out:=out||' driver_legs='||n;
 r:=revoke_driver_account(lnk,'test'); SELECT count(*) INTO n FROM my_driver_legs('2026-12-01','2026-12-31') WHERE trip_id=t; out:=out||' legs_after_revoke='||n;
 SELECT status INTO msg FROM driver_account_links WHERE id=lnk; out:=out||' link='||msg;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',pu,'role','authenticated')::text,true);
 SELECT count(*) INTO n FROM driver_account_links WHERE id=lnk; out:=out||' partner_sees_link='||n;
 RAISE EXCEPTION 'RESULT %', out;
END $$;
