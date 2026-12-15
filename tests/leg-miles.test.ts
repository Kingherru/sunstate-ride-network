import { describe, it, expect, vi } from 'vitest';
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: {} }));
import { legPairs, legMilesKey } from '@/lib/leg-miles.server';
const base = { pickup_address:'1 A St', pickup_city:'Orlando', pickup_state:'FL', pickup_zip:'32801', dropoff_address:'2 B St', dropoff_city:'Tampa', dropoff_state:'FL', dropoff_zip:'33602', additional_stops:[], round_trip:false };
describe('per-leg mileage pairs', () => {
  it('one way is one leg', () => expect(legPairs(base)).toEqual([['1 A St, Orlando, FL, 32801','2 B St, Tampa, FL, 33602']]));
  it('round trip adds the return leg back to pickup', () => expect(legPairs({...base,round_trip:true})[1]).toEqual(['2 B St, Tampa, FL, 33602','1 A St, Orlando, FL, 32801']));
  it('multi trip legs follow stop order', () => { const p=legPairs({...base,additional_stops:[{address:'3 C St',city:'Sanford',state:'FL',zip:'32771'}]}); expect(p).toHaveLength(2); expect(p[1]?.[1]).toBe('3 C St, Sanford, FL, 32771'); });
  it('address change changes the key', () => expect(legMilesKey(legPairs(base))).not.toBe(legMilesKey(legPairs({...base,dropoff_zip:'33603'}))));
});
