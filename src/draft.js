const {tableCells}=require("./format");
function encodeDraft(v,kind){
 const path=v.path.join("/");
 if(kind==="heading")return path+"\n- 分组别名："+v.alias;
 if(kind==="table"){
  const cells=[v.alias,v.term,v.mathPreview||""].map(s=>s.replace(/\|/g,"\\|"));
  return path+"\n| 片段别称 | 插入内容 | 查找渲染 |\n| --- | --- | --- |\n| "+cells.join(" | ")+" |";
 }
 return path+"\n"+v.term+"\n- 别名："+v.alias;
}
function decodeDraft(raw,kind){
 const [first,...lines]=raw.replace(/\r\n/g,"\n").split("\n");
 const path=first.trim()?first.split("/").map(s=>s.trim()):[];
 if(path.some(s=>!s))throw Error("路径含有空标题 / Empty heading in path");
 if(kind==="table"){
  if(lines.length!==3 || tableCells(lines[0]).length!==3 || !tableCells(lines[1]).every(s=>/^:?-+:?$/.test(s)))throw Error("请保留三列表格格式 / Keep the three-column table");
  const cells=tableCells(lines[2]);
  if(cells.length!==3)throw Error("数据行需要三列 / Expected three cells");
  return {path,alias:cells[0],term:cells[1],mathPreview:cells[2]};
 }
 const label=kind==="heading"?/^-\s*(?:分组别名|Heading aliases)[:：]\s*(.*)$/i:/^-\s*(?:别名|Alias)[:：]\s*(.*)$/i;
 const match=lines.at(-1)?.match(label);
 if(match)lines.pop();
 if(kind==="heading" && lines.some(s=>s.trim()))throw Error("请在首行填写标题路径 / Put the heading path on the first line");
 return {path,alias:match?.[1]?.trim()||"",term:lines.join("\n")};
}
module.exports={encodeDraft,decodeDraft};
