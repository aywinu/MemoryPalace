import type { TimeOfDay } from '@memory-palace/shared';
export const ATMOSPHERE_PRESETS:Record<TimeOfDay,{zenith:string;horizon:string;sun:string;intensity:number;ambient:number;night:boolean}>={
  dawn:{zenith:'#669ce5',horizon:'#ffc6ab',sun:'#ffd0a2',intensity:1.8,ambient:0.7,night:false},
  day:{zenith:'#57a4ef',horizon:'#b4dcff',sun:'#fff4dc',intensity:2.6,ambient:0.85,night:false},
  golden:{zenith:'#6fb8ff',horizon:'#ffe2b8',sun:'#ffcf87',intensity:2.7,ambient:0.8,night:false},
  dusk:{zenith:'#454c91',horizon:'#de938b',sun:'#ffaf87',intensity:0.65,ambient:0.4,night:true},
  night:{zenith:'#101d45',horizon:'#344c77',sun:'#a9c8ff',intensity:0.3,ambient:0.22,night:true},
};
