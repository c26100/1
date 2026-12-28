export const WEEK_SPACING = 1024;
export const GROUP_ACCESS = {
A:["EF8B0393","CA6FA0E6"],
B:["EF8B0393"],
C:["EF8B0393"],
D:["EF8B0393"],
E:["EF8B0393"],
F:["EF8B0393","CA6FA0E6","28FE38D6","E54A00BE"],
//      متصفحي.      ساره.        انا       كيوي
G:["EF8B0393"],
H:["EF8B0393"],
};
const rng = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const F_MAP1_TEMPLATE = {sat: { transform:"translate(0,277)", slots:[{x:827,y:0,w:125,h:415},{x:680,y:0,w:145,h:415},{x:535,y:0,w:145,h:415}]},sun: { transform:"translate(0,695)", slots:[{x:408,y:0,w:126,h:585.5},{x:148,y:0,w:258,h:585.5},{x:0,y:0,w:147,h:585.5}]},tue: { transform:"translate(0,1352)", slots:[{x:827,y:0,w:125,h:471},{x:534,y:0,w:145,h:471},{x:409,y:0,w:125,h:471},{x:148,y:0,w:254,h:471}]},wed: { transform:"translate(0,1828)", slots:[{x:829,y:0,w:123,h:417},{x:680,y:0,w:149,h:417}]}};
const F_MAP2_TEMPLATE = {sat: { transform:"translate(0,277)", slots:[{x:827,y:0,w:125,h:415},{x:680,y:0,w:145,h:415},{x:535,y:0,w:145,h:415}]},sun: { transform:"translate(0,695)", slots:[{x:408,y:0,w:126,h:585.5},{x:148,y:0,w:258,h:585.5},{x:0,y:0,w:147,h:585.5}]},tue: { transform:"translate(0,1352)", slots:[{x:680,y:0,w:149,h:471},{x:534,y:0,w:145,h:471},{x:409,y:0,w:125,h:471},{x:148,y:0,w:254,h:471}]},wed: { transform:"translate(0,1828)", slots:[{x:829,y:0,w:123,h:417},{x:680,y:0,w:149,h:417}]}};
const MINIMAL_TEMPLATE = {sat: { transform:"translate(0,1024)", slots:[{x:1023,y:2453,w:1,h:1}] }};
export const GROUP_DATA = {
F: {
maps: [
{number: 1,image: 'image/F/01.webp',weeks: rng(1,11),template: F_MAP1_TEMPLATE},
{number: 2,image: 'image/F/02.webp',weeks: rng(12, 15),template: F_MAP2_TEMPLATE}
],
15:{
sat:["","","x"],
sun:["x"],
tue:["x","x"],
},14:{
wed:["x",{cls:"m l",href:"./Computing/Lecture/12_Function.pdf"}],
tue:["x","x","",""],
sun:["x","x","x"],
sat:["","x",{cls:"m l",href:"./Biochemistry/Lecture/12_Genetic code.pdf"}],
},13:{
tue:[{cls:"m s",href:"./Precalculus/Lecture/08_The binomial theorem.pdf"},"x",{cls:"m s",href:"./X.pdf"},"x"],
sun:["",{cls:"m l",href:"./Business/Lecture/09_Leader ship and Decision Making.pdf"},"x"],
sat:["","x","x"],
},
12:{
wed:[{cls:"m l",href:"./Precalculus/Lecture/08_The binomial theorem.pdf"},""],
sun:["x","x",""],
sat:["","",""],
},
11:{
sat:["","",""],
sun:["","",""],
tue:["","","",""],
wed:["",""],
},
10:{
wed:["",""],
tue:["","","",""],
sun:["",{cls:"m l",href:"Business/Lecture/06_Organizing.pdf"},{cls:"m l",href:"X.pdf"}],
sat:[{cls:"m l",href:"X.pdf"},{cls:"m l",href:"./Biochemistry/Lecture/07&08_Enzymes.pdf"},{cls:"m l",href:"X.pdf"}],
},
9:{
wed:[{cls:"m l",href:"./Precalculus/Lecture/07_complexnumber.pdf"},""],
tue:["","","",""],
sun:["",{cls:"m l",href:"./IS/Lecture/E.-commerce.pdf"},""],
sat:["",{cls:"m l",href:"./Biochemistry/Lecture/06_Proteins.pdf"},{cls:"m s",href:"./Biochemistry/Section/Carbohydrates.pdf"}],
},
8:{
wed:[{cls:"m l",href:"./Precalculus/Lecture/06_Matrix.pdf"},{cls:"m l",href:"./Computing/Lecture/c_overview-am.pdf"}],
tue:["","","","x"],
sun:["","",""],
sat:["",{cls:"m l",href:"./Biochemistry/Lecture/05_A-Transport.pdf"},""],
},
7:{
sat:["","x","x"],
sun:["x","x","x"],
tue:["x","x","x","x"],
wed:["x",{cls:"m l",href:"./Computing/Lecture/ProblemSolving.pdf"}],
},
6:{
sat:["","",""],
sun:["","",""],
tue:["","","",""],
wed:[{cls:"m l",href:"./Precalculus/Lecture/05_Drivatives.pdf"},""],
},
5:{
sat:["","",""],
sun:["",{cls:"m l",href:"./Business/Lecture/04_Globl Context.pdf"},""],
tue:["","","",""],
wed:[{cls:"m l",href:"./Precalculus/Lecture/04_Exponential.pdf"},""],
},
4:{
sat:["","",""],
sun:["",{cls:"m l",href:"./Business/Lecture/03_Ownership.pdf"},""],
tue:["","","",""],
wed:[{cls:"m l",href:"./Precalculus/Lecture/03_Differentiation.pdf"},""],
},
3:{
sat:["",{cls:"m l",href:"./Biochemistry/Lecture/02_Basics.pdf"},""],
sun:["",{cls:"m l",href:"./Business/Lecture/02_Ethics.pdf"},""],
tue:["","","",""],
wed:[{cls:"m l",href:"./Precalculus/Lecture/02_differentiation.pdf"},""],
},
2:{
sat:["",{cls:"m l",href:"./Biochemistry/Lecture/01_Introduction.pdf"},""],
sun:["",{cls:"m l",href:"./Business/Lecture/01_Fundamentals.pdf"},""],
tue:["","","",""],
wed:[{cls:"m l",href:"./Precalculus/Lecture/01_Limits.pdf"},""],
},
1:{
sat:[
[{cls:"m l",href:"./Precalculus/Lecture/Matrix.pdf"},{cls:"m q",href:"./Precalculus/Lecture/Quiz1.pdf"},{cls:"m a",href:"./Precalculus/Lecture/Recap.pdf"}],
"",""],
sun:["","",""],
tue:["","","",""],
wed:["",""],
},
},

A: {
maps: [{ number: 1, image: 'image/A/01.webp', weeks: rng(1, 99), template: MINIMAL_TEMPLATE }],
15: { sat: [""] }
},
B: {
maps: [{ number: 1, image: 'image/B/01.webp', weeks: rng(1, 99), template: MINIMAL_TEMPLATE }],
15: { sat: [""] }
},
C: {
maps: [{ number: 1, image: 'image/B/01.webp', weeks: rng(1, 99), template: MINIMAL_TEMPLATE }],
15: { sat: [""] }
},
D: {
maps: [{ number: 1, image: 'image/B/01.webp', weeks: rng(1, 99), template: MINIMAL_TEMPLATE }],
15: { sat: [""] }
},
E: {
maps: [{ number: 1, image: 'image/C/01.webp', weeks: rng(1, 99), template: MINIMAL_TEMPLATE }],
15: { sat: [""] }
},
G: {
maps: [{ number: 1, image: 'image/G/01.webp', weeks: rng(1, 99), template: MINIMAL_TEMPLATE }],
15: { sat: [""] }
},
H: {
maps: [{ number: 1, image: 'image/H/01.webp', weeks: rng(1, 99), template: MINIMAL_TEMPLATE }],
15: { sat: [""] }
},
};