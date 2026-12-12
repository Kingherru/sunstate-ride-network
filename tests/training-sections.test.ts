import {describe,expect,it} from 'vitest';
import {groupTraining,trainingSectionId} from '../src/lib/training-sections';
const courses=[
 {id:'a',product_kind:'course',title:'Available'},
 {id:'p',product_kind:'course',title:'Progress'},
 {id:'c',product_kind:'course',title:'Complete'},
 {id:'g',product_kind:'digital_guide',title:'Guide'},
];
const enrollments=[
 {id:'ep',course_id:'p',status:'active',progress:40,courses:{slug:'progress',title:'Progress'}},
 {id:'ec',course_id:'c',status:'completed',progress:100,courses:{slug:'complete',title:'Complete'}},
 {id:'eg',course_id:'g',status:'active',progress:null,courses:{slug:'guide',title:'Guide'}},
 {id:'old',course_id:'retired',status:'active',courses:{slug:'retired',title:'Retired course'}},
];
describe('single-page training sections',()=>{
 it('places each current course in its intended section without duplicating purchases',()=>{const g=groupTraining(courses,enrollments);expect(g.available.map(c=>c.id)).toEqual(['a']);expect(g.inProgress.map(c=>c.id)).toEqual(['p']);expect(g.completed.map(c=>c.id)).toEqual(['c']);expect(g.resources.map(c=>c.id)).toEqual(['g']);expect(g.purchases).toHaveLength(4);expect(g.otherPurchases.map(e=>e.id)).toEqual(['old']);});
 it('keeps unpurchased guides available in Resources without calling them courses in progress',()=>{const g=groupTraining(courses,[]);expect(g.resources.map(c=>c.id)).toEqual(['g']);expect(g.inProgress).toEqual([]);expect(g.purchases).toEqual([]);});
 it('maps all former tab deep links to their on-page sections',()=>{expect(trainingSectionId('Available')).toBe('training-available');expect(trainingSectionId('In Progress')).toBe('training-in-progress');expect(trainingSectionId('Completed')).toBe('training-completed');expect(trainingSectionId('Purchases & Resources')).toBe('training-purchases-resources');expect(trainingSectionId('unknown')).toBeNull();});
});
