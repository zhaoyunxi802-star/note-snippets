const test=require("node:test"),assert=require("node:assert/strict");
const {indexNote,editEntry,captureToNote}=require("../src/format");
const {removeHeading,editHeading,previewTree}=require("../src/headings");
const {encodeDraft,decodeDraft}=require("../src/draft");
const note="---\ntags: [tp]\n---\n根素材\n# 父\n父正文\n## 目标\n- 分组别名：；\n直属\n### 子\n子正文\n#### 孙\n孙正文\n## 同级\n同级正文\n# 末尾\n末尾正文\n";
const selected=indexNote(note).headings[1];
test("Default removal lifts direct entries and promotes intact child trees; destructive mode removes only that subtree",()=>{
 const tree=previewTree(note,selected);assert.equal(tree.body,"直属");assert.equal(tree.children[0].children[0].body,"孙正文");
 const kept=removeHeading(note,selected,false),index=indexNote(kept);
 assert.deepEqual(index.entries.find(x=>x.body==="直属").path,[]);
 assert.deepEqual(index.entries.find(x=>x.body==="孙正文").path,["子","孙"]);
 assert.deepEqual(index.entries.find(x=>x.body==="同级正文").path,["父","同级"]);
 assert(kept.startsWith("---\ntags: [tp]\n---"));assert(!kept.includes("分组别名"));
 const deleted=removeHeading(note,selected,true);assert(!deleted.includes("孙正文"));assert(deleted.includes("同级正文"));
});
test("Rename and move a complete heading subtree including aliases",()=>{
 const out=editHeading(note,selected,["新父","改名"],"别称","zh"),idx=indexNote(out);
 assert.deepEqual(idx.entries.find(x=>x.body==="孙正文").path,["新父","改名","子","孙"]);
 assert.equal(idx.headings.find(x=>x.name==="改名").aliases[0],"别称");
 assert.throws(()=>editHeading(note,selected,["父","目标","子","循环"],"","zh"));
});
test("Compact single-field editing roundtrips a table, a callout and a title",()=>{
 const val={path:["字母","常用"],alias:"例",term:"a|b",mathPreview:"x"};
 assert.deepEqual(decodeDraft(encodeDraft(val,"table"),"table"),val);
 val.term="> [!note]\n> 正文";assert.equal(decodeDraft(encodeDraft(val,"block"),"block").term,val.term);
 assert.deepEqual(decodeDraft(encodeDraft(val,"heading"),"heading").path,val.path);
});
test("Right-click selection preserves arbitrary multiline Markdown and default root destination",()=>{
 const term="第一段\n\n# 原文中的标题\n\n第二段";
 const out=captureToNote(note,{term,alias:"",path:[]},"zh");
 assert(indexNote(out).entries.some(e=>e.body===term&&!e.path.length));assert(!indexNote(out).headings.some(h=>h.name==="原文中的标题"));
});
test("Combined edit changes body, group, aliases and math preview atomically",()=>{
 const src="| 片段别称 | 插入内容 |\n| --- | --- |\n| aa | A |\n";
 const out=editEntry(src,indexNote(src).entries[0],{path:["新"],term:"x",alias:"b",mathPreview:"X"});
 const e=indexNote(out).entries[0];assert.deepEqual([e.path,e.alias,e.body,e.mathPreview],[["新"],"b","x","X"]);
});
