export const WEEK_SPACING = 1024;
export const GROUP_ACCESS = {
A:["EF8B0393","CA6FA0E6"],
B:["EF8B0393"],
C:["EF8B0393"],
D:["EF8B0393"],
E: ["261008593", "261008597", "261008658", "261008811", "261008877","261008921", "261009037", "261009062", "261009053", "261009077","261008759", "261008844", "261008773", "261008732", "261008649"],
F: ["261008604", "261009104", "261009044", "261008542", "261008883","261008984", "261009119", "261009107", "261009121", "261008787","261009083", "261009122", "261009115", "261009029"],
G:["0E54A00BE"],
H:["EF8B0393"],
};
const rng = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const F_MAP1_TEMPLATE = {sat: { transform:"translate(0,277)", slots:[{x:827,y:0,w:125,h:415},{x:680,y:0,w:145,h:415},{x:535,y:0,w:145,h:415}]},sun: { transform:"translate(0,695)", slots:[{x:408,y:0,w:126,h:585.5},{x:148,y:0,w:258,h:585.5},{x:0,y:0,w:147,h:585.5}]},tue: { transform:"translate(0,1352)", slots:[{x:827,y:0,w:125,h:471},{x:534,y:0,w:145,h:471},{x:409,y:0,w:125,h:471},{x:148,y:0,w:254,h:471}]},wed: { transform:"translate(0,1828)", slots:[{x:829,y:0,w:123,h:417},{x:680,y:0,w:149,h:417}]}};
const F_MAP2_TEMPLATE = {sat: { transform:"translate(0,277)", slots:[{x:827,y:0,w:125,h:415},{x:680,y:0,w:145,h:415},{x:535,y:0,w:145,h:415}]},sun: { transform:"translate(0,695)", slots:[{x:408,y:0,w:126,h:585.5},{x:148,y:0,w:258,h:585.5},{x:0,y:0,w:147,h:585.5}]},tue: { transform:"translate(0,1352)", slots:[{x:680,y:0,w:149,h:471},{x:534,y:0,w:145,h:471},{x:409,y:0,w:125,h:471},{x:148,y:0,w:254,h:471}]},wed: { transform:"translate(0,1828)", slots:[{x:829,y:0,w:123,h:417},{x:680,y:0,w:149,h:417}]}};
const MINIMAL_TEMPLATE = {sat: { transform:"translate(0,0)", slots:[{x:0,y:0,w:1024,h:2454}] }};
export const GROUP_DATA = {
F: {
maps: [
{number: 1,image: 'image/F/01.webp',weeks: rng(1,11),template: F_MAP1_TEMPLATE},
{number: 2,image: 'image/F/02.webp',weeks: rng(12, 15),template: F_MAP2_TEMPLATE}
],
15:{
wed:["o","o"],
sat:["o","o","x"],
sun:["x","o","o"],
tue:["x","x","o","o"],
},14:{
wed:["x",{cls:"m l",href:"./Computing/Lecture/12_Function.pdf"}],
tue:["x","x","o","o"],
sun:["x","x","x"],
sat:["o","x",{cls:"m l",href:"Biochemistry/Lecture/12_Genetic code.pdf"}],
},13:{
tue:[{cls:"m s",href:"./Precalculus/Lecture/08_The binomial theorem.pdf"},"x","o","x"],
sun:["o",{cls:"m l",href:"./Business/Lecture/09_Leader ship and Decision Making.pdf"},"x"],
sat:["o","x","x"],
},
12:{
wed:[{cls:"m l",href:"./Precalculus/Lecture/08_The binomial theorem.pdf"},"o"],
tue:["o","o","o","o"],
sun:["x","x","o"],
sat:["o","o","o"],
},
11:{
sat:["o","o","o"],
sun:["o","o","o"],
tue:["o","o","o","o"],
wed:["o","o"],
},
10:{
wed:["o","o"],
tue:["o","o","o","o"],
sun:["o",{cls:"m l",href:"Business/Lecture/06_Organizing.pdf"},"o"],
sat:["o",{cls:"m l",href:"./Biochemistry/Lecture/07&08_Enzymes.pdf"},"o"],
},
9:{
wed:[{cls:"m l",href:"./Precalculus/Lecture/07_complexnumber.pdf"},"o"],
tue:["o","o","o","o"],
sun:["o",{cls:"m l",href:"./IS/Lecture/E.-commerce.pdf"},"o"],
sat:["o",{cls:"m l",href:"./Biochemistry/Lecture/06_Proteins.pdf"},{cls:"m s",href:"./Biochemistry/Section/Carbohydrates.pdf"}],
},
8:{
wed:[{cls:"m l",href:"./Precalculus/Lecture/06_Matrix.pdf"},{cls:"m l",href:"./Computing/Lecture/c_overview-am.pdf"}],
tue:["o","o","o","x"],
sun:["o","o","o"],
sat:["o",{cls:"m l",href:"./Biochemistry/Lecture/05_A-Transport.pdf"},"o"],
},
7:{
sat:["o","x","x"],
sun:["x","x","x"],
tue:["x","x","x","x"],
wed:["x",{cls:"m l",href:"./Computing/Lecture/ProblemSolving.pdf"}],
},
6:{
sat:["o","o","o"],
sun:["o","o","o"],
tue:["o","o","o","o"],
wed:[{cls:"m l",href:"./Precalculus/Lecture/05_Drivatives.pdf"},"o"],
},
5:{
sat:["o","o","o"],
sun:["o",{cls:"m l",href:"./Business/Lecture/04_Globl Context.pdf"},"o"],
tue:["o","o","o","o"],
wed:[{cls:"m l",href:"./Precalculus/Lecture/04_Exponential.pdf"},"o"],
},
4:{
sat:["o","o","o"],
sun:["o",{cls:"m l",href:"./Business/Lecture/03_Ownership.pdf"},"o"],
tue:["o","o","o","o"],
wed:[{cls:"m l",href:"./Precalculus/Lecture/03_Differentiation.pdf"},"o"],
},
3:{
sat:["o",{cls:"m l",href:"./Biochemistry/Lecture/02_Basics.pdf"},"o"],
sun:["o",{cls:"m l",href:"./Business/Lecture/02_Ethics.pdf"},"o"],
tue:["o","o","o","o"],
wed:[{cls:"m l",href:"./Precalculus/Lecture/02_differentiation.pdf"},"o"],
},
2:{
sat:["o",{cls:"m l",href:"./Biochemistry/Lecture/01_Introduction.pdf"},"o"],
sun:["o",{cls:"m l",href:"./Business/Lecture/01_Fundamentals.pdf"},"o"],
tue:["o","o","o","o"],
wed:[{cls:"m l",href:"./Precalculus/Lecture/01_Limits.pdf"},"o"],
},
1:{
sat:[
[{cls:"m l",href:"./Precalculus/Lecture/Matrix.pdf"},{cls:"m q",href:"./Precalculus/Lecture/Quiz1.pdf"},{cls:"m a",href:"./Precalculus/Lecture/Recap.pdf"}],
"o","o"],
sun:["o","o","o"],
tue:["o","o","o","o"],
wed:["o","o"],
},
},

A: {
maps: [{ number: 1, image: 'image/A/01.webp', weeks: rng(1, 99), template: MINIMAL_TEMPLATE }],
15: { sat: ["o"] }
},
B: {
maps: [{ number: 1, image: 'image/B/01.webp', weeks: rng(1, 99), template: MINIMAL_TEMPLATE }],
15: { sat: ["o"] }
},
C: {
maps: [{ number: 1, image: 'image/B/01.webp', weeks: rng(1, 99), template: MINIMAL_TEMPLATE }],
15: { sat: ["o"] }
},
D: {
maps: [{ number: 1, image: 'image/B/01.webp', weeks: rng(1, 99), template: MINIMAL_TEMPLATE }],
15: { sat: ["o"] }
},
E: {
maps: [{ number: 1, image: 'image/C/01.webp', weeks: rng(1, 99), template: MINIMAL_TEMPLATE }],
15: { sat: ["o"] }
},
G: {
maps: [{ number: 1, image: 'image/G/01.webp', weeks: rng(1, 99), template: MINIMAL_TEMPLATE }],
15: { sat: ["o"] }
},
H: {
maps: [{ number: 1, image: 'image/H/01.webp', weeks: rng(1, 99), template: MINIMAL_TEMPLATE }],
15: { sat: ["o"] }
},
};