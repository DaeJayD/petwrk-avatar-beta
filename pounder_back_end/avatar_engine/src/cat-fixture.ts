import { defaultCatDetails, defaultRiveDesign, portraitDefaults, type RiveDesign } from './shared/rive-design';

const design=defaultRiveDesign();
design.head={shape:'round',width:1,height:1};
design.ears='pointed';
design.muzzle='short';
design.tail='curled';
design.palette={coat:'#b28d76',face:'#bb9b84',muzzle:'#ede0cc',ears:'#a87969',eyes:'#8c9751',nose:'#a05e68'};
design.irises={left:'#8e9952',right:'#8e9952'};
design.body={torsoLength:1.06,legLength:1.04,chestDepth:.94,visibility:'full-body'};
design.build={chestWidth:.94,shoulderWidth:.96,legThickness:.9,shape:'lean'};
design.cat={...defaultCatDetails};
design.portrait=portraitDefaults(design);
design.regions=[
  {region:'chest',visibility:'observed',baseColor:'#e8d7c2',patches:[]},
  {region:'head',visibility:'observed',baseColor:'#bb9b84',patches:[
    {color:'#795952',points:[{x:-.18,y:-.47},{x:-.09,y:-.32},{x:-.04,y:-.17},{x:-.14,y:-.27}]},
    {color:'#795952',points:[{x:.17,y:-.47},{x:.1,y:-.33},{x:.04,y:-.17},{x:.15,y:-.27}]},
  ]},
  {region:'body',visibility:'observed',baseColor:'#b28d76',patches:[
    {color:'#886557',points:[{x:-.31,y:-.42},{x:-.19,y:-.44},{x:-.26,y:.13},{x:-.32,y:-.01}]},
    {color:'#886557',points:[{x:-.12,y:-.45},{x:-.01,y:-.45},{x:-.08,y:.27},{x:-.16,y:.11}]},
    {color:'#886557',points:[{x:.10,y:-.46},{x:.21,y:-.43},{x:.14,y:.23},{x:.08,y:.06}]},
  ]},
];
design.uncertainties=[];

export const catFixture:{view:'front';baseline:RiveDesign}={view:'front',baseline:design};
