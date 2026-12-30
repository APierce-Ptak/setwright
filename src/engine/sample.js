import{TYPES}from'./parts.js';
import{nouns,NAT}from'./link.js';
// ---------- sample project ----------
export const ids={next:1};
export const mk=(type,name,x,z,rot,c1,c2,src,why,o={})=>{const[,v]=TYPES[type];return{id:ids.next++,type,name,x,z,rot,w:v[0],h:v[1],d:v[2],y:0,c1,c2,detail:'plain',src,why,line:0,word:'',off:false,owned:false,...o}};
export const L=(n,c,i,b,x,y,z,tx,tz,on=true)=>({n,c,i,b,x,y,z,tx,ty:30,tz,on});
export const MOOD={
  'Lamplit evening':{amb:.16,l:[L('Front warm','#ffd9a3',.75,50,-130,200,220,-10,-30),L('Front cool fill','#a9bfe8',.3,55,150,200,210,10,-30),L('Table special','#ffb765',.9,26,70,210,60,62,5),L('Moon through window','#8fb2ff',1.2,30,-140,170,-230,-55,20)]},
  'Bright morning':{amb:.36,l:[L('Front warm','#fff1d6',.75,55,-130,200,220,0,-30),L('Front fill','#dfe9ff',.5,55,150,200,210,0,-30),L('Table special','#fff0cf',.2,30,70,210,60,60,5),L('Sun through window','#ffdf9e',1.8,34,-190,190,-220,-40,30)]},
  'Moonlit night':{amb:.1,l:[L('Front steel blue','#7f9ff0',.42,55,-130,200,220,0,-30),L('Front fill','#5568a8',.25,55,150,200,210,0,-30),L('Center special','#cfdcff',.5,24,30,215,90,20,10),L('Back moon','#8fb2ff',1.6,42,-140,200,-230,-20,20)]},
  'Harsh daylight':{amb:.42,l:[L('Front white','#ffffff',.9,60,-130,200,220,0,-30),L('Front fill','#ffffff',.6,60,150,200,210,0,-30),L('Center special','#ffffff',.2,30,0,215,90,0,10),L('Overhead back','#ffffff',.8,55,0,215,-190,0,0)]}};
