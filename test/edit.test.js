const test=require("node:test");
const assert=require("node:assert/strict");
const {indexNote,editEntry,setHeadingAliases}=require("../src/format");
const {candidates}=require("../src/search");
const lib="# 字母\n| 片段别称 | 插入内容 | 片段别称 | 插入内容 | 数学预览 |\n| --- | --- | --- | --- | --- |\n| a | alpha | t | theta | T |\n\n# 卡片\n> [!note] 一\n> 二\n- 别名：旧\n";
test("Add, replace and clear heading aliases, including custom query separator",()=>{
 const src={path:"素材.md"};const heading={...indexNote(lib).headings[0],source:src};
 const idx={headings:[heading],entries:[],shortcuts:[]};
 for(const sep of ["|","~"]){const [action]=candidates(idx,"字母"+sep+"；",false,sep,null,()=>true);assert.equal(action.type,"alias");assert.equal(action.heading,heading)}
 let note=setHeadingAliases(lib,heading,["；","字"],"zh");
 assert(note.startsWith("# 字母\n- 分组别名：；、字\n"));assert.equal(indexNote(note).shortcuts[0].alias,"；");
 note=setHeadingAliases(note,indexNote(note).headings[0],[],"zh");assert.equal(note,lib);
});
test("Edit horizontal cell in place; move to a new nested heading with aliases and preview retained",()=>{
 const e=indexNote(lib).entries[1];
 let s=editEntry(lib,e,{term:"new|value",alias:"t、角",path:["字母"]});
 assert(s.includes("| a | alpha | t、角 | new\\|value | T |"));
 s=editEntry(s,indexNote(s).entries[1],{term:"new|value",alias:"t、角",path:["公式","希腊"]});
 let all=indexNote(s).entries, moved=all.find(x=>x.body==="new|value");
 assert.deepEqual(moved.path,["公式","希腊"]);assert.equal(moved.mathPreview,"T");assert.equal(moved.alias,"t、角");assert.equal(all.length,3);
 const result=candidates({...indexNote(s),entries:all},"角",false,"|");assert.equal(result[0].rank,0);
 assert.throws(()=>editEntry(lib,e,{term:"alpha",alias:"a",path:["字母"]}),/Duplicate/);
});
test("Update a block and clear its alias in place, then move it to the root",()=>{
 const e=indexNote(lib).entries[2];
 const s=editEntry(lib,e,{term:"> changed\n> again",alias:"",path:["卡片"]});
 assert(s.endsWith("# 卡片\n> changed\n> again\n"));const next=indexNote(s).entries[2];
 const moved=editEntry(s,next,{term:next.body,path:[],alias:"提示"});assert.equal(indexNote(moved).entries[0].alias,"提示");
});
