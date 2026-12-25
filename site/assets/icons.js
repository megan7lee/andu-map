'use strict';
window.stepIcon=(name)=>{
 const paths={
  search:'M18 10a7 7 0 1 1-14 0a7 7 0 1 1 14 0M16 15l5 6M8 10h6M11 7v6',
  paper:'M6 2h9l5 5v14H5V2h1M14 3v5h5M9 12h7m-7 4h5',
  list:'M8 5H5v16h14V5h-3M9 3h6v4H9zM8 12l1.5 1.5L12 11m2 1h2m-8 5h8',
  court:'M2 9l10-6 10 6H2zm3 3v6m5-6v6m4-6v6m5-6v6M3 21h18',
  law:'M12 3v17M6 21h12M3 7l9-2 9 2M5 7l-3 7h6L5 7zm14 0l-3 7h6l-3-7zM2 14q3 5 6 0m8 0q3 5 6 0',
  appeal:'M5 20v-8q0-5 5-5h10M16 3l4 4-4 4M11 20h9m-9-4h5',
  done:'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M8 12l3 3 5-6',
  branch:'M12 21v-6L5 8V3m-3 3 3-3 3 3M12 15l7-7V3m-3 3 3-3 3 3',
  back:'M9 4L3 10l6 6M4 10h11a6 6 0 0 1 0 12h-4',
  wait:'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 7v5l4 2'
 };
 return '<svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+(paths[name]||paths.paper)+'"/></svg>';
};
