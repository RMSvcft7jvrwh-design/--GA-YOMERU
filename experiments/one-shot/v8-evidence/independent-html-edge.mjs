import {analyze} from './tests/helpers.mjs';
const cases = {
invalid:'<form id="f"><button disabled>Go</button></form>\n<div id="not-form"></div>\n<button form="not-form">No</button>\n<label for="nonfield">Name</label>\n<div id="nonfield"></div>\n<label for="secret">Hidden</label>\n<input id="secret" type="hidden">',
headings:'<h1>A</h1>\n<h2>B</h2>',
refs:'<base href="https://example.invalid/">\n<a href="#target">A</a>\n<section id="target">Here</section>\n<a href="missing.html">Other</a>',
raw:'<textarea><div>not a tag</div></textarea>\n<script>let x = "</div>"</script>\n<svg><title>SVG title</title></svg>',
submit:'<form id="first"><input name="id"><button form="second" type="submit">Second</button></form>\n<form id="second"></form>',
};
for(const [name,code] of Object.entries(cases)){
 const r=await analyze(code,name+'.html');
 console.log(JSON.stringify({name,lines:r.lines.map(x=>({n:x.n,sub:x.sub,conf:x.conf,parts:x.parts})),html:r.overview.html}));
}
