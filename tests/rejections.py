# python3 tests/rejections.py：每类违规从合成模板变异，放临时目录，逐项核对拒绝原因。
import json, os, pathlib, shutil, subprocess, tempfile
ROOT=pathlib.Path(__file__).resolve().parents[1]
TOOLS=pathlib.Path(os.environ.get("SUPERXD_TOOLS", ROOT/".tools/SuperXD")).resolve()
cases=[
 ("manifest", "manifest", "unknown", True, "不认识这个字段"),
 ("api", "manifest", "apiVersion", 999, "只支持版本1"),
 ("license", "manifest", "license", "AGPL-3.0-only", "不支持这个 SPDX 许可"),
 ("network", "source", "https://outside.example/private", None, "network:literal"),
 ("function", "source", "new Function('return 1')", None, "dangerous:Function"),
 ("eval", "source", "eval('1')", None, "dangerous:eval"),
 ("sxd-destructure", "source", "const {request} = sxd.http", None, "network:sxd-alias"),
 ("duplicate-const", "source", "const checked = 1", None, "obfuscated:duplicate-const"),
 ("phone", "sample", "13800000000", None, "samples:personal-number"),
 ("form-identity", "form", "user=realstudent&password=realpass", None, "samples:synthetic-identity"),
 ("html-identity", "sample", "<p>姓名：某甲同学</p>", None, "samples:synthetic-identity"),
 ("html-number", "sample", "<table><tr><td>2024010203</td></tr></table>", None, "samples:personal-number"),
]
with tempfile.TemporaryDirectory() as tmp:
 for title,kind,key,value,reason in cases:
  plugin=pathlib.Path(tmp)/title
  shutil.copytree(ROOT/"template",plugin)
  if kind=="manifest":
   file=plugin/"manifest.json";data=json.loads(file.read_text());data[key]=value;file.write_text(json.dumps(data))
   cmd=["dart","run","tool/edu_plugin_pack.dart",str(plugin),str(pathlib.Path(tmp)/(title+".sxdedu"))]
  else:
   if kind=="source":
    file=plugin/"index.js";file.write_text(file.read_text()+"\n"+(json.dumps(key) if title=="network" else key)+";\n")
   elif kind=="form":
    file=plugin/"samples/suite.json";data=json.loads(file.read_text());data["scenarios"][0]["requests"][0]["body"]=key;file.write_text(json.dumps(data))
   else:
    file=plugin/"samples/suite.json";data=json.loads(file.read_text());data["scenarios"][0]["requests"][0]["response"]["body"]=key;file.write_text(json.dumps(data))
   cmd=["node","tool/edu_scan.mjs",str(plugin)]
  result=subprocess.run(cmd,cwd=TOOLS,capture_output=True,text=True)
  assert result.returncode and reason in result.stdout+result.stderr,(title,result.stdout,result.stderr)
  if kind!="manifest":
   assert ("index.js:" if kind=="source" else "samples/suite.json:") in result.stderr,result.stderr
   if kind=="sample": assert "$.scenarios[0].requests[0].response.body" in result.stderr,result.stderr
   if kind=="form": assert "$.scenarios[0].requests[0].body<form>." in result.stderr,result.stderr
  print("[Rejections] case="+title+" reason="+reason)

with tempfile.TemporaryDirectory() as tmp:
 repo=pathlib.Path(tmp)/"repo"
 shutil.copytree(ROOT,repo,ignore=shutil.ignore_patterns(".tools",".git","build"))
 school={"id":"catalog:synthetic","name":"合成学院","aliases":[],"origin":"https://school.example","adapterId":"builtin.kingo","options":{}}
 (repo/"schools.json").write_text(json.dumps({"schools":[school]}))
 env={**os.environ,"PUB_HOSTED_URL":"https://pub.dev"}
 def command(out,previous=None):
  args=["dart","run","tool/edu_repository.dart","check",str(repo),str(out),"--test-key"]
  if previous:args+=["--previous",str(previous)]
  return subprocess.run(args,cwd=TOOLS,env=env,capture_output=True,text=True)
 old=pathlib.Path(tmp)/"old"
 result=command(old);assert result.returncode==0,(result.stdout,result.stderr)
 for field,value,reason in [("id","catalog:changed","学校不能改编号"),("origin","https://changed.example","学校不能改来源地址")]:
  (repo/"schools.json").write_text(json.dumps({"schools":[{**school,field:value}]}))
  result=command(pathlib.Path(tmp)/field,old/"edu/catalog.json")
  assert result.returncode and reason in result.stdout+result.stderr,(field,result.stdout,result.stderr)
  print("[Rejections] case=school-"+field+" reason="+reason)
