import { monoDirections } from './mono-directions.mjs'
import { humanistDirections } from './humanist-directions.mjs'
import { oldstyleDirections } from './oldstyle-directions.mjs'
// Design decisions shared by the CLI and Studio. Adjacent studies
// deliberately differ in more than one of width, color, proportion and tilt.
export const directions = {
 script: [
  ['Invitation',{pitch:218,weight:48,hair:11,ascender:930,descender:516,loopWidth:174,flourish:1.06,terminalCut:21,dotLift:16,wordSpace:280,dotScale:.97}],
  ['Correspondence',{pitch:205,weight:55,hair:15,ascender:822,descender:488,loopWidth:163,flourish:.95,terminalCut:10,dotLift:-14,wordSpace:216}],
  ['Place card',{pitch:214,weight:58,hair:12,aperture:-7,entry:257,capGap:12,wordSpace:312,dotLift:21,dotScale:1.1}],
 ],
 mono: monoDirections,
 woodhouse: [
   ['Upright', {lean:4, smile:6}],
   ['Broad', {window:162, lean:24}],
   ['Grin', {smile:27, window:142}],
 ],
 harville: [
   ['Narrow', {width:.9,pitch:302}],
   ['Broad', {width:1.07,cross:330}],
   ['Single storey', {slant:2,aForm:'single'}],
   ['Bold', {weight:100}],
 ],
 humanist: humanistDirections,
 oldstyle: oldstyleDirections,
 octavo: [
  ['Pocket book',{width:.91,stem:96,hair:36,xHeight:492,spacing:1.12,reach:48}],
  ['Frontispiece',{width:1.04,stem:106,hair:21,xHeight:440,reach:69,bracket:30,figureForm:'lining'}],
  ['Marginalia',{width:.94,slant:9,stem:82,hair:29,aForm:'single',gForm:'single'}],
  ['Woodcut',{stem:116,hair:39,serifStyle:'slab',cup:0,reach:47,dotForm:'diamond'}],
 ],
 geometric: [
  ['Condensed industrial',{width:.79,weight:100,contrast:.05,xHeight:535,capHeight:694,ascender:720,descender:189,bar:380,aperture:12,roundness:.94,shoulderWidth:.96,aForm:'double',legForm:'curved',iBars:'barred',dotForm:'square',gSpur:'spurred',zeroForm:'slashed',fourForm:'open',yForm:'straight'}],
  ['Wide inscription',{uForm:'round',width:1.14,weight:69,contrast:.22,xHeight:466,capHeight:742,ascender:798,descender:255,bar:310,serifStyle:'wedge',serif:60,serifWeight:.29,cup:5,tailForm:'swept',tailLength:1.32,legForm:'swept',dotForm:'diamond',gForm:'double',shoulderWidth:1.08}],
  ['Forward sign',{width:.95,slant:13,weight:96,contrast:.09,xHeight:510,descender:249,aperture:14,bar:360,legForm:'curved',lForm:'hooked',tailForm:'outward',dotScale:1.2,fourForm:'open',sevenBar:'crossed'}],
  ['Square slab',{uForm:'round',width:1.11,weight:103,contrast:0,xHeight:528,capHeight:678,ascender:711,descender:188,serif:56,serifStyle:'slab',serifWeight:.62,serifBracket:.34,dotForm:'square',aForm:'double',gForm:'double',yForm:'straight',gSpur:'spurred',oneFlag:'beaked'}],
  ['Tall light',{width:.84,weight:66,contrast:.15,capHeight:750,xHeight:462,ascender:794,descender:271,slant:-6,bar:290,shoulderWidth:1.14,lForm:'hooked',tailLength:1.3,zeroForm:'dotted',mVertex:212}],
  ['Low contrast text',{width:1.01,weight:85,xHeight:539,capHeight:674,descender:184,contrast:.04,shoulder:.06,notch:.018,aForm:'double',gForm:'double',legForm:'curved',lForm:'footed',iBars:'barred',tailForm:'outward',dotForm:'square'}],
  ['Flared reverse',{width:.93,slant:-9,weight:99,capHeight:737,xHeight:472,serifStyle:'flare',serif:55,serifWeight:.43,cup:10,shoulderJoin:.5,terminalCut:.04,legForm:'swept',tailForm:'swept',zeroForm:'slashed',dotForm:'diamond'}],
  ['Open geometric',{uForm:'round',width:1.14,weight:74,contrast:.02,xHeight:522,capHeight:715,slant:4,aperture:14,roundness:1.08,shoulderWidth:1.11,mVertex:16,oneFlag:'short',fourForm:'open',zeroForm:'dotted'}],
  ['Cupped narrow',{width:.82,weight:83,contrast:.2,serif:54,serifWeight:.4,cup:13,serifTension:.82,xHeight:499,ascender:792,descender:248,slant:8,aForm:'double',gForm:'double',legForm:'curved',sevenBar:'crossed'}],
  ['Broad grotesk',{uForm:'round',width:1.08,weight:104,xHeight:469,capHeight:746,ascender:767,descender:203,contrast:.14,bar:322,dotForm:'square',aForm:'double',gSpur:'spurred',iBars:'barred',yForm:'straight',legForm:'swept',zeroForm:'slashed'}],
 ],
 roman: [
  ['Narrow book',{"width":0.9,"xHeight":527,"stem":112,"hair":26,"ascender":742,"descender":186,"reach":54,"slant":0}],
  ['Wide hairline',{"width":1.1,"xHeight":436,"ascender":764,"stem":81,"hair":19,"serifStyle":"hairline","reach":74,"bracket":36,"cup":1,"aForm":"single","legForm":"straight"}],
  ['Running text',{width:.97,xHeight:509,slant:10,stem:101,hair:30,gForm:'single',tailLength:1.3,aperture:12}],
  ['Heavy slab',{uForm:'round',width:1.07,xHeight:535,stem:120,hair:37,serifStyle:'slab',reach:58,bracket:27,cup:0,legForm:'straight'}],
  ['Carved capitals',{width:.9,capHeight:748,xHeight:437,ascender:777,descender:267,stem:89,hair:19,serifStyle:'wedge',aForm:'single',gForm:'single',tailLength:1.28}],
  ['Flared text',{"width":1.16,"slant":-5,"stem":111,"hair":28,"serifStyle":"flare","xHeight":502,"reach":68,"aperture":7}],
  ['Narrow light',{"width":0.87,"stem":81,"hair":21,"capHeight":722,"xHeight":474,"ascender":793,"descender":251,"legForm":"straight"}],
  ['Large lowercase',{uForm:'round',"width":1,"stem":98,"hair":28,"capHeight":700,"xHeight":524,"ascender":713,"descender":226,"aForm":"single","gForm":"single","cup":2}],
  ['Fine incline',{width:.94,slant:12,stem:87,hair:21,serifStyle:'hairline',aForm:'single',xHeight:464,cup:0}],
  ['Bold title',{uForm:'round',width:1.02,stem:122,hair:18,reach:72,bracket:24,capHeight:725,xHeight:457,cup:0,legForm:'straight'}],
 ],
 editorial: [
  ['Condensed title',{width:.87,stem:108,hair:15,lip:15,reach:61,bracket:26,shoulder:1.1,xHeight:504,ascender:736,legForm:'straight'}],
  ['Fine flare',{"width":1.1,"serifStyle":"flare","stem":112,"xHeight":470,"ascender":766,"cup":0,"capHeight":738,"descender":220}],
  ['Wedge incline',{uForm:'round',serifStyle:'wedge',stem:112,hair:18,reach:69,lip:15,tension:.84,slant:6}],
  ['Editorial slab',{uForm:'round',serifStyle:'slab',aForm:'single',gForm:'single',legForm:'straight',stem:120,hair:22,reach:63,lip:17,bracket:24,cup:4,xHeight:498,width:1.04}],
  ['Tall hairline',{"width":0.89,"stem":104,"hair":13,"xHeight":440,"capHeight":722,"ascender":783,"descender":264,"aForm":"single"}],
  ['Reading cut',{stem:102,hair:20,reach:66,lip:18,bracket:30,tension:.77,xHeight:494,ascender:748,descender:226,roundness:.98,shoulder:1.03,crossbar:328}],
  ['Reverse wedge',{"width":0.93,"serifStyle":"wedge","stem":126,"hair":18,"xHeight":449,"slant":-2,"reach":71,"gForm":"single","tailLength":1.04}],
  ['Large eye',{uForm:'round',width:1.09,hair:20,lip:21,reach:64,xHeight:498,ascender:714,aForm:'single',legForm:'straight',aperture:13}],
  ['Narrow incline',{width:.88,stem:120,hair:15,xHeight:479,slant:11,descender:247,reach:62,gForm:'single',aForm:'single'}],
  ['High contrast title',{width:1.08,stem:128,hair:13,lip:14,reach:82,capHeight:728,xHeight:448,ascender:760,tailLength:1.2}],
 ]
}