export const mood=n=>JSON.parse(JSON.stringify(MOOD[n]));
export const wallC='#46624f',trimC='#e2d8c0',oak='#6e4526';
export function sample(){ids.next=1;const a=[
  mk('window','Back wall, window',-90,-90,0,wallC,trimC,'script','A tall window looks onto the street.',{detail:'wainscot'}),
  mk('flat','Back wall, center',0,-90,0,wallC,trimC,'script','A parlor. The room is paneled to the waist.',{detail:'wainscot'}),
  mk('door','Back wall, door',90,-90,0,wallC,trimC,'script','The door slams. EDITH enters.',{detail:'wainscot'}),
  mk('flat','Left wall',-152.5,-33.6,70,wallC,trimC,'idea','Closes the room and hides the wing from most seats.',{w:120,detail:'wainscot'}),
  mk('flat','Right wall',152.5,-33.6,-70,wallC,trimC,'idea','Mirrors the left wall, raked 20 degrees for sightlines.',{w:120,detail:'wainscot'}),
  mk('fireplace','Fireplace',0,-81,0,'#d9cdb4','#d9cdb4','script','EDITH burns the letter in the grate.'),
  mk('bookcase','Bookcase',-137,-34,70,oak,oak,'script','He pulls a ledger from the shelf.'),
  mk('table','Tea table',66,8,0,oak,oak,'script','A letter lies on the table.',{w:42}),
  mk('chair','Chair, left of table',34,10,75,oak,'#8c2f39','script','THOMAS sits in the chair.'),
  mk('chair','Chair, right of table',98,10,-75,oak,'#8c2f39','idea','Gives Edith a seat facing Thomas.'),
  mk('bench','Settee',-66,16,28,oak,'#8c2f39','idea','Upholstered settees were common in 1890s parlors.',{detail:'wainscot'}),
  mk('rug','Rug',4,14,0,'#7c2531','#c9a877','idea','Ties the two seating areas together and quiets footsteps.',{w:168,d:96}),
  mk('lamp','Standing lamp',-104,-60,0,'#ffd08a','#8a6a34','script','A lamp burns in the corner.')];
 const g='#7d8a86',k='#3d4a4d';const b=[
  mk('flat','Back wall, left',-96,-96,0,g,k,'idea','No set is described, so this is a plain painted station wall.',{w:96}),
  mk('door','Platform door',0,-96,0,g,k,'script','EDITH runs in from the platform.',{w:96}),
  mk('flat','Back wall, right',96,-96,0,g,k,'idea','Backs the ticket counter.',{w:96}),
  mk('platform','Raised doorway',0,-70,0,'#6a5038',k,'idea','Lifts Edith above the room for her entrance.',{w:96,h:14,d:48}),
  mk('steps','Steps down',0,-34,0,'#6a5038',k,'idea','Two steps down from the doorway.',{w:60}),
  mk('counter','Ticket counter',112,-46,-35,'#5b3a24','#2e2018','idea','Marks the place as a station at first glance.'),
  mk('bench','Waiting bench',-70,22,18,'#5b3a24','#5b3a24','script','THOMAS waits alone on a bench.',{w:72}),
  mk('column','Iron column, left',-140,-20,0,k,k,'idea','Slim columns suggest an 1890s train shed.',{w:10,d:10}),
  mk('column','Iron column, right',150,14,0,k,k,'idea','Slim columns suggest an 1890s train shed.',{w:10,d:10}),
  mk('crate','Travel trunk',-22,44,-12,'#4f3b2a','#a5834b','script','His trunk is already packed.')];
 b[1].y=14;b[1].h=106;
 const G1=NAT.bush,c=[
  mk('bush','Bushes',-84,18,8,...G1,'script','BOB is hiding in the bushes.',{w:84,h:44}),
  mk('tree','Tree',104,-58,-8,...NAT.tree,'idea','Frames the right side and gives the evening light something to break up.',{h:156}),
  mk('fence','Garden fence, left',-92,-88,0,...NAT.fence,'script','EDITH stops at the garden fence.',{w:120}),
  mk('fence','Garden fence, right',46,-88,0,...NAT.fence,'idea','Continues the fence line, leaving a gap to enter through.',{w:96}),
  mk('bench','Garden bench',40,4,-14,'#7a5a3a','#7a5a3a','script','THOMAS sits on the bench, reading the letter.',{w:54}),
  mk('lamp','Garden lantern',-16,-70,0,'#ffd08a','#2a2a2a','script','A lantern glows by the gap in the fence.',{h:66})];
 const D3={title:'Act 1, scene 3: The garden, dusk',approved:false,...mood('Lamplit evening'),pieces:c,text:['THE HALLORAN GARDEN, 1892. DUSK.','A lantern glows by the gap in the fence.','THOMAS sits on the bench, reading the letter.','BOB is hiding in the bushes.','EDITH stops at the garden fence.','EDITH: Who is there?','BOB (whispering): Nobody. Only the bushes.']};D3.amb=.24;D3.l[2]=L('Bench special','#ffd9a3',.7,28,70,210,80,40,4);D3.l[3]=L('Dusk from behind','#e79a86',1.1,50,-150,190,-230,0,0);
 const out={name:'The Last Letter',stage:[360,240],draft:'',prices:{},scenes:[
  {title:'Act 1, scene 1: The parlor, 1892',approved:false,...mood('Lamplit evening'),pieces:a,text:['INT. HALLORAN PARLOR, 1892. EVENING.','A lamp burns in the corner.','The room is paneled to the waist.','A tall window looks onto the street.','A letter lies on the table.','THOMAS sits in the chair.','He pulls a ledger from the shelf.','The door slams. EDITH enters.','EDITH: You were never going to tell me.','EDITH burns the letter in the grate.']},
  {title:'Act 1, scene 2: Railway station, night',approved:false,...mood('Moonlit night'),pieces:b,text:['A RAILWAY STATION. NIGHT.','THOMAS waits alone on a bench.','His trunk is already packed.','A whistle, far off.','EDITH runs in from the platform.','EDITH: One more hour. Give me one more hour.']},D3]};
 for(const s of out.scenes){s.text=s.text.map((t,i)=>({id:i+1,t}));for(const p of s.pieces){const l=p.src==='script'&&s.text.find(l=>l.t===p.why);p.line=l?l.id:1;if(l){p.word=nouns(l.t).find(n=>n.t===p.type)?.w||'';p.why=''}}}return out}

