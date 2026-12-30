(async () => {
 const results = [];
 function check(name, condition) { if (!condition) throw new Error(name); results.push(name); }
 const actual = parseExerciseCatalog(window.CATALOG_PREVIEW_ROWS.map(row=>[...row]));
 check('Actual workbook has 23 columns and 207 valid unique exercises',window.CATALOG_PREVIEW_ROWS[0].length===23&&actual.length===207);
 check('All difficulty and phase values restored',actual.every(e=>e.Dificultat&&e.Fase)&&[3,5,7].map(n=>actual.filter(e=>exerciseMinutes(e)===n).length).join()==='134,69,4');
 check('YouTube Shorts read from Link',actual.filter(e=>/^https:\/\/www\.youtube\.com\/shorts\/[\w-]{11}$/.test(e.Link)).length===206);
 check('Missing video is optional',actual.filter(e=>!e.Link).map(e=>e['Nom CA']).join()==='Saltar a corda');
 check('Joint filters work for mobility',actual.filter(e=>catalogGroups(e,'mobilitat')).length===63);
 check('Strength exercises have a body region',actual.filter(e=>catalogGroups(e,'forca')).every(e=>strengthExerciseRegion(e)));
 check('All 11 static stretches can close a session',actual.filter(e=>catalogPhase(e)==='Estiraments').length===11);
 const timed=(levels,duration=15)=>chooseWorkoutExercises(levels.map((Dificultat,i)=>({ID:String(i),Dificultat})),duration,false);
 const phases=['Estirament','Entrenament','Escalfament'].map((Fase,i)=>({ID:String(i),Fase,Dificultat:'Fàcil'}));
 check('Phases ordered within the budget',chooseWorkoutExercises(phases,15,false).map(e=>e.phase).join()==='Escalfament,Entrenament principal,Estiraments');
 const easy=Array(12).fill('Fàcil');
 const costs=items=>items.map(item=>exerciseMinutes(item.exercise));
 check('3 easy plus intermediate fit in 14 minutes',costs(timed([...easy,'Intermedi'])).sort().join()==='3,3,3,5');
 check('No fourth easy even with spare time',timed(easy).length===3);
 check('Advanced and initial aliases',costs(timed(['Avançat','Inicial','Intermedi'])).sort().join()==='3,5,7');
 check('Three difficult exercises exceed the limit',timed(Array(3).fill('Difícil')).length===2);
 for(const duration of [15,30,45,60]){
   const items=chooseWorkoutExercises(actual,duration,false);
   check('Unique exercises '+duration,new Set(items.map(item=>item.exercise.ID)).size===items.length);
   for(let block=1;block<=duration/15;block++){
     const minutes=costs(items.filter(item=>item.block===block));
     check('Within budget '+duration+' block '+block,minutes.length>0&&minutes.reduce((a,b)=>a+b,0)<=15&&minutes.filter(n=>n===3).length<=3);
   }
 }
 check('Current exercises are all available',actual.every(isCatalogAvailable));
 const mixed=normalizeCatalogExercise({ID:'mixed','Nom CA':'Mixed',Modalitat:'Força; mobilitat','Grups musculars':'Glutis','Grups articulars':'Espatlla',Material:'Sense material'});
 const filter={trainingType:'forca',focus:[],painZones:['Glutis'],hasEquipment:false};
 check('Strength matches muscles',exerciseMatchesCriteria(mixed,filter));
 check('Strength does not match joints',!exerciseMatchesCriteria(mixed,{...filter,painZones:['Espatlla']}));
 check('Mobility matches joints',exerciseMatchesCriteria(mixed,{...filter,trainingType:'mobilitat',painZones:['Espatlla']}));
 check('Mobility does not match muscles',!exerciseMatchesCriteria(mixed,{...filter,trainingType:'mobilitat'}));
 check('Mobility body region uses joints only',exerciseMatchesCriteria(mixed,{...filter,trainingType:'mobilitat',focus:['superior'],painZones:[]}));
 check('Strength body region uses muscles only',!exerciseMatchesCriteria(mixed,{...filter,focus:['superior'],painZones:[]}));
 check('Cardio supports existing conditioning exercise',actual.some(e=>exerciseMatchesCriteria(e,{...filter,trainingType:'cardio',painZones:[],hasEquipment:true})));
 for(const trainingType of ['forca','mobilitat','forcaMobilitat'])check('Actual catalogue proposes '+trainingType,actual.some(e=>exerciseMatchesCriteria(e,{trainingType,focus:[],painZones:[],hasEquipment:false})));
 check('Whitespace in headers is accepted',parseExerciseCatalog([['ID','Nom CA','Modalitat','\n Grups musculars\n','Material','Mètriques de registre'],['test','Test','Força','Glutis','Cap','Temps']]).length===1);
 const base = { ID: 'a', 'Nom CA': 'Flexions', Modalitat: 'Força', 'Grups musculars': 'Pectorals', Material: 'Sense material', Actiu: 'potser', Instruccions: 'Prova', 'Vídeo / enllaç': 'https://example.org' };
 const a = normalizeCatalogExercise(base);
 const validRow = {...base, 'Mètriques de registre':'Repeticions'};
 check('Required schema fields accepted', parseExerciseCatalog([Object.keys(validRow),Object.values(validRow)]).length===1);
 let invalid=false;
 try { const bad={...validRow,Material:''};parseExerciseCatalog([Object.keys(bad),Object.values(bad)]); } catch {invalid=true;}
 check('Missing required equipment rejected',invalid);
 invalid=false;
 try {parseExerciseCatalog([Object.keys(validRow),Object.values(validRow),Object.values(validRow)]);}catch{invalid=true;}
 check('Duplicate IDs rejected',invalid);
 check('New catalogue fields and body region', a['Material requerit'] === 'Sense material' && a['Zona corporal'] === 'superior' && a.Link === base['Vídeo / enllaç'] && a['Instruccions CA'] === 'Prova');
 check('All three activity states', isCatalogAvailable(a) && isCatalogAvailable({...a, Actiu:' SÍ '}) && !isCatalogAvailable({...a, Actiu:'no'}));
 const votes=[['ID','Actiu'],['A','sí'],['B','potser']];
 for(const change of preferenceChanges(votes,'B','dislike'))votes[change.row][change.column]=change.value;
 check('Added preference preserves Actiu and other rows',votes[0][2]==='Preferència'&&votes[1].length===2&&votes[2][1]==='potser'&&votes[2][2]==='No m’agrada');
 check('Preference column is reused',preferenceChanges(votes,'B','')[0].column===2 && preferenceChanges(votes,'B','').length===1);
 const ranked=preferenceOrder(['','like','dislike','like','like','like'].map((vote,i)=>({ID:String(i),'Preferència':vote==='like'?'M’agrada':vote?'No m’agrada':''})));
 check('Favourites leave room for unrated exercises and exclude dislikes',ranked.map(e=>e.ID).join()==='1,3,0,4,5');
 const savedFetch=window.fetch, savedXlsx=window.XLSX, token=accessToken, upload=uploadSpreadsheet;
 const requests=[];
 const workbook={SheetNames:['Catàleg'],Sheets:{'Catàleg':{'!ref':'A1:B3',B3:{v:'potser'}}}};
 window.XLSX={read:()=>workbook,write:book=>book,utils:{
  sheet_to_json:()=>[['ID','Actiu'],['A','sí'],['B','potser']],
  encode_cell:({r,c})=>String.fromCharCode(65+c)+(r+1),
  decode_range:()=>({e:{r:2,c:1}}),encode_range:range=>'A1:'+XLSX.utils.encode_cell(range.e)
 }};
 accessToken='fixture';
 window.fetch=async(url,opts)=>{
  if(opts.body)requests.push(JSON.parse(opts.body));
  return {ok:true,arrayBuffer:async()=>new ArrayBuffer(0),json:async()=>({sheets:[{properties:{title:'Catàleg',sheetId:1,gridProperties:{columnCount:2}}}]})};
 };
 await editExerciseWorkbook({id:'example',mimeType:'application/vnd.google-apps.spreadsheet'},rows=>preferenceChanges(rows,'B','like'));
 check('Narrow Sheets grid grows by exactly one column',requests[0].requests[0].appendDimension.length===1);
 check('Sheets vote writes header and matching ID only',requests[1].data.map(c=>c.range).join()==="'Catàleg'!C1,'Catàleg'!C3"&&requests[1].data[1].values[0][0]==='M’agrada');
 uploadSpreadsheet=async(name,book,id)=>{
  const sheet=book.Sheets['Catàleg'];
  check('Excel expands used range without changing activity',id==='fixture' && sheet['!ref']==='A1:C3'&&sheet.C3.v==='No m’agrada'&&sheet.B3.v==='potser');
 };
 await editExerciseWorkbook({id:'fixture',name:'cat.xlsx'},rows=>preferenceChanges(rows,'B','dislike'));
 window.fetch=savedFetch;window.XLSX=savedXlsx;accessToken=token;uploadSpreadsheet=upload;
 const criteria = { trainingType:'forca', focus:['superior'], painZones:[], hasEquipment:false };
 check('New schema filtering without equipment', exerciseMatchesCriteria(a, criteria));
 const b = normalizeCatalogExercise({...base, ID:'b', 'Nom CA':'Alternativa', Actiu:'sí'});
 const c = normalizeCatalogExercise({...base, ID:'c', 'Grups musculars':'Glutis'});
 const d = {...b, ID:'d', Actiu:'no'};
 check('Equivalent group and active status', equivalentCatalogExercises(a,[a,b,c,d],criteria).map(x=>x.ID).join() === 'b');
 const m = normalizeCatalogExercise({ID:'m', Modalitat:'Mobilitat', 'Grups articulars':'Turmell', Material:'Sense material', Actiu:'potser'});
 check('Joint based mobility', m['Zona corporal']==='inferior' && equivalentCatalogExercises(m,[m,{...m,ID:'m2'}],null).length===1);
 const legacy = normalizeCatalogExercise({ID:'old','Zones principals':'Glutis','Material requerit':'Cap','Instruccions CA':'Text',Link:'url',Actiu:'Sí'});
 check('Legacy catalogue compatibility', legacy['Zona corporal']==='inferior' && legacy['Material requerit']==='Cap' && legacy.Link==='url');
 check('Catalogue without legacy phase fields keeps session size', chooseWorkoutExercises([a,b,{...b,ID:'third'}],15).length===3);
 let prompts=0, ratings=0;
 loadExerciseCatalog=async()=>[a];
 window.driveFiles=[];
 window.confirm=()=>{prompts++;return false;};
 await reviewTriedExercises([{id:'a',performed:false}]);
 check('Skipped exercises do not request a rating',prompts===0);
 await reviewTriedExercises([{id:'a',performed:true}]);
 await reviewTriedExercises([{id:'a',performed:true}]);
 check('Declined review is offered again next session',prompts===2);
 saveExerciseRating=async(id,rating)=>{check('Rating saved against catalogue ID',id==='a'&&rating==='no');ratings++;};
 const originalAsk=askExerciseRating;
 askExerciseRating=async()=> 'no';
 window.confirm=()=>true;
 await reviewTriedExercises([{id:'a',performed:true},{id:'a',performed:true}]);
 check('Repeated sets are rated once',ratings===1&&a.Actiu==='no');
 askExerciseRating=originalAsk;
 a.Actiu='potser';
 let edits=0;
 const plan = {id:'plan',name:'month.xlsx'};
 const planned = [['Exercici ID','Exercici','Repeticions','Pes'],['a','Flexions','10','20']];
 readSpreadsheetRows=async()=>planned.map(row=>[...row]);
 readCurrentRepetitions=async()=>({headers:[],rows:[]});
 editExerciseWorkbook=async(file,edit)=>{check('Only monthly plan edited',file.id==='plan'); const changes=edit(planned); check('Confirmed replacement updates ID and clears old weights',changes.some(c=>c.column===0&&c.value==='b')&&changes.some(c=>c.column===3&&c.value===''));edits++;};
 window.confirm=()=>false;
 await confirmMonthlyReplacements(plan,[{...a,Actiu:'no'},b],criteria);
 check('Declining does not edit plan',edits===0);
 window.confirm=()=>true;
 await confirmMonthlyReplacements(plan,[{...a,Actiu:'no'},b],criteria);
 check('Accepting edits future plan once',edits===1);
 const answer=askExerciseRating(a);
 document.querySelector('dialog button').click();
 check('Deferring a rating preserves pending status',await answer===null);
 document.body.textContent='PASS '+results.length+' checks\n'+results.join('\n');
})().catch(error=>{document.body.textContent='FAIL '+error.stack;});
