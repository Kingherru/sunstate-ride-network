import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
/** Isolated check of the atomic People payer-link move and the contact/payer pointer sync. */
const db = new PGlite();
const P = '00000000-0000-4000-8000-0000000000f1', C1 = '00000000-0000-4000-8000-0000000000c1', C2 = '00000000-0000-4000-8000-0000000000c2', S1 = '00000000-0000-4000-8000-0000000000e1', LOCKED = '00000000-0000-4000-8000-0000000000c9';
const file = readdirSync('drizzle/migrations').find(f => f.includes('atomic_payer_links'))!;
const state = async () => ({
  c: Object.fromEntries((await db.query<any>('SELECT id,payer_id FROM provider_contacts ORDER BY id')).rows.map(r => [r.id, r.payer_id])),
  p: (await db.query<any>(`SELECT linked_contact_id l FROM payers WHERE id='${P}'`)).rows[0]?.l ?? null,
  s: (await db.query<any>(`SELECT default_payer_id d FROM saved_patients WHERE id='${S1}'`)).rows[0]?.d ?? null,
});
const move = (fk: string | null, fi: string | null, tk: string | null, ti: string | null) => db.query('SELECT set_payer_link($1,$2,$3,$4,$5)', [P, fk, fi, tk, ti]);
beforeAll(async () => {
  await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon;
    CREATE TABLE payers(id uuid PRIMARY KEY,active boolean DEFAULT true,linked_contact_id uuid);
    CREATE TABLE provider_contacts(id uuid PRIMARY KEY,active boolean DEFAULT true,payer_id uuid);
    CREATE TABLE saved_patients(id uuid PRIMARY KEY,active boolean DEFAULT true,default_payer_id uuid);
    INSERT INTO payers(id) VALUES('${P}'); INSERT INTO provider_contacts(id) VALUES('${C1}'),('${C2}'),('${LOCKED}'); INSERT INTO saved_patients(id) VALUES('${S1}');
    -- Stand-in for a row the user may not change (row-level rules / scope guard refusing).
    CREATE FUNCTION refuse() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'denied'; END$$;
    CREATE TRIGGER refuse BEFORE UPDATE ON provider_contacts FOR EACH ROW WHEN (NEW.id='${LOCKED}') EXECUTE FUNCTION refuse();`);
  await db.exec(readFileSync(`drizzle/migrations/${file}`, 'utf8'));
});
describe('People payer links', () => {
  it('assign to a contact sets both pointers; move to another contact leaves no stale link', async () => {
    await move(null, null, 'contact', C1);
    expect(await state()).toMatchObject({ c: { [C1]: P }, p: C1 });
    await move('contact', C1, 'contact', C2); await move('contact', C1, 'contact', C2); // retry is harmless
    expect(await state()).toMatchObject({ c: { [C1]: null, [C2]: P }, p: C2 });
  });
  it('move to a patient, then unlink', async () => {
    await move('contact', C2, 'patient', S1);
    expect(await state()).toMatchObject({ c: { [C2]: null }, p: null, s: P });
    await move('patient', S1, null, null);
    expect((await state()).s).toBeNull();
  });
  it('a refused destination rolls the whole move back', async () => {
    await move(null, null, 'contact', C1);
    await expect(move('contact', C1, 'contact', LOCKED)).rejects.toThrow();
    expect(await state()).toMatchObject({ c: { [C1]: P, [LOCKED]: null }, p: C1 });
  });
  it('Edit Contact and Edit Payer writes keep the other side in agreement', async () => {
    await db.exec(`UPDATE provider_contacts SET payer_id=NULL WHERE id='${C1}'`);
    expect(await state()).toMatchObject({ c: { [C1]: null }, p: null });
    await db.exec(`UPDATE payers SET linked_contact_id='${C2}' WHERE id='${P}'`);
    expect(await state()).toMatchObject({ c: { [C2]: P }, p: C2 });
    await expect(db.exec(`UPDATE payers SET linked_contact_id='${LOCKED}' WHERE id='${P}'`)).rejects.toThrow();
    expect(await state()).toMatchObject({ c: { [C2]: P }, p: C2 });
  });
});
