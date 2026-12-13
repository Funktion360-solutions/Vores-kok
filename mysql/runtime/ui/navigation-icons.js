// Local, original outline icon geometry. No fonts, remote assets or user-supplied SVG.
const paths=Object.freeze({
 home:'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3Z',
 recipes:'M4 3h12a3 3 0 0 1 3 3v15H6a2 2 0 0 1-2-2V3Zm0 15h15M8 7h7M8 11h7',
 workspace:'M5 10h14l-1 10H6L5 10ZM4 10h16M9 10V7a3 3 0 0 1 6 0v3M9 14v2m6-2v2',
 events:'M12 3v5M9 5l3 3 3-3M5 10h14l-2 11H7L5 10Zm3 4h8',
 plan:'M4 5h16v16H4ZM8 3v4m8-4v4M4 10h16M8 14h2m4 0h2m-8 3h2',
 shopping:'M3 4h2l3 12h11l2-9H6M9 20h.01M18 20h.01',
 offers:'M3 4h9l9 9-8 8-10-10V4Zm5 4h.01M11 16l5-5',
 pantry:'M4 3h16v18H4ZM4 11h16M9 7h6M9 16h6',
 books:'M3 5c4-2 7-1 9 2 2-3 5-4 9-2v15c-4-2-7-1-9 1-2-2-5-3-9-1V5Zm9 2v14',
 heritage:'M12 3v8m0 0H5v4m7-4h7v4M9 3h6v4H9ZM2 15h6v6H2Zm14 0h6v6h-6Z',
 media:'M3 4h18v16H3ZM3 17l6-6 4 4 3-3 5 5M15 8h.01',
 economy:'M4 6h16v12H4ZM4 10h16M8 14h3m5 0h1',
 assistant:'M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4L12 3Z',
 homey:'M3 10.5 12 3l9 7.5V21H3ZM8 13a6 6 0 0 1 8 0m-6 3a3 3 0 0 1 4 0m-2 3h.01',
 settings:'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm6 1a3 3 0 1 0 0-6M3 21v-3a6 6 0 0 1 12 0v3m2-7a5 5 0 0 1 4 5v2',
 account:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9v-2a7 7 0 0 1 14 0v2',
 more:'M5 12h.01M12 12h.01M19 12h.01'
});
const namespace='http://www.w3.org/2000/svg';
export const navigationIconNames=Object.freeze(Object.keys(paths));
export function navigationIcon(name,doc=globalThis.document){
 if(!Object.hasOwn(paths,name))throw new RangeError('unknown navigation icon');
 const svg=doc.createElementNS(namespace,'svg');
 for(const [key,value] of Object.entries({class:'navigation-icon',viewBox:'0 0 24 24',width:'24',height:'24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false'}))svg.setAttribute(key,value);
 const path=doc.createElementNS(namespace,'path');path.setAttribute('d',paths[name]);svg.append(path);return svg;
}
