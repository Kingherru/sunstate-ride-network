import {z} from 'zod';
import {customerRateBook,type CustomerRateBook} from './provider-customer-pricing';
export const SPECIAL_FIELDS=['base_cents','minimum_cents','per_mile_cents','wait_cents'] as const;
const amount=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).nullable();
const fields=z.object({base_cents:amount,minimum_cents:amount,per_mile_cents:amount,wait_cents:amount}).strict();
export const specialOverrides=z.object({ambulatory:fields,wheelchair:fields,stretcher:fields,medical_delivery:fields}).strict();
/** Payer agreements keep the original four-service shape, so the payer's own amounts are what a quote uses; the three-column Settings rates are never copied into them. */
export function mergeSpecialRates(defaults:CustomerRateBook,input:z.infer<typeof specialOverrides>,baseline:CustomerRateBook=defaults){const {v2:_columns,...result}=structuredClone(baseline);void _columns;for(const service of Object.keys(input) as (keyof typeof input)[])for(const key of SPECIAL_FIELDS){const value=input[service][key];result[service][key]=value??defaults[service][key];}return customerRateBook.parse(result);}
