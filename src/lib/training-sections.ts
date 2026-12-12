export type TrainingCourse = { id:string;product_kind?:string|null };
export type TrainingEnrollment = { id:string;course_id:string;status:string;progress?:unknown;purchased_at?:string|null;courses:{slug:string;title:string} };
/** One canonical grouping for the single-page learner view; enrollments never create duplicate catalog rows. */
export function groupTraining<T extends TrainingCourse,E extends TrainingEnrollment>(courses:T[],enrollments:E[]){
 const byCourse=new Map(enrollments.map(e=>[e.course_id,e]));
 const available=courses.filter(c=>c.product_kind!=='digital_guide'&&!byCourse.has(c.id));
 const inProgress=courses.filter(c=>c.product_kind!=='digital_guide'&&byCourse.has(c.id)&&byCourse.get(c.id)?.status!=='completed');
 const completed=courses.filter(c=>c.product_kind!=='digital_guide'&&byCourse.get(c.id)?.status==='completed');
 const resources=courses.filter(c=>c.product_kind==='digital_guide');
 const otherPurchases=enrollments.filter(e=>!courses.some(c=>c.id===e.course_id));
 return {byCourse,available,inProgress,completed,resources,otherPurchases,purchases:enrollments};
}
export function trainingSectionId(value:unknown){
 const key=String(value??'').toLowerCase();
 if(key==='available')return 'training-available';
 if(key==='in progress')return 'training-in-progress';
 if(key==='completed')return 'training-completed';
 if(key==='purchases & resources')return 'training-purchases-resources';
 return null;
}
