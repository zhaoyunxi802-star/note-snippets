const test = require("node:test");
const assert = require("node:assert/strict");
const {indexNote, removeEntry, addToNote} = require("../src/format");
const header="| 片段别称 | 插入内容 | 片段别称 | 插入内容 | 数学预览 | 片段别称 | 插入内容 |\r\n| -- | -- | -- | -- | -- | -- | -- |\r\n";
test("Horizontal groups keep alias, optional preview and position independent",()=>{
 const row="| @a | \\alpha | @T | \\Theta | T |  | \\eta |\r\n";
 const src=header+row, entries=indexNote(src).entries;
 assert.deepEqual(entries.map(e=>[e.alias,e.body,e.mathPreview]),[["@a","\\alpha",""],["@T","\\Theta","T"],["","\\eta",""]]);
 const cleared=removeEntry(src,entries[1]);
 assert.equal(cleared,header+"| @a | \\alpha |  |  |  |  | \\eta |\r\n");
 const added=addToNote(cleared,{term:"a|b",alias:"vertical",path:[]});
 assert.deepEqual(indexNote(added).entries.map(e=>e.body),["\\alpha","a|b","\\eta"]);
 assert.deepEqual(indexNote(addToNote(src,{term:"more",alias:"",path:[]})).entries.map(e=>e.body),["\\alpha","\\Theta","\\eta","more"]);
});
test("Regular tables and explicit whole-table aliases remain one snippet",()=>{
 for(const txt of [header+"| a | b | c | d | e | f | g |\n- 别名：全表",header.replace("数学预览","说明")+"| a | b | c | d | e | f | g |"]){
  const entries=indexNote(txt).entries;assert.equal(entries.length,1);assert.match(entries[0].body,/片段别称/);
 }
});
