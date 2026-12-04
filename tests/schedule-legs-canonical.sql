-- Isolated check: synthetic booking/drivers/referral, everything rolled back by the final RAISE. Run through the project database tool.
DO $$
DECLARE own uuid:='3620f469-7892-49b9-86f1-d66b1877bc5b'; ou uuid:='2222a3e3-3dad-4af8-804c-03ded3212019';
 pw uuid:='84828f4f-dc7d-4c9e-9605-a1f52d15a919'; pu uuid:='f880efd2-299b-46d6-9a9d-07f4682f0fb3';
 t uuid:='00000000-0000-4000-8000-0000000000e1'; d1 uuid:='00000000-0000-4000-8000-0000000000d1'; d2 uuid:='00000000-0000-4000-8000-0000000000d2'; pd uuid:='00000000-0000-4000-8000-0000000000d3';
 dist uuid:='00000000-0000-4000-8000-0000000000f1'; outb uuid; ret uuid; ret2 uuid; r jsonb; out text:=''; n int; msg text;
BEGIN
 PERFORM set_config('request.jwt.claims',json_build_object('sub',ou,'role','authenticated')::text,true);
 INSERT INTO drivers(id,workspace_id,owner_id,created_by,first_name,last_name,status,employment_type,availability,service_capabilities) VALUES (d1,own,ou,ou,'Syn','One','active','full_time','{"mode":"flexible"}',ARRAY['ambulatory']);
 INSERT INTO drivers(id,workspace_id,owner_id,created_by,first_name,last_name,status,employment_type,availability,service_capabilities) VALUES (d2,own,ou,ou,'Syn','Two','active','independent_contractor','{"mode":"flexible"}',ARRAY['ambulatory']);
 INSERT INTO drivers(id,workspace_id,owner_id,created_by,first_name,last_name,status,employment_type,availability,service_capabilities) VALUES (pd,pw,pu,pu,'Partner','Drv','active','full_time','{"mode":"flexible"}',ARRAY['ambulatory']);
 INSERT INTO trips(id,patient_first_name,patient_last_name,pickup_address,pickup_city,pickup_date,pickup_time,dropoff_address,dropoff_city,created_by,assigned_to,trip_kind,transport_type,status,round_trip,return_pickup_time,pickup_state,dropoff_state)
 VALUES (t,'Syn','Rider','1 Synthetic Way','Orlando','2026-12-09','09:00','2 Synthetic Ave','Kissimmee','e9ad9129-cedd-46bd-920e-92cba48245f4',ou,'passenger','ambulatory','scheduled',true,'15:00','FL','FL');
 SELECT count(*) INTO n FROM trip_schedule_legs WHERE trip_id=t AND retired_at IS NULL; out:=out||'legs_on_create='||n;
 SELECT id INTO outb FROM trip_schedule_legs WHERE trip_id=t AND leg_key='outbound'; SELECT id INTO ret FROM trip_schedule_legs WHERE trip_id=t AND leg_key='return';
 SET LOCAL role authenticated;
 r:=assign_schedule_leg(t,'outbound','2026-12-09',d1,NULL,'09:00','10:00');
 r:=assign_schedule_leg(t,'return','2026-12-09',d2,NULL,'09:30','10:30'); out:=out||' | sibling_overlap_saved='||(jsonb_array_length(r->'overlaps')=0)::text||'(diff drivers)';
 r:=assign_schedule_leg(t,'return','2026-12-09',d1,NULL,'09:30','10:30'); out:=out||' | same_driver_overlap_warns='||jsonb_array_length(r->'overlaps');
 r:=assign_schedule_leg(t,'return','2026-12-09',d2,NULL,'15:00','16:00');
 r:=set_schedule_leg_payout(outb,4500,'w2'); r:=set_schedule_leg_payout(ret,3000,'w9');
 r:=set_schedule_leg_payout(ret,3000,'w9'); out:=out||' | payout_retry_unchanged='||(r->>'unchanged');
 SELECT string_agg(leg_key||':'||driver_id::text||':'||payout_cents||':'||payout_kind,',' ORDER BY sequence) INTO msg FROM trip_schedule_legs WHERE trip_id=t AND retired_at IS NULL; out:=out||' | two_drivers_two_payouts='||msg;
 -- Booking edit (time of return) keeps leg identity; outbound untouched.
 UPDATE trips SET return_pickup_time='16:00' WHERE id=t;
 SELECT id INTO ret2 FROM trip_schedule_legs WHERE trip_id=t AND leg_key='return' AND retired_at IS NULL; out:=out||' | return_id_stable_after_edit='||(ret2=ret)::text;
 SELECT start_time::text INTO msg FROM trip_schedule_legs WHERE id=outb; out:=out||' outbound_start='||msg;
 r:=complete_schedule_leg(outb); r:=complete_schedule_leg(outb); out:=out||' | complete_retry_already='||(r->>'already');
 SELECT status INTO msg FROM trip_schedule_legs WHERE id=ret; out:=out||' return_status='||msg;
 RESET role;
 -- Refer only the return leg (distribution guards bypassed for the fixture row only).
 SET LOCAL session_replication_role=replica;
 INSERT INTO trip_distributions(id,trip_id,acting_person_id,submission_source,source_mfn_id,service_type,pickup_area,destination_area,pickup_date,pickup_time,trip_type,amount_cents,capability,pickup_lat,pickup_lng,expires_at,leg_ids,status,source_workspace_id)
 VALUES(dist,t,ou,'provider_shared','SYN','ambulatory','Kissimmee','Orlando','2026-12-09','16:00','one_way',5001,'ambulatory',28.5,-81.4,now()+interval '1 day',ARRAY[ret],'provider_selected',own);
 SET LOCAL session_replication_role=origin;
 PERFORM apply_referral_legs(dist,t,pw,5001); PERFORM apply_referral_legs(dist,t,pw,5001);
 SELECT driver_id IS NULL AND performing_workspace_id=pw AND referral_amount_cents=5001 INTO STRICT msg FROM trip_schedule_legs WHERE id=ret; out:=out||' | referred_return_once='||msg;
 SELECT count(*) INTO n FROM trip_dispatch_events WHERE trip_id=t AND event_type='legs_referred'; out:=out||' events='||n;
 BEGIN INSERT INTO trip_distributions(trip_id,acting_person_id,submission_source,source_mfn_id,service_type,pickup_area,destination_area,pickup_date,pickup_time,trip_type,amount_cents,capability,pickup_lat,pickup_lng,expires_at,leg_ids,source_workspace_id)
   VALUES(t,ou,'provider_shared','SYN2','ambulatory','a','b','2026-12-09','16:00','one_way',100,'ambulatory',28.5,-81.4,now()+interval '1 day',ARRAY[ret],own); out:=out||' | duplicate_referral=ALLOWED';
 EXCEPTION WHEN OTHERS THEN out:=out||' | duplicate_referral_blocked='||left(SQLERRM,60); END;
 BEGIN UPDATE trips SET round_trip=false WHERE id=t; out:=out||' | edit_removing_referred=ALLOWED'; EXCEPTION WHEN OTHERS THEN out:=out||' | edit_removing_referred_blocked'; END;
 -- Owner can no longer move the referred leg; partner sees only that leg and completes it.
 SET LOCAL role authenticated;
 BEGIN r:=assign_schedule_leg(t,'return','2026-12-09',d2,NULL,'16:00','17:00'); out:=out||' | owner_moves_referred=ALLOWED'; EXCEPTION WHEN OTHERS THEN out:=out||' | owner_moves_referred_blocked'; END;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',pu,'role','authenticated')::text,true);
 SELECT count(*) INTO n FROM trip_schedule_legs WHERE trip_id=t; out:=out||' | partner_rls_rows='||n;
 SELECT count(*) INTO n FROM trips WHERE id=t; out:=out||' partner_trip_rows='||n;
 SELECT count(*) INTO n FROM partner_referral_legs(pw,'2026-12-09','2026-12-09') WHERE trip_id=t; out:=out||' partner_rpc_legs='||n;
 BEGIN r:=complete_schedule_leg(outb); out:=out||' | partner_completes_outbound=ALLOWED'; EXCEPTION WHEN OTHERS THEN out:=out||' | partner_cannot_touch_outbound'; END;
 r:=assign_schedule_leg(t,'return','2026-12-09',pd,NULL,'16:00','17:00');
 r:=set_schedule_leg_payout(ret,2800,'w2'); r:=complete_schedule_leg(ret); r:=complete_schedule_leg(ret); out:=out||' | partner_complete_retry_already='||(r->>'already');
 PERFORM set_config('request.jwt.claims',json_build_object('sub',ou,'role','authenticated')::text,true);
 SELECT string_agg(leg_key||':'||status||':'||coalesce(payout_cents::text,'-')||':'||coalesce(referral_amount_cents::text,'-'),',' ORDER BY sequence) INTO msg FROM trip_schedule_legs WHERE trip_id=t; out:=out||' | final='||msg;
 SELECT status INTO msg FROM trips WHERE id=t; out:=out||' booking_status='||msg;
 RAISE EXCEPTION 'RESULT %', out;
END $$;

-- Second block: leg-scope guard only (other distribution triggers disabled inside the rolled-back transaction).
-- Expect: return_only_scope=true, offer shows the return route/time, same_leg_twice_blocked, whole_while_return_open_blocked, separate_outbound_referral_ok=true.
-- (See conversation record for the exact statements; uses trip ...e2 and app.referral_legs.)
