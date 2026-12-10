import type { Course, Curriculum, CurriculumCourse, StudentAcademicProfile, StudentPassedCourse, Track } from '../../src/types';

/** Shared non-binding wishlist policy. Callers must supply the already
 * resolved, authenticated student's unique chart; this is not eligibility
 * for official registration or an authorization check.
 */
export type WishlistCatalogSource = Readonly<{
  tracks: readonly Track[];
  studentPassedCourses: readonly StudentPassedCourse[];
  curriculumCourses: readonly CurriculumCourse[];
  courses: readonly Course[];
}>;
export function buildWishlistCatalog(profile:StudentAcademicProfile,chart:Curriculum,source:WishlistCatalogSource){
  const activeTrackIds=new Set(source.tracks.filter(track=>track.active&&track.majorId===profile.majorId).map(track=>track.id));
  const passed=new Set(source.studentPassedCourses.filter(item=>item.userId===profile.userId&&
    item.status!=='FAILED'&&item.status!=='ABSENT'&&(item.grade===undefined||item.grade>=10)).map(item=>item.courseId));
  // Preserve the first active catalogue match and the original last matching
  // curriculum assignment per course, including legacy duplicate records.
  const activeCourses=new Map<string,Course>();
  for(const course of source.courses)if(course.active&&!activeCourses.has(course.id))activeCourses.set(course.id,course);
  const items=source.curriculumCourses.filter(cc=>cc.curriculumId===chart.id&&cc.active!==false&&
    (!cc.trackId||(activeTrackIds.has(cc.trackId)&&(!profile.isTrackSelected||cc.trackId===profile.selectedTrackId))))
    .map(cc=>{
      const course=activeCourses.get(cc.courseId);
      return course&&!passed.has(course.id)?{id:course.id,name:course.name,code:course.code,units:course.units,
        category:course.category,suggestedSemester:cc.suggestedSemester}:null;
    }).filter((course):course is NonNullable<typeof course>=>course!==null);
  return new Map(items.map(course=>[course.id,course]));
}
export function sortedWishlistCatalog(catalog:ReturnType<typeof buildWishlistCatalog>){
  return [...catalog.values()].sort((a,b)=>Number(a.suggestedSemester||0)-Number(b.suggestedSemester||0)||
    a.name.localeCompare(b.name,'fa'));
}
